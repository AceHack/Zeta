# GitLab Valkey after a hard shutdown: the repair is in the pod, not in a runbook

> **Carved sentence.** A power cut must never leave the GitLab Valkey unable to start. Whatever state the volume is in,
> the pod reads it on every start and either leaves it alone or cuts it back to the last good command, keeping a copy.

Where it lives: StatefulSet `gitlab-valkey` in `gitlab-runner.extraObjects` of
`full-ai-cluster/k8s/applications/gitlab/Application.yaml` (the `valkey` container's own startup script, before it execs the server). Falsifier:
`src/Core.TypeScript/cluster/gitlab-valkey-aof-self-heal.test.ts`.

## What happened (2026-11-24, hard power cut on the owner's node)

`gitlab-valkey-0` crash-looped on `Bad file format reading the append only file appendonly.aof.447.incr.aof`. Rails,
Sidekiq, the registry and the runner all depend on it, so GitLab stayed down until `valkey-check-aof --fix` was run by
hand on the volume.

The last 682 bytes of the incr file were NUL. The filesystem had extended the file but never written the data blocks, so
the tail was not a half-written command. Valkey's `aof-load-truncated yes` (the default) forgives only a cut-off final
command; NUL padding after a complete one is "bad file format" and the server refuses to start. Nothing in the pod
repaired it.

## The algorithm

The repair is level-triggered on every start of the Valkey container: its startup script reads the volume's state before
it execs `valkey-server` and acts on that state alone. It runs on a pod's first start and also when the kubelet restarts
a crashed container inside a retained pod. An init container would not do that, because Kubernetes does not rerun a
completed init container for an in-place app-container restart, so the server would keep retrying the same corrupt AOF.

| state of `/data/appendonlydir` | action |
|---|---|
| fresh: the directory is absent or holds no entry at all | nothing |
| valid: a manifest exists and `valkey-check-aof` accepts it | nothing, and nothing is written |
| repairable: unsafe, but a manifest exists and `--fix` makes it valid | copy the directory to `/data/aof-repair-backups/<UTC stamp>` (newest `KEEP_BACKUPS`, 3, kept), then `valkey-check-aof --fix` |
| unrepairable: still invalid after `--fix` (corrupt base or manifest), or files present with no manifest | the copy is already kept; the AOF directory is removed so the server starts empty |

Only a fresh volume skips the repair. Files with no manifest are never fresh: Valkey 7.2 reads a missing manifest as an
empty one and starts a new AOF, silently abandoning the persisted dataset (and a later rewrite may delete the orphan
files), so that state is backed up and moved aside like any other unrepairable one.

If the copy cannot be made (volume full) the container exits non-zero without starting the server and the AOF is left exactly as found: it never repairs
with no copy. Lost state in the last row is the Sidekiq queue and sessions; GitLab itself comes up.

## What bounds the loss

The server flags are pinned in the StatefulSet instead of inherited from the image: `--appendfsync everysec` (at most
about a second of writes), `--aof-use-rdb-preamble yes`, `--aof-load-truncated yes`, `--no-appendfsync-on-rewrite no`,
`--auto-aof-rewrite-percentage 100`, `--auto-aof-rewrite-min-size 64mb`, `--save "3600 1 300 100 60 10000"`. With the
AOF on, the RDB snapshot is not read at start; it is a second copy for a human. `terminationGracePeriodSeconds: 60` gives
a graceful stop time to flush.

## Start-up time

The repair runs before the server, so a large AOF adds check and copy time to the start (a copy and check of up to the 2Gi
volume cap, then the load). A `startupProbe` (the same `valkey-cli ping` as liveness and readiness, every 5 s, 240 failures
= 20 minutes) owns that window: until it succeeds the kubelet runs neither liveness nor readiness, so a slow repair on a
starved node is never killed by the liveness budget (20 x 10 s = 200 s) and restarted from scratch. After it succeeds,
liveness judges only a server that has already come up.

## After a restart that repaired something

```bash
kubectl -n gitlab logs gitlab-valkey-0 -c valkey --previous   # "AOF repaired" or "cannot be repaired" (drop --previous on the first start)
kubectl -n gitlab exec gitlab-valkey-0 -- ls -la /data/aof-repair-backups
```

Backups are kept inside the volume (2Gi) and are small (tens of MB). Delete old ones by hand if the volume fills.

## Shared `redis` Application (`valkey-helm` 0.12.0, namespace `redis`)

Updated as follow-up (2026-12-08): `full-ai-cluster/k8s/applications/redis/Application.yaml` now pins the same
durability directives in `valkeyConfig` and runs the same 4-state `aof-repair` script as an `extraInitContainers`
entry mounting `valkey-data` at `/data` (falsifier: `src/Core.TypeScript/cluster/redis-valkey-aof-self-heal.test.ts`).

Known chart boundary: unlike `gitlab-valkey` (where we own the StatefulSet YAML and run the repair inside the server
container's startup command), `valkey-helm` 0.12.0 does not expose a main-container `command`/`args` override. The
`extraInitContainers` repair covers every pod creation — including every hard node power cut, reboot, or reschedule —
but does not re-run on an in-place container restart inside a surviving pod.
