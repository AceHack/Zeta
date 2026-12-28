# Cilium upgrade left every new pod in ContainerCreating (2026-12-27)

**Carved sentence:** a 28-chart bump merged as one commit, Argo CD rolled all of it
within two minutes, and the Cilium bump in it ships an Envoy bootstrap the agent
cannot serve, so the CNI refused every new pod.

## Chain

| # | Step | Evidence |
|---|------|----------|
| 1 | PR #18127 bumped 28 Helm charts at once, `cilium` 1.20.1 -> 1.20.6 | merged 22:12:40 local |
| 2 | Argo synced `cilium` at 03:13:32Z, then 16 more apps within 2 minutes | Application `operationState.finishedAt` |
| 3 | The agent and cilium-envoy restarted; 1.20.6 renders a bootstrap with separate `cdsConfig` / `ldsConfig` | `cilium-envoy-config` ConfigMap |
| 4 | The agent serves ADS only: Envoy logs `unknown service ...ClusterDiscoveryService`, gRPC status 12 | cilium-envoy log; upstream cilium/cilium#50179 |
| 5 | Endpoint regeneration waits on proxy policy that Envoy never acknowledges -> `initial endpoint generation` timeout, `429 TooManyRequests` from the endpoint API | cilium-agent log, kubelet `FailedCreatePodSandBox` |
| 6 | Every restarted pod stays ContainerCreating; ingress backends 502 | 46 pods stuck, flowdent.net 502 |

## Fix

`envoy.xdsMode: ads` in the cilium Application values. Then restart the cilium-envoy pod
(Envoy reads its bootstrap only at startup).

## Prevention (not done here)

Upgrading the CNI together with dozens of other charts leaves no way to tell which change
broke the cluster. Bump `cilium` in its own PR and merge it alone.
