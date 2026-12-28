#!/usr/bin/env bun
/**
 * src/Core.TypeScript/cluster/first-boot-replica.ts
 *
 * FIRST-BOOT REPLICA — boot the REAL k3s manifest roster the USB installer's
 * control-plane node applies, in a Docker container configured to match
 * `full-ai-cluster/nixos/modules/k3s-server.nix` (+ `local-storage.nix`) as
 * closely as a container can, and report NAMED verdicts on whether the
 * roster converges.
 *
 * WHY THIS EXISTS. Nothing in CI boots this roster today:
 *   - `argocd-health-test.ts` (the Docker/k3d and Docker/kind lanes) installs
 *     ArgoCD through `dev-cluster/use-cases.ts`, a DIFFERENT bring-up path —
 *     it never runs `services.k3s.manifests` at all.
 *   - `full-ai-cluster/nixos/tests/k3s-first-boot-roster.nix` runs the real
 *     roster inside a NixOS VM test, but nothing in `.github/workflows/`
 *     builds it (it needs a KVM host + ~45-70 min + ~10GB of pulls).
 *   - `full-ai-cluster/nixos/tests/k3s-first-boot-apply-order-eval-test.nix`
 *     checks the roster's apply ORDER at the Nix-value level, with no VM.
 *
 * This harness sits between the two Nix tests: cheaper than the VM test (a
 * container, not a QEMU VM — no KVM host required), and unlike the eval test
 * it actually BOOTS k3s and answers the open question in k3s-server.nix
 * comment block #5 — does the k3s deploy controller retry the unknown-kind
 * apply of `root-application.yaml`? — empirically, with a named verdict.
 *
 * DERIVATION, NOT A SECOND COPY. Every flag, every roster entry, and the k3s
 * version come from PARSING the real Nix/JSON sources at run time:
 *   - `nixos/modules/k3s-server.nix`   -> extraFlags[] + 10 manifest entries
 *   - `nixos/modules/local-storage.nix` -> the 11th (inline `pkgs.writeText`)
 *   - `k8s/kubernetes-version.json`     -> the k3s version (already the ONE
 *     declared version per that file's own header; no second pin is added)
 *   - `cluster-identity.json` + `cluster-cidr.ts` -> --cluster-cidr /
 *     --service-cidr (same derivation the Nix twin `cluster-network.nix` and
 *     the golden vectors hold to)
 * A parser that cannot see a shape fails LOUDLY (never silently skips) —
 * `.claude/rules/never-assume-malice-where-mistake-is-possible.md` aside,
 * a parser that goes quiet on an unrecognised line is the vacuity class:
 * it looks like coverage and provides none.
 *
 * TWO RESOURCE MODES, ANSWERING TWO DIFFERENT QUESTIONS (WP33). They are not
 * a better and a worse version of each other; keep both.
 *
 *   `mode=unconstrained` (the default, and the ONLY behaviour before WP33) —
 *     no `--cpus`, no `--memory`. The container gets the whole runner. This
 *     answers "IS THE ROSTER INTERNALLY CONSISTENT?": do the manifests apply,
 *     do the waves order, do the charts render, does the root Application land.
 *     Every baseline recorded in this file was measured in this mode and none
 *     of them moves — `--constrained` is purely additive.
 *
 *   `mode=constrained` (`--constrained`) — applies the INSTALLED-DISK guest's
 *     own envelope, imported from `ci/qemu-full-install-test.ts`
 *     (`K3S_VERIFY_CPU_COUNT` / `K3S_VERIFY_MEMORY_MB`), never a second copy of
 *     those numbers. This answers "DOES IT CONVERGE WHEN THE CONTROL PLANE HAS
 *     TO COMPETE?" — the question the installed-disk lane costs a ~90-minute
 *     ISO build to ask, and this lane asks in minutes.
 *
 * WHAT THE CONSTRAINED MODE ACTUALLY BINDS, and why that is its PURPOSE rather
 * than its limitation. Both lanes run on `ubuntu-24.04` (4 vCPU / ~15.9 GiB), so
 * `--cpus=4` there is at or above what the host would give anyway and DOES NOT
 * BIND. The CPU tax the installed-disk lane really pays is QEMU's own overhead,
 * which is not expressible as a `--cpus` number, and inventing a tax fraction
 * ("QEMU costs about 40%, so --cpus=2.5") would be a fabricated constant wearing
 * a measurement's clothes. So this mode binds MEMORY, DENIES SWAP, and leaves
 * CPU effectively unbound -- and says so.
 *
 * That is exactly the instrument WP32's standing prediction needs. After the
 * control-plane capacity fix (#17666) the claim on record is that the failure
 * mode should MOVE TO MEMORY rather than vanish: the roster over-commits the
 * guest's memory (1.47x at the dev rung), and that never bit only because CPU
 * starvation stopped 14 of 49 Applications from ever being created. A lane that
 * constrains memory while leaving CPU alone tests that claim IN ISOLATION.
 *
 * THE SWAP DENIAL IS THE SHARPER HALF, and it is derived, not chosen. Docker's
 * default `--memory-swap` is 2x `--memory`, so a plain `--memory=12288m` would
 * have handed the container 12 GiB of the RUNNER'S SWAPFILE that the real node
 * does not have -- `hosts/control-plane/hardware-configuration.nix` declares
 * `swapDevices = [ ]`. Memory pressure would then have surfaced as thrash
 * instead of the OOM kill the guest actually takes, and the lane would have
 * looked like it survived a condition it had quietly been excused from: a
 * fidelity defect that is invisible by construction and would have been
 * permanent. It is derived from that host config rather than set to a literal
 * so that it stays true if someone gives the node swap later.
 *
 * FIRST MEASURED RESULT (dispatch 36119931377, both jobs in parallel on 5855983,
 * a commit carrying both #17654 and #17666). THE LANE CAN FAIL, AND IT DOES:
 *
 *              unconstrained                    constrained
 *   stage 6    35 Healthy / 5 DIV / 2 FAIL      22 Healthy / 3 DIV / 17 FAIL
 *   soak       0 unexpected restart regressions 11 unexpected
 *   stage 8    PASS  RECOVERED                  FAIL  NOT_RECOVERED (spire-server)
 *   wall       65m51s                           59m44s
 *
 * Memory was the ONLY limit that bound (`cpu-limit-binds=no memory-limit-binds=yes`
 * on both lines, host 4 vCPU / 15989m), and constraining it cost 13 Healthy
 * Applications and produced 15 more FAILs. Note the constrained run was FASTER
 * while converging far worse -- stage 6 gives up and moves on, so wall clock is
 * not a convergence proxy.
 *
 * THE MECHANISM IT REPRODUCES IS A LIVENESS CRASH-LOOP CASCADE:
 *
 *   memory pressure -> containers slow -> LIVENESS PROBES TIME OUT ->
 *   the kubelet SIGKILLs them -> restart -> more pressure
 *
 * and the kill's origin is MEASURED, not inferred: the cluster emitted 61 kubelet
 * `Normal Killing ... Container <name> failed liveness probe, will be restarted`
 * events, over 28 DISTINCT containers -- including `coredns` and `metrics-server`,
 * which are not workloads but the node's own floor. That is why exit 137 arrives
 * with `Reason: Error` and there are ZERO `OOMKilled`, ZERO `Evicted` and no
 * `MemoryPressure` node condition: the LIVENESS PROBES KILL THESE CONTAINERS
 * BEFORE THE OOM KILLER EVER REACHES THEM. `OOMKilled` is what a pod's own memory
 * cgroup produces; a kubelet probe kill produces `Error`.
 *
 * READ THE LIST IN THIS ORDER, BECAUSE TWO OF THE 28 ARE NOT WORKLOADS.
 * `coredns` and `metrics-server` are the NODE'S OWN FLOOR. DNS being liveness-
 * killed under this envelope means an unknown share of the other 26 are DOWNSTREAM
 * VICTIMS rather than independent findings: a pod that cannot resolve a Service
 * name fails its own probe for a reason that has nothing to do with its own
 * resource budget. So the 26 are a list of SYMPTOMS of at least two causes, and
 * the floor is the one to fix first -- widening a budget on `db` or `tempo` while
 * DNS is being killed underneath them is treating a symptom of a cause still
 * running. The list may shorten on its own once the floor holds.
 *
 * The probe failures are `context deadline exceeded` rather than `connection
 * refused` almost throughout -- the endpoint is there and cannot answer in time,
 * which is starvation, not a crash. Beyond the two floor components, named
 * components include argocd-repo-server, argocd-server, cert-manager-webhook,
 * cilium-operator, hubble-relay/ui, dapr-{operator,sentry,placement-server,
 * scheduler-server}, keda's manager, argo-workflows,
 * spire-{server,agent,controller-manager}, kube-state-metrics, prometheus,
 * grafana, tempo, loki's canary, sealed-secrets' controller, headlamp,
 * postgresql, and cockroachdb's `db` (which also logged `slow range RPC: have
 * been waiting 118.13s`).
 *
 * SO WP32'S PREDICTION IS CONSISTENT WITH THIS AND IS NOT CONFIRMED IN THE FORM
 * IT WAS STATED. The failure did move, and it moved when memory was the only
 * thing constrained -- but it arrives as a liveness cascade rather than as the OOM
 * kill or eviction that "the failure mode moves to memory" predicted. Memory
 * pressure is the plausible upstream cause and this harness has not measured that
 * it is the ONLY one; what it has measured is the kill mechanism.
 *
 * THIS REPO ALREADY OWNS THE LEVER: `liveness-kill-budget.ts` computes
 * `initialDelaySeconds + (failureThreshold - 1) * periodSeconds`, and keda's
 * Application carries the worked precedent (threshold widened 3 -> 20 after
 * keda-operator was measured restarting in 4 of 5 CI runs, because that chart
 * ships no `startupProbe`). The 28 containers above are a LIST, not an anecdote,
 * and unlike the run that motivated keda's fix this one is controlled. Deliberately
 * NOT acted on in the change that produced it: a budget widened in the same commit
 * would make the measurement unreviewable.
 *
 * COMPARING TWO RUNS: use two runs OF THE SAME COMMIT. On schedule and dispatch
 * both jobs run in parallel on one commit for exactly this reason. A constrained
 * run compared against a remembered unconstrained number from an earlier commit
 * confounds the envelope with whatever landed in between, and the difference
 * reads as "constraint" when part of it is "the fixes".
 *
 * WHAT THIS LANE IS FOR, in one sentence, because a future reader needs the
 * purpose and not only the behaviour: IT IS THE FASTEST INSTRUMENT IN THIS REPO
 * FOR THE QUESTION THE MAINTAINER ACTUALLY ASKED -- does the roster come up on a
 * modest box without applications crash-looping or failing to start. Sixty
 * minutes, no ISO build, controlled against an unconstrained twin on the SAME
 * COMMIT, and it reproduces the crash-loop cascade that previously needed a
 * ~90-minute installed-disk run to see at all.
 *
 * AND THE MODE IS REPORTED ON EVERY RUN, in stdout, in the JSON report and in
 * the step-summary markdown — with the HOST capacity beside it, so a reader can
 * tell whether each declared limit actually BINDS. A `--cpus=4` on a 4-vCPU
 * runner constrains nothing; reporting it as a constraint would be a check that
 * cannot fail wearing a measurement's clothes. See `describeResourceMode`.
 *
 * Usage:
 *   bun src/Core.TypeScript/cluster/first-boot-replica.ts --dry-run
 *   bun src/Core.TypeScript/cluster/first-boot-replica.ts --run
 *   bun src/Core.TypeScript/cluster/first-boot-replica.ts --run --constrained
 *   bun src/Core.TypeScript/cluster/first-boot-replica.ts --run --keep --json-out report.json
 *
 * Exit codes: 0 = every required stage verdict passed; 1 = a required stage
 * failed; 2 = usage/environment error (docker missing, parse failure).
 */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { parseAllDocuments } from "yaml";
import { deriveClusterNetwork } from "./cluster-cidr.ts";
import { stringCompare } from "../collation/collation.ts";
// Stage 8 (WP19, power-cycle) needs the exact (namespace, name) roster of
// seeded INTERNAL Secrets to hash before/after the power cut — imported from
// the SAME constants `internal-secret-seeding.test.ts` already cross-checks
// the metal manifest against, never a second hand-maintained list (the drift
// this harness's own docstring refuses throughout). `DEV_HINDSIGHT_LLM_SECRET`
// is excluded in `seededInternalSecretTargets` below: it is EXTERNAL
// (operator-supplied), not one of the six internal-secret-seeding.yaml mints.
import {
  DEV_BOOTSTRAP_SECRETS,
  DEV_HINDSIGHT_LLM_SECRET,
  DEV_SHARED_SECRETS,
} from "./dev-cluster/lib.ts";
// The stage-6 "serve the dev rung" override reuses the SAME override point
// `argocd-health-test.ts`'s kind/k3d included lanes already built and proved —
// imported, never re-derived. `buildLaneTreeForProfile` is the whole rung +
// rung-overrides + in-cluster-git-server pipeline; `rootDevCatalogExcludeGlobFor`
// is the SAME exclude glob (minus cilium, which this replica already runs for
// real via its own k3s bootstrap roster — see `applyServeTreeOverride` below)
// the included dev/CI ArgoCD lane applies, so a directory excluded there and a
// directory excluded here can never silently drift apart into two answers for
// "what does the dev/CI catalog actually apply".
import { buildLaneTreeForProfile } from "./argocd-health-test.ts";
import { adoptionPairs, discoverBootstrapCrs, overridesOnAdoptedApplications } from "./adoption-immutable-fields.ts";
import { discoverApplications } from "./rendered-storage-claims.ts";
import { loadRungOverrides } from "./rung-overrides.ts";
import { loadResourceCatalogue } from "./storage-profiles.ts";
import { rootDevCatalogExcludeGlobFor } from "./ports.ts";
// Stage 6 verdict classification (WP23): manual-sync apps are DIVERGENCE, never
// FAIL, and the roster is read from the SAME convention `manual-sync-policy.ts`
// already governs — never a second hand list next to it (its own header names
// that drift as the exact failure this module exists to prevent).
import {
  manualSyncAssertion,
  manualSyncDeclarations,
  operatorActionAssertion,
  operatorActionDeclarations,
} from "./manual-sync-policy.ts";
// WP33 constrained mode: the installed-disk guest's OWN resource envelope,
// imported from the harness that declares it. Never re-typed here — see
// `resolveConstrainedLimits`, which refuses to run rather than guess if these
// ever stop being usable numbers.
import { K3S_VERIFY_CPU_COUNT, K3S_VERIFY_MEMORY_MB } from "../ci/qemu-full-install-test.ts";

// ───────────────────────────── Small helpers ────────────────────────────

function firstLine(text: string): string {
  return text.split("\n", 1)[0] ?? text;
}

function reason(e: unknown): string {
  return firstLine(e instanceof Error ? e.message : String(e));
}

function compareOrdinal(a: string, b: string): number {
  return stringCompare(a, b);
}

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

// ─────────────────────────── Nix parsing (pure) ─────────────────────────

/**
 * Locate a `<anchor> {` ... `}` block by brace matching, starting the search
 * at `anchor`'s first occurrence. Shared shape with
 * `full-ai-cluster/k8s/tests/validate-bootstrap.ts`'s `extractManifestsAttrset` —
 * kept as a separate copy here (not imported) because that file lives under
 * `full-ai-cluster/k8s/tests/` for a different roster shape (the legacy
 * `infra/` tree) and importing across that boundary would couple two
 * deliberately-independent checks to one parser's bugs.
 */
export function extractBracedBlock(source: string, anchor: string, openChar = "{", closeChar = "}"): string {
  const anchorIdx = source.indexOf(anchor);
  if (anchorIdx === -1) {
    throw new Error(`no \`${anchor}\` block found`);
  }
  const openIdx = source.indexOf(openChar, anchorIdx);
  if (openIdx === -1) {
    throw new Error(`\`${anchor}\` has no opening \`${openChar}\``);
  }
  let depth = 0;
  for (let i = openIdx; i < source.length; i++) {
    const ch = source[i];
    if (ch === openChar) depth++;
    else if (ch === closeChar) {
      depth--;
      if (depth === 0) return source.slice(anchorIdx, i + 1);
    }
  }
  throw new Error(`unterminated \`${anchor}\` block`);
}

/**
 * Strip nix's `''...''` indentation the way nix itself does: the minimal
 * leading whitespace across all non-blank lines is removed from every line,
 * and a wholly-blank first/last line (immediately after the opening `''` /
 * before the closing `''`) is dropped. Anchor: the Nix manual, "Indented
 * strings" — https://nix.dev/manual/nix/2.24/language/string-literals —
 * this is the same stripping rule, reimplemented because Nix cannot be
 * shelled out to in CI without installing it (this harness must run from a
 * plain `git clone`, `.claude/rules/clone-at-tag-stays-sufficient.md`).
 */
export function dedentNixIndentedString(raw: string): string {
  const lines = raw.split("\n");
  let start = 0;
  let end = lines.length;
  if (lines[0] !== undefined && lines[0].trim() === "") start = 1;
  if (end > start && lines[end - 1] !== undefined && (lines[end - 1] as string).trim() === "") end -= 1;
  const body = lines.slice(start, end);
  const indents = body.filter((l) => l.trim() !== "").map((l) => (/^[ \t]*/.exec(l) as RegExpExecArray)[0].length);
  const minIndent = indents.length > 0 ? Math.min(...indents) : 0;
  return body.map((l) => l.slice(minIndent)).join("\n");
}

/**
 * The `extraFlags = [ ... ];` list from `k3s-server.nix`, resolved to plain
 * strings. Handles the two `${config.zeta.cluster.podCidr}` /
 * `${config.zeta.cluster.serviceCidr}` interpolations via `substitutions`
 * (an exact-string map); any OTHER `${...}` interpolation is a parse
 * failure, never a silently-dropped flag — an extraFlags entry this parser
 * cannot resolve is a flag the replica would boot WITHOUT, which is exactly
 * the drift `.claude/rules/dv2-data-split-discipline-activated.md` #6
 * (idempotency: derive once, reuse) exists to prevent.
 */
export function parseExtraFlags(nixSource: string, substitutions: ReadonlyMap<string, string>): string[] {
  const block = extractBracedBlock(nixSource, "extraFlags = ", "[", "]");
  const inner = block.slice(block.indexOf("[") + 1, block.lastIndexOf("]"));
  const flags: string[] = [];
  for (const rawLine of inner.split("\n")) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith("#")) continue;
    const firstQuote = line.indexOf('"');
    if (firstQuote === -1) continue; // a bare comment continuation or blank
    const lastQuote = line.lastIndexOf('"');
    if (lastQuote === firstQuote) {
      throw new Error(`extraFlags: unterminated string literal on line: ${line}`);
    }
    let value = line.slice(firstQuote + 1, lastQuote);
    const interpolation = /\$\{[^}]*\}/g;
    value = value.replace(interpolation, (match) => {
      const resolved = substitutions.get(match);
      if (resolved === undefined) {
        throw new Error(
          `extraFlags: unresolved Nix interpolation ${match} in \`${value}\` — this parser only resolves ` +
            `${[...substitutions.keys()].join(", ")}; add a substitution or the replica would boot without this flag`,
        );
      }
      return resolved;
    });
    flags.push(value);
  }
  return flags;
}

export interface ManifestSourceEntry {
  readonly attr: string;
  readonly literal: string;
  readonly path: string;
  /**
   * An explicit `<attr>.target = "<filename>";` override, when the entry sets
   * one. Only the k3s `.skip` markers do (k3s-server.nix's floor block); every
   * other entry's filename is nixpkgs' `mkManifestTarget(attr)`.
   */
  readonly target?: string;
}

/**
 * `<attr>.source = <path literal>;` bindings inside a `manifests = { ... }`
 * attrset — same shape `validate-bootstrap.ts` reads — plus any
 * `<attr>.target = "<filename>";` override on the same attribute. A `target`
 * whose attribute has no path `source` is REFUSED rather than dropped: it would
 * be a file the real node links and this replica silently does not write.
 */
export function parseManifestSourceRoster(nixSource: string, moduleDir: string): ManifestSourceEntry[] {
  const block = extractBracedBlock(nixSource, "manifests = {", "{", "}");
  const sources: { attr: string; literal: string; path: string }[] = [];
  const targets = new Map<string, string>();
  for (const rawLine of block.split("\n")) {
    const line = rawLine.trim();
    if (line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const lhs = line.slice(0, eq).trim();
    const semi = line.indexOf(";", eq);
    if (semi === -1) continue;
    const rhs = line.slice(eq + 1, semi).trim();
    const TARGET_ATTR = ".target";
    if (lhs.endsWith(TARGET_ATTR)) {
      const attr = lhs.slice(0, lhs.length - TARGET_ATTR.length);
      const quoted = /^"([^"$\\]+)"$/.exec(rhs);
      if (attr.length === 0 || quoted === null) {
        throw new Error(`manifests: \`${line}\` — a target this parser cannot read as a plain string literal`);
      }
      targets.set(attr, quoted[1] ?? "");
      continue;
    }
    const SOURCE_ATTR = ".source";
    if (!lhs.endsWith(SOURCE_ATTR)) continue;
    const attr = lhs.slice(0, lhs.length - SOURCE_ATTR.length);
    if (attr.length === 0) continue;
    const literal = rhs;
    const isPathLiteral = literal.startsWith("./") || literal.startsWith("../") || literal.startsWith("/");
    if (!isPathLiteral) continue; // the inline pkgs.writeText entry is handled separately
    const path = isAbsolute(literal) ? resolve(literal) : resolve(join(moduleDir, literal));
    sources.push({ attr, literal, path });
  }
  const sourced = new Set(sources.map((s) => s.attr));
  for (const attr of targets.keys()) {
    if (!sourced.has(attr)) {
      throw new Error(`manifests: \`${attr}.target\` is set but \`${attr}\` has no path \`source\` this parser can read`);
    }
  }
  return sources.map((s) => {
    const target = targets.get(s.attr);
    return target === undefined ? s : { ...s, target };
  });
}

/**
 * Whether the k3s deploy controller would APPLY a file of this name. It
 * submits only `.yaml`/`.yml`/`.json` (k3s pkg/deploy/controller.go
 * `shouldSkipFile`); anything else in the manifests directory — a `.skip`
 * marker — is read for its NAME and never applied.
 */
export function isAppliedManifestFilename(filename: string): boolean {
  return filename.endsWith(".yaml") || filename.endsWith(".yml") || filename.endsWith(".json");
}

/**
 * The ONE inline `<attr>.source = pkgs.writeText "<filename>" '' ... '';`
 * entry `local-storage.nix` declares (`local-path-provisioner`). Narrow on
 * purpose: a second inline entry appearing anywhere would silently escape
 * this parser, so `buildRoster` below cross-checks the roster's total count
 * against what both files declare (see its own docstring).
 */
export function parseInlineWriteTextManifest(nixSource: string, attr: string): { filename: string; content: string } {
  const marker = `${attr}.source = pkgs.writeText "`;
  const markerIdx = nixSource.indexOf(marker);
  if (markerIdx === -1) {
    throw new Error(`no inline \`${attr}.source = pkgs.writeText "..."\` binding found`);
  }
  const filenameStart = markerIdx + marker.length;
  const filenameEnd = nixSource.indexOf('"', filenameStart);
  if (filenameEnd === -1) throw new Error(`unterminated filename literal after \`${marker}\``);
  const filename = nixSource.slice(filenameStart, filenameEnd);
  const openStrIdx = nixSource.indexOf("''", filenameEnd);
  if (openStrIdx === -1) throw new Error(`no opening \`''\` found for ${attr}'s inline manifest`);
  const contentStart = openStrIdx + 2;
  // The closing `''` for THIS binding is the first `''` at or before the next
  // top-level `;` that terminates the attribute — walked as the first `\n<ws>'';`
  // after contentStart, which is how every writeText call in this tree is laid out.
  const closeMatch = /\n[ \t]*''/.exec(nixSource.slice(contentStart));
  if (closeMatch === null) throw new Error(`no closing \`''\` found for ${attr}'s inline manifest`);
  const contentEnd = contentStart + closeMatch.index;
  const raw = nixSource.slice(contentStart, contentEnd);
  return { filename, content: dedentNixIndentedString(raw) };
}

/**
 * Swap the METAL `zeta-block-replicated` StorageClass document inside the
 * rostered local-path-provisioner manifest for the DEV binding of the same
 * capability.
 *
 * Why a swap and not an extra file: the old alias was a class NAMED `longhorn`,
 * which the metal roster never declared, so it could ride along as
 * `zz-longhorn-alias.yaml`. Since 2026-09-23 metal declares the capability
 * itself (bound to driver.longhorn.io, in local-storage.nix), and a second
 * object of the same name cannot apply -- a StorageClass's provisioner is
 * immutable. So the replica rebinds that one document and touches nothing else.
 *
 * THROWS if the roster declares no such document: a rebind that found nothing
 * to rebind would leave the Longhorn binding in place and every replicated PVC
 * pending, while the flag read as applied.
 */
export function rebindReplicatedCapability(rosterContent: string, devBindingYaml: string): string {
  const docs = rosterContent.split(/^---[ \t]*$/m);
  const isReplicatedClass = (doc: string): boolean =>
    /^kind:\s*StorageClass\s*$/m.test(doc) && /^\s+name:\s*zeta-block-replicated\s*$/m.test(doc);
  const index = docs.findIndex(isReplicatedClass);
  if (index === -1) {
    throw new Error(
      "rebindReplicatedCapability: the rostered manifest declares no `zeta-block-replicated` StorageClass to rebind " +
        "-- local-storage.nix changed shape, and the replica would otherwise keep the Longhorn binding silently",
    );
  }
  const body = devBindingYaml
    .split("\n")
    .filter((line) => !line.startsWith("#"))
    .join("\n")
    .trim();
  docs[index] = `\n${body}\n`;
  return docs.join("---");
}

export interface RosterEntry {
  /** The `services.k3s.manifests` attribute name, e.g. `argocd-install`. */
  readonly attr: string;
  /** The filename k3s writes under `/var/lib/rancher/k3s/server/manifests/` — mirrors nixpkgs `mkManifestTarget`. */
  readonly filename: string;
  /** The manifest's YAML text, as k3s would see it on disk. */
  readonly content: string;
  /** Where this harness read the content from, for diagnostics. */
  readonly sourceDescription: string;
}

/** nixpkgs `mkManifestTarget`: append `.yaml` unless the name already ends `.yaml`/`.yml`/`.json`. */
export function manifestTargetFilename(attr: string): string {
  if (attr.endsWith(".yaml") || attr.endsWith(".yml") || attr.endsWith(".json")) return attr;
  return `${attr}.yaml`;
}

export interface RosterBuildInputs {
  readonly k3sServerNixPath: string;
  readonly localStorageNixPath: string;
}

/**
 * Merge `k3s-server.nix`'s path-sourced roster with `local-storage.nix`'s
 * inline `local-path-provisioner` entry — the same two-module union
 * `k3s-first-boot-apply-order-eval-test.nix` P1 checks ("the merged roster
 * is the union of both modules"). Read this harness's file list is a
 * REPLICA of that check, not a substitute for it: that eval test still
 * catches an attr-name collision at Nix level on every PR; this function
 * catches the same collision here so a container boot does not have to.
 */
export function buildRoster(inputs: RosterBuildInputs): RosterEntry[] {
  const k3sServerSource = readFileSync(inputs.k3sServerNixPath, "utf-8");
  const localStorageSource = readFileSync(inputs.localStorageNixPath, "utf-8");
  const moduleDir = dirname(inputs.k3sServerNixPath);

  const pathEntries = parseManifestSourceRoster(k3sServerSource, moduleDir);
  const inline = parseInlineWriteTextManifest(localStorageSource, "local-path-provisioner");

  const seenAttrs = new Set<string>();
  const roster: RosterEntry[] = [];
  for (const entry of pathEntries) {
    if (seenAttrs.has(entry.attr)) {
      throw new Error(`duplicate manifest attribute \`${entry.attr}\` — a silent overwrite in the real roster`);
    }
    seenAttrs.add(entry.attr);
    // One syscall, one answer: read and interpret the failure, rather than
    // existsSync-then-readFileSync (a check-then-use race — the path can be
    // created/deleted/replaced between the two calls, CWE-367).
    let content: string;
    try {
      content = readFileSync(entry.path, "utf-8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") {
        throw new Error(`${entry.attr}: source ${entry.literal} resolves to ${entry.path}, which does not exist`);
      }
      throw e;
    }
    roster.push({
      attr: entry.attr,
      filename: entry.target ?? manifestTargetFilename(entry.attr),
      content,
      sourceDescription: entry.target === undefined ? entry.literal : `${entry.literal} (target ${entry.target})`,
    });
  }
  if (seenAttrs.has("local-path-provisioner")) {
    throw new Error("local-path-provisioner declared in BOTH k3s-server.nix and local-storage.nix — collision");
  }
  roster.push({
    attr: "local-path-provisioner",
    filename: manifestTargetFilename("local-path-provisioner"),
    content: inline.content,
    sourceDescription: `local-storage.nix inline pkgs.writeText "${inline.filename}"`,
  });

  // Cross-check against local-storage.nix's OWN services.k3s.manifests attrset
  // shape (mirrors the eval test's "no two modules declare the same name").
  // local-storage.nix declares exactly one attr; if it ever grows a second
  // one, the block-scan below notices even though parseInlineWriteTextManifest
  // only ever looks for the named one.
  const localStorageBlock = extractBracedBlock(localStorageSource, "manifests = {", "{", "}");
  const localStorageAttrCount = (localStorageBlock.match(/^\s*([\w-]+)\.source\s*=/gm) ?? []).length;
  if (localStorageAttrCount !== 1) {
    throw new Error(
      `local-storage.nix declares ${String(localStorageAttrCount)} manifests attribute(s), expected exactly 1 ` +
        `(local-path-provisioner) — this parser needs updating, it is not silently correct for a second entry`,
    );
  }

  return roster.sort((a, b) => compareOrdinal(a.filename, b.filename));
}

// ──────────────────────── HelmChart extraction ──────────────────────────

export interface HelmChartRef {
  readonly rosterAttr: string;
  readonly name: string;
  /** The HelmChart CR's OWN namespace — where its helm-install Job runs. Always kube-system in this roster. */
  readonly namespace: string;
  /**
   * Where the CHART ITSELF is installed (`spec.targetNamespace`) — where the
   * `sh.helm.release.v1.<name>.*` Secret helm/helm-controller creates lives.
   * MEASURED (2026-09-22): five of seven charts here target a DIFFERENT
   * namespace than the CR itself (argocd, cert-manager, external-secrets,
   * spire, trust-manager) — a dual-owner check that queried `namespace` for
   * the release secret found nothing for any of them. Defaults to the CR's
   * own namespace when unset, matching k3s's helm-controller default.
   */
  readonly targetNamespace: string;
  readonly chart: string;
  readonly version: string;
  /** `bootstrap: true` — tolerates the not-ready:NoSchedule taint (only Cilium). */
  readonly bootstrap: boolean;
}

/** `apiVersion` group boundary, anchored: `"helm.cattle.io/v1"` matches, `"helm.cattle.io.evil.example/v1"` does not. */
function isHelmCattleIoApiVersion(apiVersion: string): boolean {
  return apiVersion === "helm.cattle.io" || apiVersion.startsWith("helm.cattle.io/");
}

function isHelmChartDoc(doc: unknown): doc is { apiVersion: string; kind: string; metadata: Record<string, unknown>; spec: Record<string, unknown> } {
  if (typeof doc !== "object" || doc === null) return false;
  const d = doc as Record<string, unknown>;
  // CodeQL js/incomplete-url-substring-sanitization: a bare `startsWith("helm.cattle.io")`
  // also accepts "helm.cattle.io.evil.example/v1" — anchor on the "/" group
  // separator (or an exact match) so only the real API group passes.
  return typeof d["apiVersion"] === "string" && isHelmCattleIoApiVersion(d["apiVersion"]) && d["kind"] === "HelmChart";
}

/** Every `helm.cattle.io/v1 HelmChart` document across the roster's YAML content. */
export function extractHelmCharts(roster: readonly RosterEntry[]): HelmChartRef[] {
  const charts: HelmChartRef[] = [];
  for (const entry of roster) {
    const docs = parseAllDocuments(entry.content, { uniqueKeys: true, strict: true });
    for (const doc of docs) {
      if (doc.errors.length > 0) continue; // non-YAML docs (e.g. the license header) — not this parser's job
      const value = doc.toJS() as unknown;
      if (!isHelmChartDoc(value)) continue;
      const metadata = value.metadata as { name?: unknown; namespace?: unknown };
      const spec = value.spec as { chart?: unknown; version?: unknown; bootstrap?: unknown; targetNamespace?: unknown };
      if (typeof metadata.name !== "string" || typeof spec.chart !== "string" || typeof spec.version !== "string") {
        throw new Error(`${entry.attr}: HelmChart is missing name/chart/version — cannot track its install Job`);
      }
      const namespace = typeof metadata.namespace === "string" ? metadata.namespace : "default";
      charts.push({
        rosterAttr: entry.attr,
        name: metadata.name,
        namespace,
        targetNamespace: typeof spec.targetNamespace === "string" ? spec.targetNamespace : namespace,
        chart: spec.chart,
        version: spec.version,
        bootstrap: spec.bootstrap === true,
      });
    }
  }
  return charts.sort((a, b) => compareOrdinal(a.name, b.name));
}

// ────────────────────── k3s version + CIDR derivation ───────────────────

export interface KubernetesVersionPin {
  readonly kubernetesVersion: string;
  readonly k3sVersion: string;
}

/** Reads the ONE declared k3s version — no second literal, per that file's own header. */
export function readKubernetesVersionPin(path: string): KubernetesVersionPin {
  const parsed = JSON.parse(readFileSync(path, "utf-8")) as Record<string, unknown>;
  const kubernetesVersion = parsed["kubernetesVersion"];
  const k3sVersion = parsed["k3sVersion"];
  if (typeof kubernetesVersion !== "string" || typeof k3sVersion !== "string") {
    throw new Error(`${path}: missing kubernetesVersion/k3sVersion string fields`);
  }
  return { kubernetesVersion, k3sVersion };
}

/** `1.35.6+k3s1` (nixpkgs form) -> `v1.35.6-k3s1` (rancher/k3s Docker Hub tag form). */
export function k3sVersionToDockerTag(k3sVersion: string): string {
  if (!/^\d+\.\d+\.\d+\+k3s\d+$/.test(k3sVersion)) {
    throw new Error(`k3sVersion \`${k3sVersion}\` is not of the form <semver>+k3s<n> this converter understands`);
  }
  return `v${k3sVersion.replace("+", "-")}`;
}

export interface ClusterIdentity {
  readonly clusterName: string;
}

export function readClusterIdentity(path: string): ClusterIdentity {
  const parsed = JSON.parse(readFileSync(path, "utf-8")) as Record<string, unknown>;
  const clusterName = parsed["clusterName"];
  if (typeof clusterName !== "string") throw new Error(`${path}: missing clusterName string field`);
  return { clusterName };
}

// ──────────────────── root-application.yaml patching ────────────────────

/**
 * The ONE permitted modification (WP1 spec): point `root-application.yaml`'s
 * `spec.source.repoURL` / `targetRevision` at the ref under test. Applied by
 * targeted line replacement rather than a full YAML re-serialize, so the
 * file's comments (the "Adding a workload" walkthrough, the either/or-gating
 * note) survive byte-for-byte except the two changed values — a reviewer
 * diffing the rendered manifest against the checked-in one sees exactly the
 * one divergence this harness is allowed to make.
 */
export function patchRootApplicationRevision(content: string, repoUrl: string, targetRevision: string): string {
  let patched = content;
  let repoUrlPatched = false;
  let revisionPatched = false;
  patched = patched.replace(/(^\s*repoURL:\s*).*/m, (_match, prefix: string) => {
    repoUrlPatched = true;
    return `${prefix}${repoUrl}`;
  });
  patched = patched.replace(/(^\s*targetRevision:\s*).*/m, (_match, prefix: string) => {
    revisionPatched = true;
    return `${prefix}${targetRevision}`;
  });
  if (!repoUrlPatched || !revisionPatched) {
    throw new Error(
      `root-application.yaml: could not find ${repoUrlPatched ? "" : "repoURL "}${revisionPatched ? "" : "targetRevision "}` +
        `to patch — the file's shape has changed under this parser`,
    );
  }
  return patched;
}

// ───────────────────────────── The plan ─────────────────────────────────

export interface Divergence {
  readonly id: string;
  readonly reason: string;
}

export interface ReplicaPlan {
  readonly clusterName: string;
  readonly podCidr: string;
  readonly serviceCidr: string;
  readonly k3sVersion: string;
  readonly image: string;
  readonly extraFlags: readonly string[];
  readonly roster: readonly RosterEntry[];
  readonly applyOrder: readonly string[];
  readonly helmCharts: readonly HelmChartRef[];
  readonly rootRepoUrl: string;
  readonly rootTargetRevision: string;
  readonly divergences: readonly Divergence[];
}

export interface BuildPlanOptions {
  readonly repoRoot: string;
  readonly targetRevision: string;
  readonly repoUrlOverride?: string;
  readonly imageOverride?: string;
}

const K3S_SERVER_NIX = "full-ai-cluster/nixos/modules/k3s-server.nix";
const LOCAL_STORAGE_NIX = "full-ai-cluster/nixos/modules/local-storage.nix";
const KUBERNETES_VERSION_JSON = "full-ai-cluster/k8s/kubernetes-version.json";
const CLUSTER_IDENTITY_JSON = "full-ai-cluster/cluster-identity.json";
const ROOT_APPLICATION_ATTR = "root-application";

export function buildPlan(options: BuildPlanOptions): ReplicaPlan {
  const { repoRoot } = options;
  const k3sServerNixPath = join(repoRoot, K3S_SERVER_NIX);
  const localStorageNixPath = join(repoRoot, LOCAL_STORAGE_NIX);

  const { clusterName } = readClusterIdentity(join(repoRoot, CLUSTER_IDENTITY_JSON));
  const networkResult = deriveClusterNetwork(clusterName);
  if (!networkResult.ok) {
    throw new Error(`deriveClusterNetwork(${clusterName}) failed: ${networkResult.error}`);
  }
  const network = networkResult.value;

  const { k3sVersion } = readKubernetesVersionPin(join(repoRoot, KUBERNETES_VERSION_JSON));
  const image = options.imageOverride ?? `rancher/k3s:${k3sVersionToDockerTag(k3sVersion)}`;

  const substitutions = new Map<string, string>([
    ["${config.zeta.cluster.podCidr}", network.podCidr],
    ["${config.zeta.cluster.serviceCidr}", network.serviceCidr],
  ]);
  const extraFlags = parseExtraFlags(readFileSync(k3sServerNixPath, "utf-8"), substitutions);

  let roster = buildRoster({ k3sServerNixPath, localStorageNixPath });
  const helmCharts = extractHelmCharts(roster);

  const rootEntry = roster.find((e) => e.attr === ROOT_APPLICATION_ATTR);
  if (rootEntry === undefined) {
    throw new Error(`roster has no \`${ROOT_APPLICATION_ATTR}\` entry — this harness cannot answer its own question`);
  }
  const originalRootDoc = parseAllDocuments(rootEntry.content)[0]?.toJS() as
    | { spec?: { source?: { repoURL?: unknown; targetRevision?: unknown } } }
    | undefined;
  const originalRepoUrl = originalRootDoc?.spec?.source?.repoURL;
  if (typeof originalRepoUrl !== "string") {
    throw new Error("root-application.yaml: spec.source.repoURL is not a string");
  }
  const rootRepoUrl = options.repoUrlOverride ?? originalRepoUrl;
  const patchedContent = patchRootApplicationRevision(rootEntry.content, rootRepoUrl, options.targetRevision);
  roster = roster.map((e) => (e.attr === ROOT_APPLICATION_ATTR ? { ...e, content: patchedContent } : e));

  const applyOrder = roster.filter((e) => isAppliedManifestFilename(e.filename)).map((e) => e.filename);

  const divergences: Divergence[] = [
    {
      id: "container-not-nixos-vm",
      reason:
        "Running the rancher/k3s Docker image, not a NixOS VM: no systemd, no real disk device, no NixOS-managed " +
        "/etc/hosts (this harness passes --add-host control-plane:127.0.0.1 to reproduce the one entry that matters), " +
        "and none of k3s-server.nix's preflight units (k3sDatastorePreflight, k3sJoinIntentPreflight) run.",
    },
    {
      id: "root-application-target-revision",
      reason:
        `root-application.yaml's spec.source.targetRevision is patched from the committed value to ` +
        `\`${options.targetRevision}\` (repoURL: ${rootRepoUrl}) so ArgoCD reconciles the ref under test, per the ` +
        `WP1 spec's one permitted modification. Everything else in the roster is byte-identical to what k3s-server.nix declares.`,
    },
    {
      id: "no-longhorn-disks",
      reason:
        "No real/extra block devices are attached to the container, so Longhorn (an ArgoCD-owned child Application, " +
        "not in this bootstrap roster) cannot provide replicated storage here. local-storage.nix binds the " +
        "`zeta-block-replicated` capability to driver.longhorn.io, so Applications requesting it stay Pending unless " +
        "--with-longhorn-alias rebinds that ONE class to the dev binding " +
        "(full-ai-cluster/dev-cluster/manifests/zeta-block-replicated.yaml, rancher.io/local-path) inside the " +
        "rostered local-path-provisioner manifest -- a rebind, not a second object, because a StorageClass's " +
        "provisioner is immutable and two objects of one name cannot both apply.",
    },
    {
      id: "no-gpu",
      reason: "No nvidia.com/gpu device plugin or GPU hardware; worker-gpu-only manifests and GPU-requesting child Applications cannot schedule.",
    },
    {
      id: "mount-propagation-forced-shared-post-start",
      reason:
        "MEASURED (2026-09-22): a container-create-time --mount of the host's /sys/fs/bpf with propagation=rshared " +
        "is refused by Docker ('is not a shared mount') unless the DOCKER HOST's own /sys/fs/bpf is already a " +
        "shared mount, which NixOS metal guarantees (systemd mounts the root shared by default) but Docker " +
        "Desktop and a bare CI runner do not. Cilium bind-mounts TWO paths for its sibling envoy container to " +
        "share (bpffs at /sys/fs/bpf, a cgroup2 view at /run/cilium/cgroupv2), each failing the same way in turn. " +
        "This harness execs `mount --make-rshared /` INSIDE the replica right after it starts, achieving the " +
        "same node-level property metal's shared root gives Cilium for free, without touching the Docker host.",
    },
    {
      id: "spire-agent-hostnetwork-dns-in-nested-container",
      reason:
        "MEASURED (081M343EM0R087G0R003C8ZHJ7, 2026-09-22): spire-agent (hostNetwork, dnsPolicy: " +
        "ClusterFirstWithHostNet -- chart 0.24.2 hardcodes both) can CrashLoopBackOff here with " +
        "`could not open attestation stream to SPIRE server: ... dial udp <clusterIP>:53: i/o timeout`. A " +
        "control probe (an identical hostNetwork+ClusterFirstWithHostNet busybox pod) could not reach " +
        "kube-dns's ClusterIP at ALL from inside this container, while a pod-network control probe reached " +
        "the same server fine -- Cilium's ClusterIP socket-LB not covering hostNetwork sockets when k3s runs " +
        "nested inside a Docker container (see mount-propagation-forced-shared-post-start above for the " +
        "sibling cgroup/mount-nesting class this replica already works around for Cilium). CONFIRMED as a " +
        "replica-only artifact, not a metal defect: two subtests added directly to " +
        "full-ai-cluster/nixos/tests/k3s-first-boot-roster.nix (the real-NixOS-VM oracle, no container " +
        "nesting) both PASSED on run 35706939767 -- a hostNetwork+ClusterFirstWithHostNet probe resolved " +
        "kubernetes.default.svc.cluster.local via the ClusterIP DNS server, and spire-agent's own restartCount " +
        "held flat (3, settled during ordinary startup churn, then stable) across a 180s sampling window. " +
        "A spire-agent crash loop on THIS replica is therefore expected and not evidence of a metal defect.",
    },
  ];

  return {
    clusterName,
    podCidr: network.podCidr,
    serviceCidr: network.serviceCidr,
    k3sVersion,
    image,
    extraFlags,
    roster,
    applyOrder,
    helmCharts,
    rootRepoUrl,
    rootTargetRevision: options.targetRevision,
    divergences,
  };
}

/**
 * Insert a `directory.exclude: '<glob>'` line into `root-application.yaml`, anchored
 * on its existing `include:` line (same indentation). The real metal manifest never
 * carries an exclude — every child Application is meant to land on metal — so this is
 * additive rather than a replacement, and it throws rather than silently no-op'ing if
 * the anchor line is not found (a parser that goes quiet on a shape it cannot see is
 * the vacuity class `first-boot-replica.ts`'s own docstring already refuses).
 */
export function injectRootApplicationExclude(content: string, excludeGlob: string): string {
  const includeLine = /^([ \t]*)include:[ \t]*.*$/m.exec(content);
  if (includeLine === null) {
    throw new Error(
      "root-application.yaml: could not find the `include:` line to anchor a `directory.exclude` insertion — " +
        "the file's shape has changed under this parser",
    );
  }
  const indent = includeLine[1] ?? "";
  const insertAt = includeLine.index + includeLine[0].length;
  return `${content.slice(0, insertAt)}\n${indent}exclude: '${excludeGlob}'${content.slice(insertAt)}`;
}

export interface ServeTreeOverride {
  readonly manifests: string;
  readonly repoUrl: string;
  readonly gitRef: string;
  readonly excludeGlob: string;
}

/**
 * Point the roster's `root-application` entry at an in-cluster, rung-overlaid tree
 * instead of the committed metal tree on GitHub, and exclude the same directories the
 * included dev/CI ArgoCD lane excludes — so stage 6 measures whether the catalog
 * converges at a resource budget this replica can actually schedule, not whether a
 * 4-vCPU runner can satisfy metal-sized requests plus real, disk-less Longhorn.
 *
 * TWO SEPARATE re-patches of `root-application`'s content, applied in order:
 *   1. `patchRootApplicationRevision` — same function `buildPlan` already used to
 *      point at the GitHub ref under test; called again here to point at the served
 *      tree instead. Idempotent-compatible: it replaces whichever `repoURL:` /
 *      `targetRevision:` values are currently there.
 *   2. `injectRootApplicationExclude` — adds the one line the metal manifest never
 *      carries.
 *
 * Each override is recorded as its OWN named `Divergence` (WP1b spec item 1: "Each
 * exclusion prints as a named DIVERGENCE"), so `--dry-run` and the run-start log both
 * say plainly that this run is not testing the metal tree byte-for-byte.
 */
export function applyServeTreeOverride(plan: ReplicaPlan, override: ServeTreeOverride): ReplicaPlan {
  const rootEntry = plan.roster.find((e) => e.attr === ROOT_APPLICATION_ATTR);
  if (rootEntry === undefined) {
    throw new Error(`applyServeTreeOverride: roster has no \`${ROOT_APPLICATION_ATTR}\` entry`);
  }
  const revisionPatched = patchRootApplicationRevision(rootEntry.content, override.repoUrl, override.gitRef);
  const content = injectRootApplicationExclude(revisionPatched, override.excludeGlob);
  const roster = plan.roster.map((e) => (e.attr === ROOT_APPLICATION_ATTR ? { ...e, content } : e));
  const divergences: Divergence[] = [
    ...plan.divergences,
    {
      id: "serve-tree-dev-rung",
      reason:
        `root-application.yaml's repoURL/targetRevision are RE-patched (on top of the WP1 permitted ` +
        `repoURL/targetRevision patch above) to an in-cluster git server (${override.repoUrl}, ref ` +
        `${override.gitRef}) serving a copy of full-ai-cluster/k8s with the "dev" resource rung and its ` +
        `rung-overrides applied (src/Core.TypeScript/cluster/lane-tree-source.ts, storage-profiles.ts, ` +
        `rung-overrides.ts — the SAME pipeline the live-kind/live-k3d included ArgoCD lanes use). Everything ` +
        `else in the roster, including the k3s bootstrap HelmCharts stage 1-3 already asserted, is unaffected.`,
    },
    {
      id: "serve-tree-exclude-glob",
      reason:
        `root-application.yaml gained a directory.exclude: '${override.excludeGlob}' it does not carry on ` +
        `metal, imported unchanged from ports.ts's DEFAULT_ROOT_DEV_CATALOG.excludeGlob via ` +
        `rootDevCatalogExcludeGlobFor -- the SAME glob the included dev/CI ArgoCD lane excludes, with "cilium" ` +
        `already dropped because THIS replica already runs a real Cilium via its own k3s bootstrap roster ` +
        `(stage 2), the same condition that drops it for k3d/kind --cni cilium. Each excluded directory's own ` +
        `named reason (why it cannot converge in CI, and what lifts it) lives in argocd-health-test.ts's ` +
        `DEV_EXCLUDED_REASONS / DEV_INCLUDED_PROOF_DEFERRED_DIRS / APPLIED_BUT_UNASSERTED_REASONS -- imported ` +
        `by reference here, not restated, so the two lanes cannot silently disagree about what "excluded" means.`,
    },
  ];
  const applyOrder = roster.filter((e) => isAppliedManifestFilename(e.filename)).map((e) => e.filename);
  return { ...plan, roster, applyOrder, divergences };
}

// ──────────────── Stage 6: pod/app convergence classification ───────────
//
// PURE, unit-tested classification of "why is this pod not Running/Ready yet" —
// the WP1b spec's item 3. Each rule is checked by a test that fails if the rule
// is inverted (a CrashLoopBackOff read as CAPACITY would pass the harness on a
// genuinely broken app, which is the exact false-green stage 6 exists to remove).

/** One entry of a Pod's `metadata.ownerReferences[]` — the controller-chain link `attributePodToApp` walks. */
export interface PodOwnerRef {
  readonly kind: string;
  readonly name: string;
}

/** One `helm.cattle.io` job-pod OR ArgoCD child-Application pod, as `kubectl get pods -A -o json` reports it. */
export interface PodSummary {
  readonly namespace: string;
  readonly name: string;
  readonly phase: string;
  /** True once the pod has a `PodScheduled: True` condition OR at least one container status (i.e. a node was assigned). */
  readonly scheduled: boolean;
  /** `containerStatuses[].state.waiting.reason` across every container, e.g. `CrashLoopBackOff`, `ImagePullBackOff`. */
  readonly containerWaitingReasons: readonly string[];
  /** Max restartCount across this pod's containers. */
  readonly restartCount: number;
  /** `metadata.ownerReferences[]` — used by `attributePodToApp` to resolve a pod to its owning workload in a SHARED namespace. */
  readonly ownerRefs: readonly PodOwnerRef[];
  /** `metadata.labels["app.kubernetes.io/instance"]` — ArgoCD's own default resource-tracking label; the fallback attribution mechanism. `null` when absent. */
  readonly instanceLabel: string | null;
  /** True when the pod reports condition `Ready: True` and every container reports `ready: true`. Optional for legacy fixtures. */
  readonly ready?: boolean;
}

/** A `FailedScheduling` Warning event against a Pod, as `kubectl get events -A -o json` reports it. */
export interface FailedSchedulingEvent {
  readonly namespace: string;
  readonly podName: string;
  readonly message: string;
}

export type PodIssueCategory = "CAPACITY" | "STORAGE" | "IMAGE" | "SECRET" | "CRASHLOOP" | "UNKNOWN";

export interface PodVerdict {
  readonly namespace: string;
  readonly name: string;
  /** `null` for a healthy/succeeded pod that needs no classification. */
  readonly category: PodIssueCategory | null;
  /** CAPACITY/STORAGE are named-and-tolerated substrate gaps (a DIVERGENCE); everything else FAILs the app. */
  readonly isFailure: boolean;
  readonly detail: string;
  /**
   * The owning Application's name, as resolved by `attributePodIssues` —
   * `undefined` when attribution was never run (in which case
   * `computeAppVerdict` falls back to `namespace === app.name`, preserving
   * every caller that pre-dates attribution), `null` when attribution ran
   * and genuinely found no owner.
   */
  readonly appName?: string | null;
}

const CAPACITY_MESSAGE = /Insufficient (?:cpu|memory)/i;
const STORAGE_MESSAGE = /unbound(?: immediate)? persistentvolumeclaim|persistentvolumeclaim ".*" not found/i;

/**
 * Classify ONE pod. Rule order matters: a container already scheduled and
 * waiting on a concrete reason (CrashLoopBackOff/ImagePullBackOff/ErrImagePull/
 * CreateContainerConfigError) is checked BEFORE the not-yet-scheduled branch,
 * because a pod can accumulate both a stale FailedScheduling event from an
 * earlier attempt and a live container-level reason — the container state is
 * the more current signal once one exists.
 *
 * Succeeded pods (completed Jobs — WP1b spec item 2, "exclude Succeeded pods
 * from crash-loop counting") and Running pods that are not explicitly unready
 * (`ready !== false`) with zero restarts or `ready === true` return
 * `category: null` — nothing to classify, converged. A `0/1 Running` pod with
 * `ready: false` and `restartCount: 0` (e.g., retrying in-process) is NOT
 * converged and falls through to `UNKNOWN`.
 */
export function classifyPod(pod: PodSummary, failedScheduling: readonly FailedSchedulingEvent[]): PodVerdict {
  const base = { namespace: pod.namespace, name: pod.name };
  if (pod.phase === "Succeeded") {
    return { ...base, category: null, isFailure: false, detail: "Succeeded (completed Job pod)" };
  }
  if (pod.containerWaitingReasons.includes("CrashLoopBackOff")) {
    return { ...base, category: "CRASHLOOP", isFailure: true, detail: "CrashLoopBackOff" };
  }
  const imageReason = pod.containerWaitingReasons.find((r) => r === "ImagePullBackOff" || r === "ErrImagePull");
  if (imageReason !== undefined) {
    return { ...base, category: "IMAGE", isFailure: true, detail: imageReason };
  }
  if (pod.containerWaitingReasons.includes("CreateContainerConfigError")) {
    return { ...base, category: "SECRET", isFailure: true, detail: "CreateContainerConfigError" };
  }
  if (pod.phase === "Running" && pod.ready !== false && (pod.restartCount === 0 || pod.ready === true)) {
    return {
      ...base,
      category: null,
      isFailure: false,
      detail:
        pod.restartCount === 0
          ? "Running, no restarts"
          : `Running, Ready (self-healed after ${String(pod.restartCount)} restart(s))`,
    };
  }
  if (!pod.scheduled) {
    const event = failedScheduling.find((e) => e.namespace === pod.namespace && e.podName === pod.name);
    if (event !== undefined) {
      if (CAPACITY_MESSAGE.test(event.message)) {
        return { ...base, category: "CAPACITY", isFailure: false, detail: event.message };
      }
      if (STORAGE_MESSAGE.test(event.message)) {
        return { ...base, category: "STORAGE", isFailure: false, detail: event.message };
      }
      return { ...base, category: "UNKNOWN", isFailure: true, detail: `FailedScheduling: ${event.message}` };
    }
  }
  return {
    ...base,
    category: "UNKNOWN",
    isFailure: true,
    detail: `not converged: phase=${pod.phase} scheduled=${String(pod.scheduled)} restartCount=${String(pod.restartCount)}`,
  };
}

/** Classify every pod; drops the converged (`category: null`) ones — callers only need the issues. */
export function classifyPods(
  pods: readonly PodSummary[],
  failedScheduling: readonly FailedSchedulingEvent[],
): readonly PodVerdict[] {
  return pods.map((p) => classifyPod(p, failedScheduling)).filter((v): v is PodVerdict & { category: PodIssueCategory } => v.category !== null);
}

export type AppVerdictLabel = "Healthy" | "DIVERGENCE" | "FAIL";

/** One `status.resources[]` entry ArgoCD reports for an Application — a resource it directly applied (never a generated child like a ReplicaSet or Pod). */
export interface AppResourceRef {
  readonly kind: string;
  readonly namespace: string;
  readonly name: string;
  /** `null` when ArgoCD has not evaluated this resource's health at all. */
  readonly health: string | null;
}

/** One `status.conditions[]` entry — ArgoCD's own diagnostic text for why an Application isn't converging (ComparisonError, SharedResourceWarning, ...). */
export interface AppConditionEntry {
  readonly type: string;
  readonly message: string;
}

export interface AppConvergenceSnapshot {
  readonly name: string;
  readonly sync: string;
  readonly health: string;
  /**
   * `spec.destination.namespace` — WHERE this Application's own resources are
   * declared to land. Optional so every existing caller/fixture built before
   * WP23 (attribution) still type-checks; `computeNamespaceOwnership` treats
   * an absent value as "unknown", never as `name` (item 1: never infer the
   * namespace from the app name).
   */
  readonly destinationNamespace?: string;
  /** `status.resources[]` — what ArgoCD actually applied. `[]`/undefined when not fetched. */
  readonly resources?: readonly AppResourceRef[];
  /** `status.conditions[]`. `[]`/undefined when not fetched. */
  readonly conditions?: readonly AppConditionEntry[];
}

export interface AppVerdict {
  readonly name: string;
  readonly sync: string;
  readonly health: string;
  readonly verdict: AppVerdictLabel;
  readonly reason: string;
}

// ─────────── Pod ⟶ Application attribution (WP23) ───────────
//
// REPLACES `pod.namespace === app.name`. That equality held only because most
// workload directories under `full-ai-cluster/k8s/applications/` happen to
// deploy into a namespace named after themselves — it is FALSE for cilium
// (kube-system), kube-prometheus-stack (monitoring), openziti-controller
// (openziti), seaweedfs (object-store), and every other Application whose
// `spec.destination.namespace` diverges from its directory name, which is
// exactly the class of false FAIL this rewrite exists to remove.

const WORKLOAD_RESOURCE_KINDS: ReadonlySet<string> = new Set([
  "Pod",
  "StatefulSet",
  "DaemonSet",
  "Deployment",
  "Job",
  "CronJob",
  "ReplicaSet",
]);

/**
 * Does `pod` belong to `resource`? Walked via `metadata.ownerReferences`, the
 * one link a Pod cannot misreport (the API server sets it, not the workload
 * author). Two kinds need a ONE-HOP PREFIX match rather than an exact name
 * match, because `status.resources[]` names the Application-applied object,
 * never the intermediate controller Kubernetes itself creates:
 *   - Deployment "foo" -> ReplicaSet "foo-<hash>" -> Pod (ownerRef: ReplicaSet "foo-<hash>")
 *   - CronJob "foo" -> Job "foo-<timestamp>" -> Pod (ownerRef: Job "foo-<timestamp>")
 * StatefulSet/DaemonSet/Job own their Pods DIRECTLY (an exact ownerRef match),
 * and a bare `Pod` resource entry matches on its own name.
 */
export function podBelongsToResource(pod: PodSummary, resource: AppResourceRef): boolean {
  if (resource.namespace !== pod.namespace || !WORKLOAD_RESOURCE_KINDS.has(resource.kind)) return false;
  if (resource.kind === "Pod") return resource.name === pod.name;
  if (resource.kind === "StatefulSet" || resource.kind === "DaemonSet" || resource.kind === "Job") {
    return pod.ownerRefs.some((o) => o.kind === resource.kind && o.name === resource.name);
  }
  if (resource.kind === "Deployment") {
    return pod.ownerRefs.some((o) => o.kind === "ReplicaSet" && o.name.startsWith(`${resource.name}-`));
  }
  if (resource.kind === "CronJob") {
    return pod.ownerRefs.some((o) => o.kind === "Job" && o.name.startsWith(`${resource.name}-`));
  }
  if (resource.kind === "ReplicaSet") {
    return pod.ownerRefs.some((o) => o.kind === "ReplicaSet" && o.name === resource.name);
  }
  return false;
}

/**
 * Namespace -> the Application name(s) that CLAIM it, via `destinationNamespace`
 * and/or a `status.resources[]` entry landing there. A namespace with exactly
 * one claimant is namespace-exclusive (the common case: `hindsight`, `weaviate`,
 * `openbao`, `cdi`, ...); more than one (`kube-system`: cilium, cilium-lb-ipam,
 * sealed-secrets) means `attributePodToApp` must disambiguate further.
 */
export function computeNamespaceOwnership(apps: readonly AppConvergenceSnapshot[]): ReadonlyMap<string, readonly string[]> {
  const claimants = new Map<string, Set<string>>();
  const claim = (namespace: string | undefined, appName: string) => {
    if (namespace === undefined || namespace === "") return;
    if (!claimants.has(namespace)) claimants.set(namespace, new Set());
    (claimants.get(namespace) as Set<string>).add(appName);
  };
  for (const app of apps) {
    claim(app.destinationNamespace, app.name);
    for (const r of app.resources ?? []) claim(r.namespace, app.name);
  }
  return new Map([...claimants.entries()].map(([ns, set]) => [ns, [...set].sort(compareOrdinal)]));
}

/**
 * Resolve one pod to its owning Application. THREE mechanisms, tried in order,
 * chosen for the reason noted at each step (item 1's "say which mechanism and
 * why"):
 *   1. Namespace-exclusive fast path — only one Application claims this
 *      namespace, so there is nothing to disambiguate (the common case).
 *   2. Owner-reference match against each candidate's declared `status.resources`
 *      (`podBelongsToResource`) — precise, because the API server (not any
 *      workload author) sets `ownerReferences`.
 *   3. `app.kubernetes.io/instance` label — ArgoCD's own default
 *      resource-tracking label (this tree sets no `application.instanceLabelKey`
 *      override, confirmed by grep over `full-ai-cluster/`), for a pod whose
 *      immediate controller isn't itself one of the Application's tracked
 *      `status.resources` entries (e.g. a Job's transient pod when only the
 *      CronJob is tracked).
 * `null` when no namespace claims the pod at all, or every mechanism above
 * comes up empty — the caller (`computeAppVerdict`'s "no classified pod issue"
 * branch) still FAILs rather than silently dropping the pod.
 */
export function attributePodToApp(
  pod: PodSummary,
  apps: readonly AppConvergenceSnapshot[],
  ownership: ReadonlyMap<string, readonly string[]>,
): string | null {
  const claimants = ownership.get(pod.namespace) ?? [];
  if (claimants.length === 0) return null;
  if (claimants.length === 1) return claimants[0] as string;
  for (const appName of claimants) {
    const app = apps.find((a) => a.name === appName);
    if (app?.resources?.some((r) => podBelongsToResource(pod, r)) === true) return appName;
  }
  if (pod.instanceLabel !== null && claimants.includes(pod.instanceLabel)) return pod.instanceLabel;
  return null;
}

/** Tag every classified pod issue with its resolved owning Application (`attributePodToApp`), for `computeAppVerdict` to filter on instead of `namespace === app.name`. */
export function attributePodIssues(
  pods: readonly PodSummary[],
  podIssues: readonly PodVerdict[],
  apps: readonly AppConvergenceSnapshot[],
): readonly PodVerdict[] {
  const ownership = computeNamespaceOwnership(apps);
  const podByKey = new Map(pods.map((p) => [`${p.namespace}/${p.name}`, p]));
  return podIssues.map((issue) => {
    const pod = podByKey.get(`${issue.namespace}/${issue.name}`);
    return { ...issue, appName: pod === undefined ? null : attributePodToApp(pod, apps, ownership) };
  });
}

// ─────────── Named, sourced expected-divergence classification (WP23) ───────────

/** One `## In-cluster catalog Secrets` row from `full-ai-cluster/INJECTION-POINTS.md` classified `**EXTERNAL**` — operator-supplied, no first-boot lane can mint it. */
export interface ExternalSecretCatalogEntry {
  readonly secretName: string;
  readonly namespaces: readonly string[];
  /** The row's "Mints on metal" cell — why this is a real, named gap rather than a bug. */
  readonly note: string;
}

const INJECTION_POINTS_SECTION_HEADING = "## In-cluster catalog Secrets";

/**
 * Parses the markdown table under `## In-cluster catalog Secrets` in
 * `full-ai-cluster/INJECTION-POINTS.md` for rows marked `**EXTERNAL**` — the
 * canonical, human-maintained roster of "operator-supplied, no first-boot
 * lane can mint this" credentials (WP14, 081M343EEP8087G0R000BAF6QF). Parsed
 * from the SAME table a maintainer reads, never re-typed as a second hand
 * list that could silently drift from it (this file's own recurring
 * discipline — see `manifestTargetFilename`/`buildRoster`'s docstrings for
 * the same refusal applied to the k3s manifest roster).
 *
 * A parser that cannot find the section, or finds an EXTERNAL row it cannot
 * parse, throws rather than silently returning fewer entries — the same
 * "fails LOUDLY" discipline this file's own header states for the Nix parsers.
 */
export function parseExternalSecretCatalog(markdown: string): readonly ExternalSecretCatalogEntry[] {
  const headingIdx = markdown.indexOf(INJECTION_POINTS_SECTION_HEADING);
  if (headingIdx === -1) {
    throw new Error(`no \`${INJECTION_POINTS_SECTION_HEADING}\` section found — INJECTION-POINTS.md's shape has changed under this parser`);
  }
  const afterHeading = markdown.slice(headingIdx + INJECTION_POINTS_SECTION_HEADING.length);
  const nextHeadingIdx = afterHeading.search(/\n## /);
  const section = nextHeadingIdx === -1 ? afterHeading : afterHeading.slice(0, nextHeadingIdx);
  const tableLines = section.split("\n").filter((l) => l.trim().startsWith("|"));
  if (tableLines.length < 3) {
    throw new Error(
      `${INJECTION_POINTS_SECTION_HEADING}: expected a markdown table (header + separator + >=1 row), found ${String(tableLines.length)} '|' line(s)`,
    );
  }
  const entries: ExternalSecretCatalogEntry[] = [];
  for (const line of tableLines.slice(2)) {
    const cells = line.split("|").slice(1, -1).map((c) => c.trim());
    const [secretCell, namespaceCell, classCell, mintsOnMetalCell] = cells;
    if (secretCell === undefined || namespaceCell === undefined || classCell === undefined) continue;
    if (!classCell.includes("**EXTERNAL**")) continue;
    const nameMatch = /`([^`]+)`/.exec(secretCell);
    const secretName = nameMatch?.[1];
    if (secretName === undefined) {
      throw new Error(`${INJECTION_POINTS_SECTION_HEADING}: EXTERNAL row's Secret cell has no backtick-quoted name: ${secretCell}`);
    }
    const namespaces = [...namespaceCell.matchAll(/`([^`]+)`/g)].flatMap((m) => (m[1] === undefined ? [] : [m[1]]));
    if (namespaces.length === 0) {
      throw new Error(`${INJECTION_POINTS_SECTION_HEADING}: EXTERNAL row for \`${secretName}\` has no backtick-quoted namespace`);
    }
    entries.push({ secretName, namespaces, note: mintsOnMetalCell ?? "" });
  }
  return entries;
}

/** Does `namespace` host an EXTERNAL secret per the catalog? Returns the matching entry (for the reason string) or `null`. */
export function externalSecretGapFor(namespace: string, catalog: readonly ExternalSecretCatalogEntry[]): ExternalSecretCatalogEntry | null {
  return catalog.find((e) => e.namespaces.includes(namespace)) ?? null;
}

/**
 * OpenBao boots UNINITIALISED (sealed) on every fresh cluster —
 * `full-ai-cluster/k8s/applications/openbao/TOPOLOGY.md` §5: initialisation
 * is a GATED class (an operator-run ceremony handing out unseal key shares;
 * `.claude/rules/no-directives.md`'s gated-class sense), never automated. A
 * sealed store answers its own health probe with an explicit "sealed" exit
 * code (TOPOLOGY.md: "`vault status` exits `2` when sealed and `1` on
 * error; a NotReady pod exiting `2` is an uninitialised **sealed** signal
 * rather than an error") — so its pod sits Running with zero restarts
 * FOREVER, which `classifyPod` correctly reads as converged (no issue to
 * classify), and its StatefulSet health never leaves Progressing. This
 * replica boots exactly what `k3s-server.nix` + the metal catalog ship (no
 * automated init exists anywhere in this tree), so a Progressing openbao
 * with no classified pod issue is the HONEST first-boot state — metal shows
 * the identical Progressing until an operator runs the init ceremony.
 */
export function isKnownSealedByDesign(appName: string): boolean {
  return appName === "openbao";
}

/**
 * The `spire-agent-hostnetwork-dns-in-nested-container` DIVERGENCE (see
 * `buildPlan`'s `divergences` array) reaching stage 6 as a pod-level
 * CrashLoopBackOff — CONFIRMED non-metal via the same VM oracle
 * `isKnownSoakRegression` already cites (`k3s-first-boot-roster-vm.yml` run
 * 35706939767: spire-agent's restartCount held flat with no container
 * nesting). This is the APP-VERDICT sibling of that soak-level allowlist —
 * `isKnownSoakRegression` only stopped a soak REGRESSION from failing stage
 * 6; it never taught `computeAppVerdict` that the SAME crash loop, caught at
 * the initial convergence snapshot rather than during the soak, is the
 * identical known artifact. NARROW ON PURPOSE, matching
 * `isKnownSoakRegression`'s own discipline: only the `spire-agent` container
 * qualifies. A `spire-server` (or any other) issue in this namespace is NOT
 * covered and still fails the app, exactly as before.
 *
 * WP26, MEASURED on run 35946414428: the identical artifact (restartCount
 * 20, `describe pod`'s Last State Terminated/Exit Code 1, connection-refused
 * liveness/readiness events) was sampled while the container happened to be
 * in its brief `Running` window BETWEEN crashes rather than sitting in
 * `CrashLoopBackOff` at poll time — `classifyPod`'s fallback branch reports
 * that as `UNKNOWN` with detail `"not converged: phase=Running ..."`, not
 * `CRASHLOOP`. Same pod, same cycle, different instant sampled. Widened to
 * cover that specific fallback shape too, still scoped to `spire-agent`
 * pods only — a `FailedScheduling` or any other UNKNOWN detail shape is a
 * real, different failure and stays uncovered.
 */
export function isKnownSpireAgentDnsCrashLoop(issue: PodVerdict): boolean {
  if (issue.namespace !== "spire" || !issue.name.startsWith("spire-agent")) return false;
  if (issue.category === "CRASHLOOP") return true;
  return issue.category === "UNKNOWN" && issue.detail.startsWith("not converged: phase=Running");
}

export interface AppVerdictContext {
  /** Application name -> its declared reason, from `manual-sync-policy.ts`'s own convention — never a hand list. */
  readonly manualSyncApps: ReadonlyMap<string, string>;
  /**
   * Application name -> declared reason for `converges-only-after-an-operator-action`
   * (081M3BKQFNC087G0R003MDGSAX), read from the same convention. Optional so a
   * context built without it keeps the pre-existing behaviour.
   */
  readonly operatorActionApps?: ReadonlyMap<string, string>;
  readonly externalSecretCatalog: readonly ExternalSecretCatalogEntry[];
}

export const EMPTY_APP_VERDICT_CONTEXT: AppVerdictContext = { manualSyncApps: new Map(), externalSecretCatalog: [] };

/** `app.resources` entries ArgoCD itself marked unhealthy, plus `app.conditions` — item 3's "still informative" payload for a Progressing/Missing app with no classified pod issue. `""` when there is genuinely nothing more to say (both empty/absent). */
function describeUnexplainedDivergence(app: AppConvergenceSnapshot): string {
  const unhealthyResources = (app.resources ?? []).filter((r) => r.health !== null && r.health !== "Healthy");
  const parts: string[] = [];
  if (unhealthyResources.length > 0) {
    parts.push(`unhealthy resources: ${unhealthyResources.map((r) => `${r.kind}/${r.namespace}/${r.name}=${String(r.health)}`).join(", ")}`);
  }
  if ((app.conditions ?? []).length > 0) {
    parts.push(`conditions: ${(app.conditions ?? []).map((c) => `${c.type}: ${c.message}`).join("; ")}`);
  }
  return parts.length === 0 ? "" : ` (${parts.join("; ")})`;
}

/**
 * One Application's verdict, from ArgoCD's own sync/health plus every classified pod
 * issue ATTRIBUTED to it via `attributePodIssues` (item 1 — never `namespace === app.name`).
 *
 * Classification order:
 *   1. Healthy health -> Healthy, unconditionally.
 *   2. A declared manual-sync app (`manual-sync-policy.ts`) -> the weaker
 *      `manualSyncAssertion` contract: Missing/Healthy is DIVERGENCE (as
 *      designed), anything else is still a genuine FAIL.
 *   3. No attributed pod issue: `isKnownSealedByDesign` (openbao) is a named
 *      DIVERGENCE; otherwise FAIL, enriched with `describeUnexplainedDivergence`
 *      so a genuinely-unattributable app (item 3) still reports something —
 *      never the bare, uninformative "no classified pod issue".
 *   4. Attributed pod issues exist: a `SECRET` issue in a namespace the
 *      EXTERNAL-secret catalog names is reclassified DIVERGENCE (an operator
 *      gap, not a defect); a `spire-agent` CrashLoopBackOff is reclassified
 *      DIVERGENCE too (`isKnownSpireAgentDnsCrashLoop` — confirmed non-metal);
 *      any OTHER isFailure issue still FAILs the app; otherwise DIVERGENCE
 *      (the existing CAPACITY/STORAGE class).
 */
export function computeAppVerdict(
  app: AppConvergenceSnapshot,
  podIssues: readonly PodVerdict[],
  context: AppVerdictContext = EMPTY_APP_VERDICT_CONTEXT,
): AppVerdict {
  const mine = podIssues.filter((p) => (p.appName !== undefined ? p.appName : p.namespace) === app.name);

  if (app.health === "Healthy") {
    return { ...app, verdict: "Healthy", reason: "sync/health OK" };
  }

  const manualSyncReason = context.manualSyncApps.get(app.name);
  if (manualSyncReason !== undefined) {
    const outcome = manualSyncAssertion({ syncStatus: app.sync, healthStatus: app.health, message: "" });
    return outcome.ok
      ? { ...app, verdict: "DIVERGENCE", reason: `declared manual-sync (manual-sync-policy.ts: "${manualSyncReason}") — ${outcome.reason || "Missing (never synced in this lane, as designed)"}` }
      : { ...app, verdict: "FAIL", reason: `declared manual-sync (manual-sync-policy.ts: "${manualSyncReason}") but ${outcome.reason}` };
  }

  // 081M3BKQFNC087G0R003MDGSAX: synced, then waiting on a HUMAN action. Read from the
  // declaration, not from `isKnownSealedByDesign`'s name check below (which stays as a
  // fallback for a tree that predates the annotation).
  const operatorActionReason = context.operatorActionApps?.get(app.name);
  if (operatorActionReason !== undefined) {
    const outcome = operatorActionAssertion({ syncStatus: app.sync, healthStatus: app.health, message: "" });
    return outcome.ok
      ? { ...app, verdict: "DIVERGENCE", reason: `converges only after an operator action (manual-sync-policy.ts): ${operatorActionReason}` }
      : { ...app, verdict: "FAIL", reason: `declared converges-only-after-an-operator-action, but ${outcome.reason}` };
  }

  if (mine.length === 0) {
    if (isKnownSealedByDesign(app.name) && (app.health === "Progressing" || app.health === "Missing")) {
      return {
        ...app,
        verdict: "DIVERGENCE",
        reason: "sealed by design (full-ai-cluster/k8s/applications/openbao/TOPOLOGY.md §5) — uninitialised on every fresh cluster; no automated init exists in this tree",
      };
    }
    return {
      ...app,
      verdict: "FAIL",
      reason: `health=${app.health} with no classified pod issue attributed to it${describeUnexplainedDivergence(app)}`,
    };
  }

  const summary = (list: readonly PodVerdict[]) => list.map((p) => `${p.name}:${String(p.category)}(${p.detail})`).join("; ");
  const trulyFailing: PodVerdict[] = [];
  const divergent: PodVerdict[] = [...mine.filter((p) => !p.isFailure)];
  for (const p of mine.filter((p) => p.isFailure)) {
    const gap = p.category === "SECRET" ? externalSecretGapFor(app.destinationNamespace ?? "", context.externalSecretCatalog) : null;
    if (gap !== null) {
      divergent.push({ ...p, detail: `${p.detail} — EXTERNAL credential \`${gap.secretName}\` per full-ai-cluster/INJECTION-POINTS.md (${gap.note}); operator-supplied, no first-boot lane mints it` });
    } else if (isKnownSpireAgentDnsCrashLoop(p)) {
      divergent.push({
        ...p,
        detail: `${p.detail} — confirmed non-metal (spire-agent-hostnetwork-dns-in-nested-container DIVERGENCE; VM oracle run 35706939767 held restartCount flat with no container nesting)`,
      });
    } else {
      trulyFailing.push(p);
    }
  }
  if (trulyFailing.length > 0) {
    return { ...app, verdict: "FAIL", reason: summary(trulyFailing) };
  }
  return { ...app, verdict: "DIVERGENCE", reason: summary(divergent) };
}

export function computeAppVerdicts(
  apps: readonly AppConvergenceSnapshot[],
  podIssues: readonly PodVerdict[],
  context: AppVerdictContext = EMPTY_APP_VERDICT_CONTEXT,
): readonly AppVerdict[] {
  return apps.map((a) => computeAppVerdict(a, podIssues, context));
}

/** Convergence-wait stop condition: no Application is still mid-reconcile. */
export function allApplicationsSettled(apps: readonly { readonly health: string }[]): boolean {
  return apps.every((a) => a.health !== "Progressing");
}

/** One poll's roster shape, as `rosterHasStabilized` compares across two consecutive polls. */
export interface RosterPollState {
  readonly settled: boolean;
  readonly count: number;
}

/**
 * WP26 (081M38GCTFX087G0R003MMTXJE): `allApplicationsSettled` is vacuously
 * true over any list with no Application still Progressing -- including a
 * list that has barely started growing. MEASURED, run 35943167812: stage 6's
 * poll observed `apps.every(...)` true at apps=2 (only `argocd` +
 * `zeta-root`, both trivially Healthy) *before* ArgoCD's app-of-apps
 * recursion had created the other ~40 Applications the lane-tree actually
 * declares -- stage 8's baseline 8 minutes later saw the real roster at 37.
 * Stage 6 recorded "2 Applications: 2 Healthy, 0 FAIL" and every downstream
 * stage treated that as a real green, never assessing cilium/spire/weaviate/
 * or anything else at all. `apps.every(f)` over a list that has not finished
 * being populated is not "nothing is mid-reconcile", it is "nothing has been
 * asked yet" -- the same vacuity class as a check that cannot fail.
 *
 * Requires the settled state to hold, AND the roster SIZE to be unchanged,
 * across two consecutive polls before the roster counts as stabilized. A
 * roster still being populated grows between polls (2 -> 37 took under 8
 * minutes here; `opts.pollMs` polls far more often than that), so the count
 * check catches exactly the window `allApplicationsSettled` alone cannot.
 */
export function rosterHasStabilized(previous: RosterPollState | null, current: RosterPollState): boolean {
  return previous !== null && previous.settled && current.settled && previous.count === current.count;
}

/** One container's restart count, sampled during the soak phase. */
export interface RestartSample {
  readonly namespace: string;
  readonly pod: string;
  readonly container: string;
  readonly restartCount: number;
}

/**
 * WP1b spec item 4: "FAIL if any container restartCount increases during the soak."
 * Pure diff between a `before` and `after` sample set, keyed on namespace/pod/container.
 * A container present in `after` but absent from `before` (a pod that appeared mid-soak)
 * is not a regression — there is nothing to compare it against, and a soak's job is to
 * catch something getting WORSE, not to catch new arrivals (stage 6's classifier already
 * covers those).
 */
export function restartCountRegressions(
  before: readonly RestartSample[],
  after: readonly RestartSample[],
): readonly RestartSample[] {
  const key = (s: RestartSample) => `${s.namespace}/${s.pod}/${s.container}`;
  const priorCounts = new Map(before.map((s) => [key(s), s.restartCount]));
  return after.filter((s) => {
    const prior = priorCounts.get(key(s));
    return prior !== undefined && s.restartCount > prior;
  });
}

/**
 * A soak regression this harness KNOWS about and why — CONFIRMED (not
 * inferred) via the metal oracle: `k3s-first-boot-roster-vm.yml` run
 * 35706939767 ran spire-agent on a real NixOS VM with no container nesting
 * and its restartCount held flat across a 180s window. See the
 * `spire-agent-hostnetwork-dns-in-nested-container` DIVERGENCE above for the
 * full derivation (hostNetwork sockets not reaching the ClusterIP under
 * Cilium's socket-LB, specific to running k3s nested inside this replica's
 * Docker container).
 *
 * NARROW ON PURPOSE. This allowlist exists to stop ONE confirmed-non-metal
 * defect from failing the soak, never to blunt the soak's own job of
 * catching a REAL regression anywhere else — a pod/container pair not
 * listed here still fails the soak exactly as before.
 */
export function isKnownSoakRegression(sample: RestartSample): boolean {
  return sample.namespace === "spire" && sample.container === "spire-agent";
}

export interface ClassifiedSoakRegressions {
  readonly expected: readonly RestartSample[];
  readonly unexpected: readonly RestartSample[];
}

/** Splits soak regressions into ones this harness already has a metal-verified explanation for, and everything else. */
export function classifySoakRegressions(regressions: readonly RestartSample[]): ClassifiedSoakRegressions {
  return {
    expected: regressions.filter(isKnownSoakRegression),
    unexpected: regressions.filter((r) => !isKnownSoakRegression(r)),
  };
}

// ──────────────── Stage 8 (WP19): power-cycle recovery ──────────────────
//
// The USB installer targets home hardware, which loses power. Stages 1-7
// above only ever prove a FIRST boot converges; nothing in this repo tests
// that a converged cluster survives an unclean stop. Stage 8 is optional
// (`--power-cycle`), runs AFTER stage 7, and answers a narrower, harder
// question with a named verdict: given a cluster that already converged
// once, does it converge again after `SIGKILL` + restart with its data
// volume intact?
//
// Every rule below is a PURE function over a `before`/`after` pair so it can
// be proven wrong by inverting it (same discipline as `classifyPod` and
// `restartCountRegressions` above) — none of them touch Docker or kubectl.

/** A PersistentVolumeClaim's binding, as `kubectl get pvc -A -o json` reports it. Only `Bound` claims carry a `volumeName`. */
export interface PvcBinding {
  readonly namespace: string;
  readonly name: string;
  readonly volumeName: string;
}

/**
 * ONE seeded internal Secret's identity plus a content fingerprint — never
 * the raw `data`/`stringData` values themselves (`.claude/rules/no-binary-in-proof-lineage.md`'s
 * sibling discipline applied to credentials: this harness's own report and log
 * lines must stay safe to paste into a PR).
 */
export interface SecretSnapshot {
  readonly namespace: string;
  readonly name: string;
  readonly resourceVersion: string;
  readonly dataHash: string;
}

/**
 * The (namespace, name) roster of every seeded INTERNAL Secret
 * `internal-secret-seeding.yaml` mints on metal — DERIVED from
 * `dev-cluster/lib.ts`'s `DEV_BOOTSTRAP_SECRETS` / `DEV_SHARED_SECRETS`
 * (the same constants `internal-secret-seeding.test.ts` cross-checks the
 * metal manifest against), not a third hand-written copy.
 * `DEV_HINDSIGHT_LLM_SECRET` is excluded: it is EXTERNAL (an operator-supplied
 * LLM API key), never seeded by `internal-secret-seeding.yaml` — see that
 * file's own header table.
 */
export function seededInternalSecretTargets(): readonly { readonly namespace: string; readonly name: string }[] {
  const targets: { namespace: string; name: string }[] = [];
  for (const spec of DEV_BOOTSTRAP_SECRETS) targets.push({ namespace: spec.namespace, name: spec.name });
  for (const spec of DEV_SHARED_SECRETS) {
    if (spec.name === DEV_HINDSIGHT_LLM_SECRET.name) continue;
    for (const namespace of spec.namespaces) targets.push({ namespace, name: spec.name });
  }
  return targets.sort((a, b) => compareOrdinal(`${a.namespace}/${a.name}`, `${b.namespace}/${b.name}`));
}

/** SHA-256 over the Secret's `data` map, sorted by key — a fingerprint, never the values themselves. */
export function hashSecretData(data: Readonly<Record<string, string>>): string {
  const canonical = Object.keys(data)
    .sort(compareOrdinal)
    .map((k) => `${k}=${data[k]}`)
    .join("\n");
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

/** Parse `kubectl get secrets -A -o json` into fingerprints for exactly the `targets` roster. Never throws — an unparseable listing yields `[]`. */
export function parseSecretSnapshots(
  stdout: string,
  targets: readonly { readonly namespace: string; readonly name: string }[],
): readonly SecretSnapshot[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return [];
  }
  const items = (parsed as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];
  const wanted = new Set(targets.map((t) => `${t.namespace}/${t.name}`));
  const out: SecretSnapshot[] = [];
  for (const item of items) {
    const record = item as {
      metadata?: { name?: unknown; namespace?: unknown; resourceVersion?: unknown };
      data?: Record<string, unknown>;
    };
    const namespace = record.metadata?.namespace;
    const name = record.metadata?.name;
    if (typeof namespace !== "string" || typeof name !== "string") continue;
    if (!wanted.has(`${namespace}/${name}`)) continue;
    const resourceVersion = typeof record.metadata?.resourceVersion === "string" ? record.metadata.resourceVersion : "";
    const stringData: Record<string, string> = {};
    for (const [k, v] of Object.entries(record.data ?? {})) {
      if (typeof v === "string") stringData[k] = v;
    }
    out.push({ namespace, name, resourceVersion, dataHash: hashSecretData(stringData) });
  }
  return out.sort((a, b) => compareOrdinal(`${a.namespace}/${a.name}`, `${b.namespace}/${b.name}`));
}

/** Parse `kubectl get pvc -A -o json` into bindings. Only `Bound` claims (with a `volumeName`) are reported — never throws. */
export function parsePvcBindings(stdout: string): readonly PvcBinding[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return [];
  }
  const items = (parsed as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];
  const out: PvcBinding[] = [];
  for (const item of items) {
    const record = item as {
      metadata?: { name?: unknown; namespace?: unknown };
      status?: { phase?: unknown; volumeName?: unknown };
    };
    const namespace = record.metadata?.namespace;
    const name = record.metadata?.name;
    const volumeName = record.status?.volumeName;
    if (typeof namespace !== "string" || typeof name !== "string") continue;
    if (record.status?.phase !== "Bound" || typeof volumeName !== "string") continue;
    out.push({ namespace, name, volumeName });
  }
  return out.sort((a, b) => compareOrdinal(`${a.namespace}/${a.name}`, `${b.namespace}/${b.name}`));
}

/**
 * Parse `kubectl get applications.argoproj.io -o json` into convergence
 * snapshots — sync/health PLUS `spec.destination.namespace` and
 * `status.resources[]`/`status.conditions[]` (WP23: attribution and the
 * item-3 "still informative" payload both need these). Never throws — an
 * unparseable listing yields `[]`.
 */
export function parseAppConvergenceSnapshots(stdout: string): readonly AppConvergenceSnapshot[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return [];
  }
  const items = (parsed as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];
  const out: AppConvergenceSnapshot[] = [];
  for (const item of items) {
    const record = item as {
      metadata?: { name?: unknown };
      spec?: { destination?: { namespace?: unknown } };
      status?: {
        sync?: { status?: unknown };
        health?: { status?: unknown };
        resources?: { kind?: unknown; namespace?: unknown; name?: unknown; health?: { status?: unknown } }[];
        conditions?: { type?: unknown; message?: unknown }[];
      };
    };
    const name = record.metadata?.name;
    if (typeof name !== "string") continue;
    const resources: AppResourceRef[] = (record.status?.resources ?? []).flatMap((r) =>
      typeof r.kind === "string" && typeof r.namespace === "string" && typeof r.name === "string"
        ? [{ kind: r.kind, namespace: r.namespace, name: r.name, health: typeof r.health?.status === "string" ? r.health.status : null }]
        : [],
    );
    const conditions: AppConditionEntry[] = (record.status?.conditions ?? []).flatMap((c) =>
      typeof c.type === "string" && typeof c.message === "string" ? [{ type: c.type, message: c.message }] : [],
    );
    out.push({
      name,
      sync: typeof record.status?.sync?.status === "string" ? record.status.sync.status : "Unknown",
      health: typeof record.status?.health?.status === "string" ? record.status.health.status : "Unknown",
      ...(typeof record.spec?.destination?.namespace === "string" ? { destinationNamespace: record.spec.destination.namespace } : {}),
      resources,
      conditions,
    });
  }
  return out;
}

export type PowerCycleIssueCategory = "APP_NOT_HEALTHY" | "CONTAINER_CRASHLOOP" | "SECRET_DATA_CHANGED" | "PVC_REBOUND";

export interface PowerCycleIssue {
  readonly category: PowerCycleIssueCategory;
  readonly subject: string;
  readonly detail: string;
}

export type PowerCycleVerdictLabel = "RECOVERED" | "NOT_RECOVERED";

export interface PowerCycleVerdict {
  readonly verdict: PowerCycleVerdictLabel;
  readonly issues: readonly PowerCycleIssue[];
}

/**
 * Rule 1: every Application `Healthy` in the pre-power-cut baseline must be
 * `Healthy` again after recovery. An app that was never Healthy to begin with
 * (e.g. a known CI-only DIVERGENCE) is not this rule's concern — stage 6
 * already reported it, and re-asserting it here would conflate "recovered
 * from a power cut" with "converges in this replica at all".
 */
export function appsFailedToRecover(
  baseline: readonly AppConvergenceSnapshot[],
  after: readonly AppConvergenceSnapshot[],
): readonly PowerCycleIssue[] {
  const afterByName = new Map(after.map((a) => [a.name, a]));
  const issues: PowerCycleIssue[] = [];
  for (const b of baseline) {
    if (b.health !== "Healthy") continue;
    const post = afterByName.get(b.name);
    if (post === undefined) {
      issues.push({ category: "APP_NOT_HEALTHY", subject: b.name, detail: "Application no longer present after power cycle" });
    } else if (post.health !== "Healthy") {
      issues.push({
        category: "APP_NOT_HEALTHY",
        subject: b.name,
        detail: `health=${post.health} sync=${post.sync} (was Healthy before the power cut)`,
      });
    }
  }
  return issues;
}

/**
 * Rule 2: no container may crash-loop AFTER the restart. Reuses
 * `restartCountRegressions` + `classifySoakRegressions` — the SAME pure
 * soak classifiers stage 6 already uses and already has a named allowlist
 * for (`isKnownSoakRegression`, the confirmed-non-metal spire-agent
 * hostNetwork-DNS artifact) — over the POST-RECOVERY soak window, never a
 * re-implementation. A single restart per container caused by the power cut
 * itself is expected and is not part of this comparison at all: the soak
 * window opens only once the API/node/Cilium/apps have already come back, so
 * the one restart the kill itself causes is baked into `soakBefore`, not a
 * regression from it.
 */
export function containerCrashLoopsAfterRecovery(
  soakBefore: readonly RestartSample[],
  soakAfter: readonly RestartSample[],
): readonly PowerCycleIssue[] {
  const { unexpected } = classifySoakRegressions(restartCountRegressions(soakBefore, soakAfter));
  return unexpected.map((r) => ({
    category: "CONTAINER_CRASHLOOP" as const,
    subject: `${r.namespace}/${r.pod}[${r.container}]`,
    detail: `restartCount rose to ${String(r.restartCount)} during the post-recovery soak`,
  }));
}

export interface CrashLoopSubject {
  readonly namespace: string;
  readonly pod: string;
  readonly container: string;
}

/**
 * Inverse of `containerCrashLoopsAfterRecovery`'s `subject` format
 * (`namespace/pod[container]`) — lets a CONTAINER_CRASHLOOP issue be routed
 * back to a `kubectl logs`/`describe pod` call for root-cause evidence
 * (081M34QTS06087G0R0015D7X5W). `null` on anything that doesn't match the
 * exact shape this harness itself produces — never a partial/best-effort
 * parse that could point diagnostics at the wrong pod.
 */
export function parseCrashLoopSubject(subject: string): CrashLoopSubject | null {
  const m = /^([^/[\]]+)\/([^/[\]]+)\[([^/[\]]+)\]$/.exec(subject);
  if (m === null) return null;
  const [, namespace, pod, container] = m;
  if (namespace === undefined || pod === undefined || container === undefined) return null;
  return { namespace, pod, container };
}

/**
 * Rule 3: idempotency. A seeded internal Secret's DATA must be byte-identical
 * before and after the power cycle — `internal-secret-seeding.yaml`'s Jobs
 * are `kubectl create` (never `apply`/`replace`), so the ONLY way this
 * changes is a Job re-running against an already-seeded namespace (the
 * create-only guarantee failing) or the datastore losing the original value
 * across the unclean stop. Compared by hash only — raw Secret values are
 * never read into this process's memory as anything but a hash input, and
 * never printed (see `SecretSnapshot`'s own docstring).
 */
export function secretDataChangedAfterRecovery(
  before: readonly SecretSnapshot[],
  after: readonly SecretSnapshot[],
): readonly PowerCycleIssue[] {
  const key = (s: { readonly namespace: string; readonly name: string }) => `${s.namespace}/${s.name}`;
  const afterByKey = new Map(after.map((s) => [key(s), s]));
  const issues: PowerCycleIssue[] = [];
  for (const b of before) {
    const post = afterByKey.get(key(b));
    if (post === undefined) {
      issues.push({ category: "SECRET_DATA_CHANGED", subject: key(b), detail: "Secret no longer present after power cycle" });
    } else if (post.dataHash !== b.dataHash) {
      issues.push({
        category: "SECRET_DATA_CHANGED",
        subject: key(b),
        detail: "data hash changed — a create-only seeding Job re-ran, or the datastore lost the original value",
      });
    }
  }
  return issues;
}

/**
 * Rule 4: no PersistentVolumeClaim may re-bind to a DIFFERENT volume across
 * the power cycle — that is data loss, not recovery, even if the pod using it
 * comes back Running. A PVC that was Bound before and is missing/unbound
 * after is the same failure by a different route.
 */
export function pvcsReboundAfterRecovery(
  before: readonly PvcBinding[],
  after: readonly PvcBinding[],
): readonly PowerCycleIssue[] {
  const key = (p: { readonly namespace: string; readonly name: string }) => `${p.namespace}/${p.name}`;
  const afterByKey = new Map(after.map((p) => [key(p), p]));
  const issues: PowerCycleIssue[] = [];
  for (const b of before) {
    const post = afterByKey.get(key(b));
    if (post === undefined) {
      issues.push({ category: "PVC_REBOUND", subject: key(b), detail: `no longer Bound after power cycle (was volume ${b.volumeName})` });
    } else if (post.volumeName !== b.volumeName) {
      issues.push({ category: "PVC_REBOUND", subject: key(b), detail: `rebound from volume ${b.volumeName} to ${post.volumeName}` });
    }
  }
  return issues;
}

/** RECOVERED iff every rule above found nothing — NOT_RECOVERED(app, reason) is exactly `issues` otherwise. */
export function computePowerCycleVerdict(issues: readonly PowerCycleIssue[]): PowerCycleVerdict {
  return { verdict: issues.length === 0 ? "RECOVERED" : "NOT_RECOVERED", issues };
}

export interface PowerCycleBaseline {
  readonly apps: readonly AppConvergenceSnapshot[];
  readonly secrets: readonly SecretSnapshot[];
  readonly pvcBindings: readonly PvcBinding[];
}

export interface PowerCycleAfter {
  readonly apps: readonly AppConvergenceSnapshot[];
  readonly secrets: readonly SecretSnapshot[];
  readonly pvcBindings: readonly PvcBinding[];
}

export interface PowerCycleSoakSample {
  readonly before: readonly RestartSample[];
  readonly after: readonly RestartSample[];
}

/** Composes rules 1-4 into one verdict — the ONLY place all four run together, so stage 8 and its tests-by-inspection cannot silently drop one. */
export function evaluatePowerCycle(baseline: PowerCycleBaseline, after: PowerCycleAfter, soak: PowerCycleSoakSample): PowerCycleVerdict {
  return computePowerCycleVerdict([
    ...appsFailedToRecover(baseline.apps, after.apps),
    ...containerCrashLoopsAfterRecovery(soak.before, soak.after),
    ...secretDataChangedAfterRecovery(baseline.secrets, after.secrets),
    ...pvcsReboundAfterRecovery(baseline.pvcBindings, after.pvcBindings),
  ]);
}

// ═══════════════════════ Everything below needs Docker ═══════════════════

export interface CommandResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

export interface Runner {
  run(argv0: string, args: readonly string[], opts?: { timeoutMs?: number; stdin?: string }): CommandResult;
}

export class SpawnRunner implements Runner {
  run(argv0: string, args: readonly string[], opts: { timeoutMs?: number; stdin?: string } = {}): CommandResult {
    const result = spawnSync(argv0, [...args], {
      timeout: opts.timeoutMs,
      input: opts.stdin,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    return {
      status: result.status,
      stdout: typeof result.stdout === "string" ? result.stdout : "",
      stderr: typeof result.stderr === "string" ? result.stderr : "",
    };
  }
}

export interface StageVerdict {
  readonly stage: number;
  readonly name: string;
  readonly ok: boolean | null; // null = inconclusive/not-attempted (never treated as pass)
  readonly elapsedSeconds: number;
  readonly detail: string;
  readonly evidence?: Record<string, unknown>;
}

export interface HelmChartAttempt {
  readonly name: string;
  readonly namespace: string;
  readonly succeeded: boolean;
  readonly failedAttempts: number;
  readonly elapsedSeconds: number;
  readonly detail: string;
}

/**
 * Parse `kubectl get pods -A -o json` stdout into the shape `classifyPod`
 * needs, PLUS `ownerRefs`/`instanceLabel` (WP23: `attributePodToApp` needs
 * both). Never throws — an unparseable/empty listing yields `[]`.
 */
export function parsePodSummaries(stdout: string): readonly PodSummary[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return [];
  }
  const items = (parsed as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];
  const out: PodSummary[] = [];
  for (const item of items) {
    const record = item as {
      metadata?: {
        name?: unknown;
        namespace?: unknown;
        labels?: Record<string, unknown>;
        ownerReferences?: { kind?: unknown; name?: unknown }[];
      };
      status?: {
        phase?: unknown;
        conditions?: { type?: unknown; status?: unknown }[];
        containerStatuses?: { ready?: unknown; restartCount?: unknown; state?: { waiting?: { reason?: unknown } } }[];
      };
    };
    const namespace = record.metadata?.namespace;
    const name = record.metadata?.name;
    if (typeof namespace !== "string" || typeof name !== "string") continue;
    const phase = typeof record.status?.phase === "string" ? record.status.phase : "Unknown";
    const statuses = record.status?.containerStatuses ?? [];
    const scheduledByCondition = (record.status?.conditions ?? []).some(
      (c) => c.type === "PodScheduled" && c.status === "True",
    );
    const readyByCondition = (record.status?.conditions ?? []).some(
      (c) => c.type === "Ready" && c.status === "True",
    );
    const allContainersReady = statuses.length > 0 && statuses.every((cs) => cs.ready === true);
    const containerWaitingReasons = statuses
      .map((cs) => cs.state?.waiting?.reason)
      .filter((r): r is string => typeof r === "string");
    const restartCount = statuses.reduce((max, cs) => Math.max(max, typeof cs.restartCount === "number" ? cs.restartCount : 0), 0);
    const ownerRefs: PodOwnerRef[] = (record.metadata?.ownerReferences ?? []).flatMap((o) =>
      typeof o.kind === "string" && typeof o.name === "string" ? [{ kind: o.kind, name: o.name }] : [],
    );
    const instanceLabelRaw = record.metadata?.labels?.["app.kubernetes.io/instance"];
    out.push({
      namespace,
      name,
      phase,
      scheduled: scheduledByCondition || statuses.length > 0,
      containerWaitingReasons,
      restartCount,
      ownerRefs,
      instanceLabel: typeof instanceLabelRaw === "string" ? instanceLabelRaw : null,
      ready: readyByCondition && allContainersReady,
    });
  }
  return out;
}

/** Parse `kubectl get events -A -o json` stdout into `FailedScheduling` Warning events against Pods only. Never throws. */
export function parseFailedSchedulingEvents(stdout: string): readonly FailedSchedulingEvent[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return [];
  }
  const items = (parsed as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];
  const out: FailedSchedulingEvent[] = [];
  for (const item of items) {
    const record = item as {
      reason?: unknown;
      message?: unknown;
      involvedObject?: { kind?: unknown; name?: unknown; namespace?: unknown };
      metadata?: { namespace?: unknown };
    };
    if (record.reason !== "FailedScheduling") continue;
    if (record.involvedObject?.kind !== "Pod") continue;
    const podName = record.involvedObject.name;
    const namespace = record.involvedObject.namespace ?? record.metadata?.namespace;
    const message = record.message;
    if (typeof podName !== "string" || typeof namespace !== "string" || typeof message !== "string") continue;
    out.push({ namespace, podName, message });
  }
  return out;
}

/** Parse `kubectl get pods -A -o json` stdout into per-CONTAINER restart samples, for the soak phase's before/after diff. */
export function parseRestartSamples(stdout: string): readonly RestartSample[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return [];
  }
  const items = (parsed as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];
  const out: RestartSample[] = [];
  for (const item of items) {
    const record = item as {
      metadata?: { name?: unknown; namespace?: unknown };
      status?: { containerStatuses?: { name?: unknown; restartCount?: unknown }[] };
    };
    const namespace = record.metadata?.namespace;
    const pod = record.metadata?.name;
    if (typeof namespace !== "string" || typeof pod !== "string") continue;
    for (const cs of record.status?.containerStatuses ?? []) {
      if (typeof cs.name !== "string" || typeof cs.restartCount !== "number") continue;
      out.push({ namespace, pod, container: cs.name, restartCount: cs.restartCount });
    }
  }
  return out;
}

/**
 * A MEASURED FIDELITY GAP, recorded here because it changes how this harness's
 * results should be read (WP32, 2026-09-25).
 *
 * This argv sets no `--cpus`, no `--memory` and no `--cpuset-cpus`. The container gets
 * the whole runner host and no hypervisor tax. The installed-disk lane it stands in for
 * does not: `qemu-full-install-test.ts` gives the WP11 guest `-m 12288 -smp 4`, inside a
 * 4-vCPU/16-GiB runner that is also running QEMU itself.
 *
 * So the replica is SYSTEMATICALLY OPTIMISTIC ABOUT CPU, and that is exactly the axis
 * that matters for the ArgoCD control plane. Dispatch 36097310492 measured the gap: the
 * installed disk peaked at 25/35 Synced+Healthy and fell to 13/35, while this harness's
 * most recent full run reached 35 Healthy of 42. Eviction is REFUTED as the cause of that
 * difference -- the serial carries zero evictions and zero OOM kills -- which leaves CPU
 * headroom as the remaining explanation, and CPU headroom is precisely what this argv
 * declines to constrain.
 *
 * WHAT THAT MEANS FOR A READER: a green run here is evidence that the roster is
 * INTERNALLY CONSISTENT -- manifests apply, waves order, charts render -- and is NOT
 * evidence that it converges on constrained hardware. This harness cannot currently
 * produce the repo-server starvation the installed-disk lane reproduces on every run.
 *
 * NOT FIXED HERE, deliberately. Adding `--cpus=4 --memory=12g` would narrow the gap and
 * is the obvious next step, but it changes what every existing baseline in this file
 * measured, so it is a change to make on purpose with the baselines re-measured rather
 * than as a side effect of the change that noticed it.
 *
 * WP33 (2026-09-25) TOOK THAT NEXT STEP AS A SECOND MODE, NOT AS AN EDIT TO THIS ONE.
 * `opts.limits` is absent by default and this argv is unchanged when it is, so every
 * baseline above still describes what the default lane measures. `--constrained` supplies
 * the installed-disk guest's own envelope (imported, never re-typed) and answers the other
 * question. The paragraph above stands as the correct reading OF THE DEFAULT MODE.
 *
 * ONE MEASURED CAVEAT WP33 ADDS, because it changes how a constrained green reads: both
 * lanes run on `ubuntu-24.04` (4 vCPU / 16 GiB), so `--cpus=4` there is at or above what
 * the host would give anyway and DOES NOT BIND. The memory limit does (12288m of ~15.9 GiB),
 * and so does the swap denial. That is why `describeResourceMode` prints a per-limit
 * `*-binds` verdict instead of only the numbers — see its docstring.
 */
// ══════════════════ WP33: the constrained resource mode ══════════════════

/** A container resource envelope. Both fields are positive; `resolveConstrainedLimits` is the only sanctioned way to obtain one. */
export interface ContainerResourceLimits {
  /** Docker `--cpus` — CFS quota, in whole-CPU units. */
  readonly cpus: number;
  /** Docker `--memory` (and `--memory-swap`, see `buildDockerRunArgs`), in MiB. */
  readonly memoryMb: number;
}

/** What the Docker DAEMON says it has. `null` on either field means "could not be read" — never a substituted default. */
export interface HostCapacity {
  readonly cpus: number | null;
  readonly memoryMb: number | null;
}

/** Which of the two modes this run is in. `unconstrained` is the pre-WP33 behaviour, unchanged. */
export type ResourceMode =
  | { readonly mode: "unconstrained" }
  | { readonly mode: "constrained"; readonly limits: ContainerResourceLimits };

/**
 * Derive the constrained envelope from the installed-disk harness's OWN constants.
 *
 * REFUSES rather than guesses. The default argument is the real import, so in
 * normal operation this cannot drift from `qemu-full-install-test.ts`; the
 * parameter exists so the refusal path is testable without corrupting the
 * import. If those symbols ever stop being usable numbers the caller gets a
 * throw and this lane does not run — a fabricated limit would make the harness
 * REPORT a constraint it never applied, which is worse than not running at all.
 */
export function resolveConstrainedLimits(
  source: { readonly cpus: unknown; readonly memoryMb: unknown } = {
    cpus: K3S_VERIFY_CPU_COUNT,
    memoryMb: K3S_VERIFY_MEMORY_MB,
  },
): ContainerResourceLimits {
  const bad: string[] = [];
  const { cpus, memoryMb } = source;
  if (typeof cpus !== "number" || !Number.isFinite(cpus) || cpus <= 0) bad.push(`K3S_VERIFY_CPU_COUNT=${String(cpus)}`);
  if (typeof memoryMb !== "number" || !Number.isInteger(memoryMb) || memoryMb <= 0) {
    bad.push(`K3S_VERIFY_MEMORY_MB=${String(memoryMb)}`);
  }
  if (bad.length > 0) {
    throw new Error(
      `--constrained cannot derive the installed-disk guest envelope from ci/qemu-full-install-test.ts (${bad.join(", ")}). ` +
        "REFUSING rather than substituting a guess: a fabricated limit would make this lane report a constraint it never applied.",
    );
  }
  return { cpus: cpus as number, memoryMb: memoryMb as number };
}

/** Parse `docker info --format "{{.NCPU}} {{.MemTotal}}"`. Unparseable fields come back `null`, never a default. */
export function parseDockerInfoCapacity(stdout: string): HostCapacity {
  const parts = stdout.trim().split(/\s+/u);
  const ncpu = Number(parts[0]);
  const memBytes = Number(parts[1]);
  return {
    cpus: Number.isFinite(ncpu) && ncpu > 0 ? ncpu : null,
    memoryMb: Number.isFinite(memBytes) && memBytes > 0 ? Math.floor(memBytes / (1024 * 1024)) : null,
  };
}

/** Ask the Docker daemon what it has. A failed probe yields `{null, null}` — an UNKNOWN, which `describeResourceMode` prints as such. */
export function readHostCapacity(runner: Runner): HostCapacity {
  const info = runner.run("docker", ["info", "--format", "{{.NCPU}} {{.MemTotal}}"], { timeoutMs: 15_000 });
  if (info.status !== 0) return { cpus: null, memoryMb: null };
  return parseDockerInfoCapacity(info.stdout);
}

/** `yes` / `no` / `unknown` — a limit BINDS only when it is strictly below what the host would otherwise give. */
function bindsWord(limit: number, hostValue: number | null): "yes" | "no" | "unknown" {
  if (hostValue === null) return "unknown";
  return limit < hostValue ? "yes" : "no";
}

/**
 * The one line every run must print, whichever mode it is in.
 *
 * WHY THE HOST FIGURES ARE PART OF IT, and why `*-binds` is not decoration: a
 * `--cpus=4` on a 4-vCPU runner is not a constraint, it is the status quo with
 * a flag attached. Printing `mode=constrained cpus=4` and stopping there would
 * let a green run read as "converges under the installed-disk CPU budget" when
 * nothing about CPU was actually restricted. This effort has already found ten
 * checks whose result could not be told apart from their absence; a limit that
 * silently fails to bind would be the eleventh. So the binding verdict is
 * stated, and an unreadable host is `unknown` — never assumed to bind.
 */
export function describeResourceMode(resourceMode: ResourceMode, host: HostCapacity): string {
  const hostPart = `host-cpus=${host.cpus === null ? "unknown" : String(host.cpus)} host-memory=${
    host.memoryMb === null ? "unknown" : `${String(host.memoryMb)}m`
  }`;
  if (resourceMode.mode === "unconstrained") {
    return `mode=unconstrained cpus=unlimited memory=unlimited ${hostPart} cpu-limit-binds=no memory-limit-binds=no`;
  }
  const { cpus, memoryMb } = resourceMode.limits;
  return (
    `mode=constrained cpus=${String(cpus)} memory=${String(memoryMb)}m ${hostPart} ` +
    `cpu-limit-binds=${bindsWord(cpus, host.cpus)} memory-limit-binds=${bindsWord(memoryMb, host.memoryMb)}`
  );
}

/** `docker run` argv for the replica, matching the official rancher/k3s single-node Docker recipe plus this roster's flags. */
export function buildDockerRunArgs(opts: {
  readonly containerName: string;
  readonly image: string;
  readonly manifestsHostDir: string;
  readonly hostApiPort: number;
  readonly extraFlags: readonly string[];
  /**
   * WP33 `--constrained`. ABSENT means the pre-WP33 argv, byte for byte — every
   * baseline in this file was measured without these flags and none of them moves.
   */
  readonly limits?: ContainerResourceLimits;
}): string[] {
  // `--memory-swap` equal to `--memory` DISABLES swap for the container, and that
  // is derived, not a preference: the installed-disk guest this envelope comes
  // from declares `swapDevices = [ ]` (hosts/control-plane/hardware-configuration.nix),
  // so it has none. Docker's default (`--memory-swap` = 2x `--memory`) would hand
  // the container 12 GiB of the runner's swapfile that the real node does not have,
  // and memory pressure would show up as thrash instead of the OOM kill the guest
  // would take — which is precisely the signal this mode exists to look for.
  const limitArgs =
    opts.limits === undefined
      ? []
      : [
          "--cpus",
          String(opts.limits.cpus),
          "--memory",
          `${String(opts.limits.memoryMb)}m`,
          "--memory-swap",
          `${String(opts.limits.memoryMb)}m`,
        ];
  return [
    "run",
    "-d",
    "--name",
    opts.containerName,
    "--hostname",
    "control-plane",
    "--privileged",
    ...limitArgs,
    "--tmpfs",
    "/run",
    "--tmpfs",
    "/var/run",
    "-v",
    `${opts.containerName}-data:/var/lib/rancher/k3s`,
    // NOT read-only. MEASURED (2026-09-22): a read-only mount here makes k3s
    // fail hard at startup — "failed to write to /ccm.yaml: open
    // .../manifests/ccm.yaml: read-only file system" — because k3s itself
    // writes additional static manifests (the cloud-controller-manager addon,
    // etc.) into this SAME directory at boot, on top of whatever
    // services.k3s.manifests declared. Real NixOS metal mounts this directory
    // read-write for the same reason; `:ro` was an artificial divergence from
    // metal, not a safety measure, and it made the replica fail before stage 1.
    "-v",
    `${opts.manifestsHostDir}:/var/lib/rancher/k3s/server/manifests`,
    // NOTE: no --mount of the HOST's /sys/fs/bpf here. A bind-mount with
    // propagation=rshared at container-CREATE time requires the SOURCE to
    // already be a shared mount on the Docker daemon's own host — which fails
    // outright ("path /sys/fs/bpf is mounted on /sys/fs/bpf but it is not a
    // shared mount", MEASURED 2026-09-22) on Docker Desktop and is not
    // guaranteed on a bare Linux CI runner either. Fixed differently, AFTER
    // the container starts — see the `mount --make-rshared /` call in
    // `runReplica` below, right after the container is confirmed exec-able.
    "--add-host",
    "control-plane:127.0.0.1",
    "-p",
    `127.0.0.1:${String(opts.hostApiPort)}:6443`,
    opts.image,
    "server",
    ...opts.extraFlags,
  ];
}

function nowSeconds(): number {
  return Date.now() / 1000;
}

function kubectl(runner: Runner, kubeconfigPath: string, args: readonly string[], timeoutMs = 30_000): CommandResult {
  return runner.run("kubectl", ["--kubeconfig", kubeconfigPath, ...args], { timeoutMs });
}

async function waitUntil(
  deadlineSeconds: number,
  pollMs: number,
  probe: () => boolean,
): Promise<boolean> {
  while (nowSeconds() < deadlineSeconds) {
    if (probe()) return true;
    await new Promise((r) => setTimeout(r, pollMs));
  }
  return probe();
}

export interface RunOptions {
  readonly plan: ReplicaPlan;
  readonly runner: Runner;
  /**
   * WP33. Omitted is `{ mode: "unconstrained" }` — the pre-WP33 behaviour, byte
   * for byte. Whichever it is, it is REPORTED (stdout + JSON + step summary).
   */
  readonly resourceMode?: ResourceMode;
  readonly scratchDir: string;
  readonly containerName: string;
  readonly hostApiPort: number;
  readonly keep: boolean;
  readonly withLonghornAlias: boolean;
  readonly stage3TimeoutSec: number;
  readonly stage4TimeoutSec: number;
  readonly stage567TimeoutSec: number;
  /**
   * Soak window, seconds (WP1b spec item 4): after stage 6's convergence wait ends
   * (settled or timed out), re-sample every container's restartCount every `pollMs`
   * for this long and FAIL if any of them increases. `0` skips the soak entirely —
   * used by callers (and this harness's own tests-by-inspection) that only care about
   * the point-in-time convergence snapshot.
   */
  readonly soakSec: number;
  readonly pollMs: number;
  /**
   * Rendered `Namespace + ConfigMap×2 + Service + Deployment` manifests for the
   * in-cluster lane-tree git server (`argocd-health-test.ts`'s `buildLaneTreeForProfile`,
   * imported — see `applyServeTreeOverride`). Applied via `kubectl apply --server-side
   * --force-conflicts` right after stage 1 (API up), same flags
   * `kubectl-control-plane.ts`'s `applyInlineManifest(..., true)` uses for the identical
   * payload in the kind/k3d lanes. `undefined` when `--serve-tree` was not passed.
   */
  readonly laneTreeManifests?: string;
  /**
   * WP19: run stage 8 (power-cycle recovery) after stage 7. `false` (the
   * default) reproduces the exact stage 1-7 behaviour this option did not
   * exist to change — stage 8 is purely additive.
   */
  readonly powerCycle: boolean;
  /** Recovery budget, seconds: how long stage 8 waits for API/node/Cilium/Applications to come back after the hard kill. */
  readonly powerCycleTimeoutSec: number;
  /** Post-recovery soak window, seconds, for `containerCrashLoopsAfterRecovery` — same shape as stage 6's `soakSec`, a separate knob because the two soaks answer different questions. */
  readonly powerCycleSoakSec: number;
  readonly log: (line: string) => void;
}

export interface RunReport {
  readonly plan: {
    readonly clusterName: string;
    readonly podCidr: string;
    readonly serviceCidr: string;
    readonly k3sVersion: string;
    readonly image: string;
    readonly extraFlags: readonly string[];
    readonly applyOrder: readonly string[];
    readonly helmCharts: readonly { readonly name: string; readonly namespace: string; readonly chart: string; readonly version: string }[];
    readonly divergences: readonly Divergence[];
  };
  /**
   * WP33: the resource envelope this run actually had, as
   * `describeResourceMode` renders it — mode, limits, host capacity, and whether
   * each limit BINDS. Present on every report, including the early-return
   * failure reports, because a run whose envelope is not stated is a measurement
   * nobody can compare against another run.
   */
  readonly resourceMode: string;
  readonly stages: readonly StageVerdict[];
  /** Per-app verdict table (WP1b spec item 5) — `[]` when stage 6 never ran (an earlier stage failed first). */
  readonly appVerdicts: readonly AppVerdict[];
  /** WP19 stage 8's RECOVERED/NOT_RECOVERED(app, reason) verdict. `undefined` when `--power-cycle` was not passed or an earlier stage failed first. */
  readonly powerCycleVerdict?: PowerCycleVerdict;
  readonly ok: boolean;
}

/** The fields of `docker inspect --format '{{json .State}}'` a dead-container report needs. */
export interface ContainerState {
  readonly running: boolean;
  readonly status: string;
  readonly exitCode: number | null;
  readonly oomKilled: boolean;
  readonly error: string;
  readonly startedAt: string;
  readonly finishedAt: string;
}

/** Parse `docker inspect --format '{{json .State}}'`, or `null` when it is not that shape. */
export function parseContainerState(json: string): ContainerState | null {
  let raw: unknown;
  try {
    raw = JSON.parse(json.trim());
  } catch {
    return null;
  }
  if (typeof raw !== "object" || raw === null) return null;
  const s = raw as Record<string, unknown>;
  if (typeof s["Running"] !== "boolean") return null;
  return {
    running: s["Running"],
    status: typeof s["Status"] === "string" ? s["Status"] : "unknown",
    exitCode: typeof s["ExitCode"] === "number" ? s["ExitCode"] : null,
    oomKilled: s["OOMKilled"] === true,
    error: typeof s["Error"] === "string" ? s["Error"] : "",
    startedAt: typeof s["StartedAt"] === "string" ? s["StartedAt"] : "",
    finishedAt: typeof s["FinishedAt"] === "string" ? s["FinishedAt"] : "",
  };
}

/**
 * What a dead container's state MEANS, stated as the fact Docker reports -- never a guess
 * dressed as a cause. OOMKilled is Docker's own flag for the cgroup OOM killer reaping the
 * container's main process (k3s, which runs the whole node in-process), which is the
 * container-sized form of a bare-metal node running out of memory.
 */
export function classifyContainerDeath(state: ContainerState): string {
  if (state.running) return "running";
  if (state.oomKilled) {
    return "OOMKilled: the cgroup OOM killer reaped the container's main process (k3s -- the whole node) at the --memory cap; on metal this is whole-node memory exhaustion";
  }
  if (state.exitCode === 137) return "exit 137 (SIGKILL) WITHOUT OOMKilled: killed from outside the container's cgroup accounting, or by the host OOM killer";
  if (state.exitCode === 0) return "exited 0: k3s shut itself down";
  return `exited ${String(state.exitCode)}: k3s died on its own -- read the log tail`;
}

/**
 * `null` while the container is running; otherwise a NAMED failure carrying Docker's own
 * exit state and the last k3s log lines. Measured need, dispatch 36333824468: the
 * constrained replica's container died during stage 6, the soak and stage 7 then read
 * "no regressions / no churn" off a refused API server, and the only trace was stage 8's
 * `docker kill` saying the container `is not running` -- with no exit code, no OOM flag
 * and no log. Evidence that is gone once the throwaway container is removed.
 */
export function containerDeathReport(
  runner: Runner,
  containerName: string,
  logLines = 40,
): { readonly confirmed: boolean; readonly report: string } | null {
  const inspect = runner.run("docker", ["inspect", "--format", "{{json .State}}", containerName], { timeoutMs: 30_000 });
  const state = inspect.status === 0 ? parseContainerState(inspect.stdout) : null;
  if (state?.running === true) return null;
  const tail = runner.run("docker", ["logs", "--tail", String(logLines), containerName], { timeoutMs: 30_000 });
  const logText = `${tail.stdout}${tail.stderr}`.trim();
  const head =
    state === null
      ? `container ${containerName}: state UNREADABLE (docker inspect exit ${String(inspect.status)}: ${(inspect.stderr || inspect.stdout).trim()})`
      : `container ${containerName} is ${state.status} -- ExitCode=${String(state.exitCode)} OOMKilled=${String(state.oomKilled)} ` +
        `Error=${JSON.stringify(state.error)} StartedAt=${state.startedAt} FinishedAt=${state.finishedAt} -- ${classifyContainerDeath(state)}`;
  // `confirmed` only when Docker itself SAID the container is not running. An unreadable
  // state is reported, never promoted to a death -- a docker CLI hiccup is not a dead node.
  return {
    confirmed: state !== null,
    report: `${head}\n--- last ${String(logLines)} container log line(s) ---\n${logText === "" ? "(none)" : logText}`,
  };
}

/**
 * Make the container's ENTIRE mount tree recursively SHARED, inside its OWN
 * mount namespace (not the Docker host's — see `buildDockerRunArgs`' note on
 * why a container-create-time `--mount` rshared bind fails on Docker Desktop
 * and is not portable to a bare-Linux CI runner either). Waits for the
 * container to be exec-able first (up to 10s), matching NixOS metal's
 * systemd-managed shared root.
 *
 * Called TWICE: once after the initial `docker run` in `runReplica`, and
 * again after stage 8's `docker start` following the hard power-cut — a
 * container restart gets a FRESH mount namespace, so the property does not
 * survive it and must be re-applied exactly the same way.
 */
async function makeContainerMountTreeShared(runner: Runner, containerName: string, log: (line: string) => void): Promise<void> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const probe = runner.run("docker", ["exec", containerName, "true"], { timeoutMs: 5_000 });
    if (probe.status === 0) break;
    await new Promise((r) => setTimeout(r, 1_000));
  }
  const shareResult = runner.run("docker", ["exec", containerName, "mount", "--make-rshared", "/"], { timeoutMs: 10_000 });
  if (shareResult.status !== 0) {
    log(`WARNING: could not make / recursively shared (${shareResult.stderr || shareResult.stdout}) — Cilium will likely fail with CreateContainerError`);
  }
}

/** docker exec into the container and read /etc/rancher/k3s/k3s.yaml, rewriting the server URL to the published host port. */
function fetchKubeconfig(runner: Runner, containerName: string, hostApiPort: number): string {
  const result = runner.run("docker", ["exec", containerName, "cat", "/etc/rancher/k3s/k3s.yaml"], { timeoutMs: 15_000 });
  if (result.status !== 0) throw new Error(`could not read kubeconfig from ${containerName}: ${result.stderr}`);
  return result.stdout.replace(/server:\s*https:\/\/127\.0\.0\.1:6443/, `server: https://127.0.0.1:${String(hostApiPort)}`);
}

export async function runReplica(opts: RunOptions): Promise<RunReport> {
  const { plan, runner, log } = opts;
  const stages: StageVerdict[] = [];
  const t0 = nowSeconds();

  // WP33: state the envelope BEFORE anything else happens, and carry it on every
  // report this function can return — including the early-return failures above
  // stage 1. A failed run whose resource envelope is unknown cannot be compared
  // with the run it is supposed to be compared with.
  const resourceMode: ResourceMode = opts.resourceMode ?? { mode: "unconstrained" };
  const resourceModeLine = describeResourceMode(resourceMode, readHostCapacity(runner));
  log(`resource envelope: ${resourceModeLine}`);

  mkdirSync(opts.scratchDir, { recursive: true });
  const manifestsDir = join(opts.scratchDir, "manifests");
  mkdirSync(manifestsDir, { recursive: true });
  let devReplicatedBinding: string | null = null;
  if (opts.withLonghornAlias) {
    const bindingPath = join(REPO_ROOT, "full-ai-cluster/dev-cluster/manifests/zeta-block-replicated.yaml");
    // One syscall, one answer — see the identical fix (and its reason) in buildRoster above.
    try {
      devReplicatedBinding = readFileSync(bindingPath, "utf-8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
      // --with-longhorn-alias is best-effort: the binding manifest not existing
      // is a recorded divergence, not a fatal error for the replica run.
    }
  }
  for (const entry of plan.roster) {
    const content =
      devReplicatedBinding !== null && entry.attr === "local-path-provisioner"
        ? rebindReplicatedCapability(entry.content, devReplicatedBinding)
        : entry.content;
    writeFileSync(join(manifestsDir, entry.filename), content, "utf-8");
  }

  log(`pulling ${plan.image} ...`);
  const pull = runner.run("docker", ["pull", plan.image], { timeoutMs: 600_000 });
  if (pull.status !== 0) {
    return {
      plan: planSummary(plan),
      resourceMode: resourceModeLine,
      stages: [{ stage: 0, name: "docker pull", ok: false, elapsedSeconds: nowSeconds() - t0, detail: pull.stderr || pull.stdout }],
      appVerdicts: [],
      ok: false,
    };
  }

  const runArgs = buildDockerRunArgs({
    containerName: opts.containerName,
    image: plan.image,
    manifestsHostDir: manifestsDir,
    hostApiPort: opts.hostApiPort,
    extraFlags: [...plan.extraFlags],
    ...(resourceMode.mode === "constrained" ? { limits: resourceMode.limits } : {}),
  });
  log(`docker ${runArgs.join(" ")}`);
  const started = runner.run("docker", runArgs, { timeoutMs: 60_000 });
  if (started.status !== 0) {
    return {
      plan: planSummary(plan),
      resourceMode: resourceModeLine,
      stages: [{ stage: 0, name: "docker run", ok: false, elapsedSeconds: nowSeconds() - t0, detail: started.stderr || started.stdout }],
      appVerdicts: [],
      ok: false,
    };
  }

  const kubeconfigPath = join(opts.scratchDir, "kubeconfig.yaml");

  // Make the replica's ENTIRE mount tree recursively SHARED — MEASURED
  // (2026-09-22), in order, each only visible once the previous one was
  // fixed: Cilium's agent bind-mounts (1) bpffs at /sys/fs/bpf and (2) a
  // cgroup2 view at /run/cilium/cgroupv2, EACH so its sibling envoy container
  // in the same pod can see it. Docker's default propagation is PRIVATE for
  // both --tmpfs (/run) and the image's own /sys, so every cilium/
  // cilium-envoy container failed with "is not a shared [or slave] mount" —
  // first on /sys/fs/bpf, then on /run/cilium/cgroupv2 the moment the first
  // one was fixed. See `makeContainerMountTreeShared`'s own docstring for why
  // this is a named helper rather than inline code: stage 8 needs it again.
  await makeContainerMountTreeShared(runner, opts.containerName, log);

  try {
    // ── Stage 1: k3s API up ───────────────────────────────────────────
    const s1Start = nowSeconds();
    const s1Deadline = s1Start + 300;
    let kubeconfigReady = false;
    let apiUp = false;
    await waitUntil(s1Deadline, opts.pollMs, () => {
      if (!kubeconfigReady) {
        const check = runner.run("docker", ["exec", opts.containerName, "test", "-f", "/etc/rancher/k3s/k3s.yaml"]);
        if (check.status === 0) {
          writeFileSync(kubeconfigPath, fetchKubeconfig(runner, opts.containerName, opts.hostApiPort), "utf-8");
          kubeconfigReady = true;
        } else {
          return false;
        }
      }
      const ready = kubectl(runner, kubeconfigPath, ["get", "--raw=/readyz"], 10_000);
      apiUp = ready.status === 0;
      return apiUp;
    });
    stages.push({
      stage: 1,
      name: "k3s API up",
      ok: apiUp,
      elapsedSeconds: nowSeconds() - s1Start,
      detail: apiUp ? "GET /readyz OK" : "kubeconfig or /readyz never became available",
    });
    if (!apiUp) {
      return { plan: planSummary(plan), resourceMode: resourceModeLine, stages, appVerdicts: [], ok: false };
    }

    // ── Serve tree (WP1b): apply the in-cluster lane-tree git server ──
    //
    // Same flags `kubectl-control-plane.ts`'s `applyInlineManifest(yaml, true)`
    // uses for the identical payload on the kind/k3d lanes: `--server-side
    // --force-conflicts`, because the packed tree ConfigMap's payload is well
    // over the 262144-byte last-applied-configuration ceiling a client-side
    // apply would try to write (lane-tree-source.ts's own docstring measured
    // this at 411676B). Applied here — right after the API is reachable, before
    // Cilium/node-Ready — because it has no dependency beyond API availability;
    // ArgoCD will not attempt to clone it until stage 3/4 land helm-controller's
    // ArgoCD chart and root-application respectively, by which point Cilium has
    // long since given the lane-tree pods a real IP.
    if (opts.laneTreeManifests !== undefined) {
      log("applying in-cluster lane-tree git server (Namespace+ConfigMap+ConfigMap+Service+Deployment) ...");
      const laneTreeApply = runner.run(
        "kubectl",
        ["--kubeconfig", kubeconfigPath, "apply", "--server-side", "--force-conflicts", "-f", "-"],
        { timeoutMs: 60_000, stdin: opts.laneTreeManifests },
      );
      stages.push({
        stage: 1,
        name: "lane-tree-serve apply",
        ok: laneTreeApply.status === 0,
        elapsedSeconds: nowSeconds() - s1Start,
        detail: laneTreeApply.status === 0 ? "applied" : laneTreeApply.stderr || laneTreeApply.stdout,
      });
      if (laneTreeApply.status !== 0) {
        return { plan: planSummary(plan), resourceMode: resourceModeLine, stages, appVerdicts: [], ok: false };
      }
    }

    // ── Stage 2: Cilium Running, node Ready ───────────────────────────
    const s2Start = nowSeconds();
    const s2Deadline = s2Start + 900;
    let ciliumRunning = false;
    await waitUntil(s2Deadline, opts.pollMs, () => {
      const pods = kubectl(runner, kubeconfigPath, [
        "-n",
        "kube-system",
        "get",
        "pods",
        "-l",
        "k8s-app=cilium",
        "--no-headers",
      ]);
      ciliumRunning = pods.status === 0 && / Running /.test(pods.stdout);
      return ciliumRunning;
    });
    let nodeReady = false;
    if (ciliumRunning) {
      await waitUntil(s2Deadline, opts.pollMs, () => {
        const wait = kubectl(runner, kubeconfigPath, ["wait", "--for=condition=Ready", "node", "--all", "--timeout=5s"]);
        nodeReady = wait.status === 0;
        return nodeReady;
      });
    }
    stages.push({
      stage: 2,
      name: "Cilium Running and node Ready",
      ok: ciliumRunning && nodeReady,
      elapsedSeconds: nowSeconds() - s2Start,
      detail: `cilium=${String(ciliumRunning)} nodeReady=${String(nodeReady)}`,
    });

    // ── Stage 3: every HelmChart CR's helm-install Job Succeeded ─────
    const s3Start = nowSeconds();
    const s3Deadline = s3Start + opts.stage3TimeoutSec;
    const attempts: HelmChartAttempt[] = [];
    for (const chart of plan.helmCharts) {
      const chartStart = nowSeconds();
      let succeeded = false;
      let failedAttempts = 0;
      let lastDetail = "job never appeared";
      await waitUntil(Math.min(s3Deadline, chartStart + opts.stage3TimeoutSec), opts.pollMs, () => {
        const job = kubectl(runner, kubeconfigPath, [
          "-n",
          chart.namespace,
          "get",
          "job",
          `helm-install-${chart.name}`,
          "-o",
          "json",
        ]);
        if (job.status !== 0) {
          lastDetail = "job not created yet";
          return false;
        }
        // MEASURED (2026-09-22): k3s's helm-install Jobs use restartPolicy:
        // OnFailure with a SINGLE pod, not one fresh pod per attempt — so
        // job.status.failed (which counts failed PODS) stays 0 even after a
        // chart retried repeatedly (trust-manager: 3 retries waiting for
        // cert-manager's webhook to come up, cert-manager: 3 retries waiting
        // for Cilium). The real retry count lives in that one pod's
        // containerStatuses[].restartCount, which is what "attempts" reports.
        const pods = kubectl(runner, kubeconfigPath, [
          "-n",
          chart.namespace,
          "get",
          "pods",
          "-l",
          `job-name=helm-install-${chart.name}`,
          "-o",
          "json",
        ]);
        let podRestarts = 0;
        try {
          const podsParsed = JSON.parse(pods.stdout) as {
            items?: { status?: { containerStatuses?: { restartCount?: number }[] } }[];
          };
          for (const pod of podsParsed.items ?? []) {
            for (const cs of pod.status?.containerStatuses ?? []) {
              podRestarts = Math.max(podRestarts, cs.restartCount ?? 0);
            }
          }
        } catch {
          /* pod query best-effort; job succeeded/failed below is the authoritative signal */
        }
        try {
          const parsed = JSON.parse(job.stdout) as { status?: { succeeded?: number; failed?: number } };
          failedAttempts = Math.max(parsed.status?.failed ?? 0, podRestarts);
          succeeded = (parsed.status?.succeeded ?? 0) > 0;
          lastDetail = succeeded
            ? `Job Succeeded after ${String(failedAttempts)} failed attempt(s)`
            : `Job running, ${String(failedAttempts)} failed attempt(s) so far`;
        } catch (e) {
          lastDetail = `could not parse Job status: ${reason(e)}`;
        }
        return succeeded;
      });
      attempts.push({
        name: chart.name,
        namespace: chart.namespace,
        succeeded,
        failedAttempts,
        elapsedSeconds: nowSeconds() - chartStart,
        detail: lastDetail,
      });
      log(`  helm-install-${chart.name}: ${succeeded ? "SUCCEEDED" : "DID NOT SUCCEED"} (${lastDetail})`);
    }
    const allChartsOk = attempts.every((a) => a.succeeded);
    stages.push({
      stage: 3,
      name: "every HelmChart CR's helm-install Job Succeeded",
      ok: allChartsOk,
      elapsedSeconds: nowSeconds() - s3Start,
      detail: attempts.map((a) => `${a.name}=${a.succeeded ? "OK" : "FAIL"}(${String(a.failedAttempts)} retries)`).join(", "),
      evidence: { attempts },
    });

    // ── Stage 4: root-application lands — ROOT_LANDED / ROOT_NEVER_LANDED ──
    const s4Start = nowSeconds();
    const s4Deadline = s4Start + opts.stage4TimeoutSec;
    let crdSeen = false;
    let applied = false;
    await waitUntil(s4Deadline, opts.pollMs, () => {
      if (!crdSeen) {
        crdSeen = kubectl(runner, kubeconfigPath, ["get", "crd", "applications.argoproj.io"]).status === 0;
      }
      applied = kubectl(runner, kubeconfigPath, ["-n", "argocd", "get", "application", "zeta-root"]).status === 0;
      return applied;
    });
    const verdict = applied ? "ROOT_LANDED" : crdSeen ? "ROOT_NEVER_LANDED" : "INCONCLUSIVE_CRD_NEVER_APPEARED";
    stages.push({
      stage: 4,
      name: "root-application lands (deploy-controller retry verdict)",
      ok: applied ? true : crdSeen ? false : null,
      elapsedSeconds: nowSeconds() - s4Start,
      detail: verdict,
      evidence: { crdSeen, applied },
    });

    if (!applied) {
      return { plan: planSummary(plan), resourceMode: resourceModeLine, stages, appVerdicts: [], ok: false };
    }

    // ── Stage 5: child Applications appear ────────────────────────────
    const s5Start = nowSeconds();
    const s5Deadline = s5Start + Math.min(opts.stage567TimeoutSec, 300);
    let childCount = 0;
    await waitUntil(s5Deadline, opts.pollMs, () => {
      const apps = kubectl(runner, kubeconfigPath, ["-n", "argocd", "get", "applications.argoproj.io", "-o", "name"]);
      childCount = apps.status === 0 ? apps.stdout.split("\n").filter((l) => l.trim().length > 0).length - 1 : 0;
      return childCount > 0;
    });
    stages.push({
      stage: 5,
      name: "child Applications appear",
      ok: childCount > 0,
      elapsedSeconds: nowSeconds() - s5Start,
      detail: `${String(Math.max(childCount, 0))} child Application(s) beyond zeta-root itself`,
    });

    // ── Stage 6: bounded convergence wait, classified per-app verdicts, soak ──
    //
    // Replaces the old "sleep stage567TimeoutSec, then snapshot once" shape (which
    // could not tell CAPACITY-Pending-by-design from a genuine crash loop, and
    // counted a Succeeded helm-install Job pod's already-reported retries as a
    // "crash loop"). Three parts, in order:
    //   1. Poll (up to stage567TimeoutSec, ~1800s in CI) until every Application's
    //      health has left "Progressing", or the deadline hits — WHICHEVER FIRST,
    //      so a fast-converging catalog does not pay the full budget every run.
    //   2. Classify: every non-Healthy Application gets a per-pod-issue reason via
    //      `classifyPod` (CAPACITY/STORAGE = DIVERGENCE, IMAGE/SECRET/CRASHLOOP/
    //      UNKNOWN = FAIL), producing the per-app verdict table (WP1b spec item 5).
    //   3. Soak (~300s in CI): re-sample every container's restartCount and FAIL if
    //      any of them increases while otherwise steady — a converged snapshot that
    //      then crash-loops is not convergence.
    // Verdict context (item 2): sourced from the SAME machine-readable
    // conventions a maintainer reads, never a hand-maintained list next to
    // them — `manual-sync-policy.ts`'s own annotation convention, and the
    // `**EXTERNAL**` rows of `full-ai-cluster/INJECTION-POINTS.md`'s
    // in-cluster-catalog-Secrets table.
    const verdictContext: AppVerdictContext = {
      manualSyncApps: new Map(
        manualSyncDeclarations(join(REPO_ROOT, "full-ai-cluster/k8s/applications")).map((d) => [d.app, d.reason]),
      ),
      operatorActionApps: new Map(
        operatorActionDeclarations(join(REPO_ROOT, "full-ai-cluster/k8s/applications")).map((d) => [d.app, d.reason]),
      ),
      externalSecretCatalog: parseExternalSecretCatalog(readFileSync(join(REPO_ROOT, "full-ai-cluster/INJECTION-POINTS.md"), "utf-8")),
    };

    const s6Start = nowSeconds();
    const s6Deadline = s6Start + opts.stage567TimeoutSec;
    let appConvergence: readonly AppConvergenceSnapshot[] = [];
    let settled = false;
    let previousRosterPoll: RosterPollState | null = null;
    await waitUntil(s6Deadline, opts.pollMs, () => {
      const appsJson = kubectl(runner, kubeconfigPath, ["-n", "argocd", "get", "applications.argoproj.io", "-o", "json"], 30_000);
      if (appsJson.status !== 0) return false;
      appConvergence = parseAppConvergenceSnapshots(appsJson.stdout);
      if (appConvergence.length === 0) {
        log("WARNING: stage 6 could not parse Applications JSON (or the roster is empty)");
        return false;
      }
      // WP26: settled-and-stable, not just settled -- see `rosterHasStabilized`.
      // A single poll's "nothing Progressing" is vacuous while the app-of-apps
      // roster is still being created.
      const currentRosterPoll: RosterPollState = { settled: allApplicationsSettled(appConvergence), count: appConvergence.length };
      settled = rosterHasStabilized(previousRosterPoll, currentRosterPoll);
      previousRosterPoll = currentRosterPoll;
      return settled;
    });

    const podsJsonAtSettle = kubectl(runner, kubeconfigPath, ["get", "pods", "-A", "-o", "json"], 30_000);
    const eventsJson = kubectl(runner, kubeconfigPath, ["get", "events", "-A", "-o", "json"], 30_000);
    const podsAtSettle = parsePodSummaries(podsJsonAtSettle.stdout);
    const podIssues = attributePodIssues(
      podsAtSettle,
      classifyPods(podsAtSettle, parseFailedSchedulingEvents(eventsJson.stdout)),
      appConvergence,
    );
    const appVerdicts = computeAppVerdicts(appConvergence, podIssues, verdictContext);
    const failingApps = appVerdicts.filter((v) => v.verdict === "FAIL");
    const divergentApps = appVerdicts.filter((v) => v.verdict === "DIVERGENCE");
    const healthyCount = appVerdicts.length - failingApps.length - divergentApps.length;

    // WP26: a stage-6 FAIL never throws (the stage just records `ok: false`
    // and stages 7/8 still run), so the top-level catch's own
    // `collectFailureDiagnostics` never fires for one — a FAIL app carried only
    // `classifyPod`'s one-line summary ("not converged: phase=Running
    // restartCount=1") with no record of WHY, and that evidence is gone once
    // the throwaway container is torn down. Pulled here, before it disappears.
    if (failingApps.length > 0) {
      collectAppFailureDiagnostics(runner, kubeconfigPath, failingApps, podIssues, appConvergence, log);
    }

    log(
      `stage 6: settled=${String(settled)} apps=${String(appVerdicts.length)} Healthy=${String(healthyCount)} ` +
        `DIVERGENCE=${String(divergentApps.length)} FAIL=${String(failingApps.length)}`,
    );
    for (const v of [...failingApps, ...divergentApps]) log(`  [${v.verdict}] ${v.name}: ${v.reason}`);

    let soakRegressions: readonly RestartSample[] = [];
    let classifiedSoak: ClassifiedSoakRegressions = { expected: [], unexpected: [] };
    if (opts.soakSec > 0) {
      const before = parseRestartSamples(podsJsonAtSettle.stdout);
      const soakDeadline = nowSeconds() + opts.soakSec;
      // Only an UNEXPECTED regression stops the soak early — a known one
      // (currently just spire-agent's confirmed-non-metal restart, see
      // `isKnownSoakRegression`) does not get to shorten the window during
      // which a genuinely new regression elsewhere would still be caught.
      while (nowSeconds() < soakDeadline && classifiedSoak.unexpected.length === 0) {
        const remainingMs = Math.max(0, (soakDeadline - nowSeconds()) * 1000);
        await new Promise((r) => setTimeout(r, Math.min(opts.pollMs, remainingMs) || 1));
        if (nowSeconds() >= soakDeadline) break;
        const afterJson = kubectl(runner, kubeconfigPath, ["get", "pods", "-A", "-o", "json"], 30_000);
        soakRegressions = restartCountRegressions(before, parseRestartSamples(afterJson.stdout));
        classifiedSoak = classifySoakRegressions(soakRegressions);
      }
      log(
        soakRegressions.length === 0
          ? `stage 6 soak: ${String(opts.soakSec)}s held with no restartCount regressions`
          : `stage 6 soak: restartCount regression on ${soakRegressions.map((r) => `${r.namespace}/${r.pod}[${r.container}]`).join(", ")}` +
              (classifiedSoak.expected.length > 0
                ? ` (${String(classifiedSoak.expected.length)} KNOWN — see isKnownSoakRegression / ` +
                  `spire-agent-hostnetwork-dns-in-nested-container DIVERGENCE, confirmed non-metal on VM run 35706939767)`
                : ""),
      );
    }

    // A soak over a DEAD node reads every restart count as absent, which the
    // regression diff reports as "steady". Ask Docker whether the node is still
    // there before believing that (dispatch 36333824468 did exactly this).
    const deathAfter6 = containerDeathReport(runner, opts.containerName);
    if (deathAfter6 !== null) log(`stage 6: CONTAINER NOT RUNNING -- ${deathAfter6.report}`);
    const deadAfter6 = deathAfter6?.confirmed === true;

    stages.push({
      stage: 6,
      name: "convergence report (per-Application verdict: Healthy/DIVERGENCE/FAIL) + soak",
      ok: failingApps.length === 0 && classifiedSoak.unexpected.length === 0 && !deadAfter6,
      elapsedSeconds: nowSeconds() - s6Start,
      detail:
        (deadAfter6 ? `NODE CONTAINER DIED -- ${(deathAfter6?.report ?? "").split("\n")[0] ?? ""}; ` : "") +
        `settled=${String(settled)}; ${String(appVerdicts.length)} Applications: ${String(healthyCount)} Healthy, ` +
        `${String(divergentApps.length)} DIVERGENCE, ${String(failingApps.length)} FAIL` +
        (opts.soakSec > 0
          ? `; soak ${String(opts.soakSec)}s: ${
              soakRegressions.length === 0
                ? "steady"
                : `${String(classifiedSoak.unexpected.length)} unexpected + ${String(classifiedSoak.expected.length)} known restartCount regression(s)`
            }`
          : "; soak skipped (soakSec=0)"),
      evidence: { appVerdicts, podIssues, soakRegressions, soakRegressionsExpected: classifiedSoak.expected, soakRegressionsUnexpected: classifiedSoak.unexpected },
    });

    // ── Stage 7: dual-owner churn check ───────────────────────────────
    //
    // Six components in this roster are installed BOTH by k3s's
    // helm-controller (the bootstrap HelmChart CR) AND, once zeta-root lands,
    // by an ArgoCD Application: argocd, cilium, cert-manager, spire (+
    // spire-crds), trust-manager, external-secrets.
    //
    // Two independent signals, because they watch different owners:
    //   (a) the k3s-side Helm release Secret's resourceVersion — churns only
    //       if helm-controller re-installs/upgrades the release. MEASURED
    //       (2026-09-22): this secret lives in `spec.targetNamespace`, NOT
    //       the HelmChart CR's own namespace (kube-system) — five of the six
    //       target a DIFFERENT namespace, so a check that queried kube-system
    //       for all of them found nothing for any but cilium.
    //   (b) the ArgoCD Application's sync-status SEQUENCE — a healthy
    //       one-time reconcile goes OutOfSync -> Synced and stays there.
    //       Oscillating back to OutOfSync repeatedly (with no user-initiated
    //       change) is what "two reconcilers fighting" looks like from
    //       ArgoCD's own side, and it is visible even though ArgoCD's plain
    //       `kubectl apply`-style reconciliation never touches (a)'s secret.
    const DUAL_OWNED = plan.helmCharts.filter((c) =>
      ["argocd", "cilium", "cert-manager", "spire", "spire-crds", "trust-manager", "external-secrets"].includes(c.name),
    );
    const helmSecretSamples: Record<string, string[]> = {};
    const argoSyncSamples: Record<string, string[]> = {};
    for (const chart of DUAL_OWNED) {
      helmSecretSamples[chart.name] = [];
      argoSyncSamples[chart.name] = [];
    }
    const s7Start = nowSeconds();
    const sampleWindowSec = Math.min(opts.stage567TimeoutSec, 180);
    const sampleDeadline = s7Start + sampleWindowSec;
    while (nowSeconds() < sampleDeadline) {
      for (const chart of DUAL_OWNED) {
        const secret = kubectl(runner, kubeconfigPath, [
          "-n",
          chart.targetNamespace,
          "get",
          "secret",
          "-l",
          `owner=helm,name=${chart.name}`,
          "-o",
          "jsonpath={.items[*].metadata.resourceVersion}",
        ]);
        if (secret.status === 0 && secret.stdout.trim().length > 0) {
          (helmSecretSamples[chart.name] ?? []).push(secret.stdout.trim());
        }
        // The ArgoCD Application for this component, if one exists under
        // k8s/applications/<name>/ — not guaranteed to match the HelmChart's
        // own name 1:1, so a miss here is reported as "no Application" rather
        // than treated as a parse error.
        const app = kubectl(runner, kubeconfigPath, [
          "-n",
          "argocd",
          "get",
          "application",
          chart.name,
          "-o",
          "jsonpath={.status.sync.status}",
        ]);
        if (app.status === 0 && app.stdout.trim().length > 0) {
          (argoSyncSamples[chart.name] ?? []).push(app.stdout.trim());
        }
      }
      await new Promise((r) => setTimeout(r, 20_000));
    }
    // (a) helm release Secret resourceVersion changed more than once — helm-controller re-installed/upgraded.
    const helmChurning = Object.entries(helmSecretSamples)
      .filter(([, versions]) => new Set(versions).size > 1)
      .map(([name]) => name);
    // (b) ArgoCD's OWN sync-status oscillated — changed more than once, which a
    // one-time "OutOfSync -> Synced" settle does NOT trigger (that is exactly
    // one change). Two or more changes means it left Synced again on its own.
    const argoOscillating = Object.entries(argoSyncSamples)
      .filter(([, statuses]) => statuses.filter((s, i) => i > 0 && s !== statuses[i - 1]).length >= 2)
      .map(([name]) => name);
    const churning = [...new Set([...helmChurning, ...argoOscillating])];
    // "No churn" needs samples to mean anything. Zero samples across every owner --
    // what a dead node's refused API produces -- is a check that did not run, and is
    // reported INCONCLUSIVE rather than PASS.
    const sampleCount = [...Object.values(helmSecretSamples), ...Object.values(argoSyncSamples)].reduce((n, s) => n + s.length, 0);
    const deathAfter7 = containerDeathReport(runner, opts.containerName);
    if (deathAfter7 !== null) log(`stage 7: CONTAINER NOT RUNNING -- ${deathAfter7.report}`);
    const unobserved = sampleCount === 0 || deathAfter7?.confirmed === true;
    stages.push({
      stage: 7,
      name: "dual-owner churn check (helm-controller vs ArgoCD)",
      ok: churning.length > 0 ? false : unobserved ? null : true,
      elapsedSeconds: nowSeconds() - s7Start,
      detail:
        churning.length > 0
          ? `CHURNING: ${churning.join(", ")} (helm-secret: ${helmChurning.join(", ") || "none"}; argo-sync-oscillation: ${argoOscillating.join(", ") || "none"})`
          : unobserved
            ? `INCONCLUSIVE: ${String(sampleCount)} sample(s) collected` +
              (deathAfter7?.confirmed === true ? ` -- node container not running: ${deathAfter7.report.split("\n")[0] ?? ""}` : "")
            : "no release resourceVersion churn and no ArgoCD sync-status oscillation observed",
      evidence: { helmSecretSamples, argoSyncSamples },
    });

    // ── Stage 8 (WP19): power-cycle recovery ──────────────────────────
    //
    // Optional (`--power-cycle`). Everything above only ever proves a FIRST
    // boot converges; home hardware loses power, and nothing in this harness
    // tested that a CONVERGED cluster survives an unclean stop. Baseline is
    // recorded here, after stage 7's own 180s sampling window, so it reflects
    // the cluster in its final settled state rather than a still-converging
    // snapshot from immediately after stage 6.
    let powerCycleVerdict: PowerCycleVerdict | undefined;
    if (opts.powerCycle) {
      const s8Start = nowSeconds();
      const secretTargets = seededInternalSecretTargets();

      log("stage 8: recording pre-power-cut baseline (apps, container restarts, seeded Secret hashes, PVC bindings) ...");
      const baselineApps = parseAppConvergenceSnapshots(
        kubectl(runner, kubeconfigPath, ["-n", "argocd", "get", "applications.argoproj.io", "-o", "json"], 30_000).stdout,
      );
      // Recorded for the report (WP19 spec item 1); the CRASHLOOP rule itself
      // compares the post-recovery soak window instead (see
      // `containerCrashLoopsAfterRecovery`'s own docstring for why) — a
      // single restart caused by the power cut itself is expected, and
      // comparing against THIS pre-cut baseline would flag every container
      // the cut ever touched, not just ones that keep restarting afterward.
      const baselineRestarts = parseRestartSamples(kubectl(runner, kubeconfigPath, ["get", "pods", "-A", "-o", "json"], 30_000).stdout);
      const baselineSecrets = parseSecretSnapshots(
        kubectl(runner, kubeconfigPath, ["get", "secrets", "-A", "-o", "json"], 30_000).stdout,
        secretTargets,
      );
      const baselinePvcBindings = parsePvcBindings(
        kubectl(runner, kubeconfigPath, ["get", "pvc", "-A", "-o", "json"], 30_000).stdout,
      );
      log(
        `stage 8: baseline — ${String(baselineApps.length)} Application(s), ` +
          `${String(baselineRestarts.length)} container(s), ` +
          `${String(baselineSecrets.length)}/${String(secretTargets.length)} seeded Secret(s) found, ` +
          `${String(baselinePvcBindings.length)} Bound PVC(s)`,
      );

      // Hard power-cut: SIGKILL, not a graceful stop — the failure mode this
      // stage exists to test is an unclean stop (a literal unplugged USB
      // installer), not a supervised shutdown k3s got to react to. Volumes,
      // including the k3s data volume `buildDockerRunArgs` mounts, are named
      // (not --rm) and survive `docker kill` untouched; only the container's
      // own writable layer and running processes are destroyed.
      const cutAt = nowSeconds();
      log(`stage 8: hard power-cut — docker kill -s KILL ${opts.containerName}`);
      const kill = runner.run("docker", ["kill", "-s", "KILL", opts.containerName], { timeoutMs: 30_000 });
      if (kill.status !== 0) {
        stages.push({
          stage: 8,
          name: "power-cycle recovery",
          ok: false,
          elapsedSeconds: nowSeconds() - s8Start,
          detail:
            `docker kill failed: ${kill.stderr || kill.stdout}` +
            ((): string => {
              const death = containerDeathReport(runner, opts.containerName);
              return death === null ? "" : `\n${death.report}`;
            })(),
        });
        return { plan: planSummary(plan), resourceMode: resourceModeLine, stages, appVerdicts, ok: false };
      }
      const restarted = runner.run("docker", ["start", opts.containerName], { timeoutMs: 30_000 });
      const downtimeSeconds = nowSeconds() - cutAt;
      if (restarted.status !== 0) {
        stages.push({
          stage: 8,
          name: "power-cycle recovery",
          ok: false,
          elapsedSeconds: nowSeconds() - s8Start,
          detail: `docker start failed after power-cut (downtime ${downtimeSeconds.toFixed(1)}s): ${restarted.stderr || restarted.stdout}`,
        });
        return { plan: planSummary(plan), resourceMode: resourceModeLine, stages, appVerdicts, ok: false };
      }
      log(`stage 8: container restarted (downtime ${downtimeSeconds.toFixed(1)}s) — waiting for recovery`);

      // A restart gets a FRESH mount namespace — the recursively-shared
      // mount tree the initial `docker run` established does not survive it.
      await makeContainerMountTreeShared(runner, opts.containerName, log);

      const recoveryDeadline = nowSeconds() + opts.powerCycleTimeoutSec;
      let apiRecovered = false;
      await waitUntil(recoveryDeadline, opts.pollMs, () => {
        apiRecovered = kubectl(runner, kubeconfigPath, ["get", "--raw=/readyz"], 10_000).status === 0;
        return apiRecovered;
      });
      let nodeRecovered = false;
      if (apiRecovered) {
        await waitUntil(recoveryDeadline, opts.pollMs, () => {
          nodeRecovered = kubectl(runner, kubeconfigPath, ["wait", "--for=condition=Ready", "node", "--all", "--timeout=5s"]).status === 0;
          return nodeRecovered;
        });
      }
      let ciliumRecovered = false;
      if (nodeRecovered) {
        await waitUntil(recoveryDeadline, opts.pollMs, () => {
          const pods = kubectl(runner, kubeconfigPath, ["-n", "kube-system", "get", "pods", "-l", "k8s-app=cilium", "--no-headers"]);
          ciliumRecovered = pods.status === 0 && / Running /.test(pods.stdout);
          return ciliumRecovered;
        });
      }
      // Wait for every PREVIOUSLY-Healthy Application to be Healthy again —
      // WHICHEVER FIRST against the same budget, same "don't pay the full
      // timeout on a fast recovery" shape stage 6 already uses.
      let recoveredApps: readonly AppConvergenceSnapshot[] = [];
      let appsRecovered = false;
      if (ciliumRecovered) {
        await waitUntil(recoveryDeadline, opts.pollMs, () => {
          const appsJson = kubectl(runner, kubeconfigPath, ["-n", "argocd", "get", "applications.argoproj.io", "-o", "json"], 30_000);
          if (appsJson.status !== 0) return false;
          recoveredApps = parseAppConvergenceSnapshots(appsJson.stdout);
          appsRecovered = recoveredApps.length > 0 && allApplicationsSettled(recoveredApps) && appsFailedToRecover(baselineApps, recoveredApps).length === 0;
          return appsRecovered;
        });
      }
      // Final snapshot regardless of whether the loop above converged before the deadline —
      // a timed-out recovery still needs its own evidence, not the LAST successful poll's.
      const finalAppsJson = kubectl(runner, kubeconfigPath, ["-n", "argocd", "get", "applications.argoproj.io", "-o", "json"], 30_000);
      if (finalAppsJson.status === 0) recoveredApps = parseAppConvergenceSnapshots(finalAppsJson.stdout);

      log(
        `stage 8: recovery poll done — api=${String(apiRecovered)} node=${String(nodeRecovered)} ` +
          `cilium=${String(ciliumRecovered)} apps-recovered=${String(appsRecovered)} ` +
          `(elapsed ${(nowSeconds() - cutAt).toFixed(1)}s of ${String(opts.powerCycleTimeoutSec)}s budget)`,
      );

      // Post-recovery soak: WP19 spec item 3, same shape as stage 6's own
      // soak (`restartCountRegressions` + `classifySoakRegressions`, reused
      // by `containerCrashLoopsAfterRecovery` above), a SEPARATE window
      // because it answers a different question — steady after THIS restart,
      // not steady since the original convergence.
      const soakBefore = parseRestartSamples(kubectl(runner, kubeconfigPath, ["get", "pods", "-A", "-o", "json"], 30_000).stdout);
      let soakAfter: readonly RestartSample[] = soakBefore;
      const soakDeadline = nowSeconds() + opts.powerCycleSoakSec;
      while (nowSeconds() < soakDeadline) {
        const remainingMs = Math.max(0, (soakDeadline - nowSeconds()) * 1000);
        await new Promise((r) => setTimeout(r, Math.min(opts.pollMs, remainingMs) || 1));
        if (nowSeconds() >= soakDeadline) break;
        soakAfter = parseRestartSamples(kubectl(runner, kubeconfigPath, ["get", "pods", "-A", "-o", "json"], 30_000).stdout);
      }

      const afterSecrets = parseSecretSnapshots(
        kubectl(runner, kubeconfigPath, ["get", "secrets", "-A", "-o", "json"], 30_000).stdout,
        secretTargets,
      );
      const afterPvcBindings = parsePvcBindings(kubectl(runner, kubeconfigPath, ["get", "pvc", "-A", "-o", "json"], 30_000).stdout);

      const verdict = evaluatePowerCycle(
        { apps: baselineApps, secrets: baselineSecrets, pvcBindings: baselinePvcBindings },
        { apps: recoveredApps, secrets: afterSecrets, pvcBindings: afterPvcBindings },
        { before: soakBefore, after: soakAfter },
      );
      powerCycleVerdict = verdict;

      log(`stage 8: verdict=${verdict.verdict} (${String(verdict.issues.length)} issue(s))`);
      for (const issue of verdict.issues) log(`  [${issue.category}] ${issue.subject}: ${issue.detail}`);

      // WP19b (081M34QTS06087G0R0015D7X5W): root-cause evidence for a
      // CONTAINER_CRASHLOOP finding, captured BEFORE the `finally` block's
      // teardown — narrowly scoped to that one category (see
      // `collectCrashLoopDiagnostics`'s own docstring).
      const crashLoopDiagnostics =
        verdict.verdict === "NOT_RECOVERED" ? collectCrashLoopDiagnostics(runner, kubeconfigPath, verdict.issues, log) : [];

      stages.push({
        stage: 8,
        name: "power-cycle recovery (hard kill -> restart -> converge -> soak)",
        ok: verdict.verdict === "RECOVERED",
        elapsedSeconds: nowSeconds() - s8Start,
        detail:
          `downtime=${downtimeSeconds.toFixed(1)}s api=${String(apiRecovered)} node=${String(nodeRecovered)} ` +
          `cilium=${String(ciliumRecovered)} verdict=${verdict.verdict}` +
          (verdict.issues.length > 0 ? `: ${verdict.issues.map((i) => `${i.category}(${i.subject})`).join(", ")}` : ""),
        evidence: {
          baselineApps,
          baselineRestarts,
          baselineSecrets: baselineSecrets.map((s) => ({ namespace: s.namespace, name: s.name, resourceVersion: s.resourceVersion })),
          baselinePvcBindings,
          recoveredApps,
          soakRegressions: restartCountRegressions(soakBefore, soakAfter),
          afterPvcBindings,
          issues: verdict.issues,
          crashLoopDiagnostics,
        },
      });
    }

    return {
      plan: planSummary(plan),
      resourceMode: resourceModeLine,
      stages,
      appVerdicts,
      ...(powerCycleVerdict === undefined ? {} : { powerCycleVerdict }),
      ok: stages.every((s) => s.ok !== false),
    };
  } catch (e) {
    // Diagnostics on failure: not-running pods, warning events, helm-controller job logs.
    log(`ERROR: ${reason(e)}`);
    collectFailureDiagnostics(runner, kubeconfigPath, opts.containerName, log);
    throw e;
  } finally {
    if (!opts.keep) {
      runner.run("docker", ["rm", "-f", opts.containerName], { timeoutMs: 30_000 });
      runner.run("docker", ["volume", "rm", "-f", `${opts.containerName}-data`], { timeoutMs: 30_000 });
    } else {
      log(`--keep set: leaving ${opts.containerName} running. Tear down with: docker rm -f ${opts.containerName} && docker volume rm -f ${opts.containerName}-data`);
    }
  }
}

/**
 * WP26 (081M35ETM11087G0R0002Y62F5): stage 6's own diagnostics collector for
 * a FAIL verdict, called from inside stage 6 itself rather than a `catch` —
 * see the call site's comment for why the existing `collectFailureDiagnostics`
 * (only reachable via a thrown exception) never runs for a FAIL app that
 * stage 6 records without throwing. For every pod-level issue attributed to
 * a failing app: `describe pod`, `logs --previous` (falling back to the
 * current instance's logs when no previous terminated container exists — the
 * same fallback `collectCrashLoopDiagnostics` uses), and the destination
 * namespace's events. A FAIL app with NO attributed pod issue (Argo's own
 * resource health stuck Progressing with every pod already converged, e.g.
 * weaviate's StatefulSet health check) instead dumps the Application's own
 * `status.resources[]` snapshot plus every workload + event in its
 * destination namespace, since there is no single pod name to target.
 * Printed to the job log only — unbounded text, never folded into the
 * report JSON artifact.
 */
function collectAppFailureDiagnostics(
  runner: Runner,
  kubeconfigPath: string,
  failingApps: readonly AppVerdict[],
  podIssues: readonly PodVerdict[],
  appConvergence: readonly AppConvergenceSnapshot[],
  log: (line: string) => void,
): void {
  const snapshotByName = new Map(appConvergence.map((a) => [a.name, a]));
  const namespacesLogged = new Set<string>();
  const logNamespaceEvents = (ns: string): void => {
    if (namespacesLogged.has(ns)) return;
    namespacesLogged.add(ns);
    const events = kubectl(runner, kubeconfigPath, ["-n", ns, "get", "events", "--sort-by=.lastTimestamp"], 20_000);
    log(`--- events in ${ns} ---`);
    log(events.stdout || events.stderr || "(no output)");
  };
  for (const app of failingApps) {
    const relevant = podIssues.filter((p) => p.isFailure && p.appName === app.name);
    log(`=== FAIL diagnostics: ${app.name} (${app.reason}) ===`);
    if (relevant.length === 0) {
      const snap = snapshotByName.get(app.name);
      const ns = snap?.destinationNamespace;
      log(`--- ${app.name}: no attributed pod issue; Application resources: ${JSON.stringify(snap?.resources ?? [])} ---`);
      // WP26: MEASURED (run 35954645236) that the generation/revision dump
      // below reads Healthy-by-the-book for cilium and weaviate (generation
      // == observedGeneration, currentRevision == updateRevision, every
      // replica Ready) while ArgoCD still reports the Application itself
      // Progressing -- so whatever ArgoCD's health verdict is reading, it is
      // NOT lagging workload-controller status. Dump the Application's own
      // full `.status.health` (its `message` field, which
      // `AppConvergenceSnapshot` does not carry, may name the resource or
      // reason gitops-engine's aggregation picked) and the last lines of the
      // application-controller's own log mentioning this app, to see ArgoCD's
      // reasoning directly rather than re-deriving it from workload state.
      const appHealth = kubectl(runner, kubeconfigPath, ["-n", "argocd", "get", "applications.argoproj.io", app.name, "-o", "jsonpath={.status.health}"], 20_000);
      log(`--- ${app.name}: full Application .status.health ---`);
      log(appHealth.stdout || appHealth.stderr || "(no output)");
      // MEASURED (run 35960112028): the official ArgoCD Helm chart runs the
      // application-controller as a StatefulSet, not a Deployment --
      // `logs deployment/argocd-application-controller` returned a flat
      // NotFound every time, so this workload's own reasoning was never
      // actually captured. Try both; log which one (if either) resolved.
      let controllerLogs = kubectl(runner, kubeconfigPath, ["-n", "argocd", "logs", "statefulset/argocd-application-controller", "--tail=3000"], 20_000);
      if (controllerLogs.status !== 0) {
        controllerLogs = kubectl(runner, kubeconfigPath, ["-n", "argocd", "logs", "deployment/argocd-application-controller", "--tail=3000"], 20_000);
      }
      const matchingLines = controllerLogs.stdout
        .split("\n")
        .filter((line) => line.includes(app.name))
        .slice(-60);
      log(`--- ${app.name}: application-controller log lines mentioning it (last 60 of ${String(matchingLines.length)} matched) ---`);
      log(matchingLines.length > 0 ? matchingLines.join("\n") : controllerLogs.stderr || "(no matching lines; controller may log by different key)");
      if (ns !== undefined) {
        const workloads = kubectl(runner, kubeconfigPath, ["-n", ns, "get", "pods,statefulsets,deployments,daemonsets", "-o", "wide"], 20_000);
        log(`--- workloads in ${ns} ---`);
        log(workloads.stdout || workloads.stderr || "(no output)");
        // gitops-engine's built-in StatefulSet/Deployment/DaemonSet health
        // check reads exactly these fields -- a `Progressing` Application
        // with every pod already Ready is most often `.metadata.generation`
        // outrunning `.status.observedGeneration` (the controller has not
        // caught up to the LAST spec write ArgoCD's own sync applied) rather
        // than anything a pod-level or `kubectl get -o wide` view shows.
        const revisionKinds: ReadonlySet<string> = new Set(["StatefulSet", "Deployment", "DaemonSet"]);
        for (const r of snap?.resources ?? []) {
          if (!revisionKinds.has(r.kind)) continue;
          const jsonpath =
            "generation={.metadata.generation} observedGeneration={.status.observedGeneration} " +
            "readyReplicas={.status.readyReplicas} replicas={.status.replicas} updatedReplicas={.status.updatedReplicas} " +
            "currentRevision={.status.currentRevision} updateRevision={.status.updateRevision}";
          const rev = kubectl(runner, kubeconfigPath, ["-n", r.namespace, "get", r.kind.toLowerCase(), r.name, "-o", `jsonpath=${jsonpath}`], 20_000);
          log(`--- ${r.kind}/${r.namespace}/${r.name} generation/revision fields ---`);
          log(rev.stdout || rev.stderr || "(no output)");
        }
        logNamespaceEvents(ns);
      }
      continue;
    }
    for (const issue of relevant) {
      const describe = kubectl(runner, kubeconfigPath, ["-n", issue.namespace, "describe", "pod", issue.name], 20_000);
      log(`--- describe pod ${issue.namespace}/${issue.name} ---`);
      log(describe.stdout || describe.stderr || "(no output)");
      const previous = kubectl(
        runner,
        kubeconfigPath,
        ["-n", issue.namespace, "logs", issue.name, "--all-containers", "--previous", "--tail=200"],
        20_000,
      );
      const usePrevious = previous.status === 0 && previous.stdout.trim().length > 0;
      log(usePrevious ? "--- logs --previous (crashed instance) ---" : "--- logs (no previous terminated container; current instance) ---");
      let podLogText: string;
      if (usePrevious) {
        podLogText = previous.stdout;
      } else {
        const current = kubectl(runner, kubeconfigPath, ["-n", issue.namespace, "logs", issue.name, "--all-containers", "--tail=200"], 20_000);
        podLogText = current.stdout || current.stderr || "(no output)";
      }
      log(podLogText);
      const hostLimit = hostLimitExhaustionNote(podLogText);
      if (hostLimit !== null) log(`${issue.namespace}/${issue.name}: ${hostLimit}`);
      logNamespaceEvents(issue.namespace);
    }
  }
}

function collectFailureDiagnostics(runner: Runner, kubeconfigPath: string, containerName: string, log: (line: string) => void): void {
  if (!existsSync(kubeconfigPath)) {
    log("no kubeconfig was ever fetched — nothing to diagnose via kubectl");
    return;
  }
  const commands: [string, string[]][] = [
    ["not-running pods", ["get", "pods", "-A", "-o", "wide", "--field-selector=status.phase!=Running"]],
    ["warning events", ["get", "events", "-A", "--field-selector=type=Warning", "--sort-by=.lastTimestamp"]],
    ["helm-controller jobs", ["-n", "kube-system", "get", "jobs", "-l", "helmcharts.helm.cattle.io/chart"]],
  ];
  for (const [label, args] of commands) {
    const result = kubectl(runner, kubeconfigPath, args, 20_000);
    log(`=== ${label} ===`);
    log(result.stdout || result.stderr || "(no output)");
  }
  const helmInstallLogs = kubectl(runner, kubeconfigPath, ["-n", "kube-system", "get", "pods", "-o", "name", "--field-selector=status.phase!=Running", "-l", "job-name"], 20_000);
  log("=== helm-install job pod names (fetch logs with kubectl logs) ===");
  log(helmInstallLogs.stdout);
  log("=== docker logs (tail) ===");
  log(runner.run("docker", ["logs", "--tail", "200", containerName]).stdout);
}

/**
 * Host-limit falsifier for the crash-loop diagnostics: a container that dies on
 * "too many open files" / a failed inotify watcher is NOT an application bug,
 * it is the HOST's `fs.inotify.max_user_instances` / `max_user_watches` (or an
 * fd rlimit) exhausted by the whole roster sharing one kernel -- MEASURED on
 * node-5b2dfa, where kubevirt `virt-handler` crash-looped with
 * "Failed to create an inotify watcher ... reason: too many open files"
 * (pkg/certificates/bootstrap/cert-manager.go:105) ~9 min after first boot.
 * Returns a one-line pointer at the single declaration of those limits when the
 * log text shows that signature, else null -- a null is "no such signature in
 * THIS text", never "the host limits are fine".
 */
export function hostLimitExhaustionNote(logText: string): string | null {
  if (!/too many open files|inotify (?:watcher|instance)|fsnotify watcher|limit for number of file watchers|ENOSPC.*watch|\bEMFILE\b/i.test(logText)) {
    return null;
  }
  return (
    "HOST LIMIT SIGNATURE: this log shows 'too many open files' / an inotify failure. That is the host's " +
    "fs.inotify.max_user_instances / max_user_watches (or fd limit) exhausted across the roster, not an " +
    "application defect -- see full-ai-cluster/k8s/node-tunables.json (applied on the NixOS host and, via " +
    ".github/actions/apply-node-tunables, on this runner)."
  );
}

export interface CrashLoopDiagnostic {
  readonly subject: string;
  /** `kubectl logs --previous` (the crashed instance) when available, else the current instance's — flagged in `previousAvailable`. */
  readonly logs: string;
  readonly previousAvailable: boolean;
  readonly describePod: string;
}

/**
 * WP19b (081M34QTS06087G0R0015D7X5W): stage 8's own `collectFailureDiagnostics`
 * equivalent — but that one only fires from a THROWN exception (stages 1-7);
 * stage 8 returns a verdict rather than throwing, so a CONTAINER_CRASHLOOP
 * finding had no root-cause evidence attached to it. Called ONLY when stage 8
 * is NOT_RECOVERED with at least one CONTAINER_CRASHLOOP issue, BEFORE the
 * `finally` block tears the container down — narrowly scoped to that one
 * category on purpose (an APP_NOT_HEALTHY/SECRET_DATA_CHANGED/PVC_REBOUND
 * issue names no crashing container to fetch logs for).
 */
function collectCrashLoopDiagnostics(
  runner: Runner,
  kubeconfigPath: string,
  issues: readonly PowerCycleIssue[],
  log: (line: string) => void,
): readonly CrashLoopDiagnostic[] {
  const diagnostics: CrashLoopDiagnostic[] = [];
  for (const issue of issues) {
    if (issue.category !== "CONTAINER_CRASHLOOP") continue;
    const parsed = parseCrashLoopSubject(issue.subject);
    if (parsed === null) {
      log(`WARNING: could not parse CONTAINER_CRASHLOOP subject "${issue.subject}" — skipping its diagnostics`);
      continue;
    }
    const { namespace, pod, container } = parsed;
    const previous = kubectl(runner, kubeconfigPath, ["-n", namespace, "logs", pod, "-c", container, "--previous", "--tail=200"], 20_000);
    // `--previous` fails (ExitCode!=0, "previous terminated container ... not found")
    // when the container has not yet been restarted enough times to have a
    // distinct previous instance, or that instance was already GC'd — fall back to
    // the CURRENT instance's logs rather than reporting nothing.
    const previousAvailable = previous.status === 0;
    const logsResult = previousAvailable
      ? previous
      : kubectl(runner, kubeconfigPath, ["-n", namespace, "logs", pod, "-c", container, "--tail=200"], 20_000);
    const describePod = kubectl(runner, kubeconfigPath, ["-n", namespace, "describe", "pod", pod], 20_000);
    const diagnostic: CrashLoopDiagnostic = {
      subject: issue.subject,
      logs: logsResult.stdout || logsResult.stderr || "(no output)",
      previousAvailable,
      describePod: describePod.stdout || describePod.stderr || "(no output)",
    };
    diagnostics.push(diagnostic);
    log(`=== stage 8 crash-loop diagnostics: ${issue.subject} (logs ${previousAvailable ? "--previous" : "current, --previous unavailable"}) ===`);
    log(diagnostic.logs);
    const hostLimit = hostLimitExhaustionNote(diagnostic.logs);
    if (hostLimit !== null) log(`${issue.subject}: ${hostLimit}`);
    log(`=== stage 8 crash-loop diagnostics: ${issue.subject} describe pod ===`);
    log(diagnostic.describePod);
  }
  return diagnostics;
}

function planSummary(plan: ReplicaPlan): RunReport["plan"] {
  return {
    clusterName: plan.clusterName,
    podCidr: plan.podCidr,
    serviceCidr: plan.serviceCidr,
    k3sVersion: plan.k3sVersion,
    image: plan.image,
    extraFlags: plan.extraFlags,
    applyOrder: plan.applyOrder,
    helmCharts: plan.helmCharts.map((h) => ({ name: h.name, namespace: h.namespace, chart: h.chart, version: h.version })),
    divergences: plan.divergences,
  };
}

// ─────────────────────────────── CLI ─────────────────────────────────────

/**
 * Render the per-app verdict table (WP1b spec item 5) as GitHub-flavoured markdown, for `$GITHUB_STEP_SUMMARY`.
 *
 * WP33: `resourceModeLine` is printed directly under the heading, on the empty
 * path too. Two runs of this table are only comparable if a reader can see the
 * envelope each one had, and the step summary is where most readers see it.
 * Optional so the pre-WP33 call shape still compiles; a caller that omits it
 * says so in the output (mode=unreported) rather than leaving a blank a reader
 * would fill in with an assumption.
 */
export function renderAppVerdictMarkdown(appVerdicts: readonly AppVerdict[], resourceModeLine?: string): string {
  const heading =
    "## first-boot replica: catalog convergence (stage 6)\n\n" +
    "`" + (resourceModeLine ?? "mode=unreported") + "`\n\n";
  if (appVerdicts.length === 0) {
    return `${heading}_no Application verdicts were produced — an earlier stage failed before stage 6 ran._\n`;
  }
  const sorted = [...appVerdicts].sort((a, b) => stringCompare(a.name, b.name));
  const healthy = sorted.filter((v) => v.verdict === "Healthy").length;
  const divergence = sorted.filter((v) => v.verdict === "DIVERGENCE").length;
  const fail = sorted.filter((v) => v.verdict === "FAIL").length;
  const rows = sorted
    .map((v) => `| \`${v.name}\` | ${v.sync} | ${v.health} | ${v.verdict} | ${v.reason.replaceAll("|", "\\|")} |`)
    .join("\n");
  return (
    `${heading}${String(sorted.length)} Applications: **${String(healthy)} Healthy**, ` +
    `**${String(divergence)} DIVERGENCE**, **${String(fail)} FAIL**\n\n` +
    `| Application | sync | health | verdict | reason |\n| --- | --- | --- | --- | --- |\n${rows}\n`
  );
}

/** Render stage 8's RECOVERED/NOT_RECOVERED(app, reason) verdict (WP19) as GitHub-flavoured markdown, for `$GITHUB_STEP_SUMMARY`. */
export function renderPowerCycleVerdictMarkdown(verdict: PowerCycleVerdict | undefined): string {
  const heading = "## first-boot replica: power-cycle recovery (stage 8)\n\n";
  if (verdict === undefined) {
    return `${heading}_stage 8 did not run — either \`--power-cycle\` was not passed or an earlier stage failed first._\n`;
  }
  if (verdict.verdict === "RECOVERED") {
    return `${heading}**RECOVERED** — every previously-Healthy Application, every seeded Secret, and every PVC binding survived the hard power-cut.\n`;
  }
  const rows = verdict.issues
    .map((i) => `| ${i.category} | \`${i.subject}\` | ${i.detail.replaceAll("|", "\\|")} |`)
    .join("\n");
  return (
    `${heading}**NOT_RECOVERED** — ${String(verdict.issues.length)} issue(s):\n\n` +
    `| category | subject | detail |\n| --- | --- | --- |\n${rows}\n`
  );
}

function currentGitBranch(runner: Runner, repoRoot: string): string | null {
  const result = runner.run("git", ["-C", repoRoot, "rev-parse", "--abbrev-ref", "HEAD"]);
  if (result.status !== 0) return null;
  const branch = result.stdout.trim();
  return branch === "" || branch === "HEAD" ? null : branch;
}

async function main(): Promise<void> {
  const { values: args } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      "dry-run": { type: "boolean", default: false },
      run: { type: "boolean", default: false },
      "target-revision": { type: "string" },
      "repo-url": { type: "string" },
      "k3s-image": { type: "string" },
      "container-name": { type: "string", default: "zeta-first-boot-replica" },
      "host-api-port": { type: "string", default: "16443" },
      keep: { type: "boolean", default: false },
      "with-longhorn-alias": { type: "boolean", default: false },
      // Stage 6's "serve the dev rung" override (WP1b). See `applyServeTreeOverride`
      // and `buildLaneTreeForProfile` (imported from argocd-health-test.ts) for what
      // this actually does; a rung name must be one `storage-profiles.ts` declares
      // (CI passes "dev"). Implies `--with-longhorn-alias`.
      "serve-tree": { type: "string" },
      // WP1b spec item 4: hold steady this long after convergence (or timeout) and
      // FAIL if any container's restartCount increases. 0 skips the soak.
      "soak-sec": { type: "string", default: "300" },
      "json-out": { type: "string" },
      "stage3-timeout-sec": { type: "string", default: "2400" },
      "stage4-timeout-sec": { type: "string", default: "900" },
      "stage567-timeout-sec": { type: "string", default: "600" },
      // WP33: apply the INSTALLED-DISK guest's own envelope (--cpus/--memory,
      // swap denied) so this lane can ask the constrained question the 90-minute
      // ISO lane otherwise has a monopoly on. Off by default; the default argv
      // is byte-identical to the pre-WP33 one, so no baseline in this file moves.
      constrained: { type: "boolean", default: false },
      // WP19: stage 8, an optional power-cycle recovery check after stage 7 —
      // SIGKILL the container, restart it, and verify the cluster converges
      // again with its data intact. Off by default (purely additive to
      // stages 1-7); CI's own workflow passes it.
      "power-cycle": { type: "boolean", default: false },
      "power-cycle-timeout-sec": { type: "string", default: "900" },
      "power-cycle-soak-sec": { type: "string", default: "300" },
    },
    strict: true,
  });

  const runner = new SpawnRunner();
  const targetRevision = args["target-revision"] ?? currentGitBranch(runner, REPO_ROOT) ?? "main";

  let plan: ReplicaPlan;
  try {
    plan = buildPlan({
      repoRoot: REPO_ROOT,
      targetRevision,
      ...(args["repo-url"] === undefined ? {} : { repoUrlOverride: args["repo-url"] }),
      ...(args["k3s-image"] === undefined ? {} : { imageOverride: args["k3s-image"] }),
    });
  } catch (e) {
    console.error(`plan construction failed: ${reason(e)}`);
    process.exit(2);
  }

  // WP33: resolve the constrained envelope BEFORE anything expensive starts, so a
  // refusal costs nothing and can never be mistaken for a convergence failure later.
  let resourceMode: ResourceMode = { mode: "unconstrained" };
  if (args.constrained === true) {
    try {
      resourceMode = { mode: "constrained", limits: resolveConstrainedLimits() };
    } catch (e) {
      console.error(reason(e));
      process.exit(2);
    }
  }

  if (args["dry-run"] || !args["run"]) {
    console.log("=== PLAN (dry-run) ===");
    console.log(`cluster: ${plan.clusterName}  podCidr=${plan.podCidr}  serviceCidr=${plan.serviceCidr}`);
    console.log(`k3s: ${plan.k3sVersion}  image=${plan.image}`);
    console.log(`extraFlags:`);
    for (const f of plan.extraFlags) console.log(`  ${f}`);
    console.log(`apply order (${String(plan.applyOrder.length)} manifests):`);
    for (const f of plan.applyOrder) console.log(`  ${f}`);
    console.log(`HelmChart CRs (${String(plan.helmCharts.length)}):`);
    for (const c of plan.helmCharts) {
      console.log(`  ${c.name} (ns=${c.namespace}) chart=${c.chart} version=${c.version} bootstrap=${String(c.bootstrap)}`);
    }
    console.log(
      resourceMode.mode === "constrained"
        ? `resource mode: constrained  cpus=${String(resourceMode.limits.cpus)}  memory=${String(resourceMode.limits.memoryMb)}m  (swap denied; derived from ci/qemu-full-install-test.ts)`
        : `resource mode: unconstrained  (no --cpus/--memory; the container gets the whole host)`,
    );
    console.log(`root-application -> repoURL=${plan.rootRepoUrl} targetRevision=${plan.rootTargetRevision}`);
    console.log(`DIVERGENCES from metal:`);
    for (const d of plan.divergences) console.log(`  [${d.id}] ${d.reason}`);
    if (!args["run"]) return;
  }

  if (runner.run("docker", ["info"], { timeoutMs: 15_000 }).status !== 0) {
    console.error("docker is not available/usable — cannot --run (use --dry-run to see the plan without it)");
    process.exit(2);
  }

  // ── Stage 6 "serve the dev rung" override (WP1b) ─────────────────────
  //
  // Built here (needs `git`/`tar`, not Docker, but is only worth paying for on
  // `--run`) and folded into `plan` BEFORE `runReplica` is called, so the
  // DIVERGENCES log line right below already reflects it — same divergences
  // list either way, no separate print path to keep in sync.
  const serveTreeProfile = args["serve-tree"] ?? null;
  let withLonghornAlias = args["with-longhorn-alias"] ?? false;
  let laneTreeManifests: string | undefined;
  if (serveTreeProfile !== null) {
    console.log(`[serve-tree] building lane tree for resource rung "${serveTreeProfile}" ...`);
    // THIS lane also runs the k3s bootstrap roster, which installs the COMMITTED
    // bootstrap HelmCharts -- no rung touches them. So a rung override on an
    // Application that adopts one of those releases would make the two owners
    // disagree, and on an immutable field ArgoCD can never sync: measured on
    // dispatch 36333824468, `spire/disk-dev` (512Mi) against the bootstrap's 5Gi
    // spire-server volumeClaimTemplate, "StatefulSet.apps is invalid: spec:
    // Forbidden" retried forever (081M3HYPQCR087G0R003C2VPRS). Those overrides are
    // skipped here and only here; the kind/k3d lanes install no bootstrap charts.
    // `adoption-immutable-fields.ts` renders both sides and is the falsifier.
    const skipOverrideIds = new Set(
      overridesOnAdoptedApplications(
        loadRungOverrides(loadResourceCatalogue().profiles),
        adoptionPairs(discoverBootstrapCrs(), discoverApplications()),
      ).map((o) => o.id),
    );
    const laneTree = buildLaneTreeForProfile(serveTreeProfile, targetRevision, { skipOverrideIds });
    if (laneTree === null) {
      // Unreachable: buildLaneTreeForProfile(profile, ref) only returns null when
      // profile === null, and serveTreeProfile is checked non-null just above.
      console.error("[serve-tree] internal error: buildLaneTreeForProfile returned null for a non-null profile");
      process.exit(2);
    }
    laneTreeManifests = laneTree.manifests;
    // "k3d" here is not a provider claim — first-boot-replica boots neither kind nor
    // k3d. It is the one input `rootDevCatalogExcludeGlobFor` reads to decide whether
    // Cilium already owns the CNI slot, and passing it forces that branch true, which
    // is the correct answer here: stage 2 already asserts a REAL Cilium, installed by
    // this replica's own k3s bootstrap roster, same as k3d always does.
    const excludeGlob = rootDevCatalogExcludeGlobFor("k3d");
    plan = applyServeTreeOverride(plan, {
      manifests: laneTree.manifests,
      repoUrl: laneTree.repoUrl,
      gitRef: laneTree.gitRef,
      excludeGlob,
    });
    // The dev rung's storage claims need the dev `zeta-block-replicated` binding
    // this replica would otherwise never apply; --with-longhorn-alias is redundant once
    // --serve-tree is given, so it is simply implied rather than requiring both flags.
    withLonghornAlias = true;
  }

  const scratchDir = mkdtempSync(join(tmpdir(), "zeta-first-boot-replica-"));
  console.log(`scratch dir: ${scratchDir}`);
  console.log(`DIVERGENCES from metal:`);
  for (const d of plan.divergences) console.log(`  [${d.id}] ${d.reason}`);

  const report = await runReplica({
    plan,
    runner,
    scratchDir,
    containerName: args["container-name"] ?? "zeta-first-boot-replica",
    hostApiPort: Number(args["host-api-port"] ?? "16443"),
    keep: args["keep"] ?? false,
    withLonghornAlias,
    stage3TimeoutSec: Number(args["stage3-timeout-sec"] ?? "2400"),
    stage4TimeoutSec: Number(args["stage4-timeout-sec"] ?? "900"),
    stage567TimeoutSec: Number(args["stage567-timeout-sec"] ?? "600"),
    soakSec: Number(args["soak-sec"] ?? "300"),
    resourceMode,
    ...(laneTreeManifests === undefined ? {} : { laneTreeManifests }),
    powerCycle: args["power-cycle"] ?? false,
    powerCycleTimeoutSec: Number(args["power-cycle-timeout-sec"] ?? "900"),
    powerCycleSoakSec: Number(args["power-cycle-soak-sec"] ?? "300"),
    pollMs: 10_000,
    log: (line) => console.log(line),
  });

  console.log(`\nresource envelope: ${report.resourceMode}`);
  console.log("\n=== STAGE VERDICTS ===");
  for (const s of report.stages) {
    const label = s.ok === true ? "PASS" : s.ok === false ? "FAIL" : "INCONCLUSIVE";
    console.log(`  [${label}] stage ${String(s.stage)} ${s.name} (${s.elapsedSeconds.toFixed(1)}s): ${s.detail}`);
  }

  // WP33: the envelope goes on the step-summary table too — see renderAppVerdictMarkdown.
  const verdictMarkdown =
    renderAppVerdictMarkdown(report.appVerdicts, report.resourceMode) +
    `\n${renderPowerCycleVerdictMarkdown(report.powerCycleVerdict)}`;
  console.log(`\n${verdictMarkdown}`);
  const summaryPath = process.env["GITHUB_STEP_SUMMARY"];
  if (summaryPath !== undefined && summaryPath !== "") {
    appendFileSync(summaryPath, verdictMarkdown, "utf-8");
  }

  if (args["json-out"] !== undefined) {
    writeFileSync(args["json-out"], JSON.stringify(report, null, 2), "utf-8");
    console.log(`\nfull report written to ${args["json-out"]}`);
  }

  process.exit(report.ok ? 0 : 1);
}

if (import.meta.main) {
  await main();
}
