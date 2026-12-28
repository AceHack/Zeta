#!/usr/bin/env bun
/**
 * src/Core.TypeScript/cluster/liveness-kill-budget.ts
 *
 * DOES A CONTAINER'S OWN LIVENESS PROBE KILL IT BEFORE IT CAN FINISH STARTING?
 *
 * -- THE DEFECT THIS CLOSES (WP15, PR #17505) --------------------------------
 * The live-kind "included" lane's post-Healthy soak phase caught
 * `hindsight-api-... [api] restartCount 1 -> 2`: `Liveness probe failed: Get
 * "http://...:8888/health/live": connect: connection refused` while the
 * container was still running its alembic migrations. The chart's default
 * liveness probe (`initialDelaySeconds: 30, periodSeconds: 10,
 * failureThreshold: 3`) gives a KILL BUDGET of `30 + (3-1)*10 = 50s` from
 * container start to first restart -- and migrations plus warmup on a busy
 * node routinely exceed that. A liveness probe that fires before the app can
 * listen is a first-boot crash loop on any busy node, metal included, and
 * hindsight was not provably the only container shaped this way.
 *
 * -- WHAT "KILL BUDGET" MEANS -------------------------------------------------
 * The kubelet's first liveness check runs `initialDelaySeconds` after the
 * container starts, then every `periodSeconds`; the container is killed after
 * `failureThreshold` CONSECUTIVE failures. So the last failing check before
 * the kill lands at `initialDelaySeconds + (failureThreshold - 1) *
 * periodSeconds` -- `probeKillBudgetSeconds` below computes exactly that, and
 * it is the same formula used in the hindsight Application.yaml comment this
 * PR also edits, so the two never silently disagree.
 *
 * Defaults filled in when a probe omits them are the documented Kubernetes
 * API defaults (`periodSeconds: 10`, `failureThreshold: 3`,
 * `initialDelaySeconds: 0`) -- see
 * https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.34/#probe-v1-core.
 *
 * -- WHY startupProbe IS PREFERRED, AND WHY THIS TOOL DOES NOT ASSUME IT EXISTS
 * A `startupProbe` holds the kubelet off `livenessProbe` entirely until the
 * container reports ready once, which is the correct fix wherever a chart
 * exposes the key. MEASURED (hindsight 0.9.2, extracted with `helm pull
 * oci://ghcr.io/vectorize-io/charts/hindsight --version 0.9.2 --untar`):
 * `templates/api-deployment.yaml` renders `livenessProbe` and `readinessProbe`
 * from values and NOTHING ELSE -- no `startupProbe` key exists to set. Charts
 * differ on this, so this module reports what a container actually HAS
 * (`hasStartup`) rather than assuming every chart can be handed one; deciding
 * "widen liveness" vs "add startupProbe" is a per-chart, per-PR call.
 *
 * -- RENDERING ----------------------------------------------------------------
 * Same technique as `full-ai-cluster/k8s/tests/validate-applications.ts`
 * (`helm template <release> <chart> --repo/oci ... --values <tmp>`) and
 * `crd-provider-consumer-order.ts` (`renderHelmApp` in this same directory) --
 * REIMPLEMENTED rather than imported, for the reason that file's own header
 * gives: both are top-level scripts / return a narrower `RenderedDoc` (no pod
 * spec), and duplicating ~30 lines of `helm template` plumbing is cheaper than
 * reshaping a type three other modules already depend on. `readShippedApplications`
 * (roster) and `readAppSource` (Application.yaml -> chart/values) ARE imported
 * from their siblings in this directory -- those return exactly what this
 * module needs with no narrowing.
 *
 * Directory-sourced (in-repo) Applications are read straight off disk: no
 * `helm template` involved, since what ships IS what ArgoCD applies.
 *
 * Exit codes: 0 clean (or `--report`, which never gates), 1 an unacknowledged
 * container crosses the kill-budget floor, 2 usage / helm missing.
 */

import { readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { parseAllDocuments, stringify as stringifyYaml } from "yaml";
import { readShippedApplications, type ShippedApplication } from "./derive-sync-waves.ts";
import { readAppSource, type AppSource } from "./crd-provider-consumer-order.ts";

const REPO_ROOT = resolve(import.meta.dir, "../../..");

// ── Kill-budget arithmetic ───────────────────────────────────────────────────

/** Kubernetes API defaults for a Probe, applied only where the field is absent. */
const DEFAULT_PERIOD_SECONDS = 10;
const DEFAULT_FAILURE_THRESHOLD = 3;
const DEFAULT_INITIAL_DELAY_SECONDS = 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Ordinal string order, deliberately NOT `localeCompare`:
 * .claude/rules/culture-invariant-by-default.md -- table row order (and so
 * `formatTable`'s output) must not vary with the runner's locale. Mirrors
 * `validate-applications.ts`'s own `compareOrdinal`.
 */
function compareOrdinal(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Seconds from container start to first kill, or `null` when `probe` is not a
 * probe object (liveness absent) or declares a non-positive period/threshold
 * (malformed -- refused rather than silently treated as "safe").
 */
export function probeKillBudgetSeconds(probe: unknown): number | null {
  if (!isRecord(probe)) return null;
  const initialDelay =
    typeof probe.initialDelaySeconds === "number" ? probe.initialDelaySeconds : DEFAULT_INITIAL_DELAY_SECONDS;
  const period = typeof probe.periodSeconds === "number" ? probe.periodSeconds : DEFAULT_PERIOD_SECONDS;
  const failureThreshold =
    typeof probe.failureThreshold === "number" ? probe.failureThreshold : DEFAULT_FAILURE_THRESHOLD;
  if (period <= 0 || failureThreshold <= 0) return null;
  return initialDelay + (failureThreshold - 1) * period;
}

// ── The SECOND axis: a RUNNING container that becomes slow ────────────────────
//
// `probeKillBudgetSeconds` answers "can it finish STARTING?". It is blind to the
// failure the constrained replica lane actually measured (dispatch 36119931377):
// a container that started fine, is ALIVE, and under memory pressure answers its
// probe more slowly than `timeoutSeconds`. 89 of the 122 `Liveness probe failed`
// lines in that job's log are the client-timeout shape (`context deadline
// exceeded (Client.Timeout exceeded ...)`) and 22 are `connection refused`; 61
// kills over 28 containers followed, with zero OOMKilled and zero Evicted. None of
// that is visible to a startup budget -- `initialDelaySeconds` has long elapsed.
//
// What bounds THAT kill is how long a stall the probe tolerates: the kubelet
// kills after `failureThreshold` CONSECUTIVE failures, and a probe fails once it
// takes longer than `timeoutSeconds`. So a stall must outlast
//
//     (failureThreshold - 1) * periodSeconds + timeoutSeconds
//
// to be fatal. `timeoutSeconds` is ALSO a floor in its own right: a process
// whose every answer takes longer than it is killed after that window however
// long it stays alive. Kubernetes' default is 1s, which is why it bites first.

/** Kubernetes API default for `timeoutSeconds`, applied only where the field is absent. */
const DEFAULT_TIMEOUT_SECONDS = 1;

/** `timeoutSeconds` as the kubelet will use it, or `null` when `probe` is not a probe object. */
export function probeTimeoutSeconds(probe: unknown): number | null {
  if (!isRecord(probe)) return null;
  return typeof probe.timeoutSeconds === "number" ? probe.timeoutSeconds : DEFAULT_TIMEOUT_SECONDS;
}

/**
 * Seconds a RUNNING container may stall before its liveness probe kills it:
 * `(failureThreshold - 1) * periodSeconds + timeoutSeconds`. `null` for no probe
 * or a malformed one (same refusal as `probeKillBudgetSeconds`).
 */
export function probeStallToleranceSeconds(probe: unknown): number | null {
  if (!isRecord(probe)) return null;
  const period = typeof probe.periodSeconds === "number" ? probe.periodSeconds : DEFAULT_PERIOD_SECONDS;
  const failureThreshold =
    typeof probe.failureThreshold === "number" ? probe.failureThreshold : DEFAULT_FAILURE_THRESHOLD;
  const timeout = probeTimeoutSeconds(probe) ?? DEFAULT_TIMEOUT_SECONDS;
  if (period <= 0 || failureThreshold <= 0 || timeout <= 0) return null;
  return (failureThreshold - 1) * period + timeout;
}

// ── Container extraction ─────────────────────────────────────────────────────

export interface ContainerProbeSummary {
  readonly app: string;
  readonly kind: string;
  readonly resource: string;
  readonly namespace: string;
  readonly container: string;
  readonly hasLiveness: boolean;
  readonly hasReadiness: boolean;
  readonly hasStartup: boolean;
  readonly killBudgetSeconds: number | null;
  /** The liveness probe's `timeoutSeconds` (default 1), `null` with no liveness probe. */
  readonly livenessTimeoutSeconds: number | null;
  /** `probeStallToleranceSeconds` of the liveness probe -- the steady-state axis. */
  readonly stallToleranceSeconds: number | null;
}

/**
 * Every container-shaped object under `doc` — anything with a string `name`
 * AND a string `image`. Mirrors `render-kube-version-image-drift.ts`'s
 * `collectImages`: no pod-kind awareness (Deployment/StatefulSet/DaemonSet/
 * CronJob/Pod all differ in WHERE `containers:` sits; a container itself
 * looks the same everywhere), so `initContainers` are caught for free and no
 * per-kind path table needs to stay in sync with the cluster's own kinds.
 */
export function collectContainers(doc: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(doc)) {
    for (const v of doc) collectContainers(v, out);
  } else if (isRecord(doc)) {
    if (typeof doc.name === "string" && typeof doc.image === "string") out.push(doc);
    for (const v of Object.values(doc)) collectContainers(v, out);
  }
  return out;
}

/** One rendered/read manifest -> its containers' probe summaries. Non-pod-template kinds (Service, ConfigMap, …) yield []. */
export function summarizeDoc(app: string, doc: unknown): ContainerProbeSummary[] {
  if (!isRecord(doc)) return [];
  const kind = typeof doc.kind === "string" ? doc.kind : "";
  const metadata = isRecord(doc.metadata) ? doc.metadata : {};
  const resource = typeof metadata.name === "string" ? metadata.name : "";
  const namespace = typeof metadata.namespace === "string" ? metadata.namespace : "";
  if (kind === "" || resource === "") return [];
  return collectContainers(doc).map((c) => ({
    app,
    kind,
    resource,
    namespace,
    container: typeof c.name === "string" ? c.name : "",
    hasLiveness: c.livenessProbe !== undefined,
    hasReadiness: c.readinessProbe !== undefined,
    hasStartup: c.startupProbe !== undefined,
    killBudgetSeconds: probeKillBudgetSeconds(c.livenessProbe),
    livenessTimeoutSeconds: probeTimeoutSeconds(c.livenessProbe),
    stallToleranceSeconds: probeStallToleranceSeconds(c.livenessProbe),
  }));
}

// ── Classification ────────────────────────────────────────────────────────────

/** Below this, a livenessProbe with no startupProbe is flagged. Matches the WP15 default. */
export const DEFAULT_KILL_BUDGET_THRESHOLD_SECONDS = 120;

export function needsStartupProbe(
  c: ContainerProbeSummary,
  thresholdSeconds = DEFAULT_KILL_BUDGET_THRESHOLD_SECONDS,
): boolean {
  return c.hasLiveness && !c.hasStartup && c.killBudgetSeconds !== null && c.killBudgetSeconds < thresholdSeconds;
}

export interface AllowlistEntry {
  readonly app: string;
  /** Container name, or `"*"` for every container in `app`. */
  readonly container: string;
  readonly reason: string;
}

/**
 * REASONED EXCEPTIONS ONLY. Every entry names a container this audit would
 * otherwise flag, and says WHY its short kill budget is not a first-boot
 * crash-loop risk (a genuinely fast starter, a probe that is intentionally
 * strict because a wedged process must die quickly, etc.) -- never "reviewed,
 * looks fine". An entry that stops matching anything (the container's budget
 * moved above the threshold, or it grew a startupProbe) is dead weight, not a
 * defect; `auditIsClean`-style tooling elsewhere in this tree treats an unused
 * acknowledgement as a finding, this module does not yet and that is a known
 * gap rather than a claim of cleanliness.
 */
/**
 * WP15's own first catalog-wide run (2026-09-22, `--report`, 217 containers / 49
 * Applications) found 45 containers matching this shape beyond the one PR #17505
 * actually measured (hindsight `api`). Fixing all 45 was out of that WP's bounded
 * scope -- per-container remediation needs chart-specific research (does THIS
 * chart expose a `startupProbe` key? which `*.livenessProbe` fields does it
 * accept?) that a single audit pass cannot answer for 30 unrelated Applications at
 * once. Grandfathered here rather than left as a permanently-red gate on day one
 * -- same reasoning `ratchet-app-failures.ts`'s header gives for why a lane that
 * is always red is one people learn to skim -- and tracked in one place so the
 * grandfathering itself stays visible and finite.
 */
/**
 * WP18 (this pass, 2026-09-22) ranked the 45-container WP15 set against CI evidence --
 * per-container restart counts and "Liveness probe failed"/"Killing" events extracted
 * from 5 recent kind-included-lane runs (35713533700, 35709838861, 35707656488,
 * 35703810167, 35703051689) plus one first-boot-replica run (35700790207, real k3s
 * roster). 17 containers with either a direct restart hit or a known-slow-starter
 * classification (JVM/DB/migration-on-start) AND a values coordinate were fixed and
 * dropped from this allowlist -- see the individual Application.yaml comments in
 * cockroachdb/, keda/, loki/, mimir/, orleans/, argo-rollouts/, kube-prometheus-stack/
 * and gitlab/ for the per-chart evidence and the coordinate each one used.
 *
 * The containers below are what remains, split two ways:
 */
const WP18_NO_COORDINATE_REASON =
  "ranked (a)/(b) at WP18's 2026-09-22 pass but NOT fixed: the chart hardcodes this " +
  "probe's timing with no values coordinate at all (verified by extracting the chart -- " +
  "no toYaml/.Values reference on the relevant fields) -- same shape as hindsight's own " +
  "postgresql row below. Upstream chart PR is the only route; " +
  "tracked in workitems/081M348H97G087G0R0020EA0NY-fix-remaining-livenessprobe-kill-budget-risks-flagged-by-liv.md";

const WP18_RANK_C_REASON =
  "ranked (c) at WP18's 2026-09-22 pass -- fast controller/webhook/exporter/binary, " +
  "not a JVM/DB/migration-on-start shape, and NOT observed restarting in the 5 " +
  "kind-included-lane CI runs examined 2026-09-22 (35713533700, 35709838861, 35707656488, " +
  "35703810167, 35703051689) despite that lane deploying its full catalog including this " +
  "container. Still un-individually-vetted, so still allowlisted rather than assumed safe; " +
  "tracked in workitems/081M348H97G087G0R0020EA0NY-fix-remaining-livenessprobe-kill-budget-risks-flagged-by-liv.md";

export const KILL_BUDGET_ALLOWLIST: readonly AllowlistEntry[] = [
  { app: "cdi", container: "cdi-operator", reason: WP18_RANK_C_REASON },
  { app: "cilium", container: "cilium-operator", reason: WP18_RANK_C_REASON },
  { app: "cilium", container: "frontend", reason: WP18_RANK_C_REASON },
  // gitlab-exporter: hardcoded `exec: [pgrep, -f, gitlab-exporter]` liveness in
  // charts/gitlab-exporter/templates/deployment.yaml -- no toYaml, no .Values
  // reference on initialDelaySeconds/periodSeconds/failureThreshold at all.
  // cnpg-barman-cloud/barman-cloud (2026-10-01): plugin-barman-cloud 0.8.1's Deployment
  // hardcodes `tcpSocket :8081`, initialDelaySeconds 10, periodSeconds 10 for BOTH probes and
  // its values.yaml has no probe keys at all (read from `helm template` and the chart's
  // values.yaml). A fast Go gRPC controller, not a JVM/DB/migration-on-start shape; no
  // values coordinate exists, so the only route is an upstream chart change.
  { app: "cnpg-barman-cloud", container: "barman-cloud", reason: WP18_NO_COORDINATE_REASON },
  { app: "gitlab", container: "gitlab-exporter", reason: WP18_NO_COORDINATE_REASON },
  // kas: charts/kas/templates/deployment.yaml hardcodes
  // `initialDelaySeconds: 15, periodSeconds: 20` with no .Values reference on
  // either field (only the httpGet path/port route through Values).
  { app: "gitlab", container: "kas", reason: WP18_NO_COORDINATE_REASON },
  { app: "hat-system", container: "operator", reason: WP18_RANK_C_REASON },
  // hindsight/postgresql: NOT a values-coordinate gap like the others in this
  // list -- the chart hardcodes this probe (see Application.yaml's own comment
  // on `controlPlane.livenessProbe`), so there is no valuesObject fix at all,
  // only an upstream chart PR. Left in the shared workitem rather than split out.
  { app: "hindsight", container: "postgresql", reason: WP18_NO_COORDINATE_REASON },
  { app: "kubevirt", container: "virt-operator", reason: WP18_RANK_C_REASON },
  // longhorn/longhorn-global-manager (2026-12-27): longhorn 1.13.1 adds this Deployment
  // whose templates/deployment-global-manager.yaml hardcodes `httpGet: { path: /v1/healthz,
  // port: 9505 }` with NO .Values reference on initialDelaySeconds/periodSeconds/
  // timeoutSeconds/failureThreshold and NO startupProbe key (verified by extracting
  // longhorn-1.13.1). Upstream chart PR is the only route.
  { app: "longhorn", container: "longhorn-global-manager", reason: WP18_NO_COORDINATE_REASON },
  { app: "ollama", container: "ollama", reason: WP18_RANK_C_REASON },
  // Covers BOTH gatekeeper-audit and gatekeeper-controller-manager Deployments --
  // both containers are literally named "manager" and share the same shape.
  { app: "open-policy-agent", container: "manager", reason: WP18_RANK_C_REASON },
  { app: "spire", container: "node-driver-registrar", reason: WP18_RANK_C_REASON },
  // spire-controller-manager: DIRECTLY OBSERVED restarting (restartCount 2, pod
  // spire-server-0) in CI run 35707656488 -- but charts/spire-server/templates/
  // _controller-manager-container.tpl hardcodes this container's livenessProbe with
  // NO .Values reference on any field (httpGet path/port are the only templated
  // parts). Unlike its sibling spire-server container below (which DOES have a
  // `.Values.livenessProbe` coordinate), there is nothing to widen here.
  { app: "spire", container: "spire-controller-manager", reason: WP18_NO_COORDINATE_REASON },
  // admin-tools: charts/temporal/templates/admintools-deployment.yaml hardcodes
  // `exec: [ls, /], initialDelaySeconds: 5, periodSeconds: 5` -- no .Values
  // reference anywhere on this probe.
  { app: "temporal", container: "admin-tools", reason: WP18_NO_COORDINATE_REASON },
  // temporal-web: charts/temporal/templates/web-deployment.yaml hardcodes
  // `tcpSocket: {port: http}, initialDelaySeconds: 10` -- no .Values reference on
  // this probe either (temporal-frontend/history/matching, already `ok` at 170s in
  // the same chart, prove the chart CAN expose a coordinate elsewhere; it simply
  // does not here).
  { app: "temporal", container: "temporal-web", reason: WP18_NO_COORDINATE_REASON },
];

// ── Stall-tolerance floors (the steady-state axis, GATED) ─────────────────────
//
// `needsStartupProbe` gates the STARTUP axis only. The constrained first-boot
// replica measured the other one killing platform controllers: dispatch
// 36119931377 (61 `failed liveness probe` events, zero OOMKilled) and, on main's
// schedule, run 36685251210 (sealed-secrets, headlamp, trust-manager, spire-server,
// cert-manager-webhook, NFD, argocd repo-server/server, headscale all restarting or
// CrashLoopBackOff at 4 vCPU). With the chart defaults -- `timeoutSeconds: 1`,
// `failureThreshold: 3` -- a RUNNING container is killed after 21s of slow answers.
//
// A container listed here has had its probe widened to a stated tolerance; the
// floor is what keeps a chart bump or a values refactor from silently restoring the
// 21s default. `stallToleranceViolations` reports THREE states, never two: ok,
// below the floor, and NOT FOUND -- a floor that names a container the render no
// longer produces is a check that did not run, and reads as a failure here.

export interface StallToleranceFloor {
  readonly app: string;
  /** Container name, matched exactly. */
  readonly container: string;
  /** Minimum `probeStallToleranceSeconds` the rendered liveness probe must have. */
  readonly minStallToleranceSeconds: number;
  readonly why: string;
}

const STALL_WIDENED = "081M3TS67PE087G0R002ZZ1XYT: widened from the chart default via values";

export const STALL_TOLERANCE_FLOORS: readonly StallToleranceFloor[] = [
  { app: "argocd", container: "server", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  { app: "argocd", container: "repo-server", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  { app: "cert-manager", container: "cert-manager-controller", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  { app: "cert-manager", container: "cert-manager-webhook", minStallToleranceSeconds: 60, why: STALL_WIDENED },
  { app: "dapr", container: "dapr-operator", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  { app: "dapr", container: "dapr-placement-server", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  { app: "dapr", container: "dapr-scheduler-server", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  { app: "dapr", container: "dapr-sentry", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  { app: "dapr", container: "dapr-sidecar-injector", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  { app: "headlamp", container: "headlamp", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  { app: "headscale", container: "headscale", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  { app: "node-feature-discovery", container: "gc", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  { app: "node-feature-discovery", container: "master", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  { app: "node-feature-discovery", container: "worker", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  { app: "sealed-secrets", container: "controller", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  { app: "spire", container: "spire-server", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  // The observability + data group. All widened through chart values, none of them a
  // values-coordinate gap: redis (exec `valkey-cli ping`, 1s timeout -- a fork is the first
  // thing a starved node cannot do), tempo (liveness probes /ready), the prometheus
  // operator and node-exporter (1s timeout), kube-state-metrics (25s).
  { app: "redis", container: "redis-valkey", minStallToleranceSeconds: 50, why: STALL_WIDENED },
  { app: "tempo", container: "tempo", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  { app: "kube-prometheus-stack", container: "kube-prometheus-stack", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  { app: "kube-prometheus-stack", container: "node-exporter", minStallToleranceSeconds: 100, why: STALL_WIDENED },
  { app: "kube-prometheus-stack", container: "kube-state-metrics", minStallToleranceSeconds: 60, why: STALL_WIDENED },
  {
    // The chart exposes only `livenessTimeout`; period 10s x 3 failures is hardcoded,
    // so 1s -> 10s is the whole lever: (3-1)*10 + 10 = 30s.
    app: "open-policy-agent",
    container: "manager",
    minStallToleranceSeconds: 30,
    why: `${STALL_WIDENED} (timeout only -- the chart hardcodes period and threshold)`,
  },
];

/**
 * Violations of `floors` over the rendered `containers`. A floor matches EVERY
 * container with its (app, container); zero matches is itself a violation.
 */
export function stallToleranceViolations(
  containers: readonly ContainerProbeSummary[],
  floors: readonly StallToleranceFloor[] = STALL_TOLERANCE_FLOORS,
): readonly string[] {
  const out: string[] = [];
  for (const f of floors) {
    const matched = containers.filter((c) => c.app === f.app && c.container === f.container);
    if (matched.length === 0) {
      out.push(`${f.app}/${f.container}: NOT FOUND in the render -- the floor did not run (${f.why})`);
      continue;
    }
    for (const c of matched) {
      const tolerance = c.stallToleranceSeconds;
      if (tolerance === null) {
        out.push(
          `${f.app}/${f.container} (${c.kind}/${c.resource}): no liveness probe -- the floor of ${String(f.minStallToleranceSeconds)}s names a probe that is gone`,
        );
      } else if (tolerance < f.minStallToleranceSeconds) {
        out.push(
          `${f.app}/${f.container} (${c.kind}/${c.resource}): a running stall of ${String(tolerance)}s kills it; floor is ${String(f.minStallToleranceSeconds)}s`,
        );
      }
    }
  }
  return out;
}

function isAllowlisted(c: ContainerProbeSummary): AllowlistEntry | null {
  for (const entry of KILL_BUDGET_ALLOWLIST) {
    if (entry.app === c.app && (entry.container === "*" || entry.container === c.container)) return entry;
  }
  return null;
}

/** Substring match against the app name, for the audit table's "known slow starter" marker only -- NEVER read by `needsStartupProbe` or the allowlist. Informational triage aid, not a gate input. */
const KNOWN_SLOW_STARTERS = [
  "opensearch",
  "cockroachdb",
  "temporal",
  "gitlab",
  "mimir",
  "weaviate",
  "loki",
  "keycloak",
  "orleans", // JVM-adjacent .NET cluster membership warmup; grouped with the JVM starters by symptom, not by runtime
];

function isKnownSlowStarter(app: string): boolean {
  const lower = app.toLowerCase();
  return KNOWN_SLOW_STARTERS.some((needle) => lower.includes(needle));
}

// ── Rendering (Helm) ──────────────────────────────────────────────────────────

function trimSlashes(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && value[start] === "/") start++;
  while (end > start && value[end - 1] === "/") end--;
  return value.slice(start, end);
}

function isOciRepo(repoURL: string): boolean {
  return !repoURL.includes("://");
}

function helmOnPath(): boolean {
  return Bun.spawnSync(["sh", "-c", "command -v helm"], { stdout: "pipe", stderr: "pipe" }).exitCode === 0;
}

interface RawRenderResult {
  readonly ok: boolean;
  readonly docs: readonly unknown[];
  readonly error?: string;
}

/** Full (unnarrowed) rendered documents for a Helm-sourced Application — this module needs the whole pod spec, not `RenderedDoc`'s summary fields. */
function renderHelmRaw(source: AppSource): RawRenderResult {
  const chart = source.chart ?? "";
  const version = source.version ?? "";
  const repoURL = source.repoURL ?? "";
  const releaseName = source.releaseName ?? chart;
  const namespace = source.namespace ?? "default";
  const tmp = join(
    Bun.env.TMPDIR ?? Bun.env.TEMP ?? REPO_ROOT,
    `.liveness-kill-budget-values-${Math.random().toString(36).slice(2)}.yaml`,
  );
  writeFileSync(tmp, stringifyYaml(source.valuesObject ?? {}), "utf8");
  try {
    const chartArgs = isOciRepo(repoURL) ? [`oci://${trimSlashes(repoURL)}/${chart}`] : [chart, "--repo", repoURL];
    const result = Bun.spawnSync(
      ["helm", "template", releaseName, ...chartArgs, "--version", version, "--namespace", namespace, "--values", tmp],
      { stdout: "pipe", stderr: "pipe" },
    );
    if (result.exitCode !== 0) {
      return { ok: false, docs: [], error: result.stderr.toString().split("\n").slice(0, 3).join(" ").trim() };
    }
    const docs: unknown[] = [];
    for (const doc of parseAllDocuments(result.stdout.toString())) {
      try {
        docs.push(doc.toJS({ maxAliasCount: -1 }));
      } catch {
        // one malformed document does not invalidate the render's other documents
      }
    }
    return { ok: true, docs };
  } finally {
    try {
      unlinkSync(tmp);
    } catch {
      // best-effort scratch cleanup
    }
  }
}

/** Every `*.yaml`/`*.yml` under `dir`, recursively, `Application.yaml` excluded. */
function listManifestYamls(dir: string): string[] {
  let entries: { name: string; isDir: boolean }[];
  try {
    entries = readdirSync(dir, { withFileTypes: true }).map((e) => ({ name: e.name, isDir: e.isDirectory() }));
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const { name, isDir } of entries) {
    const full = join(dir, name);
    if (isDir) out.push(...listManifestYamls(full));
    else if ((name.endsWith(".yaml") || name.endsWith(".yml")) && name !== "Application.yaml") out.push(full);
  }
  return out.sort();
}

/** Directory-sourced Application: read straight off disk, no render. */
function readDirectoryRaw(source: AppSource): RawRenderResult {
  const path = source.path ?? "";
  if (path === "") return { ok: false, docs: [], error: "no spec.source.path" };
  const abs = resolve(REPO_ROOT, path);
  const docs: unknown[] = [];
  for (const file of listManifestYamls(abs)) {
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    for (const doc of parseAllDocuments(text)) {
      try {
        docs.push(doc.toJS({ maxAliasCount: -1 }));
      } catch {
        // one malformed document does not invalidate the rest of the file
      }
    }
  }
  return { ok: true, docs };
}

export interface AuditResult {
  readonly containers: readonly ContainerProbeSummary[];
  readonly renderErrors: readonly { readonly app: string; readonly error: string }[];
}

/** Render/read every shipped Application and summarize every container's probes. Requires `helm` on PATH for Helm-sourced Applications. */
export function auditCatalog(apps: readonly ShippedApplication[], repoRoot = REPO_ROOT): AuditResult {
  const containers: ContainerProbeSummary[] = [];
  const renderErrors: { app: string; error: string }[] = [];
  const helmAvailable = helmOnPath();
  for (const app of apps) {
    const text = readFileSync(resolve(repoRoot, app.path), "utf8");
    const source = readAppSource(text);
    let raw: RawRenderResult;
    if (source.kind === "helm") {
      if (!helmAvailable) {
        renderErrors.push({ app: app.name, error: "helm not on PATH" });
        continue;
      }
      raw = renderHelmRaw(source);
    } else if (source.kind === "directory") {
      raw = readDirectoryRaw(source);
    } else {
      continue; // no source this module knows how to read
    }
    if (!raw.ok) {
      renderErrors.push({ app: app.name, error: raw.error ?? "render failed" });
      continue;
    }
    for (const doc of raw.docs) containers.push(...summarizeDoc(app.name, doc));
  }
  return { containers, renderErrors };
}

// ── Reporting ──────────────────────────────────────────────────────────────────

export function formatTable(result: AuditResult, thresholdSeconds = DEFAULT_KILL_BUDGET_THRESHOLD_SECONDS): string {
  const lines: string[] = [];
  lines.push(
    `| app | kind/resource | container | liveness | readiness | startup | kill budget | timeout | stall tolerance | flag |`,
    `|---|---|---|---|---|---|---|---|---|---|`,
  );
  const sorted = [...result.containers].sort(
    (a, b) => compareOrdinal(a.app, b.app) || compareOrdinal(a.container, b.container),
  );
  for (const c of sorted) {
    const flagged = needsStartupProbe(c, thresholdSeconds);
    const allow = isAllowlisted(c);
    const marker = flagged ? (allow !== null ? `ALLOWLISTED (${allow.reason})` : "FLAG") : "ok";
    const slow = isKnownSlowStarter(c.app) ? " ★" : "";
    lines.push(
      `| ${c.app}${slow} | ${c.kind}/${c.resource} | ${c.container} | ${String(c.hasLiveness)} | ` +
        `${String(c.hasReadiness)} | ${String(c.hasStartup)} | ${c.killBudgetSeconds ?? "n/a"}s | ` +
        `${c.livenessTimeoutSeconds ?? "n/a"}s | ${c.stallToleranceSeconds ?? "n/a"}s | ${marker} |`,
    );
  }
  if (result.renderErrors.length > 0) {
    lines.push("", "Render errors (excluded from the table above):");
    for (const e of result.renderErrors) lines.push(`- ${e.app}: ${e.error}`);
  }
  lines.push("", "★ = known slow starter (informational only; the flag column applies uniformly to every container).");
  return lines.join("\n");
}

export function unacknowledgedFindings(
  result: AuditResult,
  thresholdSeconds = DEFAULT_KILL_BUDGET_THRESHOLD_SECONDS,
): readonly ContainerProbeSummary[] {
  return result.containers.filter((c) => needsStartupProbe(c, thresholdSeconds) && isAllowlisted(c) === null);
}

// ── CLI ──────────────────────────────────────────────────────────────────────

function main(): number {
  const { values: args } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      report: { type: "boolean", default: false }, // print the table, never gate (for the PR-body audit table)
      threshold: { type: "string", default: String(DEFAULT_KILL_BUDGET_THRESHOLD_SECONDS) },
    },
    strict: true,
  });
  const threshold = Number.parseInt(args.threshold, 10);
  if (!Number.isFinite(threshold) || threshold <= 0) {
    console.error(`liveness-kill-budget: --threshold must be a positive integer, got '${args.threshold}'`);
    return 2;
  }
  if (!helmOnPath()) {
    console.error("liveness-kill-budget: helm is not on PATH (MISE_ENV=full provides it) — refusing rather than silently skipping Helm-sourced Applications");
    return 2;
  }

  const apps = readShippedApplications();
  const result = auditCatalog(apps);
  console.log(formatTable(result, threshold));

  const findings = unacknowledgedFindings(result, threshold);
  console.log(
    `\n[liveness-kill-budget] ${String(result.containers.length)} containers examined across ${String(apps.length)} Applications; ` +
      `${String(findings.length)} unacknowledged container(s) have a livenessProbe, no startupProbe, and a kill budget under ${String(threshold)}s.`,
  );
  const stall = stallToleranceViolations(result.containers);
  console.log(
    `[liveness-kill-budget] ${String(STALL_TOLERANCE_FLOORS.length)} stall-tolerance floors checked; ${String(stall.length)} violated.`,
  );
  if (args.report) return 0; // report-only: never gates, for generating the PR-body table
  if (stall.length > 0) {
    for (const v of stall) console.log(`  STALL: ${v}`);
    return 1;
  }
  if (findings.length > 0) {
    for (const f of findings) {
      console.log(`  FLAG: ${f.app} ${f.kind}/${f.resource} container=${f.container} killBudget=${String(f.killBudgetSeconds)}s`);
    }
    return 1;
  }
  return 0;
}

if (import.meta.main) {
  process.exit(main());
}
