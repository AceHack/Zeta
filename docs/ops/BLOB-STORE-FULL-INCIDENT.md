# The blob store filled, the WAL piled onto root, and the node tainted itself out of recovery

> **Carved sentence.** A fixed-size store with unbounded writers fills; when the store that holds the
> database backups fills, WAL archiving fails; Postgres then keeps every WAL segment forever; and if
> that WAL lives on `rancher.io/local-path` (which has no quota) it lands on the filesystem the kubelet
> evicts from. Each link was individually reasonable. The outage was the chain.

Measured on `node-5b2dfa`, 2026-12-19. The public endpoints (`flowdent.net`, `gitlab.flowdent.net`) were
down from about 2026-12-14. Companion to [`STORAGE-RELOCATION.md`](STORAGE-RELOCATION.md) and
[`NODE-DISK-HEADROOM.md`](NODE-DISK-HEADROOM.md), which describe the same hazard from the other side.

## The chain, with the evidence for each link

| # | Link | Evidence |
| --- | --- | --- |
| 1 | The blob store (one 20 GiB SeaweedFS volume) is shared by **five** writers and only the backups are bounded. | Per bucket (`weed shell` `s3.bucket.list`): `loki-chunks` 7.6 GB, `mimir-tsdb` 6.3 GB, `gitlab-registry` 2.7 GB, `zeta-backups` 2.8 GB (252 MB live), `gitlab-artifacts` 1.0 GB. Neither Loki nor Mimir had a retention setting; both default to keep-forever. |
| 2 | The volume filled (~2026-12-02). | Longhorn `actualSize` 21,430,267,904 of 21,474,836,480 bytes; SeaweedFS log: `No writable volumes and no free volumes left`. |
| 3 | WAL archiving to it failed; the first failure is `ContinuousArchiving=False` at 2026-12-02T02:05Z. | `barman-cloud-wal-archive` exit 4; `LastBackupSucceeded=False` at 02:45Z the same night. |
| 4 | Postgres kept every unarchived segment: `temporal-postgres` held **54 GB / 3,418 segments** for a 44 MB database. | `pg_wal/archive_status`: 3,415 `.ready`, 1 `.done`; ~288 segments/day (one per `archive_timeout`/activity) from Dec 2 to Dec 14. Postgres has no cap for archive-pending WAL; `max_slot_wal_keep_size` only bounds replication slots. |
| 5 | That WAL was on the node's **root** filesystem, declared `10Gi`. | `zeta-block-local` is `rancher.io/local-path`: no quota, so `size: 10Gi` is documentation. `/var/lib/zeta-local-storage` was on `/dev/nvme0n1p2` (root); the node never ran `zeta-local-storage-placement` (below). |
| 6 | Root fell under 10% free, so the kubelet set `DiskPressure` and tainted the node (2026-12-14T12:36Z). | `eviction-hard: nodefs.available<10%` (`/run/zeta/k3s-kubelet-reservations.yaml`). |
| 7 | **The taint blocks the pods that would fix it.** SeaweedFS, Longhorn's webhook and `cloudflared` were evicted or left Pending (120 pods) and could not be rescheduled. | `0/1 nodes are available: 1 node(s) had untolerated taint(s)` for 5d8h. |
| 8 | **Recovery needs more than "get back under the line".** k3s writes `evictionMinimumReclaim: 10%` for `nodefs` into its own generated kubelet defaults (`/var/lib/rancher/k3s/agent/etc/kubelet.conf.d/00-k3s-defaults.conf`; this repo sets only `eviction-hard`), so the condition cleared only above **~20%** free, not above 10%. | After freeing 4 GB (17% free) the kubelet kept logging `must evict pod(s) to reclaim ephemeral-storage`; it cleared at 20.7%. Verify the value on your node before relying on the number. |

## Why the placement safeguard did not save this node

The repository already contained the structural fix for link 5: `local-storage-placement.sh` puts
`/var/lib/zeta-local-storage` on the largest Longhorn data disk. This node never had it, for two
independent reasons, and both are the general hazard of an **upgraded** node:

* NixOS configuration is applied by `nixos-rebuild`, **not by Argo CD**. The node's running generation was
  built on 2026-10-02 (`/nix/var/nix/profiles/system-1-link`, the only generation) and the unit
  `zeta-local-storage-placement` did not exist on it (`systemctl status` -> *could not be found*) while
  `/etc/zeta` and every Argo-managed manifest moved on.
* Even with the unit, the script **refuses to place over a populated directory** and exits 0. That is the
  right behaviour (a bind mount would hide every volume) but it is silent unless someone greps the journal.

## What changed

| Layer | Change |
| --- | --- |
| Producers (git) | Loki `retention_period: 168h` with the compactor's `retention_enabled` + `delete_request_store`; Mimir `compactor_blocks_retention_period: 336h`. The two largest writers now expire, so the shared volume has a ceiling that is not its size. |
| Failure domain (node) | Relocate the populated local-path directory onto the data disk and run the placement unit, so unbounded local data can no longer evict pods from root. Procedure: [`STORAGE-RELOCATION.md`](STORAGE-RELOCATION.md#relocating-an-upgraded-nodes-local-path-directory). |
| Recovery (runbook) | The three steps below. |

### Recovery runbook (what actually works, in order)

1. **Get above ~20% free on `/`, not 10%.** Delete what is regenerable (`/var/lib/systemd/coredump`, old
   journals); if that is not enough, move a regenerable tree to a data disk and leave a symlink (a toolchain
   under `/home`, not a PV directory). Confirm with `kubectl describe node | grep -A1 DiskPressure`; the
   condition clears about five minutes after the threshold stops being met (`evictionPressureTransitionPeriod`).
2. **Let Longhorn come back, then grow the blob-store volume** (`kubectl -n object-store patch pvc ...`). A
   Longhorn admission webhook with no endpoints refuses PVC edits until `longhorn-manager` is Running; delete
   `status.phase=Failed` pods so the DaemonSets recreate theirs.
3. **Restart SeaweedFS after the volume grows** (`kubectl -n object-store rollout restart deploy/...`). It
   counts free volume slots at startup, so a resized volume still answers `No writable volumes and no free
   volumes left` until it restarts. `ContinuousArchiving` then returns to True by itself and the backlog
   drains at roughly 40 segments a minute.

## What this does **not** fix

* **A full blob store still stops backups first.** The retention above removes the usual cause; it does not
  bound the store against a new writer. The stock chart ships `KubePersistentVolumeFillingUp` and
  `NodeFilesystemSpaceFillingUp` (not verified to have fired here: the Prometheus history for the window was
  not inspected), but Alertmanager's only receivers are the placeholders
  `unrouted-REQUIRES-CONFIGURATION` / `watchdog-REQUIRES-DEADMANSSWITCH`
  (`kube-prometheus-stack/Application.yaml`), so nothing would have reached a person. A destination is an
  operator's choice and is not invented here.
* **Single-instance CNPG on local-path is still unbounded at the PV.** Relocation moves the failure domain off
  root; it does not give the volume a quota. A dedicated, enforced `walStorage` volume would, but CNPG
  creates it at cluster creation, so it belongs to a rebuild of `temporal-postgres`, not to this change.
* **The disk-pressure taint can still strand the pods that clear it.** With local data off root the
  situation that raised it is gone; tolerating the taint on infrastructure pods was considered and not done
  because a pod that runs on a full disk is the next eviction.

## A second, latent failure found during the recovery: k3s will not start when the NIC has two addresses

Restarting k3s for the relocation exposed a fault that had been waiting since the node last booted
(2026-11-24). `enp173s0` carries **two** IPv4 addresses (`192.168.1.136/24` listed first, `192.168.1.79/24`), the
single embedded-etcd member was registered on `.79`, and a fresh k3s start picks the first (`.136`). It then loops
forever on `Failed to test etcd connection: this server is not a member of the etcd cluster. Found
[...=https://192.168.1.79:2380], expect: ...=https://192.168.1.136:2380` with the API down. Any k3s restart or
reboot of this node would have done the same, unrelated to disk.

Restored with k3s's drop-in directory for the generated config (`K3S_CONFIG_FILE` points at
`/run/zeta/k3s-kubelet-reservations.yaml`, so the drop-in dir is `/run/zeta/k3s-kubelet-reservations.yaml.d/`, not
`/etc/rancher/k3s/config.yaml.d/`, which was ignored): `node-ip: 192.168.1.79`. **That lives in `/run` and is gone after a
reboot.** The durable choices are to pin `--node-ip` in `k3s-server.nix` from a declared address (an injection point,
the owner's decision) or to run `k3s server --cluster-reset` once onto whichever address is meant to be canonical.
Neither is done here; the node should not be rebooted before one of them is.
