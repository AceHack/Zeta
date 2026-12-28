# Helm chart currency — how far behind every pin is, and whether upstream is still alive

<!-- GENERATED FILE. Do not hand-edit: `bun src/Core.TypeScript/hygiene/report-chart-currency.ts --write` overwrites it. -->

**As of:** 2026-12-27T20:36:00Z — the instant `published-chart-versions.json` was last refreshed. Every age below is measured against that instant, not against the moment you are reading this, so this file is byte-reproducible from committed data.

**This is a report, never a gate.** Being behind is a standing condition, not a regression: 10 of 38 pins are behind upstream right now. A CI check on that would be red from birth and learned-to-ignore within a week. The blocking question — *does this pin resolve at all?* — is a different one and is answered on every PR by `src/Core.TypeScript/hygiene/audit-chart-target-revisions.ts`.

**Behind is not unmaintained.** A pure versions-behind metric reports the most dangerous dependency in this tree as the healthiest one, which is exactly what happened with `minio`: it is the only pin that is not behind, and only because upstream archived the repository. So the gap and upstream's publishing record are two separate columns, and a chart nobody has published in over a year reads `DORMANT`, not `CURRENT`.

## Headline

| | count |
|---|---|
| chart coordinates under `full-ai-cluster/k8s/applications` | 38 |
| behind upstream | 10 |
| …of those, crossing a **major** boundary | 8 |
| …of those, a `0.x` minor (breaking by semver convention) | 1 |
| at the newest version and upstream still active | 28 |
| **`DORMANT`** — at the newest version because upstream stopped publishing | 0 |
| upstream silent for over a year (any gap) | 0 |
| **`UNREACHABLE`** — the refresh could not reach the repository | 0 |
| pin upstream never published | 0 |
| publish dates unavailable (OCI registries carry none) | 4 |

## Every remote chart pin

| verdict | app | chart | pinned | pin published | newest stable | published | behind | bump | upstream |
|---|---|---|---|---|---|---|---|---|---|
| `BEHIND-MAJOR` | `kube-prometheus-stack` | `kube-prometheus-stack` | `88.6.3` | 2026-09-02 | `96.11.0` | 2026-12-26 | 126 | **MAJOR** | active 1d |
| `BEHIND-MAJOR` | `loki` | `loki` | `18.12.1` | 2026-09-04 | `22.8.0` | 2026-12-26 | 78 | **MAJOR** | active 1d |
| `BEHIND-MAJOR` | `temporal` | `temporal` | `0.59.0` | 2025-03-28 | `1.10.0` | 2026-12-18 | 30 | **MAJOR** | active 9d |
| `BEHIND-MAJOR` | `hindsight` | `hindsight` | `0.9.2` | ? | `1.4.1` | ? | 16 | **MAJOR** | unknown |
| `BEHIND-MAJOR` | `cockroachdb` | `cockroachdb` | `22.0.3` | 2026-08-28 | `23.0.4` | 2026-12-16 | 8 | **MAJOR** | active 11d |
| `BEHIND-MAJOR` | `external-secrets` | `external-secrets` | `2.10.0` | 2026-08-28 | `3.0.0` | 2026-12-18 | 6 | **MAJOR** | active 9d |
| `BEHIND-MAJOR` | `tempo` | `tempo` | `2.3.0` | 2026-08-25 | `3.2.2` | 2026-12-11 | 6 | **MAJOR** | active 16d |
| `BEHIND-MAJOR` | `redis` | `valkey` | `0.12.0` | 2026-09-02 | `1.1.1` | 2026-12-09 | 4 | **MAJOR** | active 18d |
| `BEHIND` | `spire` | `spire` | `0.24.2` | 2025-02-27 | `0.31.2` | 2026-12-22 | 22 | minor (0.x) | active 5d |
| `BEHIND` | `gitlab` | `gitlab` | `10.5.13` | 2026-12-15 | `10.7.0` | 2026-12-17 | 7 | minor | active 10d |
| `CURRENT` | `alloy` | `alloy` | `1.17.0` | 2026-12-14 | `1.17.0` | 2026-12-14 | 0 | -- | active 13d |
| `CURRENT` | `arc-controller` | `gha-runner-scale-set-controller` | `0.15.1` | ? | `0.15.1` | ? | 0 | -- | unknown |
| `CURRENT` | `arc-runner-set` | `gha-runner-scale-set` | `0.15.1` | ? | `0.15.1` | ? | 0 | -- | unknown |
| `CURRENT` | `argo-rollouts` | `argo-rollouts` | `2.44.2` | 2026-12-21 | `2.44.2` | 2026-12-21 | 0 | -- | active 6d |
| `CURRENT` | `argo-workflows` | `argo-workflows` | `2.0.23` | 2026-12-22 | `2.0.23` | 2026-12-22 | 0 | -- | active 5d |
| `CURRENT` | `argocd` | `argo-cd` | `10.20.14` | 2026-12-24 | `10.20.14` | 2026-12-24 | 0 | -- | active 3d |
| `CURRENT` | `cert-manager` | `cert-manager` | `v1.22.0` | 2026-12-17 | `v1.22.0` | 2026-12-17 | 0 | -- | active 10d |
| `CURRENT` | `cilium` | `cilium` | `1.20.6` | 2026-12-17 | `1.20.6` | 2026-12-17 | 0 | -- | active 10d |
| `CURRENT` | `cloudnativepg` | `cloudnative-pg` | `0.30.0` | 2026-12-10 | `0.30.0` | 2026-12-10 | 0 | -- | active 17d |
| `CURRENT` | `cnpg-barman-cloud` | `plugin-barman-cloud` | `0.9.0` | 2026-11-09 | `0.9.0` | 2026-11-09 | 0 | -- | active 47d |
| `CURRENT` | `dapr` | `dapr` | `1.19.3` | 2026-12-02 | `1.19.3` | 2026-12-02 | 0 | -- | active 24d |
| `CURRENT` | `forgejo` | `forgejo` | `17.3.5` | ? | `17.3.5` | ? | 0 | -- | unknown |
| `CURRENT` | `headlamp` | `headlamp` | `0.47.0` | 2026-12-22 | `0.47.0` | 2026-12-22 | 0 | -- | active 5d |
| `CURRENT` | `keda` | `keda` | `2.21.2` | 2026-12-15 | `2.21.2` | 2026-12-15 | 0 | -- | active 12d |
| `CURRENT` | `longhorn` | `longhorn` | `1.13.1` | 2026-12-15 | `1.13.1` | 2026-12-15 | 0 | -- | active 12d |
| `CURRENT` | `mimir` | `mimir-distributed` | `6.2.3` | 2026-11-30 | `6.2.3` | 2026-11-30 | 0 | -- | active 27d |
| `CURRENT` | `nats` | `nats` | `2.15.4` | 2026-12-21 | `2.15.4` | 2026-12-21 | 0 | -- | active 6d |
| `CURRENT` | `node-feature-discovery` | `node-feature-discovery` | `0.20.1` | 2026-10-23 | `0.20.1` | 2026-10-23 | 0 | -- | active 65d |
| `CURRENT` | `ollama` | `ollama` | `1.98.0` | 2026-12-17 | `1.98.0` | 2026-12-17 | 0 | -- | active 10d |
| `CURRENT` | `open-policy-agent` | `gatekeeper` | `3.24.0` | 2026-12-09 | `3.24.0` | 2026-12-09 | 0 | -- | active 18d |
| `CURRENT` | `openbao` | `openbao` | `0.30.9` | 2026-12-17 | `0.30.9` | 2026-12-17 | 0 | -- | active 9d |
| `CURRENT` | `opensearch` | `opensearch` | `3.11.0` | 2026-11-25 | `3.11.0` | 2026-11-25 | 0 | -- | active 31d |
| `CURRENT` | `openziti-controller` | `ziti-controller` | `3.4.2` | 2026-12-07 | `3.4.2` | 2026-12-07 | 0 | -- | active 20d |
| `CURRENT` | `sealed-secrets` | `sealed-secrets` | `2.22.0` | 2026-10-26 | `2.22.0` | 2026-10-26 | 0 | -- | active 62d |
| `CURRENT` | `seaweedfs` | `seaweedfs` | `4.59.0` | 2026-12-21 | `4.59.0` | 2026-12-21 | 0 | -- | active 6d |
| `CURRENT` | `spire-crds` | `spire-crds` | `0.6.1` | 2026-08-23 | `0.6.1` | 2026-08-23 | 0 | -- | active 126d |
| `CURRENT` | `trust-manager` | `trust-manager` | `v0.26.0` | 2026-10-27 | `v0.26.0` | 2026-10-27 | 0 | -- | active 61d |
| `CURRENT` | `weaviate` | `weaviate` | `17.9.1` | 2026-12-10 | `17.9.1` | 2026-12-10 | 0 | -- | active 17d |

## Rows that carry a caveat

- **`hindsight` / `hindsight`** (`full-ai-cluster/k8s/applications/hindsight/Application.yaml`) — OCI registries expose tags, not publish timestamps: /v2/<repo>/tags/list carries no `created` field, and reading one would cost a manifest fetch per tag. Publish dates for this coordinate are UNAVAILABLE, which is not the same fact as `published recently`.
- **`arc-controller` / `gha-runner-scale-set-controller`** (`full-ai-cluster/k8s/applications/arc-controller/Application.yaml`) — OCI registries expose tags, not publish timestamps: /v2/<repo>/tags/list carries no `created` field, and reading one would cost a manifest fetch per tag. Publish dates for this coordinate are UNAVAILABLE, which is not the same fact as `published recently`.
- **`arc-runner-set` / `gha-runner-scale-set`** (`full-ai-cluster/k8s/applications/arc-runner-set/Application.yaml`) — OCI registries expose tags, not publish timestamps: /v2/<repo>/tags/list carries no `created` field, and reading one would cost a manifest fetch per tag. Publish dates for this coordinate are UNAVAILABLE, which is not the same fact as `published recently`.
- **`forgejo` / `forgejo`** (`full-ai-cluster/k8s/applications/forgejo/Application.yaml`) — OCI registries expose tags, not publish timestamps: /v2/<repo>/tags/list carries no `created` field, and reading one would cost a manifest fetch per tag. Publish dates for this coordinate are UNAVAILABLE, which is not the same fact as `published recently`.

## Reading the columns

- **behind** — published **stable** versions strictly greater than the pin. Pre-releases are excluded from the count and from *newest stable*, because a pin sitting behind a release candidate is not behind anything an operator would deploy.
- **bump** — the compatibility boundary the newest version sits across. `**MAJOR**` and `patch` are not the same decision and deliberately do not share a column with the release count. `minor (0.x)` is called out separately because below `1.0.0` semver permits anything to change in a minor.
- **upstream** — days from upstream's most recent publish to the snapshot instant. `active` < 180d, `quiet` 180–365d, `**DORMANT**` ≥ 365d. The raw day count is printed beside the label so a reader who disagrees with the boundary can see the figure it came from.
- **`unknown`** — dates were never collected for that coordinate. OCI registries are the standing case: `/v2/<repo>/tags/list` returns tags with no timestamps, and reading one would cost a manifest fetch per tag. Unknown never renders as `active`.
- **`UNREACHABLE`** — the refresh could not reach the repository, so nothing here knows what upstream publishes. A check that did not run must never look like a check that passed.

## Scope, and where it stops

Every `spec.source` / `spec.sources[]` naming a remote chart under `full-ai-cluster/k8s/applications/**`, walked recursively. Deliberately out of scope, by name:

- **git-path sources** — `agent-memory`, `cdi`, `cilium-lb-ipam`, `cluster-hygiene`, `deepseek-coder`, `gmod`, `hat-system`, `headscale`, `kubevirt`, `orleans`, `platform`, `postgres-shared`, `qwen-coder`, `temporal-postgres`, `vllm`. These source a directory out of this repository and carry no chart version to be behind.
- **`full-ai-cluster/k8s/bootstrap/`** — the app-of-apps root and the bootstrap chart pins. The resolvability audit excludes them for the same reason and this report inherits its coordinate set unchanged, so the two always describe the same tree.

## How to regenerate, and what refreshes the data

```bash
# 1. Re-read every upstream index (network, weekly, chart-version-refresh.yml).
#    Writes BOTH snapshots from one pass -- versions and publish dates.
bun src/Core.TypeScript/hygiene/audit-chart-target-revisions.ts --refresh

# 2. Re-render this file from the committed snapshots (no network).
bun src/Core.TypeScript/hygiene/report-chart-currency.ts --write
```

Data: `src/Core.TypeScript/hygiene/published-chart-versions.json` · `src/Core.TypeScript/hygiene/published-chart-dates.json`.
Anchor (Beacon): this is dependency **currency** — the question `npm outdated` / `cargo outdated` / Dependabot answer for package manifests, and which ArgoCD answers for nothing, since an `Application` has no lockfile and no upgrade notion at all.
