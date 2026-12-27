[... earlier output omitted: 3297 lines, 320623 characters dropped from the start ...]

Tests: bun test platform-controllers-requests.test.ts at the tip, 6 pass. Same file on the parent, 2 fail. Mutation to 12 percent fails (received 15845, greater than 15250). Zeroing metal headlamp fails. Not pushed.

Disclosed and still true: longhorn-manager no request; cilium-agent, envoy, operator, and hubble no request (the cilium pod 100m is init install-cni-binaries only); openbao unseal container no request; gitlab snapshot object equal to the parent.

CI: no check red on the tip and green on the parent. agencysignature (main tip) skipped on the tip and success on the parent. Soft. Lanes and live cluster checks were still in progress at grade time. test (TS hermetic) parent of that name was already a failure.

Auto-merge squash armed by maximdolphin. mergeable true, mergeable_state blocked. Not disarmed. Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17779 leftover unique @ ec8b4ab705ae73d9a139f3530235f1d971c18ab6 -- GRADE GO

Tip ec8b4ab705ae73d9a139f3530235f1d971c18ab6 is 1 parent. Parent 2fae3e1367b2ae386b8b22dc3febac3a45ce61bb. Stat +99/-61, 11 files. Live head 4ce20c77f8f34d62b124fadea866d40906528af9 is a merge of ec8b4ab7 and 1ccd3262 and was not graded.

Parent Application.yaml has no resources key. Chart 3.3.1 default renders the regular container ziti-controller as resources empty, and the init container has no resources. Tip Application.yaml:142-147 sets requests cpu 50m, memory 128Mi, limits memory 512Mi, no CPU limit. Chart deployment.yaml:114 names the one regular container. Lines 149-150 apply values.resources. Helm of the tip puts 50m/128Mi and the 512Mi memory limit on ziti-controller only. Init stays empty. Pod is Burstable.

Both rungs: snapshot dev :1115-1127 and metal :2445-2457, Deployment/ziti-controller 50m/128Mi, overlaid empty. Ungoverned row storage-profiles.json:1499-1501 is 50/128 at every profile. Parent row was 0/0.

Recomputed resourceTotal. Envelope 4000-1500=2500m, 15360-6144=9216Mi. Dev lane 40 apps: 1990m/9868Mi to 2040m/9996Mi. Dev cohort at metal: 8140m/16956Mi to 8190m/17084Mi. All 50 at metal: 13215m/27659Mi to 13265m/27787Mi. Delta is exactly +50m/+128Mi. Debt key storage-profiles.json:487 is now "dev memory 9996>9216" (parent was 9868>9216). Carried, not deleted, not forced under 9216. 780Mi over, 460m CPU spare. Rung gap single-node-budget.json:540 is metal@dev-lane=8190m/17084Mi>>2500m/9216Mi.

Tests: bun test of the six touched files at the tip, 563 pass, 5 fail, all five timed out at 5000ms. Re-run timeout 120000: those 5 pass. Mutation not pushed: parent Application.yaml vs tip ratchet fails at workload-steady-state-requests.test.ts:135. Parent catalogue vs tip ladder fails at storage-profiles.test.ts:1484 (expected 2040, received 1990).

CI: product SHA and parent both have 0 check runs. No tip-red and parent-green check.

Auto-merge squash armed by maximdolphin. mergeable_state blocked. Not disarmed. Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17780 leftover unique @ 5ddb8a06de2189b1b03a2e8e2d703e9d5e866ab8 -- GRADE GO

Prior GO @ 970ea49b53c8837b1ffa31781533c1553509addd stands for the pin body. This cell is the follow-up tip only.

Tip 5ddb8a06de2189b1b03a2e8e2d703e9d5e866ab8 is 1 parent. Parent f2ddf7a1303908501cc077c1910cacda64623805 is a merge of 970ea49b and 8df54dbd and was not graded. Stat +9/-3, 2 files. Live head ad19a83297e32bfbedbd7aff20b7ece09de8d6ed is a merge of 5ddb8a06 and 06bcef6a and was not graded.

Hunk deletes persistence.image busybox and keeps imageTag 1.38.0 (Application.yaml:213-218). Test expects persistence.image to be undefined at opensearch-chown-image-pinned.test.ts:48.

helm template of the new valuesObject: fsgroup-volume image busybox:1.38.0, runAsUser 0. Chart statefulset.yaml:252 defaults the name to busybox and appends imageTag. Not busybox:latest.

Scan: imagesInDocuments keeps only key image (image-footprint.ts:80). parseImageReference defaults an untagged name to latest (image-footprint.ts:118). Parent Application collected busybox, which is reference latest. The ledger has 1.36 plus a digest, not latest. Tip Application collected no image values. imageTag is not walked. The ledger also has no measured 1.38.0, so writing image busybox:1.38.0 would still be ledger-tag-missing. This commit writes no image key.

Tests: bun test opensearch-chown-image-pinned.test.ts at the tip, 2 pass. Putting image busybox back fails at line 48. Not pushed.

CI: 0 check runs on 5ddb8a06. Nothing is red on the tip and green on the parent.

Auto-merge squash still armed. mergeable_state blocked. Not disarmed. Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17773 leftover unique @ 28702a0aa25a16267c8d981fffd2b84704fd943e -- GRADE GO

Prior GO @ 283306ce46efe9a77e6778c69c238de40372db76 stands for the nginx-unprivileged body. This cell is the follow-up tip only.

Tip 28702a0aa25a16267c8d981fffd2b84704fd943e is 1 parent. Parent 9a697db1cc96e9ae392fab7ccbdb053e5c8dbfae is a merge and was not graded. Stat +7/-1, 1 file, lane-partition.test.ts only. No yaml, image, or probe change. Live head 382ec8605a9a97a514955c1485f7014d69fabfff is a merge of 28702a0a and 06bcef6a and was not graded.

Expectation is now expect(all.diskGib).toBeCloseTo(65.5, 2) at lane-partition.test.ts:427. Bun precision 2 means difference < 0.005. Recomputed priceSet: 26339217148 bytes times 2.67 / 1024^3 = 65.49592109877617 (125 images, 1 unmeasurable not summed). Absolute difference 0.004078901223834919, inside.

One more image of 20971416 compressed bytes is 0.05214817889034748 GiB and lands at 65.44377291988582, difference 0.056227080114183536, outside. Headroom is about 370420 compressed bytes. The window is not vacuous.

Test at the tip: the runner-bound case, 1 pass. Parent file still expects 65.55 at its line 421. Footprints are byte-identical. That case fails, received 65.49592109877617.

Image set versus pre-swap 6aac8b4d: platform dropped nginx:1.27-alpine (20971416 bytes) for docker.io/nginxinc/nginx-unprivileged:1.29-alpine, which mimir already listed and which was already sized at 23088694. Unique set loses one image and gains none. Comment rounds the delta as -0.0522; the exact delta is -0.05214817889034748.

CI: 0 check runs on 28702a0a. Parent still has derive the lane matrix in failure. Nothing is red here and green on the parent.

Auto-merge squash still armed. mergeable true, mergeable_state blocked. Not disarmed. Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17783 leftover unique @ 6d271ac37c33a6ff1f5c9eb9d0fde2e4ac5c51e3 -- GRADE GO

Tip 6d271ac37c33a6ff1f5c9eb9d0fde2e4ac5c51e3 is 1 parent. Parent ae12fe2e0d7e34834f78010b093e7efffc3c6345 is a merge of product body 9195d12b and a6209f1b and was not graded. Stat +1/-1, 1 file, observability-service-roster.json. The only hunk is tempo valuesHash 03ea652d to b1ff3705. Live head 6274cc6c1a17b8ac7969509f5d97cb3f7fad47dd is a merge of 6d271ac3 and 74fbc324 and was not graded.

Product body 9195d12bcb05e70285d186541f86e3958323ec23 vs parent 8df54dbd is +90/-3, 6 files. Those paths are absent from the 6d271ac3 diff. Blob SHAs match, so the probes graded here are the product body.

Formulas: stall is (failureThreshold-1)*period+timeout (liveness-kill-budget.ts:146-153). Kill is initialDelay+(failureThreshold-1)*period (:100-108). Floor compare is strict < (:407). Startup is required when liveness exists, no startup probe, and kill < 120 (:218-225).

Helm of the pinned charts:
- redis / redis-valkey, floor 50 (:371). Parent stall 21, kill 20. Tip Application.yaml:96-100. Stall 55, kill 50. Startup exists, so the 50s kill is not flagged.
- tempo / tempo, floor 100 (:372). Parent stall 25, kill 50. Tip failureThreshold 12. Stall 115, kill 140. No startup. 140 is not under 120.
- operator / kube-prometheus-stack, floor 100 (:373). Parent stall 21, kill 20. Tip Application.yaml:193-197. Stall 115, kill 125. Clears 120.
- node-exporter, floor 100 (:374). Application.yaml:198-202. Stall 115, kill 125. Clears 120.
- kube-state-metrics, floor 60 (:375). Parent stall 25, kill 25. Tip failureThreshold 8. Stall 75, kill 75. Pre-existing startup probe, so 75 under 120 does not flag.

Allowlist: tempo, kube-prometheus-stack, and node-exporter removed. Kills 140, 125, and 125 are not under 120. Floors 12 before, 17 after. The test uses the array length, not a literal 17.

Tests: the floor suite, 5 pass. Parent helm renders fail all five floors. Mutation redis liveness failureThreshold 6 to 3: stall 25, red against floor 50. Not pushed. The 50-app catalog test was not run.

Hash of the tip tempo Application is sha256:b1ff37054fae0d9a4bdda8da7cad35fd6aa2dd0674602d0cb8fddd8a7b186e8e. Parent Application is sha256:03ea652daf6f33d513c58c96fb4a4702549ca996f0904ab221ed4caedb18c8a5. Putting the old hash back is STALE.

CI: 0 check runs on 6d271ac3. Nothing is red on the tip and green on the parent.

Auto-merge squash armed. mergeable true, mergeable_state blocked. Not disarmed. Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17786 leftover unique @ 9a099142d6f4561dec616d19605b08f585ffe568 -- GRADE GO

Tip 9a099142d6f4561dec616d19605b08f585ffe568 is the live head and is not a merge. Parent 06bcef6a6fbef5649c12edba4e23ae3fe1937fc9, parent count 1. Stat +98/-0, 4 files. PR base main is 3c69360, not the parent.

Parent values omit kubeScheduler, kubeControllerManager, kubeEtcd, and kubeProxy. Chart 88.6.3 defaults those enabled true. Tip Application.yaml:192-199 sets all four enabled false. Chart pin 88.6.3 is unchanged.

The chart reads those keys. Service and ServiceMonitor templates gate on the component enabled flag. The Down alerts sit inside the same flag: KubeSchedulerDown, KubeControllerManagerDown, KubeProxyDown, and etcdMembersDown.

helm template of 88.6.3: parent 122 docs, tip 105. The four Down alerts go 1 to 0 each. 17 objects leave (4 ServiceMonitors, 4 Services, 5 PrometheusRules, 4 Grafana ConfigMaps). 19 unique alert names (21 occurrences) leave, all from those four components. No unrelated alert leaves. The claimed 4 to 0 under-counts the 19 names.

Tests: bun test kps-k3s-absent-targets.test.ts at the tip, 5 pass. Same file on parent values, 1 pass and 4 fail. Mutation kubeProxy.enabled true: 4 pass, 1 fail. k3s-server.nix:160 has --disable-kube-proxy. Scheduler, controller-manager, and etcd are only values-flag checks. The in-process sentence at k3s-server.nix:232-234 is not asserted.

CI about 1:10 AM ET: tip 116 runs, 19 still in progress, 0 failures. Parent lint failure is skipped on the tip. agencysignature (main tip) skipped on the tip and success on the parent. Nothing is red on the tip and green on the parent.

Auto-merge squash armed. mergeable true, mergeable_state blocked. Not disarmed. Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17789 leftover unique @ 595bc1f76946fb0be7cd42a593d17396da649135 -- GRADE GO

Tip 595bc1f76946fb0be7cd42a593d17396da649135 is the live head and is not a merge. Parent 5b10b864535d8b06e5248bc343ef848722d67943, parent count 1. Stat +583/-468, 7 files, 1 commit. PR base main is 9465fc54, not the parent, still mergeable.

Files: docs/CHART-CURRENCY.md +41/-41; cnpg-postgres-ha-example.test.ts +9/-2; chart-currency.baseline.json +6/-0; published-chart-dates.json +422/-387; published-chart-versions.json +74/-38; workitem +17; event +14. No liveness-floor files in the diff.

cnpg-postgres-ha-example.test.ts:90 asserts password-shaped keys at every depth equal []. The walker is lines 84-89. The shape is a key containing password or passwd, any case. The old string-absence gate is gone. Nested spec.affinity.probe.deep.password fails at line 90 with received ["password"]. Nested note passes.

All 37 fetchedAt values moved from 2026-09-22T06:39:49Z to 2026-10-01T05:11:53Z (8 days 22 hours). CHART-CURRENCY.md As-of moved with them. published-chart-dates.json gained newer publish timestamps, including 2026-10-01. audit-chart-target-revisions with no refresh exited 0. --drift exited 1 with 0 errors, 23 standing minor/patch warnings, and no snapshot-stale. --check exited 1 only on Windows backslashes the parent already had. CI does not run --check.

chart-currency.baseline.json:49-52 carries tempo. Reason at line 50: 3 releases behind, 2.3.0 to 3.1.0, MAJOR, published 2026-09-30, not yet measured. liftsWhen at line 51: the 3.x changelog is read against the tempo valuesObject and the observability roster is refreshed, filed as its own change. Still BEHIND-MAJOR. Newest in the table is 3.1.0, not 3.0.0.

Tests: bun test of the CNPG example and report-chart-currency.test.ts, 59 pass. Nested password fails at line 90. Nested note passes. Not pushed.

CI: no tip failure. Hygiene lint is success on the tip and failure on the parent. agencysignature (main tip) skipped on the tip and success on the parent. Nothing is red on the tip and green on the parent.

Auto-merge squash armed. mergeable true, mergeable_state blocked. Not disarmed. Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17791 leftover unique @ 75700878bd55338bf99069727d379347558c85ab -- GRADE GO

Graded 75700878bd55338bf99069727d379347558c85ab only. One parent, 2c0049555f4ec2cec75f09d98a02c7832dab7735, a merge of 6ecdf71 and main 0249a2b5, not graded. Tip-only 3 files, +27/-8. Live head 90b9c8234dca6f98ff0bb9dfbf44c715b5ea28ec is a merge of this tip and main 056dc53e and was not graded. Its message records a conflict in cnpg-postgres-ha-example.test.ts. If that resolution is what should ship, it needs its own grade. 6ecdf71 was not graded.

Product at this tree, unchanged by the tip: postgres-shared Application path full-ai-cluster/k8s/applications/postgres-shared (Application.yaml:105), wave "5" (Application.yaml:96), syncPolicy.automated (Application.yaml:113), instances 1 (cluster.yaml:17). Root include matches it (root-application.yaml:38). The #17767 template stays under k8s/examples and is not a second copy Argo applies.

Plugin chart plugin-barman-cloud 0.8.1 (cnpg-barman-cloud/Application.yaml:62-63). helm template renders Service barman-cloud with cnpg.io/pluginName barman-cloud.cloudnative-pg.io.

Both clusters archive WAL. isWALArchiver true at postgres-shared/cluster.yaml:80 and temporal/postgres/cluster.yaml:48. Daily ScheduledBackup "0 30 2 * * *" and "0 45 2 * * *" to s3://zeta-backups/postgres. pgBackup actions are only Read, Write, and List on zeta-backups (internal-secret-seeding.yaml:978), written as postgres-backup-s3 into both namespaces.

Tip tests: positive bootstrap keys (postgres-shared-cluster.test.ts:164-165, cnpg-postgres-ha-example.test.ts:85-86). PG_SECRET lines must be draw, tmpfs-file, or identities-document (postgres-shared-cluster.test.ts:322-332). Observability empty-state mutation also removes postgres-shared/podmonitor.yaml (audit-observability-chain.test.ts:625).

Arity lint exit 0. Three tip test files passed, except one unrelated observability case that timed out under load and passed alone. Mutation: removing postgres-shared/scheduledbackup.yaml went red. Inserting echo "$PG_SECRET" went red as UNEXPECTED. Both restored. Not pushed.

CI on the tip: 6 runs, 2 success, 4 in progress, 0 failure. No check red on the tip and green on the parent. Squash auto-merge armed. mergeable true, mergeable_state blocked. Not disarmed.

Hard fails: none. Softs: CI in progress, auto-merge armed, blocked, no live operator run, ungraded merge of main, plugin discovery unproven, SeaweedFS barman path unproven, backups share node and disk.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17792 leftover unique @ ae37feb6be406ed9d03410c340e4372a387e64fe -- GRADE GO

Graded ae37feb6be406ed9d03410c340e4372a387e64fe only. It is the live head and is not a merge. One parent, 0249a2b5a70d1be74680b97342febf5158465a12. Stat +1000/-236, 21 files. The #17781 GO on b30b01525181ec367185386d6565c8e3f5e7aac1 stands and was not re-graded. This grade is the rebase only.

Nine apps, 23 containers, requests only, no limit quantities. cert-manager 3, trust-manager 1, sealed-secrets 1, external-secrets 3, argo-rollouts 2, argo-workflows 2, headlamp 1, dapr 5 (scheduler x3 pods with ha false), spire 5. Snapshot non-hook workloads are 21 because spire's 5 containers are 3 workloads. cert-manager startupapicheck Job stays 0/0 and the new test exempts it.

Recomputed resourceTotal, not the old 14015 figure. Allocatable 15250m (16000-500-250). Parent metal roster 13265m / 27787Mi. Tip roster 14065m / 29763Mi (+800m / +1976Mi). Dev 2040m/9996Mi to 2435m/11396Mi. 5% gate Math.ceil(15250*5/100)=763m, sum 14828m, spare 422m, fits. Prose says 762 and 14827/423, 1m under the ceil, still fits. 12% is 1830m, total 15895m, over by 645m, so the drop is necessary. Parent plus 12% is 15095m, spare 155m.

bun test src/Core.TypeScript/cluster/platform-controllers-requests.test.ts at the tip: 6 pass. Copied onto parent 0249a2b5: fails (42 BestEffort lines, not the claimed 13; percent 12). Mutated tip percent to 12: fit gate fails Received 15895 > 15250. Restored. Not pushed.

Disclosed gaps still true: longhorn-manager, cilium agent/envoy/operator/hubble, openbao unseal sidecar. Gitlab snapshot JSON-equal to the parent on both profiles. Dapr scheduler still 3 with ha false. Spire pod totals equal the priced containers; no limits, so pods stay Burstable.

CI at observation: tip 117 checks, no red. agencysignature (PR body) success; (main tip) skipped. In progress: lanes 1-6, live kind/k3d, TS hermetic. Parent has hygiene lint and TS hermetic red; those are skipped or in progress on the tip, not red on the tip and green on the parent.

Squash auto-merge armed. mergeable true, mergeable_state blocked, draft false. Not disarmed. Not merged. Live main is 1c87a255, three commits past 0249a2b5, and the PR is still reported mergeable. A rebase onto 1c87a255 would be a new SHA.

Hard fails: none. Softs: CI in progress, no completed live run, squash auto-merge armed, blocked, main moved but mergeable, disclosed not-done list, dapr x3, empty startupapicheck Job, prose 762 vs ceil 763, stale "13 workloads" (actual 21 x 2), one stale debt key `dev memory 9996>9216` beside an updated 11396 cite.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17791 leftover unique @ bb6d6fe67ff09a284ecf07d5d11b23bc93d20816 -- GRADE GO

Graded bb6d6fe67ff09a284ecf07d5d11b23bc93d20816 only. It is not a merge. One parent, 90b9c8234dca6f98ff0bb9dfbf44c715b5ea28ec, a merge of 75700878 and main 056dc53e, not graded. The GRADE GO on 75700878 stands and was not re-graded. Tip-only 2 files, +26/-5: docs/CHART-CURRENCY.md and published-chart-versions.json.

Live head is not this SHA. cee71085bc3ada2e3ea60ea854363ee2588e9f94 is a merge of this tip and main 76b3fa1d and was not graded. Conflicts named in that merge: single-node-budget.json and storage-profiles.test.ts.

published-chart-versions.json:3346-3352 adds plugin-barman-cloud, newest 0.8.1, fetchedAt 2026-10-01T05:11:53Z, the same instant already on every other entry. No other pin moved. Matches cnpg-barman-cloud/Application.yaml:62-63, targetRevision 0.8.1. CHART-CURRENCY.md goes from 37 to 38 pins, marks cnpg-barman-cloud CURRENT at 0.8.1 (line 60), and lists postgres-shared as a git path (line 89). As-of stays 2026-10-01T05:11:53Z. Publish date is ?, disclosed.

audit-chart-target-revisions exits 0 at the tip (38 of 38). Parent snapshot has no entry and exits 1 with [roster-entry-missing]. Deleting only the new entry also exits 1. Restored. Not pushed.

CI on this SHA: 3 success, 3 in progress, 0 failure. Parent cross-verify (chart-target-revisions) is red, with no run of that check on the tip. Nothing is red on the tip and green on the parent. Squash auto-merge armed. mergeable true, mergeable_state blocked. Not disarmed.

Hard fails: none. Softs: CI in progress, auto-merge armed, blocked, parent reds with no tip run, live head is a later ungraded merge, disclosed missing publish date.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17867 leftover unique @ 21bb1428e595624b8ef671a56347b6ddc8365371 -- GRADE HOLD

Tip 21bb1428e595624b8ef671a56347b6ddc8365371. Parent count 1. Parent cc31886dad379703840106ed4624cf366f809e6f. Not a merge. Tip-only +182/-3, 3 files: full-ai-cluster/k8s/applications/cluster-hygiene/node-lan-hosts.yaml (+86/-2), src/Core.TypeScript/cluster/node-lan-hosts-relay.test.ts (+95/-0, new), src/Core.TypeScript/cluster/node-lan-hosts.test.ts (+1/-1). Live head a46657806cfce55ea318b47081328245a9283f60 is a merge of 21bb1428 and beb4cd0f and was not graded. beb4cd0f was not graded. Squash auto-merge armed. mergeable_state blocked. Not disarmed.

Hard fail: node-lan-hosts.yaml:268-270 grants create on every Service in zeta-node-hosts with no resourceNames. The comment at :257 says write only https-relay. get/patch/update at :266-267 are name-scoped to https-relay. create is not. node-lan-hosts-relay.test.ts:27-33 only checks the rule whose verbs include patch. Widening that create rule to create, delete, and deletecollection stayed 4 pass / 0 fail.

Holds. Dynamic LoadBalancer discovery, not five hardcoded IPs: yaml:128-132. :443 exclusion: yaml:130-131. Mutation red (192.168.1.240 included). Failed listing keeps the last set: yaml:145-155. Mutation red (applied externalIPs: [""]). Service https-relay externalIPs: yaml:150-153. ClusterRole list-only: yaml:235-242. Removing resourceNames from get/patch/update went red. api hostname tweak: node-lan-hosts.test.ts:37-40 (assertion /api/ to /\bapi[.-]/). Tests at the tip: relay 4 pass, node-lan-hosts.test.ts 9 pass, 13 pass / 0 fail / 40 expect(). CI: zero check runs on 21bb1428. Parent cc31886 reds are gate (required) and test (TS hermetic) only, with no run on the tip. Not tip-red/parent-green.

Softs. Live-run prose (five addresses answer :443; api.flowdent.net from 8 regions) is not in the tree. Reboot / nixos-rebuild unproven. No CI on this SHA. relay_ips has no pipefail; the keep-last mutation still went red. jsonpath reads .ip only.

Path to GO: ship https-relay as a manifest, delete the create rule, and make every write verb require resourceNames [https-relay]. Do not land through merge a4665780.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17871 leftover unique @ e28194cbd4542723e83dbab7f5c83369da32abab -- GRADE GO

Tip e28194cbd4542723e83dbab7f5c83369da32abab. Parent count 1. Parent 49f8a9e62090c9eace4cb81e582bfb7d7a066025. Not a merge. Tip-only +443/-47, 4 files: docs/ops/GITLAB-UPGRADE.md (+21/-1), full-ai-cluster/k8s/applications/gitlab/Application.yaml (+1/-1), src/Core.TypeScript/cluster/argocd-health-test.ts (+2/-2), src/Core.TypeScript/cluster/inert-valuesobject-keys.schema.json (+419/-43). Live head 879c8ec8851755b4b2514dcc275ffa3e85880b1d is a merge of e28194cb and 0f600e61 and was not graded. Squash auto-merge armed. Not disarmed.

Chart pin Application.yaml:16 is targetRevision 8.11.8 (parent 8.8.7). Plan row GITLAB-UPGRADE.md:24 is hop 2, GitLab 17.11.7 / chart 8.11.8. helm template: appVersion v17.8.7 to v17.11.7; webservice, sidekiq, toolbox, workhorse, gitaly v17.11.7; shell v14.42.0; registry v4.19.2-gitlab; runner alpine-v17.9.1; redis 7.2.4-debian-12-r9. Parent tree is the from-version.

Guard gitlab-upgrade-path-guard.ts:243-254, unchanged in this commit. Ran against base 49f8a9e6. Exit 0 PASSED. Mutations: target 9.0.0 FAILED (latest 8.11.x first); target 9.2.8 FAILED the same way; target 8.7.0 FAILED as a downgrade at line 251. In-cluster hook stays off (Application.yaml:217).

Hop-1 measured log changed at GITLAB-UPGRADE.md:104-126. Reason-truth argocd-health-test.ts:556-557 cites gitlab 8.11.8. Inert-valuesobject-keys snapshot matches a live foldChart of chart 8.11.8 (3617 literal, 890 open, 4 dynamic). maxSurge 0 is in values and render. Replica floor is 1.

CI: zero check runs on e28194cb. Parent 108 runs: 102 success, 4 skipped, 1 in progress (test TS hermetic), 1 cancelled (core-smoke). Nothing red on the tip and green on the parent.

Hard fails: none. Softs: no CI on this SHA; 3-minute line is PR body / hop-1 log; webservice and sidekiq maxReplicas 2 (Application.yaml:843,847); stale redis 6.2.16 comment at Application.yaml:914-920 is not in the diff, render is 7.2.4; registry tag is v4.19.2-gitlab.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17872 leftover unique @ fb1b4ecfe2b3fc47982e82eadcac36fd4e2e221c -- GRADE HOLD

Tip fb1b4ecfe2b3fc47982e82eadcac36fd4e2e221c. Parent count 1. Parent 0f600e6197775566f5aa38fe8efaa17d4e2ecdde. Not a merge. Tip-only +392/-56, 6 files: node-lan-hosts.yaml (+157/-15), image-source-provenance.json (+32/-32), node-lan-hosts-edge.test.ts (+184/-0), node-lan-hosts-relay.test.ts (+4/-1), node-lan-hosts.test.ts (+14/-7), rendered-resource-requests.baseline.json (+1/-1). Live head is this tip and was graded. Merge-ref 1024259221 was not graded. Squash auto-merge armed. Not disarmed.

Hard fail: image-source-provenance.json marks nine still-pinned GHCR images packagePresence absent / sourceVisibility unknown at resolvedAt 2026-10-02, and the file comment at line 2 says each row is an anonymous-pull measurement. This commit does not change image-source-provenance.ts and has no refresh output. The nine: arma-reforger, actions-runner, steamcmd, headscale (also loses sourceRepo and sourceEvidence), zeta-bao-unseal, zeta-orleans-silo, zeta-platform-controller, zeta-portal, vectorize-io/hindsight. Tag HTTP codes stay 200. hat-system-operator was already absent on the parent.

The cutover holds. haproxy:3.0-alpine at node-lan-hosts.yaml:235-236. SNI to be_api else TCP passthrough (:288-294). Hop 127.0.0.1:$TERM_PORT send-proxy-v2 (:300). del-header X-Forwarded-For then option forwardfor (:306-307). emptyDir Memory (:107-110). Failed read keeps the previous set (:162-184). Reload only after haproxy -c (:328-340). Role get only on flowdent-api-tls and flowdent-api-staging-tls in zeta-platform (:402-412). Tests 22 pass. Five mutations each 7 pass / 1 fail: XFF, failed-read clear, reload without -c, third secret name, abns@. CI: no tip check failed; nothing red on the tip and green on the parent. agencysignature (main tip) skipped on the tip, success on the parent.

The unscoped services create from #17867 is still at node-lan-hosts.yaml:384-386. This tip did not add it. Not this hold.

Softs: live-run prose not in the tree; loopback 127.0.0.1:18443 matches the bind; header :23-28 still describes socat; commit message says the socat ledger row was left, the diff removes it.

Path to GO: revert the nine ledger rows to found/public, restore headscale sourceRepo and sourceEvidence, keep the socat removal and the haproxy not-ghcr row.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17871 leftover unique @ 4a5ab53d5db62f03bf6a0d9ab22cc563941db9e1 -- GRADE GO

Tip 4a5ab53d5db62f03bf6a0d9ab22cc563941db9e1 is the live head. One parent 879c8ec8851755b4b2514dcc275ffa3e85880b1d. Not a merge. Tip-only +10/-1, 2 files: full-ai-cluster/k8s/applications/gitlab/Application.yaml and src/Core.TypeScript/cluster/upgrade-only-hook-first-sync.test.ts. Prior GO on e28194cb stands. Merge-ref 6f4fb667 not graded. Parent merge 879c8ec8 not graded.

Hop pin unchanged: Application.yaml:16 targetRevision 8.11.8.

redis.metrics.startupProbe at Application.yaml:1001-1007: enabled true, failureThreshold 30. Helm render of chart 8.11.8: periodSeconds 10, initialDelaySeconds 10, timeoutSeconds 5. Startup window 300s. Liveness kill budget 50s. Deleting the block re-renders startup null.

upgrade-only-hook-first-sync.test.ts:162-164 pins https://docs.gitlab.com/ and #upgrade-paths. bun test 9 pass, 0 fail. Restoring /ee/update/ pin: 1 fail, 0 pass.

Significant soft: no test asserts the probe. Deleting it left that test green.

CI: tip 70 success, 20 skipped, 15 in progress, 1 neutral, zero completed failures. No check red at the tip and green on the parent. agencysignature (main tip) skipped on both. mergeable_state blocked. Squash auto-merge left armed.

Hard fails: none.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17874 leftover unique @ e6356d9a47ae320435cf3eee2e10b8c547e87e45 -- GRADE HOLD

Tip e6356d9a47ae320435cf3eee2e10b8c547e87e45 is the live head. One parent 95e1606bd9be9bf74be23bb068d941250979cf0b. Not a merge. Tip-only +12/-7, 4 files. Merge-ref 77dd8b8a not graded. Parent 95e1606b is a merge of 9f2b8c27 and main 2c0d1e49 and was not graded. Verdict is the tip tree against main (+985/-12, 22 files).

Holds: node-public-https.nix:36-38 TCP 443 only; common.nix:302 firewall on; no allowedTCPPorts adds 80. public-hosts.nix:45-48 loopback gitlab. and registry. at 127.0.0.1. k3s-process-protection.nix:241-244 image-gc 75/65 and container-log-max-files 3, both roles. operator-sudo.nix:48-62 sshAgentAuth default false. installer-parity.test.ts:233 NOPASSWD mutation went red. zeta-install.sh:6158-6163 router note. Relay expects at installer-parity.test.ts:156-157 went red when EDGE_PORT and be_gateway were broken. bun 35 pass, 0 fail.

Hard fail: installer-parity-eval-test.nix:100 throws "a stock host's sudo PAM service must not use the ssh agent" evaluating installer-parity-model (flake.nix:892). CI first-boot manifests evaluate (drift) red on this SHA. NixOS sudo.nix sets security.pam.services.sudo.sshAgentAuth true whenever sudo is enabled. Effective rule stays off because security.pam.sshAgentAuth.enable is false (line 98 passed). Parent has no run of this check. Hold is the new eval throw, not a red-vs-green comparison.

Softs: actionlint SC1012 at build-ai-cluster-iso.yml:371; markdownlint MD049 at INJECTION-POINTS.md:475; check-then-use at installer-parity.test.ts:138; arity-nonequality at lines 231 and 234; CI in progress; mergeable_state blocked; squash auto-merge left armed. Significant soft: deleting bind :$PORT stayed green.

Path to GO: assert the effective sudo PAM rule, not the service flag NixOS sets true.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17875 leftover unique @ ddd267e9951c326e3d950debdcd25d21e8e6717a -- GRADE HOLD

Tip ddd267e9951c326e3d950debdcd25d21e8e6717a. One parent 49f8a9e62090c9eace4cb81e582bfb7d7a066025. Not a merge. Tip-only +181/-4, 7 files. Live head 2daff3dafcf38fd4fd7f21df490bb714916a90d6 is a merge of this tip and main 2c0d1e49 and was not graded. Merge-ref 8006cb36 not graded.

Holds: extraObjects render Cluster gitlab-rails-db, Service gitlab-valkey, StatefulSet gitlab-valkey, sync-wave -2. Postgres 17.11-minimal-trixie, enablePDB false, C.UTF-8, postInitApplicationSQL pg_trgm btree_gist amcheck, zeta-block-local 10Gi. Valkey 7.2.14-alpine3.24, appendonly, volatile-lru, secretKeyRef gitlab-redis-secret key secret, 2Gi. No global.psql and no global.redis. Bundled bitnamilegacy postgresql and redis stay. Budget 110 to 122 is 10Gi+2Gi. Restoring 110 makes single-node-readiness exit 1.

Hard fail: image-source-provenance.json:403-413. $comment line 2 says a row is an anonymous-pull measurement written only by image-source-provenance.ts --refresh. The valkey row sets tag 200, artifact public, sourceEvidence oci-label, resolvedAt 2026-10-02. Every other row keeps an older resolvedAt. A refresh restamps every row. This commit did not run it. Deleting the row makes the offline audit exit 1 ledger-entry-missing.

Softs: zero CI on the tip; auto-merge armed; blocked; no assertion for enablePDB, extensions, secret key, cut-over hosts, or the lane; trusted render stays 250 GiB from 2026-10-01 and omits the new volumes.

Path to GO: commit a real --refresh so every resolvedAt moves together.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17874 leftover unique @ 7895f3cf92a9e3ed0c95a9c68f9aad6ca291ab68 -- GRADE GO

Tip 7895f3cf92a9e3ed0c95a9c68f9aad6ca291ab68 is the live head. One parent e6356d9a47ae320435cf3eee2e10b8c547e87e45. Not a merge. Tip-only +38/-21, 6 files. HOLD on e6356d9a stands and was not re-graded. Merge-ref 82d88625 not graded.

Eval throw is gone. installer-parity-eval-test.nix stock requires operatorSudo.sshAgentAuth false and security.pam.sshAgentAuth.enable false. Forced-on requires that enable true and services.sudo.sshAgentAuth true. first-boot manifests evaluate (drift) failure on e6356d9a, success on this tip (installer-parity-model evaluated to a derivation).

operator-sudo.nix default stays false. enable = true only inside mkIf. Per-service assignment removed. ISO roster is a real continuation (0x5c then 0x0a). Parity test: one readFileSync, ENOENT returns null. NOPASSWD not.toMatch went red on insertion. default = true went red. enable outside mkIf went red. bun 27 pass, 0 fail. INJECTION-POINTS.md:475 underscores.

Nix was not on the review box. CI evaluation is the substitute.

Softs: mergeable_state blocked; squash auto-merge left armed; CI in progress; parent lint reds not yet reported on the tip. No check red on the tip and green on the parent.

Hard fails: none.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17874 leftover unique @ 993efb4ffbf9da4cae1d8ea85679c39e37ef7da7 -- GRADE GO

Graded 993efb4ffbf9da4cae1d8ea85679c39e37ef7da7 only. Parent 7895f3cf92a9e3ed0c95a9c68f9aad6ca291ab68 was not re-graded (GO stands). Not a merge. Tip-only +8/-3, 1 file: src/Core.TypeScript/cluster/installer-parity.test.ts. Live head dd501b724d0e55b3772e7abc04661355e6f5cc35 is a merge of this tip and main 2e324b03 and was not graded. Merge-ref ba029d0d not graded.

Absence asserts are gone. installer-parity.test.ts:249 expect(wheel).toEqual(["lib.mkDefault true"]) across common.nix, k3s-server.nix, k3s-agent.nix, operator-sudo.nix, initial-password.nix. :250 expect(nopasswd).toBe(0). Only assignment on the tree is common.nix:403 security.sudo.wheelNeedsPassword = lib.mkDefault true. NOPASSWD only in a stripped comment at operator-sudo.nix:30.

bun 27 pass, 0 fail, 73 expects. Mutations red: mkDefault false, mkForce true, live NOPASSWD count 1, second mkDefault true (list length 2). Zero check runs on this SHA. No tip-red/parent-green. Softs: blocked, squash auto-merge armed. No hard fail.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17878 leftover unique @ 7d1ea8fe2cbbdb2c6dd37da97d18cbed459ba511 -- GRADE GO

Graded 7d1ea8fe2cbbdb2c6dd37da97d18cbed459ba511 only. Parent fadc323fc0ca533abd0d046e3ee93cbdd009ca1a, not a merge. Tip-only +103/-25, 4 files. Live head d432c770d37a68966156f8beff3eae8380af5fa2 is a merge of this tip and main 2e324b03 and was not graded. Merge-ref 708393c7 not graded.

node-lan-hosts.yaml:153-168 one Service per port. ssh-relay port and targetPort 22, selector app: node-lan-hosts, externalIPs only for addresses that do not already serve 22. Pod hostNetwork at :108. nixos-fw at :233-236: TCP 22 NEW, recent zssh, hitcount 10 over 60s, ! -s 192.168.0.0/16. At most 9 new per minute per source. sshd untouched. common.nix:385-387 PasswordAuthentication and KbdInteractiveAuthentication false.

bun 16 pass, 0 fail, 50 expects. Mutations red: hitcount 99, dropped LAN exemption, relay port 2222, PasswordAuthentication true. Zero check runs on this SHA. Parent has no completed failure. Softs: blocked, squash auto-merge armed, no live run in the commit, router forward still required, exemption is 192.168.0.0/16 only. No hard fail.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17877 leftover unique @ 4c6337dcebeb8f06f757df961c84cd5fc21cba8a -- GRADE GO

Graded 4c6337dcebeb8f06f757df961c84cd5fc21cba8a only. One parent 5b70bf12c56b0167475b41e5c113070841e071ca, not a merge. That parent is an ungraded merge of product 7b653b7f and main d1cf304d and was not graded. Tip-only +6/-2, 1 file: src/Core.TypeScript/cluster/flowdent-platform.test.ts. Against main the product tree is +591/-1, 7 files. Live head 7cc36cf4 is a merge of this tip and main 2e324b03 and was not graded. Merge-ref 6c506116 not graded.

database-budget.yaml ConfigMap: headroom 15 (:53), prod role-limit 60 / pool 15 (:55, :58), staging role-limit 20 / pool 8 (:61, :64), health-reserve prod 15 / staging 4, max-connections 100, superuser-reserved 3. Tests: (replicas+surge)*pool+health-reserve <= role-limit (60<=60, 20<=20) at flowdent-platform.test.ts:315; 20+60 <= 100-3-15 at :321-322; 100-3-20 >= 60 at :327. Job exits 1 before patch if those fail (database-budget.yaml:203-211) and sets connectionLimit with a name-tested JSON patch (:218). RBAC get+patch only (:84, :111, :136). No-secret positive at flowdent-platform.test.ts:378 and :385. Only Password= is $pw (database-budget.yaml:215).

bun 49 pass, 0 fail. Mutations red: prod limit 60 to 10, env PGPASSWORD, Cluster role verb delete. Zero check runs on the tip and the parent. Health bypass is a soft: fd-core is not in this repo, and the written connection uses non-superuser flowdent_prod / flowdent_staging. Softs: blocked, squash auto-merge armed, author applied-live is not evidence. No hard fail.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17880 leftover unique @ b5f4825b6241411f46de7f7caad6df0578208936 -- GRADE HOLD

Parent f1e3c8bf32bf83a4f188c0a1a4acbb1d2490db49, not a merge. Tip is not a merge. Author 2026-10-02 4:07:45 PM ET. Tip-only +69/-106, 5 files. Live head is this tip. Merge-ref 61e38978c0aaaf4f79b2602f9157c28af32399c2 not graded. Not a duplicate of M1 #17875.

Cut-over is real. Application.yaml:126-140 global.psql.host gitlab-rails-db-rw.gitlab.svc, secret gitlab-rails-db-app; global.redis.host gitlab-valkey.gitlab.svc. :1081-1084 postgresql.install false and redis.install false. Helm render drops gitlab-postgresql and gitlab-redis-master; both flags true brings them back. prune false at :1088-1089, unchanged. Images not in this commit: postgresql 17.11-minimal-trixie :387, valkey 7.2.14-alpine3.24 :467. Bootstrap still initdb.

essential-priority.test.ts 24 pass, 0 fail, 41 expects. Renaming Cluster gitlab-rails-db and StatefulSet gitlab-valkey went red at :145 and :179. metal-secret-production.ts:90 and existing-secret-is-minted.baseline.json:52 key gitlab|gitlab-rails-db-app. Those suites 40 pass, 0 fail, 79 expects. Dropping either entry, or pointing the password secret elsewhere, went red.

Hard fail 1. lint (markdownlint) failure on the tip (check 111009449022) and success on the parent (check 111008999637). MD012 at docs/ops/GITLAB-UPGRADE.md:145, two blank lines.

Hard fail 2. Application.yaml:1077 says the data moved by quiesce / pg_dump / restore on 2026-10-02. GITLAB-UPGRADE.md:128-144 claims hop-2 measurements (19:3x UTC, version 17.11.7, 9 projects all pass, migration counts) the commit does not contain. The commit message says the move is still future. Lines 367-368 still say GitLab points at the bundled instances. image-source-provenance.json is not in this diff.

Hold-for-land, not itself the hard fail: merging outside the hand cut-over points GitLab at an empty database. auto_merge is null. mergeable_state blocked.

Softs: checks in progress; agencysignature skipped on the tip and success on the parent; host revert and install true stay green; prune true is not pinned; live main 686669d6 not graded.

Path to GO: one blank line at GITLAB-UPGRADE.md:145, and stop claiming a dump or a hop-2 measurement this commit does not contain.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17880 leftover unique @ b52026754f7527d12ad0c671f7a2351833250522 -- GRADE HOLD

Prior HOLD on b5f4825b6241411f46de7f7caad6df0578208936 stands and was not re-graded.

Parent b5f4825b6241411f46de7f7caad6df0578208936, not a merge. This tip is not a merge. Author 2026-10-02 4:27:59 PM ET. Tip-only +0/-1, 1 file: docs/ops/GITLAB-UPGRADE.md. Live head is this tip. Against base f1e3c8bf the product tree is +68/-106, 5 files. Merge-ref 0cc4722bd5f0ac17cbdf63a4c6ac0ee3fa0766ff not graded. auto_merge null. mergeable_state blocked.

The diff deletes one trailing blank line. Parent ended with two newlines (line 144 empty). Tip ends at line 143 with one newline. Zero consecutive blank lines. Application.yaml is byte-identical to the parent. Cut-over unchanged: psql gitlab-rails-db-rw.gitlab.svc :127, redis gitlab-valkey.gitlab.svc :135, both install false :1081-1084, prune false :1089.

CI: lint (markdownlint) is not created yet on this tip. On the parent it is failure (check 111009449022, MD012). Not red here and not green on the parent, so a soft. Tip snapshot 11 success, 2 skipped, 1 neutral, 16 in progress, 0 failure.

Hard fail, unchanged. Application.yaml:1077 still says the data moved by quiesce / pg_dump / restore on 2026-10-02. GITLAB-UPGRADE.md:130-136 still claims 19:3x UTC, version 17.11.7, 9 projects all pass, and migration counts. This commit has no dump, load, count, or version payload.

Soft: Application.yaml:367-368 still says GitLab points at the bundled instances, which :127 and :135 contradict. markdownlint not yet run.

Path to GO: keep the blank-line deletion, and stop claiming a dump or a hop-2 measurement this tree does not contain.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17881 leftover unique @ 39f8d46e8b43eb7a0964e745300a3b2e5ac7b349 -- GRADE HOLD

Parent 686669d61c50f26b4076d48edd6a94eb8c354c2a, not a merge. Tip is not a merge. Author 2026-10-02 7:14:45 PM ET. Tip-only +17/-1, 1 file: full-ai-cluster/k8s/applications/seaweedfs/Application.yaml. Live head is this tip. Merge-ref d937216a31bb71ff7a773c1e0c68508e1281de0f not graded.

The values change is real. Application.yaml:80 volume.enabled stays false. :82 dataDirs[0].maxVolumes is 100. Parent did not set it; chart default is 0. Chart 4.45.0 all-in-one template writes -volume.max from that field even while the volume StatefulSet is disabled. helm template diffs only -volume.max=0 to -volume.max=100. Not a no-op.

Hard fail. Application.yaml:67-77 and the commit message claim a dashboard 500, S3 InternalError, Max 40 slots all used, 7 volumes times six collections, disk figures, and a live apply at 23:08Z. None of that is in the commit. The same file lists ten createBuckets at :109-127, not six.

Tests that read this Application do not read maxVolumes and stayed green (health 1/7, mimir 28/47, cnpg pin 1/6, postgres-shared 50/171). Mutations to 40, to 0, and volume.enabled true stayed green.

CI: tip 60 success, 26 skipped, 13 in progress, 0 failure. Parent 0 failure. No red-on-tip green-on-parent. Squash auto-merge armed, mergeable_state blocked.

Path to GO: keep maxVolumes 100, and delete the measurement claims from the YAML comment.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17880 leftover unique @ 63092cedc055b31c9583fff24a11a3a0db0f56fe -- GRADE HOLD

Prior HOLDs on b5f4825b6241411f46de7f7caad6df0578208936 and b52026754f7527d12ad0c671f7a2351833250522 stand and were not re-graded.

Parent b52026754f7527d12ad0c671f7a2351833250522, not a merge. This tip is not a merge. Author 2026-10-02 7:13:02 PM ET. Tip-only +2128/-3026, 8 files. Live head e0850823486262ba858ec7f81bf2fd4020bbf6ec is a merge of this tip and main 686669d6; not graded.

Chart pin Application.yaml:16 targetRevision 10.4.1 (parent was 8.11.8). GitLab 19.4.1 is prose only. Hosts unchanged: psql gitlab-rails-db-rw.gitlab.svc :135, redis gitlab-valkey.gitlab.svc :143. Bundled postgresql.install and redis.install blocks deleted. prune false :1191. Bootstrap still empty initdb :400-414. Nothing loads a dump.

Hand cut-over still applies. The already-live claim does not change that. Empty initdb is not itself the hard fail.

Hard fail. Old measurement sentences were replaced, not cleared. GITLAB-UPGRADE.md:9-10 says Done 2026-10-02, 19.4.1, all 337 migrations finished. :57-58 says a dump was restored and counts were equal. :67-75 says a live pin change at 20:42:53Z was proven. :90-105 is a measured log. Application.yaml:1186 still says the data moved on 2026-10-02. GITLAB-REGISTRY-PULLS.md:62 says verified live through 10.4.1. Application.yaml:377-378 still says GitLab points at the bundled instances, which :135 and :143 contradict. No dump, restore, count, or version payload is in the commit. image-source-provenance.json unchanged.

MD012 gone. Local markdownlint exits 0. CI markdownlint not created on this tip; success on the parent (job 111019281538). Soft.

Tests: metal-secret 8 pass. essential-priority gitlab cases pass. Moving the pin to 10.4.2 refutes the citation. Breaking both hosts stayed green. Re-planting postgresql.install and redis.install went red.

auto_merge is armed (squash, maximdolphin), not off. mergeable_state blocked.

Path to GO: delete the already-done claims unless the artifact is in the commit. Keep the pin, the hosts, and the deleted bundled blocks. Land by the hand cut-over. Disarm auto-merge.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17880 leftover unique @ 80af4062f182e8496e5dd69cffb9dcbbc06eff3f -- GRADE HOLD

Prior HOLDs on b5f4825b, b5202675, and 63092ced stand and were not re-graded.

Parent e0850823486262ba858ec7f81bf2fd4020bbf6ec is an ungraded merge of 63092ced and main 686669d6. This tip is not a merge. Author 2026-10-02 7:28:41 PM ET. Tip-only +98/-3, 4 files. Live head 9ce9a6577eedd51e9ef3f4ed40f4a604c4560d3e is a merge of this tip and main 14cafa26; not graded.

The guard is real. gitlab-upgrade-path-guard.ts:253-282 judges each attested step when the whole jump is refused and from/to match. Skipped stop, wrong jump, and a non-increasing path all fail (tests :171-186 and :189-198). bun 16 pass, 0 fail, 37 expects. Deleting stop 9.5.7 on the real 8.11.8 to 10.4.1 jump went red. A null attestation went red.

Hard fail 1, untouched. This diff does not touch GITLAB-UPGRADE.md, Application.yaml, or GITLAB-REGISTRY-PULLS.md. Still present: Done 2026-10-02 and 337 migrations (:9-10), dump restored with equal counts (:57-58), live pin at 20:42:53Z (:67), measured log (:90-105), data moved on 2026-10-02 (Application.yaml:1186), bundled-instance comment (:377-378) contradicted by hosts :135 and :143, verified live through 10.4.1 (GITLAB-REGISTRY-PULLS.md:62).

Hard fail 2. executed-live.json:1-6 attests 8.11.8 through 10.4.1 and cites only GITLAB-UPGRADE.md. readExecutedLivePath does not open the evidence path. A citation of a missing file still passed and was reported as executed live. The test suite does not load the JSON: moving it aside left 16 pass.

Hand cut-over still applies. Pin 10.4.1. Bootstrap still empty initdb. auto_merge still armed (squash). Zero CI runs on this tip (soft). Parent is not green. image-source-provenance.json unchanged.

Path to GO: rewrite or remove the measured claims, and do not accept an evidence string the code never opens.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17884 leftover unique @ eaaf83f1f76a8c08fcf4ad21b0b2898ff73e0f34 -- GRADE HOLD

Tip eaaf83f1f76a8c08fcf4ad21b0b2898ff73e0f34 only. One parent 4390e45d1424bfc87136b8cc72c56f886db119a9, an ungraded merge of product a3689f57d0798b3caa6fd1ff8f07825dd44ba83a and main b1a052eaf714d2f52ece5a3483f101a7e16069fc. That merge was not graded. Product a3689f57 was not graded as its own SHA. Live head is the tip. Author maximdolphin, 2026-10-02 8:41:54 PM ET. Tip-only +18/-53, 6 files. Product versus main: 33 files, +1203/-193.

The move is in the tree. postgres-shared cluster.yaml:121, seaweedfs Application.yaml:113, and forgejo Application.yaml:90 select zeta-block-replicated. Class is pre-existing at local-storage.nix:106-114, numberOfReplicas 1. Fresh-install bind-mount: largest /var/lib/longhorn-disk of at least 200 GiB onto /var/lib/zeta-local-storage before k3s. Ladder demand 1043. Rungs minimal 279, standard 671, measured 1043, large 1701. CNPG priced by spec.instances. This tip recomputes node-local 202 to 186. Independent recompute matches, gitlab 62 GiB / 3 claims. Merging copies no PVCs. skip-reconcile is only in the doc. A single 1 TB disk, 607 GiB schedulable, selects minimal not standard. Code and note agree.

Tests: 585 pass, 0 fail, 2504 expects, 10 files. Mutations of 1043, 186, the 200 GiB default, and the class name went red. Replica 1 to 2 stayed green. No test pins it.

Hard fail 1. bash-retirement lint is red at the tip and green on base b1a052ea (retained 39 vs 38, unexpected local-storage-placement.sh). reason-truth is red at the tip and green on the base: argocd-health-test.ts:555 still cites gitlab pvc-total 66, render is 62.

Hard fail 2. STORAGE-RELOCATION.md:16-53 states node-5b2dfa live byte counts with no command artifact in the commit. The chart snapshot recompute is a different thing and does match.

Softs: 16 checks still running. Squash auto-merge armed. Not disarmed. mergeable_state blocked.

Path to GO: allowlist the placement script, change the gitlab citation from 66 to 62, and remove or artifact the live-byte sentences.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17885 leftover unique @ 44555c0b538a6207f12f4565a21638acf662f481 -- GRADE HOLD

Tip 44555c0b538a6207f12f4565a21638acf662f481 only. One parent 92f7aea6c14c5634702dfc555582aed963344279. Not a merge. That parent was not graded. Ancestor merge 892d6b87e48a01ea9a770b5eed88d44c65316195 (product 957a22c46adf92a09a1795708ad2d9d588c8d89b plus main b1a052eaf714d2f52ece5a3483f101a7e16069fc) was not graded. Product 957a22c4 was not graded as its own SHA. Live head is the tip. Author maximdolphin, 2026-10-02 8:44:35 PM ET. Tip-only +271/-0, 1 file: docs/ops/AZURE-EXIT.md. Product versus main: +737/-2, 15 files.

The website manifests match the structural claims. Namespace enforce restricted. Quota PVC ceiling 0. Replicas 2. PDB minAvailable 1. Opt-in, outside the app-of-apps root. Digest pin at deployment.yaml:59. Read-only root, two bounded emptyDirs. Port 80 redirect. Listeners 7 and 8, nine listeners locked. Secret-reference audit skips directory name flowdent-web only. NEXT_PUBLIC_API_URL is only in the doc. Keep-two accounts and never-delete flowdent-containerapp-rg are in the doc. Deletion order is marked not run.

Tests: 68 pass, 0 fail, 522 expects. Replica floor, digest shape, port-80 redirect, listener 8, and the audit skip go red. Exact digest, replicas 2 to 3, and the doc URL stay green.

Hard fail 1. image-source-provenance and image-source-provenance-tests are red at the tip and green on base b1a052ea. ledger-entry-missing for registry.flowdent.net/flowdent/fd-webclient/flowdent-webapp.

Hard fail 2. AZURE-EXIT.md states DNS already switched, Cloudflare 520/525 rates, md5s, byte counts, and a live apply after the PR merged. The PR is still open. No artifact is in the commit. The digest quote that matches the Deployment, and the deletion order marked not run, are not this class.

Softs: six checks still running. Squash auto-merge armed. Not disarmed. mergeable_state blocked.

Path to GO: add a provenance ledger row the offline audit accepts, and stop stating measurements the tree does not hold.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17884 leftover unique @ 8b930b9b035f67701711dd4c010dedb091db94ef -- GRADE HOLD

Tip 8b930b9b035f67701711dd4c010dedb091db94ef only. Prior HOLD on eaaf83f1f76a8c08fcf4ad21b0b2898ff73e0f34 stands and was not re-graded. One parent, that SHA, not a merge. Live head is this tip. Merge 4390e45d and product a3689f57 were not graded as their own SHAs. Author maximdolphin, 2026-10-02 8:54:59 PM ET. Tip-only +12/-2, 3 files.

The allowlist half is fixed. local-storage-placement.sh is under host-service wrappers, 10 to 11. Inventory --enforce exit 0, retained 39 expected 39. The cite token is fixed: argocd-health-test.ts:555 is pvc-total full-ai-cluster/gitlab 62, and the snapshot is 62 GiB / 3 claims (gitaly 50 + rails-db 10 + valkey 2). Mutating the cite to 63 went red.

Hard fail 1 is not fully gone. reason-truth only parses the cite. argocd-health-test.ts:525-526 still says WHAT IS MEASURED NOW is 66 GiB, gitaly 50, postgresql 8, redis 8. :536 still says 66 GiB of node-local claims.

Hard fail 2 is still on the tree. STORAGE-RELOCATION.md:20-21 still states root 75.6 GiB used, containerd 37.5 GiB, and 22 local-path PVCs 8.6 GiB. :27-28 still says a read-only hostPath helper measured them. No command artifact. Baseline reasons at rendered-storage-claims.baseline.json:85 and :91 still cite live sizes the checker never opens. The PR body still claims a live CNPG webhook dry run with nothing in the tree.

Standing facts unchanged: zeta-block-replicated, ladder 1043, node-local 186, 607 GiB selects minimal. Not a hold.

CI: 48 checks, 0 failure, 20 in progress. No red-on-tip green-on-base. Squash auto-merge armed. Not disarmed.

Path to GO: rewrite the 66 GiB sentences to the 62 GiB render, and remove or artifact the live-byte and webhook claims.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17884 leftover unique @ a885524799a8181c2befdb0af0aa74e95cc7fde2 -- GRADE HOLD

Tip a885524799a8181c2befdb0af0aa74e95cc7fde2 only. Prior HOLDs on eaaf83f1 and 8b930b9b stand and were not re-graded. One parent 8b930b9b035f67701711dd4c010dedb091db94ef, not a merge. Live head is this tip. Merge 4390e45d and product a3689f57 were not graded as their own SHAs. Author maximdolphin, 2026-10-02 9:04 PM ET. Tip-only +7/-1, 1 file: src/Core.TypeScript/cluster/public-tls.test.ts.

The public-tls failure is cleared locally. The selector keeps a forgejo ignore only when jsonPointers includes /spec/source/helm/parameters. bun test: 21 pass, 0 fail, 65 expects. Pointing it at the persistence size pointer went red. On the parent the same file fails because the name-only filter also keeps that size ignore. Not a re-grade of the parent.

CI has not run the hermetic suite on this tip yet. gate is pending. Zero completed failures. No red-on-tip green-on-base. Soft.

The hold remains. argocd-health-test.ts:525-526 still says 66 GiB, postgresql 8Gi, redis 8Gi. :536 still says 66 GiB of node-local claims. :555 cite is 62. STORAGE-RELOCATION.md still states root 75.6 GiB, containerd 37.5 GiB, 22 PVCs 8.6 GiB, measured with a hostPath helper, and no command artifact. The PR body still claims a live CNPG webhook dry run.

Squash auto-merge armed. Not disarmed.

Path to GO: rewrite the 66 GiB sentences to the 62 GiB render, and remove or artifact the live-byte and webhook claims.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17884 leftover unique @ 17b161df5003cd0b52f1f527efe145c51c01d06b -- GRADE HOLD

Prior HOLDs on eaaf83f1, 8b930b9b, and a885524799a8181c2befdb0af0aa74e95cc7fde2 stand. Not re-graded. Merge 4390e45d and product a3689f57 were not graded.

Live head is this tip. One parent: a885524799a8181c2befdb0af0aa74e95cc7fde2. Not a merge. Author maximdolphin, 2026-10-02 9:26:48 PM ET. Tip-only +2/-1, 1 file: src/Core.TypeScript/hygiene/stage0-independence.baseline.json. independent stays 18. bytes stays 453975. exceptions grows 8 to 9. Line 13 records local-storage-placement.sh as a systemd oneshot ordered BEFORE k3s.service.

The ratchet compares counts only (measure-stage0-independence.ts:409-419). Allowed is 18 + 9 = 27. Enforce exited 0. Removing that one entry made enforce exit 1 (27 vs 18 + 8). bun test measure-stage0-independence.test.ts: 32 pass, 0 fail, 40 expects. Those tests do not load the JSON.

cross-verify (stage0-independence) is success on the tip (run 37086132065 job 111097583270) and failure on the parent (job 111093318445). Completed tip failures: 0. 53 in progress. gate (required) absent on the tip, failure on the parent. Squash auto-merge armed. Not disarmed. Not merged.

What this tip clears: the stage-0 independence red.

Hard fail 1 remains. argocd-health-test.ts:525-526 and :536-537 still say 66 GiB, postgresql 8Gi, redis 8Gi. Unchanged versus the parent.

Hard fail 2 remains. STORAGE-RELOCATION.md:15, :20-22, and :52 still state live node-5b2dfa byte counts. No command artifact. The pull body still claims a CNPG webhook dry run. Nothing in the tree is that run.

Hard fail 3 is new in this tip. baseline.json:13 says measured 2026-10-02 on node-5b2dfa. No command output in the commit.

Path to GO: rewrite the 66 GiB sentences to 62 GiB / 3 claims and keep the cite at 62; remove or artifact the live-byte sentences and the webhook claim; drop or artifact the measured-2026-10-02 clause. The ninth exception does not need another change for the ratchet.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17885 leftover unique @ c358675bd6b5193c994afcb4f50ba4bac8ee2424 -- GRADE HOLD

Prior HOLD on 44555c0b stands. Not re-graded. 5f525359 was not graded. Parent 636f3524 was not graded: merge of 5f525359 and 3cdba3b9. Live head fb85a766 was not graded: merge of this tip and main 54b14956, and its two files are the #17884 review archive.

Graded commit is the tip. One parent. Not a merge. Author maximdolphin, 2026-10-02 9:54:22 PM ET. Tip-only +17/-1, 1 file docs/ops/AZURE-EXIT.md. Squash auto-merge armed. Not disarmed. Not merged.

The 30-curl measurement is prose only. AZURE-EXIT.md:163-164 says Measured 01:5xZ, 30 sequential curls, 26 returned GitLab's 302. The commit message repeats it. No curl log, capture, or dump is in the tree. Always Use HTTPS is recommended and marked not done.

flowdent-web/deployment.yaml is not a file on this tip. The image string remains in the doc only (lines 58 and 208). On the ungraded parent, image-source-provenance and image-source-provenance-tests are success. This tip has zero check runs.

Hard fail 1, new in this tip. The 30-curl result is stated as measured and is not in the commit.

Hard fail 2, still on the file. Probe rates at lines 134-135, 144, 147, and 336. Zone listing at 179 and 326. Body md5s at 77-83. 6.26 GB and 6260260709 bytes at 241-242. Live apply at 421-422, kubectl diff empty at 59, targetRevision feat/azure-exit at 229. No command artifact.

No test reads the doc. Zero check runs is not a red.

Path to GO: remove or artifact the 30-curl paragraph, the probe rates, the zone listing, the md5s, the byte counts, and the live-apply sentences. The Always Use HTTPS recommendation can stay as a recommendation.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17885 leftover unique @ 0076be6300f38c18bd05f3525b9bdd3360ad1a6c -- GRADE HOLD

Prior HOLDs on c358675b and 44555c0b stand. Not re-graded. 5f525359 was not graded. Parent fb85a766 was not graded: merge of c358675b and main 54b14956.

Live head is this tip. One parent. Not a merge. Author maximdolphin, 2026-10-02 10:05:48 PM ET. Tip-only +10/-2, 1 file src/Core.TypeScript/cluster/flowdent-web.test.ts. AZURE-EXIT.md is byte-identical to the parent (sha256 7b95ab90e717faf040e5a559c24cf35fe0306c80ec6382c8e945f7bbd70f010d). Squash auto-merge armed. Not disarmed. Not merged.

The test change is real. flowdent-web.test.ts:64-76 fails if any YAML document directly in full-ai-cluster/k8s/flowdent-web has an image key, and line 75 still rejects Deployment, StatefulSet, DaemonSet, Job, CronJob, and Pod. The registry.flowdent.net regex is gone. bun test: 10 pass, 0 fail, 43 expects. A stray image key went red at line 76. A Deployment with no image key went red at line 75.

What remains. AZURE-EXIT.md:163-166 still says Measured 01:5xZ, 30 curls, 26 GitLab 302s. Probe rates at 150-153. An md5 at line 79. 6.26 GB and 6260260709 bytes at 241-242. Live apply at 420-421. No artifact. The image string remains in the doc only.

CI about 10:10 PM ET: 21 checks, 0 completed failures, 9 in progress. Provenance checks success on the parent and absent on the tip. Not a tip-red.

Path to GO: this test does not need another change for the image-key assertion. Remove or artifact the 30-curl paragraph, the probe rates, the md5s, the byte counts, and the live-apply sentences.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17887 leftover unique @ 4f184fb794b7970806cd48313d7b0e838d22f240 -- GRADE HOLD

This does not clear the HOLD on #17884. That HOLD stands and was not re-graded. Parent 54b14956 is main and was not graded.

Live head is this tip. One parent. Not a merge. Author maximdolphin, 2026-10-02 10:18:28 PM ET. Tip-only +75/-1, 1 file docs/ops/STORAGE-RELOCATION.md. Docs only. Squash auto-merge armed. Not disarmed. Not merged.

The measurements are sentences. No command log, kubectl output, sha256 file, or dump was added.

Hard fail. Line 163 says measured on node-5b2dfa 2026-10-03 01:20-02:20 UTC. Line 169 says postgres replicas moved in about 60 s each. Lines 180-182 say 6 s of 503 at 02:04:44-02:04:50 UTC. Line 172 says OpenSearch 139 files, sha256 manifests identical. Line 173 says Gitaly stopped 58 s, 689 files / 247520 KiB, sha256 identical. Lines 175-176 say 81.95 GB used before and 82.06 GB after. Retained volume sizes and a hold until 2026-10-04T23:00Z are at lines 167-173 and 234-237. Lines 196-202 say the volumeName managed-fields patch was done live. Lines 205-215 state +70 GiB, a 1047 GiB pool, roster 1043, and 4 GiB of margin inside an owner-choice paragraph. None of those figures are in the commit.

No test reads the doc. CI: 60 success, 28 skipped, 7 in progress, 0 completed failures. Not a tip-red.

Path to GO: remove the measured sentences or put the command output in the tree. An owner choice can stay without the byte counts and the completed live patch. This does not change the path to GO on #17884.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17890 leftover unique @ c9c0d195cf835912c3fdf98fff6d0204115e54c4 -- GRADE HOLD

2026-10-02 11:46 PM ET. Tip c9c0d195cf835912c3fdf98fff6d0204115e54c4 only. One parent 08fea63efb82bbc245d3617f6d719e35281792e4, not graded. Product a0306f15 and merge d118fa97 not graded. Live head is the tip. Base main 52e745791ac244405230f367bf68f0454bcb51e7. Tip-only +18/-24, 5 files. Versus main +2621/-2, 15 files. kubevirt-cr.yaml changes only versus the ungraded parent.

Product holds. windows-vms quota refuses zeta-block-local (00-namespace.yaml:56-57). Disks and ISO are Filesystem on zeta-block-replicated. win11-ci tags windows,zeta-windows with run untagged false, read from the pre-existing token file. win11-desktop-rdp is ClusterIP (30-win11-desktop.yaml:271). Both guests runStrategy Manual. ISO URL is http://iso-host.invalid. No Microsoft download, product key, password value, or minted runner token. host-passthrough, Secure Boot, SMM, and persistent TPM are set. The tip removes vmStateStorageClass: longhorn from git.

bun test windows-11-vms.test.ts: 70 pass, 0 fail, 523 expects. Always, LoadBalancer, and putting vmStateStorageClass longhorn back each went red (windows-11-vms.test.ts:326, :401, :407, :168).

CI about 11:55 PM ET: 93 success, 12 in progress, 3 skipped, 1 neutral, 2 failures. Parent has zero check runs, so both failures are absent there, not green. lint (bash retirement inventory + hygiene unit tests) job 111121161426. cross-verify (check-then-use-races) job 111121071216. Logs not read. Squash auto-merge armed. mergeable true. mergeable_state blocked. Not disarmed.

Hard fail. WINDOWS-11-VMS.md:73 says both settings are already applied live. Lines 76-80 are kubectl commands, not a transcript. Known issue 2 at lines 394-398, rewritten by this tip, says the audit drop was measured. No audit output and no kubectl output are in the tree. The commit-body count of 83 pre-existing failures was not re-run.

Path to GO: rewrite line 73 as a rebuild instruction, not a completed apply, and drop measured or attach the audit output. The kubectl command text can stay. The removal of vmStateStorageClass does not need another change for its own check.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17890 leftover unique @ 017bdaeb9a5bee04ac50ad242b2b5fc81b01dda1 -- GRADE HOLD

2026-10-02 11:58 PM ET. Tip 017bdaeb9a5bee04ac50ad242b2b5fc81b01dda1 only. One parent c9c0d195cf835912c3fdf98fff6d0204115e54c4. The HOLD on c9c0d195 stands and was not re-graded. Product a0306f15, merge d118fa97, and parent 08fea63e not graded. Live head is the tip. Base main 52e745791ac244405230f367bf68f0454bcb51e7. Tip-only +3/-5, 1 file windows-11-vms.test.ts.

The walk at windows-11-vms.test.ts:76-78 uses readdirSync with withFileTypes and drops statSync. Real files are kept and real directories are walked. A symlink to a directory is now kept as a path. bun test: 70 pass, 0 fail, 523 expects. Keeping a directory went red at line 558. Dropping 20-win11-ci.yaml from the walk stayed green (517 expects) because FILES still loads it. Soft.

WINDOWS-11-VMS.md is byte-identical to the parent, blob f9fdf7def9db5c0644867be8d010d9259c89df4e. Line 73 still says already applied live. Lines 394-396 still say the audit drop was measured. No kubectl transcript and no audit output.

CI about 12:02 AM ET: 0 completed failures on the tip, 4 in progress. Parent failures lint bash retirement, cross-verify check-then-use-races, and gate (required) are absent on this tip, not yet created. Squash auto-merge armed. mergeable true. mergeable_state blocked. Not disarmed.

Path to GO is unchanged: rewrite line 73 as a rebuild instruction and drop measured or attach the audit output. The walk does not need another change for the lint's own check.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17891 leftover unique @ fecc00609a2979cf21d354c6f8f16797bd2ad785 -- GRADE HOLD

2026-10-02 11:47 PM ET. Tip fecc00609a2979cf21d354c6f8f16797bd2ad785 only. One parent 3ac1afd4225e20177d7b2250d344f9a371c168e3, not graded. Main 52e74579 not graded. Does not clear the HOLDs on #17885, #17887, or #17884. Live head is the tip. Tip-only +21/-0, 2 files (http-redirect.yaml and a kustomization line). Versus main +82/-4, 8 files. Auto-merge is not armed. mergeable true. mergeable_state blocked.

Structure holds. Edge binds :80 and redirects 301 (node-lan-hosts.yaml:291, :324, :325). http-relay is only for addresses that lack the port. Firewall accepts tcp 80. Role names include http-relay. public-http-redirect is namespace gitlab, parents gitlab-lan and zeta-gateway, statusCode 301 (http-redirect.yaml:9-20).

bun test on the three node-lan-hosts files: 26 pass, 0 fail, 93 expects. Edge 302, listener 81, and dropping http-relay each went red. Changing statusCode in http-redirect.yaml stayed green. Those tests do not read that file. Soft.

Hard fail. http-redirect.yaml:2-3 says MEASURED 2026-10-02 and that http://flowdent.net landed on .250 or .241. node-lan-hosts.yaml:41-42 says MEASURED 2026-10-02 and names .250, .241, .79, and .242. The commit body says the live route answers :80 on .241 and .250. No kubectl transcript, curl log, or router dump. Port-80-free is in the ungraded parent message and the PR body, not this tip's files. The rollout sentence predicts a restart. It was not timed.

CI about 12:04 AM ET: parent has zero check runs. Tip: 79 success, 25 skipped, 19 in progress, 2 failures, both agencysignature (PR body), absent on the parent. Job 111123351738 says the PR description has no Agency-Signature-Version line. The commit has the trailer. Not red-on-tip green-on-parent.

Path to GO: delete the MEASURED sentences or put the observation in the tree. The route can stay.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17893 leftover unique @ ff0f9e892f2369f398f6653cf9802f594bab008b -- GRADE HOLD

Does not clear the HOLDs on #17890, #17885, #17887, #17884, or #17891. Parent 00cd5ebb059c45f8d8fc6be159e9483fdd7d30fd is main and the PR base. Not graded. Not a merge. Live head is the tip. Author 2026-10-03 12:58:26 AM ET. Tip-only +314/-50, 8 files. Squash auto-merge armed. Not disarmed. Vera will not merge.

Product holds. RunSynchronous path of 505 characters is now two commands, decoded 157 and 161 (Autounattend.xml:156 and :161). All 28 Autounattend Path elements are 161 or shorter. Test reads both answer files (windows-11-vms.test.ts:511-512) and asserts every RunSynchronous Path <= 259 (:579). A path of 282 went red. Windows Server answer files absent from the diff and byte-identical (blobs 0d510bf658b5f9d2848679d819e7c23b4fa46f75 and 35f5a4209fd73605b08a90d08ca6e2b59b2cf715). Their long path is 477, not 500.

OpenSSH sha256 ddec9c53864280759cf9f74791cefd387100e3946aa849a1c138a4ed1b96b7d9 at 30-win11-desktop.yaml:38-39. Key-only at :117-118. ConfigMap win11-desktop-ssh-keys at :323-326. Service ClusterIP port 22 at :184-190. Firewall port 22 only at :131. Cilium ingress from host and fromEndpoints {} at 40-network-policy.yaml:14-29. ISO 10Gi at 10-iso.yaml:54 (parent was 8Gi).

bun: 73 pass, 0 fail, 580 expects. Mutations red at :579, :448, :402, :408, :455, :425, :127. One sha256 hex digit stayed green. Test only checks /^[0-9a-f]{64}$/ at :442. Significant soft.

CI ~1:08 AM ET. Only completed failure is lint (bash retirement), already failure on the parent (0 -> 5 there, 0 -> 8 here). Soft. Three checks still in progress, success on the parent. agencysignature (main tip) skipped on the tip, success on the parent. Soft.

Hard fail: verified and MEASURED sentences with no artifact. Commit message Verified live paragraph. WINDOWS-11-VMS.md:5-6, :52, :202-203, :319-320, :439-451, :502-511. Autounattend.xml:141-144. Test title at windows-11-vms.test.ts:575. The unproven list at :453-458 is a non-claim. PR-body copies are not this tip's fail. Older measured sentences already on the parent remain the standing #17890 HOLD.

Path to GO: delete those sentences or put the observation in the tree. The short paths, ClusterIP, port-22 rule, policy, and 10Gi do not need another change.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17894 leftover unique @ 43dce2421af0a62bf794f31f33573152bacaf7ee -- GRADE GO

Does not clear the HOLDs on #17893 tip ff0f9e89, #17890 tips 017bdaeb and c9c0d195, #17891 tip fecc0060, #17885 tip 0076be63, #17887 tip 4f184fb7, or #17884 tip 17b161df. Parent 00cd5ebb059c45f8d8fc6be159e9483fdd7d30fd is main and the PR base. Not graded. Not a merge. Live head is the tip. Author 2026-10-03 1:08:54 AM ET. Tip-only +70/-5, 4 files. auto_merge null. Squash auto-merge not armed. Vera will not merge.

Product holds. Five absence searches in windows-11-vms.test.ts are now equality: :236 includes("runner-token").toBe(false), :243 regex.test(desktopBootstrap).toBe(false), :527 includes(PASSWORD_PLACEHOLDER).toBe(false), :528 includes("<Password>").toBe(false), :532 yamlPassword.test(...).toBe(false). Each went red when the forbidden string was put back. Scanner unchanged. toBe is skipped at audit-check-arity-nonequality.ts:203. New tests at audit-check-arity-nonequality.test.ts:134-142 lock TOKEN not.toContain (counted) and includes equality (not counted). Per-file R5 count is 0. Full audit: 2711 files, 0 R4, 169 R5, exit 0. No --accept-raises. Census file not in the diff. No Windows VM product path in the diff.

Work item 081M402JGW5087G0R001FT4YZ4 is a real ledger file plus a created event.

bun windows-11-vms.test.ts: 70 pass, 0 fail, 523 expects. Hygiene test file: 38 pass, 0 fail, 62 expects.

CI: 0 completed tip failures. Parent lint (bash retirement) was failure (0 -> 5) and is success on the tip (169 R5, job 111134444068). Five checks still in progress. gate (required) absent on the tip, success on the parent. Soft. chart-currency still exits 1 inside the green job, same as the parent.

Softs: work-item priority P1 vs event payload P2. Item minted state backlog while the fix is in the same commit. /i changed to /iu. Work item calls #17892 the archive of #17891; the five sites came from the Windows VM commit. No MEASURED sentence in this diff.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17896 leftover unique @ 2d4825a2a428c5b205b33bb9745c90c7a3699cda -- GRADE HOLD

Does not clear the HOLD on #17893 tip ff0f9e89, or the HOLDs on #17890 tips 017bdaeb and c9c0d195, #17885 tip 0076be63, #17887 tip 4f184fb7, #17884 tip 17b161df, or #17891 tip fecc0060.

Parent 6c8fdc373e7549fc982fe9ccbd57c0183307c9ec is main and the PR base, not graded. One parent. Not a merge. Live head is the tip (feat/windows-11-vms-doc). Author maximdolphin, 2026-10-03 1:32:41 AM ET. Tip-only +17/-2, 1 file docs/ops/WINDOWS-11-VMS.md. Squash auto-merge is armed (maximdolphin). Not disarmed. mergeable true, mergeable_state blocked.

Hard fail: live observations stated as fact, with no transcript, API JSON, bootstrap.log, or command output in the one-file diff.

Commit message says win11-ci installed and its runner registered, and that the Job-minted token is rejected by GitLab 19.4.1. The body states the unattended install, the API token reset, Verifying runner... is not valid, 403 on /runners/verify, and registration at version 19.4.1, platform windows, amd64, tags windows + zeta-windows, run-untagged false.

WINDOWS-11-VMS.md at the tip:
- :102 On GitLab 19.4.1 the minted token did not verify
- :342 table row quotes bootstrap.log Verifying runner... is not valid and PANIC: Failed to verify the runner, and says the Job-minted token is rejected by GitLab 19.4.1
- :454-458 under Proven with a real Windows image: win11-ci installed unattended, gitlab-runner v19.4.1, GitLab shows runner 2 (zeta-windows) version 19.4.1, platform windows, amd64, tags windows + zeta-windows, run-untagged false, the guest shows Windows License valid for 90 days and build 26300, and POST /runners/verify itself makes the runner read online
- :462 parenthetical the runner registered and heartbeats inside the still-unproven CI-job bullet
- :517-522 known issue 13c: a 43-character glrt- token, register refused, POST /runners/verify answered 403, POST /runners/2/reset_authentication_token returned a 56-character token that verifies (200) and registered, written into both Secrets, guest stopped and started, registered on the next boot

Non-claims, not the fail: :462 A CI job on win11-ci and no pipeline was run on it under Still UNPROVEN; :523-524 not done here.

Standing #17893 measured sentences are byte-identical to the parent (including tip:5-6 desktop installed, tip:411 Proven on this node, tip:431-433 runner never_contacted, tip:438-452 desktop install and SSH). Not a new fail of this SHA. Not re-graded.

No tests in the diff. No mutations.

CI ~1:37 AM ET. Tip 95 runs: 63 success, 28 skipped, 4 in progress, 0 failure. Parent's one failure, lint (bash retirement inventory + hygiene unit tests), is skipped on the tip, not red. No check red on the tip and green on the parent. Soft: four checks still in progress (cross-verify byte-lock-oracles, Analyze javascript-typescript, Analyze go, Analyze csharp).

Path to GO: rewrite the new observation sentences (commit message, :102 did not verify, :342's rejection cause, :454-458, the registered and heartbeats parenthesis on :462, and :517-522) as instructions or an explicitly unproven note, or put a transcript, runner API JSON, bootstrap.log excerpt, or command output in the tree that shows the install, the runner version and platform, and the 403 and 200. The untagged-job non-claim can stay. Rewriting the standing #17893 desktop measurements is not required to clear this SHA.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17898 leftover unique @ 36a4cdf9f3ad6ee499bae0f3478d560f24b078b8 -- GRADE GO

Does not clear the HOLD on #17896 tip 2d4825a2, the HOLD on #17893 tip ff0f9e89, or the HOLDs on #17890 tips 017bdaeb and c9c0d195, #17885 tip 0076be63, #17887 tip 4f184fb7, #17884 tip 17b161df, or #17891 tip fecc0060.

Parent 31c39fb7b331493de2ada0dc0eb9d4fc33c36567 is main and the PR base, not graded. One parent. Not a merge. Live head is the tip (cursor/windows-vms-arity-r5b-27c5). Author Cursor Agent, 2026-10-03 2:38:44 AM ET. Tip-only +46/-2, 3 files. Squash auto-merge is armed (AceHack). Not disarmed. mergeable true, mergeable_state blocked.

Product holds. Two PASSWORD-named absence searches in windows-11-vms.test.ts are now equality, and each went red when the forbidden string was put back. :454 expect(/PasswordAuthentication yes/u.test(desktopBootstrap)).toBe(false), replacing not.toMatch. :644 expect(String(d.stringData["Autounattend.xml"]).includes(PASSWORD_PLACEHOLDER)).toBe(false), replacing not.toContain. Scanner unchanged. toBe is still skipped at audit-check-arity-nonequality.ts:203. No new hygiene lock test in this diff; the skip is the pre-existing one. Per-file R5 count for windows-11-vms.test.ts is 0. Full audit, no --accept-raises: 2711 files, 0 R4, 169 R5, exit 0. Census file not in the diff. No Windows VM manifest, answer file, or WINDOWS-11-VMS.md in the diff. Work item 081M407RB1R087G0R003ZEAPEZ is a real ledger file plus a created event, not only a trailer.

The parent job counted 3 sites for these two lines. Job 111139712952: count rose 0 -> 3, listing :454 not.toMatch, :640 not.toContain(PASSWORD_PLACEHOLDER), and :644 not.toContain(PASSWORD_PLACEHOLDER). At the tip :640 is the for loop and :644 is the rewritten includes check. The scanner joined the unbalanced for and also walked the inner line, so one not.toContain was counted twice. Both counted shapes are the two lines this tip replaced.

bun windows-11-vms.test.ts: 73 pass, 0 fail, 580 expects. Mutations: appending PasswordAuthentication yes to the :454 subject went red (expected false, received true). Appending PASSWORD_PLACEHOLDER to the :644 subject went red the same way. 0 pass, 2 fail.

CI ~2:51 AM ET. Tip 104 runs: 78 success, 22 skipped, 3 in progress, 1 neutral (CodeQL), 0 completed failures. Parent's only failure, lint (bash retirement inventory + hygiene unit tests), is skipped on the tip. Skipped is not red. No check red on the tip and green on the parent. Three checks still in progress (Analyze csharp, Analyze javascript-typescript, test TS hermetic). Soft.

Softs: work-item front matter priority P1 disagrees with the created-event payload P2. Item minted state backlog in the same commit that applies the fix. No new lock test for the PASSWORD not.toContain shape; the equality relies on the pre-existing toBe skip. Commit message says the lint went red after #17897; the parent job log confirms the 0 -> 3 rise on the two #17893 sites and does not name a PR. No MEASURED sentence in this diff. The local R5 listing is 0 sentence matches the audit run.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17911 leftover unique @ bad0c0189da0f533de5036846bff9166ac2a3e32 -- GRADE GO

2026-10-03 4:33 AM ET. Tip only. One parent e3adab6e5c0f07c654cedbda8471dbca316e5a97, which is main and the PR base, not graded. Not a merge. Live head is the tip (cursor/algebra-xxhash-lock-27c5). Author Cursor Agent, 2026-10-03 4:25:41 AM ET. Tip-only +45/-6, 5 files. auto_merge null. Not merged.

Does not clear HOLDs on #17896 tip 2d4825a2, #17893 tip ff0f9e89, #17890 tips 017bdaeb and c9c0d195, #17885 tip 0076be63, #17887 tip 4f184fb7, #17884 tip 17b161df, or #17891 tip fecc0060.

Product holds. Algebra, Blake3, and Durability Cargo.lock move xxhash-rust 0.8.18 to 0.8.19. Checksum 550a2b930b62486a393c52d5c3b84bff264b28aa437ed64694d31e93b1757af7 matches Merkle and Metric, which this tip does not touch. Algebra lock :97/:99, Blake3 :75/:77, Durability :96/:98. No Cargo.lock on the tip still has 0.8.18. Pin unchanged: Merkle Cargo.toml:21 and Metric Cargo.toml:16 are =0.8.19. No openspec path. Work item 081M40DVT18087G0R001KBRA6F is a ledger (state backlog, priority P1) plus a created event (priority P2).

cargo metadata --locked exited 0 on the three manifests. Parent lint (Rust) job 111160292582 failed --locked on Algebra. Tip job 111165095031 succeeded, including Algebra, Blake3, and Durability on xxhash-rust v0.8.19. Tip snapshot after that job: 99 runs, 69 success, 25 skipped, 1 neutral, 4 in progress, 0 completed failures. No check red on the tip and green on the parent. Softs: four checks still in progress; P1 vs P2; backlog; local-clippy sentence in the commit message, later matched by the tip lint job; Merkle Cargo.toml:14 still comments EXACT-PINNED (=0.8.10), not in this diff. No MEASURED sentence. Hard fails: none.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17914 leftover unique @ 140d5e074c1582fa8b58c35bc056a4cf2bf93ded -- GRADE HOLD

2026-10-03 7:47 PM ET. Tip only. One parent c8ad3a9baeabe33e40227617a0d67b53335606c6, which is main and the PR base, not graded. Not a merge. Live head is the tip (docs/persist-gitlab-ssh-lan). Author maximdolphin, 2026-10-03 7:29:42 PM ET. Tip-only +250/-4, 9 files. auto_merge null. Not merged.

Does not clear the hold on #17867 tip 21bb1428, or the HOLDs on #17896 tip 2d4825a2, #17893 tip ff0f9e89, #17890 tips 017bdaeb and c9c0d195, #17885 tip 0076be63, #17887 tip 4f184fb7, #17884 tip 17b161df, or #17891 tip fecc0060.

Product holds. discover prints gitlab-shell-lan (node-lan-hosts.yaml:174), namespace gitlab, selector app gitlab-shell and release gitlab, ClusterIP, port and targetPort 2222, externalIPs from relay_ips, no address literal in the generator. global.shell.port 2222 at Application.yaml:109-110. Role in namespace gitlab: get/patch/update resourceNames gitlab-shell-lan (Application.yaml:736-739); create on services has no resourceNames (:740-742). That is not the #17867 unscoped-every-Service shape and does not clear it. Soft, not this SHA's hard fail. bun 33 pass, 0 fail, 149 expects. Port 2222 to 2223 went red. resourceNames rename went red. Comment-only MEASURED stayed green.

Hard fail: helm-template and live results with no dump or transcript. Commit message (hand-applied fixed it; helm before/after only ssh_port 22 to 2222; Deployment unchanged). Application.yaml:102-106 MEASURED, only these lines differ, byte-identical. gitlab-exposure.test.ts:477-478 MEASURED chart default 22. GITLAB-SSH-LAN.md:22-26 measured helm and discover adopts the hand-applied Service. :42 ssh welcome. :58 a clone worked from the LAN. :71 exist live. Non-claim :57 Cannot prove from git that Cilium honours externalIPs. Pre-existing WINDOWS-11-VMS.md:75 is not this SHA.

CI ~7:46 PM ET. Tip 117 runs: 75 success, 21 skipped, 19 in progress, 1 neutral, 1 failure agencysignature (PR body) job 111318454804, skipped on the parent, not green. No check red on the tip and green on the parent. Softs: CI in progress; create not name-scoped inside namespace gitlab; fifth vs four specs; "no address is in git" is false of the runbook. Work item 081M421KX1W087G0R0025D3X5K ledger and event both P2, state backlog.

Path to GO: delete or rewrite those measured and live sentences as instructions or an explicitly unproven note, or put the helm before/after and the ssh transcript in the tree. The relay, the port, the name-scoped get/patch/update, and the tests do not need another change.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17916 leftover unique @ 6c1e8715e98239d5c3b3003ab12f248666defa65 -- GRADE HOLD

2026-10-04 2:51 AM ET. maximdolphin. Live head. One parent 184c9949f96d7a659e4e3a0c73dabe6391fe8fac, product, ungraded, not graded as its own SHA. Its parent is main 967c22d7615796d7a1c07e6342343467e357ea22, the PR base, not graded. Not a merge. Tip-only +3/-0, 1 file windows-vm-golden-image.ts:1031-1033, deletes before capture-on-RUNNING. Tree versus main +2091/-8, 9 files. auto_merge null. Not armed.

Does not clear HOLDs on #17896 tip 2d4825a2, #17893 tip ff0f9e89, #17890 tips 017bdaeb and c9c0d195, #17885 tip 0076be63, #17887 tip 4f184fb7, #17884 tip 17b161df, #17891 tip fecc0060, or #17914 tip 140d5e07.

Hard fail 1: removing the +3 deletes stays 108 pass / 0 fail. Vacuous on this tip's only change.

Hard fail 2: tip message says the selftest now proves capture on a running VM and passes end to end with quota identical to before. Tip tree states the same class of result with no kubectl, ssh, or FreeRDP artifact. WINDOWS-11-VMS.md:556-569 Proven on this node 2026-10-04. :381-390 measured RDP/VNC/port table. WINDOWS-VM-GOLDEN-IMAGE.md:173-184 Measured behaviour. windows-vm-golden-image.ts:24-34 MEASURED 2026-10-04.

Selector change and /auth-only removal both went red. Not the vacuous finding.

CI ~3:15 AM ET. Tip 101 runs: 70 success, 20 skipped, 8 in progress, 1 neutral, 2 failure. Both failures absent on the parent. No red-on-tip green-on-parent check.

Path to GO: rewrite the measured and proven sentences as instructions or an unproven note, or put the transcript in the tree, and add a test that goes red when the step-6b deletes are removed.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17916 leftover unique @ 6c18f4f0199cecddaf9b9ed052d4880566a26da8 -- GRADE HOLD

2026-10-04 3:44 AM ET. AceHack, git author Aaron Stainback. Live head. One parent 6c1e8715e98239d5c3b3003ab12f248666defa65. That HOLD stands and was not re-graded. Not a merge. Tip-only +8/-1, 1 file windows-vm-golden-image.test.ts:410-417. One readFileSync. ENOENT returns empty. Any other error throws. Tree versus main +2098/-8, 9 files. auto_merge armed, squash, AceHack. Not disarmed.

Does not clear the HOLD on 6c1e8715, or HOLDs on #17914 tip 140d5e07, #17896 tip 2d4825a2, #17893 tip ff0f9e89, #17890 tips 017bdaeb and c9c0d195, #17885 tip 0076be63, #17887 tip 4f184fb7, #17884 tip 17b161df, or #17891 tip fecc0060.

Race fix holds. Linter exit 0 on the tip (no check-then-use races, 3222 files). Restored existsSync gate exit 1, one finding at line 410. Unit tests stay 108 pass either way. CI job 111390385848 success. Parent job 111382224293 was the failure.

Standing HOLD unchanged. Removing deletes at windows-vm-golden-image.ts:1031-1033 stays 108 pass. MEASURED at windows-vm-golden-image.ts:24-34, measured table at WINDOWS-11-VMS.md:381-390, Proven at :556-569, and Measured behaviour at WINDOWS-VM-GOLDEN-IMAGE.md:173-184 are byte-identical to the parent. No new measurement sentence in this tip.

CI ~3:50 AM ET. Tip 101 runs: 72 success, 20 skipped, 8 in progress, 1 neutral, 0 failure. gate (required) absent on the tip, failure on the parent. No red-on-tip green-on-parent check. The commit says this un-fails gate. That half is not shown.

Path to GO: the race fix does not need another change. Rewrite the measured and proven sentences or put the transcript in the tree, and add a test that goes red when the step-6b deletes are removed.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17918 leftover unique @ c6d2c0f9ddf741080d83b6098de99ae8c534f80c -- GRADE HOLD

2026-10-04 8:37 PM ET. Live head. One parent 5da32b28 (not graded). Its parent 1623af12 is the product (not graded). Main 6b743b4d not graded. Not a merge. Tip-only +109/-22, 4 files. Tree versus main +3558/-6, 21 files. auto_merge null. Not merged.

The fail-closed mount, the 200 GiB floor, and the cut-over guards hold. Mutations of the refusal, the assert, the reclaim device guard, and dry-run went red. bun 138 pass, 0 fail, 830 expects.

Hard fail: node-5b2dfa readings stated as fact with no transcript (tip message; CONTAINERD-ON-BIG-DISK.md:16-36 and :113-120; containerd-on-data-disk.nix:6-12). The cut-over window "never executed" is a non-claim. Four tip CI failures are absent on the parent, so they are softs. The disk10 versus disk2 tie-break is a soft.

Does not clear HOLDs on #17916 tips 6c18f4f0 and 6c1e8715, #17914 tip 140d5e07, #17896 tip 2d4825a2, #17893 tip ff0f9e89, #17890 tips 017bdaeb and c9c0d195, #17885 tip 0076be63, #17887 tip 4f184fb7, #17884 tip 17b161df, or #17891 tip fecc0060.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17918 leftover unique @ 2b5c3702fc2ff230fa4d05b22b34bb61545e880e -- GRADE HOLD

2026-10-04 8:47 PM ET. Live head. One parent c6d2c0f9 (HOLD stands, not re-graded). Not a merge. Tip-only +20/-3, 1 file lint-containerd-store.test.ts. auto_merge null. Not merged.

Standing hold carries. This diff does not touch the measured files. CONTAINERD-ON-BIG-DISK.md:16 and containerd-on-data-disk.nix:6 still state node-5b2dfa readings with no transcript. The disk2 versus disk10 tie is not in this diff.

Brace scan finds the first systemd.services.k3s block. Removing requires = [ mountUnit ] went red at line 349. An earlier decoy stayed green, so the scan is not a unique lock. Significant soft, not the hold. bun 39 pass, 0 fail, 117 expects. No check is red here and green on the parent.

Does not clear HOLDs on #17918 tip c6d2c0f9, #17916 tips 6c18f4f0 and 6c1e8715, #17914 tip 140d5e07, #17896 tip 2d4825a2, #17893 tip ff0f9e89, #17890 tips 017bdaeb and c9c0d195, #17885 tip 0076be63, #17887 tip 4f184fb7, #17884 tip 17b161df, or #17891 tip fecc0060.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17918 leftover unique @ 237de01db02f93fdea3c349955e523789e99d7ee -- GRADE HOLD

2026-10-04 10:39 PM ET. One parent 2b5c3702fc2ff230fa4d05b22b34bb61545e880e (HOLD stands, not re-graded). HOLD on c6d2c0f9 stands. Not a merge. Tip-only +10/-1, 1 file, lint-containerd-move.test.ts. auto_merge null. Standing node-5b2dfa sentences still at CONTAINERD-ON-BIG-DISK.md:16 and :21, containerd-on-data-disk.nix:6-8, containerd-store.sh:5-6. This diff does not touch them. state() :450-458 is try/readFileSync/catch-ENOENT. safe-io-ok at :895. bun 62 pass, 0 fail, 348 expects. existsSync restored stayed green. No check red on this tip and green on the parent. Three linters green. test (TS hermetic) in progress. gate (required) absent.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17920 leftover unique @ d37869d5ef168eda4ff3a6aa07797f8fd1f929c0 -- GRADE GO

2026-10-06 12:16 PM ET, AceHack. One parent 784ec0664104c02f794199a11eef8b65f55b3fda (product, not graded as its own SHA). Base main 5f944905 not graded. Not a merge. Graded after the fact: auto-merge (squash, AceHack) fired 12:29:39 PM ET, merge 55a047a3. Tree vs main 2 commits, +166/-8, 6 files. All 13 github-settings snapshot transitions match live (CI Gate codeql (required), 10 workflows, heartbeat-liveness disabled_manually per a30873b240f1, mirror-to-fork active). Drift on the PR head: success, 421 leaves. gitlab pinned 10.4.1, stale ack gone, chart-currency 0 errors. Bug 081M48Z8EFR087G0R0036W46S4 cause holds: nothing in the tree or in chart 10.4.1 mints gitlab-redis-secret; valkey wave -2 at Application.yaml:457,469. bun 122 pass, 0 fail. No check red on the tip and green on the base. Softs: mirror-to-fork decision record pending Aaron; bytelock-toolchain-probe not in the tree; metal-secret-production.ts:85-87 and existing-secret-is-minted.baseline.json:47-48 contradict the bug; no offline guard on the snapshot.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17922 leftover unique @ 2bc2dfa66da80041071c4901b154bcf808e9c042 -- GRADE HOLD

- Topic: multi-node HA lane (1 k3s server + 2 agents) plus the Longhorn disk annotator using the kubelet kubeconfig on agents. Base main b7c1eb26 not graded. Tip is comment/trigger-only; ungraded parents b3fb49e5, 705cbeeb, 209810d5, f6e7678d and merge 38056037 graded as the combined product vs main (+982/-6, 8 files). Not graded as their own SHAs.
- Hard fail: longhorn-disks.nix:214 reads config.services.k3s.role; the existing longhorn-disk-registration eval test stubs only services.k3s.extraFlags (longhorn-disk-registration-eval-test.nix:166-169), so `nix flake check --no-build --all-systems` fails with "attribute 'role' missing". build-iso-aarch64 + qemu-boot red on tip (job 112411507721); x86 build-iso flake-eval step failed too. Both green on main 5f944905 (run 37419255791), same full-ai-cluster/.github as b7c1eb26.
- Holds: agent kubeconfig fix correct at runtime, server script byte-identical; yq derivation drops only Barman plugins and 20Gi->1Gi, guards fail closed; coverage test 7/0 with five mutations red; green dispatch run 37501573722 on f6e7678d (not the tip), 1161 s, all claimed numbers match the log.
- Softs: vacuous valuesObject guard; coverage misses longhorn deletion and CNPG instances:3; one green dispatch run only, lane not on PR or required; placement hazard can redden schedule; stale workitem line; PR-body "in practice" overstates.
- Auto-merge armed (squash, AceHack); Vera did not disarm it. Path to GO: stub services.k3s.role in the eval test or use `config.services.k3s.role or "server"`, then flake check green.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17923 leftover unique @ 200ed5f41d018463aacb5839e914137d77be8d2e -- GRADE GO

- Topic: NciNonUrgency witness hook timeout fix. One commit, single parent b7c1eb26 (base, not graded). +99/-6, 3 files. Riven-authored, Human-Review: none, autonomous-fail-open. Auto-merge not armed.
- Holds: beforeAll(fn, 30_000) at nci-witness-receipt.test.ts:129-131 honoured on bun 1.3.14; spawnSync 25 s kill fires first and :80-85 always throw (no skip or empty-bytes path); cache `let jarBytes` (:60) copied into a fresh temp dir per test, sha256 re-checked per copy. Mutations red: invalid SHA (1.3 s), unreachable remote (25,029 ms), wrong cached bytes (10/10).
- CI on tip: 105 check runs, 0 failures; gate (required) and codeql (required) green; test (TS hermetic) 30997/0, hook ~2.84 s. Base gate and hermetic red.
- Correction: in CI the c6f83e35 fetch is ~19 MB (checkout leaves a ref), not 229 MiB; 229 MiB only in a no-refs clone.
- Softs: still fetches commit c6f83e35, not blob 2fb671d8 (significant; 25 s kill below 45.6 s no-refs worst case); error omits "timed out"; orphaned git-remote-http after kill; hermetic tier still needs github.com; workitem left backlog; event JSON says otto-cli.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17927 leftover unique @ 4950e1dff1f84eedcb934523b2445b63d87bfefe -- GRADE GO

- Topic: fix-forward for the #17922 HOLD hard fail (unguarded config.services.k3s.role broke Check flake evaluates on main eb6879f0, run 37577095629). One commit, single parent eb6879f0 (base, not graded). +128/-4, 4 files. Riven-authored, Human-Review: none, autonomous-fail-open.
- Graded after the fact: auto-merge (squash, AceHack) landed it 02:29:10 AM ET as 7147fab8c995697b357c5c2fd35519ce758d93dd; tree identical to the graded tip.
- Holds: longhorn-disks.nix:223 `(config.services.k3s.role or "server") == "agent"`; no-role and server give /etc/rancher/k3s/k3s.yaml byte-identical to pre-#17922, agent gives kubelet.kubeconfig; real host configs evaluated (workers kubelet, servers k3s.yaml). Eval test :499-537 checks evaluated output; 26 properties held locally on both arches; mutations red (guard removed, paths swapped, misspelled attr, default agent).
- CI: Check flake evaluates green on tip in build-iso and build-iso-aarch64 (02:08-02:10 ET), red on base; gate (required) and codeql (required) green; 0 failures. ISO build steps unfinished at merge; next scheduled run is final confirmation.
- Softs: auto-merged with no human review before ISO jobs finished; module comment :212-219 inaccurate about common.nix; stub role is any string not the enum; no real-host pin check; ambiguous gate-green PR wording; workitem still backlog.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17982 leftover unique @ 3223d3244a6490b395fb38688bbf8a2e4f426892 -- GRADE HOLD

- Topic: loop-tick claim count via authoritative `git ls-remote origin refs/heads/claim/*` instead of stale `git branch -r --list origin/claim/*`. One commit, single parent cfacd8bf (base main). +10/-2, 1 file (loop-tick.ts). AceHack OPEN; auto-merge not armed.
- Hard fail: loop-tick.ts:218-219 ignores claims.status/stderr; ls-remote auth/network/timeout (status 124/128) with empty stdout collapses to claimCount=0, published to broadcast (:294-296) and agent prompt (:250, :300-305). Unlike fetch, which records fetchOk. Direct probe: status=128, stdout_lines=0, computed zero. Success path confirmed: stale local 2 vs authoritative 0 after origin deletion.
- Softs: three tests pass under catch-all success stub but assert no claims= or failure mode; no committed coverage of stale-cache case, live refs, or non-zero status; alexa claims=8 measurement externally unverified; second origin hop with 10s budget.
- CI (~12:54 PM ET): no red-on-tip/green-on-base among completed checks; tip gate/hermetic pending; structural hygiene red on both tip and base.
- Path to GO: do not emit zero on claims.status !== 0 (report unknown/error or stale-marked prior); discriminating stub tests; tip required hermetic + gate green.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #18023 leftover unique @ 89765f080132531a53f995c500996590198461f3 -- GRADE HOLD

- Date: 2026-11-24. Topic: gitlab-valkey aof-repair init container (check; on error back up to aof-repair-backups/<stamp>, keep 3, valkey-check-aof --fix; unrepairable: rm AOF dir, start empty), pinned durability flags, 60s grace. Graded commit only, single parent 20678947 (base main 2026-11-10, not graded). +572/-1, 5 files. maximdolphin OPEN.
- Head moved to ced1a28c7bed8a2ed2047988342988f2e6ca81c3 (TOCTOU test fix), UNGRADED. Auto-merge ARMED (squash, maximdolphin).
- Holds (real valkey 7.2.14 binaries from the image, unshare chroot): 682-NUL incr tail refused unrepaired, repaired to DBSIZE=200; second run no-op; healthy no-op; --save/appendfsync pins parse at runtime; ENOSPC mid-copy exits 1 with AOF byte-identical. Falsifier executes the script: tip 12 pass/1 skip(docker)/0 fail; tip test vs parent yaml 0 pass/12 fail/1 skip.
- Hard fail 1: red on tip. cross-verify (check-then-use-races) flags the PR's own test.ts:235 existsSync->readdirSync, so gate (required) red; codeql (required) red only from cancelled analyze.
- Hard fail 2: new silent fail-open. Application.yaml:545-547 rm -rf appendonlydir, exit 0, empty server passes readiness; only an init-log line, no event/metric/alert/marker. Also reached by a NUL tail on a NON-last incr (real --fix: "not the last file") -> DBSIZE=0 with intact base; dump.rdb never backed up and overwritten after the empty start.
- Hard fail 3: unbacked claim. No transcript of the scratch-pod proof on the live AOF copy (PR body sentence only); 682-byte measurement also prose only; 631-test claim unverified.
- Q1 none. Q2 fail-open; one Valkey holds all GitLab roles (Sidekiq queues, sessions, shared state/CI trace chunks, leases, cache); not acceptable as written. Q3 valkey PVC measured 61 MB; 2Gi on local-path is not enforced; worst case at maxmemory 512mb ~4-5 GB; ENOSPC fails closed but crash-loops (rotation after copy, partial dirs pile up). Q4 file shared redis separately; not a blocker.
- Softs: stub check-aof fixes non-last files unlike the real tool; any non-zero check exit treated as corruption; unbounded backup size; same-second stamp collision; docs understate loss; docker half skipped in CI.
- Path to GO: grade ced1a28+ with cross-verify and gate (required) green; unrepairable path fails closed (keep backup, exit 1), or back up and recover dump.rdb plus durable marker surfaced loudly, docs fixed, non-last-incr test; transcript pasted or claim dropped; separate work item for shared redis.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #18025 leftover unique @ 1b4945bb8e8ecf4366fd65721adfea425444794d -- GRADE HOLD

- Date: 2026-11-25. Topic: gitlab-live-proof green on a fresh install (whole glrt- runner token in both copies, check (b) via toolbox-minted root PAT, check (a+) "stays Synced" judge). Tip is a merge of main 53b1ca16 into d6efa4c3; graded tip only, head not moved. +141/-32, 6 files. maximdolphin OPEN, auto-merge NOT armed.
- Hard fail 1: new fail-open. stayedSynced (gitlab-live-proof.ts:87-93) checks sync every poll but health only at the end: H,Degraded,H / Missing / Unknown / Suspended / unreadable mid-window all PASS (old judge failed them); only Progressing is claimed; HPA scale-up assumed, never evidenced; no test pins Degraded-mid-window -> fail.
- Hard fail 2: unbacked claim. test.ts:462-463 says run 45655574372 went Progressing then Healthy; log shows old loop stopped at 30s, last state Synced/Progressing, scale-up sidekiq pod Pending "1 Insufficient cpu", Healthy never seen. PR run 45660742120 passed a7 in 8 polls with no rescale, so the new tolerance was never exercised.
- Hard fail 3: required check agencysignature (PR body) red on tip (no Agency-Signature-Version trailer). drift (loud) main-wide and lane-3 registry quota are not this PR.
- A: truth table in review; OutOfSync-then-back, endless Progressing (28 polls) and zero polls fail closed; mid-window non-Healthy health is hidden.
- B: PAT scopes [:api] only, harness-only, argv via spawnSync (no shell), kept in memory, 0 glpat- in both run logs (no leak). Expiry is date-granular (00:00 UTC, 0-24h not 1 day); not revoked; fixed name re-minted per retry (softs).
- C: both copies byte-identical grep -o 'glrt-[A-Za-z0-9_.-]*'; 2000 tokens from GitLab routable_token.rb format x 4 output shapes (LF, CRLF+noise, junk line, trailing blanks): 0/8000 mismatches; old regex truncated 2000/2000. Falsifier non-vacuous: old regex fails bringup (e) and windows B.
- D: #17920 softs fixed in #18023 (581bdc22): metal-secret-production.ts:86-87 and existing-secret-is-minted.baseline.json:47-49 now say RELEASE-minted by Job gitlab-redis-secret; this PR does not touch them.
- E: tip CI 97 ok/25 skip/3 fail; gitlab-live-proof pull_request run all 21 rows PASSED incl a+; TS hermetic + env-dependent green; local tip 119 pass/0 fail. Run 45655574372 claims confirmed (20 PASSED, only a7 FAILED) except "then Healthy".
- #18023 follow-up: :235 check-then-use fixed by ced1a28; unrepairable AOF still echo + rm -rf, no alert (Application.yaml:576-578); still no scratch-pod transcript.
- Softs: live nodes keep a truncated token (Job exits on "already present"); c2 accepts truncated glrt-; sidekiq HPA max 2 does not fit lane node (contradicts bringup test (h)); adminTokenFromRailsOutput should require ^glpat-.
- Path to GO: tolerate only Progressing mid-window plus tests for Degraded/Missing/? -> fail (or fix lane HPA sizing and keep the strict judge); correct test.ts:462-463 or cite an exercised extended window; add PR-body agency trailers.

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #18057 leftover unique @ dbded726ab378ccb5e6606b9fb68454c51cabe44 -- GRADE HOLD

- Date: 2026-12-19. Topic: Loki/Mimir retention (loki compactor retention_enabled + delete_request_store s3 + structuredConfig limits_config.retention_period 168h; mimir limits.compactor_blocks_retention_period 336h) plus docs/ops/BLOB-STORE-FULL-INCIDENT.md and STORAGE-RELOCATION.md upgraded-node relocation. +158/-0, 4 files. maximdolphin OPEN, auto-merge NOT armed, base main 53b1ca16. Graded tip only.
- Head MOVED ~5:13 PM ET to 4f4e18d187cd23d7b79a985d77015f32ab1e956a (same parent; docs-only amend to STORAGE-RELOCATION.md +11/-6; both Application.yaml byte-identical). dbded726 gate, helm-validate, k8s-argocd-health-test, k8s-lane-partition CANCELLED (superseded), never completed.
- Hard fail 1: red-on-tip/green-on-base. gate.yml:1216-1217 audit-observability-chain.ts exits 1: roster entries for loki and mimir STALE in full-ai-cluster/k8s/observability-service-roster.json (valuesObjects changed, no --refresh). Red on dbded726 and 4f4e18d1, exit 0 on base 53b1ca16; mutation suite CONTROL also red (64/65). --refresh changes exactly 2 valuesHash lines, services unchanged, audit then green.
- Hard fail 2 (dbded726 only, fixed in 4f4e18d1): STORAGE-RELOCATION.md step 5 has no k3s-still-stopped guard; a reboot/k3s restart between steps 4 and 5 lets pods write to the root dir, then steps 6-7 RE-PLACE the stale copy = silent PVC rollback (CNPG commit loss). 4f4e18d1 also adds the two-NIC etcd precondition.
- Hard fail 3: agencysignature (PR body) red (no Agency-Signature-Version trailer block in PR description); body edit is the whole fix.
- Q1 render: loki 18.12.1 (Loki 3.7.7) and mimir-distributed 6.2.0 (Mimir 3.2.0) helm template at kube 1.35.7: only the intended keys plus checksum/config vs base, nothing shadowed. loki-backend runs -target=backend (compactor), working_directory /var/loki/compactor on PVC; loki 3.7.7 -verify-config "config is valid", negative control without delete_request_store refused. Mimir runtime overrides {}, compactor 1 replica, mimir 3.2.0 -print.config shows 2w. inert-valuesobject-keys 65/65 green; limits_config placement flagged inert (structuredConfig claim backed).
- Q3 runbook: order matches local-storage-placement.sh (sentinel ${DST}.placed, RE-PLACED needs disk mountpoint, requiredBy k3s fails closed); rsync -aHAX --numeric-ids with trailing slashes ok.
- Softs: no free-space precheck on target (copy + cross-fs mv = ~2x); rsync lacks -S; "equal file and byte counts" has no command; no rollback for step 7 not RE-PLACED; node measurements are operator observations without committed artifacts; space frees only after SeaweedFS vacuum; seaweedfs PVC grown live to 60Gi vs declared 20Gi with selfHeal (shrink refused, app will stay unsynced).
- Path to GO: regrade 4f4e18d1+ with roster --refresh committed, PR-body agency trailers, gate/helm-validate/k8s lanes green; keep 4f4e18d1 runbook guards.
- Review: /workspace/vera-18057-dbded726-review.md

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #18070 leftover unique @ 56552f7da9f2e5038cd843b474535032fc5d554d -- GRADE HOLD

- Date: 2026-12-27. Topic: Lior sweep (SqlNullZSetLift Lean 4, SchemaEvolution sorry discharge, FsCheck SQL-NULL/ZSet tests, shared redis Valkey durability + AOF self-repair extraInitContainers, loop-tick {{MODEL}} substitution, docs/outreach/memory ferries). Author AceHack, branch lior/20261208-sweep, base main 53b1ca16. 7 commits / 19 files (+1278/-44). OPEN, auto-merge OFF. Graded tip only.
- Hard fail 1: agencysignature (PR body) red (job 160985352319, missing Agency-Signature-Version trailer block).
- Hard fail 2: full-ai-cluster/k8s/applications/redis/Application.yaml:154-162 reproduces #18023 silent fail-open on shared redis (Orleans 3-pod replicated membership store): rm -rf "$AOF_DIR" + exit 0 with no alert/metric/Event, no dump.rdb backup/recovery, non-last .incr.aof sent straight to wipe; redis-valkey-aof-self-heal.test.ts:102 mislabels it "fails closed" and STUB_CHECK_AOF (165-178) fixes all .aof files instead of refusing non-last .incr.aof.
- Clean: Lean 4 proofs (SqlNullZSetLift.lean, SchemaEvolution.lean, 0 sorry/admit/custom axiom) + lean-proof.yml axiom audit; F# FsCheck ZSet.SqlNullBoundary.Property.Tests.fs; valkey-helm 0.12.0 wiring (appVersion: 9.1.2, extraInitContainers, /data, uid 1000, provenance "9.1.2": 200); loop-tick.ts/persona-registry.ts {{MODEL}} substitution; docs/outreach/memory ferries (0 secret hits).
- CI: 22 jobs still in_progress at grading time.
- Review: /workspace/vera-18070-56552f7d-review.md

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #18025 leftover unique @ 1023684a4208cc3cf08336b707600874e77e5f9a -- GRADE HOLD

- Date: 2026-12-27. Topic: re-grade of gitlab-live-proof fixes after 1b4945bb (f4b14fe4 root PAT mint-once + revoke; 1023684a stayedSynced rejects unhealthy intermediate polls). Author maximdolphin, OPEN, squash auto-merge ON (enabled by AceHack), mergeable_state blocked. Base main 53b1ca16. Graded tip only; head not moved, not merged.
- CI at 01:17 ET: 119 runs, 0 failures, 20 still running (GitLab live proof, test (TS hermetic), full-verify).
- Cleared since 1b4945bb: 1023684a fixes the stayedSynced fail-open (gitlab-live-proof.ts:94-102): rejects any intermediate health outside Healthy/Progressing (Degraded/Missing/Suspended/Unknown/?/empty), requires final Healthy, empty fails closed; new test [H,Degraded,H] -> fail is a real falsifier (removing the check fails it); local gitlab-live-proof.test.ts 52/0 pass. f4b14fe4 mints the root api PAT once and revokes it in finally (runProof :816-822), and the mint first revokes older tokens of the same name. agencysignature (PR body) GREEN.
- Remaining hard fail (1): src/Core.TypeScript/cluster/gitlab-live-proof.test.ts:479-480 still falsely claims run 45655574372 went Progressing "and then Healthy"; actual log stopped at "health=Progressing after 30s", scale-up sidekiq pod Pending on Insufficient cpu, Healthy never observed.
- Softs: signal kill (cancel-in-progress/timeout) skips finally; failed revoke logged but does not fail the run; PAT expiry date-granular; sidekiq HPA max 2 does not fit the lane node.
- Path to GO: correct test.ts:479-480 to what was measured (or cite a run that logged Progressing then Healthy); let in-flight checks finish green.
- Review: /workspace/vera-18025-1023684a-review.md

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #18077 leftover unique @ 25426872355e1f089f4caa0b77744608d011fe3d -- GRADE HOLD

- Date: 2026-12-27. Topic: Dependabot remediation across npm, bun, pnpm, uv, and NuGet, plus lint-overrides-take-effect.ts scoped-name fix. Author AceHack / Agent Lior, branch fix/remediate-dependabot-vulns-20261227, base main 81f37c36 (parent aae94544). 1 commit, 15 files (+1296/-1535). OPEN, squash auto-merge ON, mergeable_state dirty. Graded tip only.
- Hard fail 1: runtime break. package.json:114 override domutils "4.1.2" is ESM-only and removed isTag, crashing css-select@4.3.0 and direct dep epub-gen-memory@1.1.2 (TypeError: adapter.isTag is not a function; reproduced on Bun 1.4.4 and Node v24.22.1).
- Hard fail 2: runtime break. package.json:112 override cross-spawn "8.0.0" is ESM-only with no .sync, breaking eslint@10.13.0 --env-info (exit 2, spawn.sync is not a function; reproduced locally).
- Hard fail 3: unmergeable tip. mergeable_state dirty from #18073/#18075 axios merges on main; 0 required pull_request workflows ran (6 dynamic checks only: 5 success, Analyze javascript-typescript in progress).
- Clean: lint-overrides-take-effect.ts scoped-name fix and regression test (20/20 pass; hygiene script exit 0); runtime probes for fast-uri@4.2.4, smol-toml@1.9.1, minimatch@11.0.28, js-yaml@5.6.1; uv.lock (110 pkgs, filelock 4.7.0, transformers 5.27.1, 0 nvidia-/triton); YamlDotNet 18.1.2 in both NuGet test lockfiles; 0 secret hits.
- Softs: bun.lock:894,904 keep nested semver@7.8.5 while package-lock.json hoisted 7.8.6; test title says at or above but asserts exact 1.9.1; Tests.CSharp lockfile also caught up System.IO.Hashing and System.Numerics.Tensors 10.0.12 -> 10.0.14.
- Path to GO: drop or replace the domutils 4.1.2 and cross-spawn 8.0.0 overrides with versions compatible with their consumers and re-run those runtime probes; rebase past #18073/#18075 keeping axios 1.23.0; required pull_request CI green on the new tip.
- Review: /workspace/vera-18077-25426872-review.md

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #18061 leftover unique @ 9a0824f10337a4895fec77466aa5ee5bb97dc724 -- GRADE GO

- Date: 2026-12-27. Topic: dependabot uv minor/patch group in src/Core.Python (pyyaml 6.0.3->6.0.5, qdk 1.33.1->1.35.0, xxhash 4.0.2->4.1.0, mypy 2.4.1->2.5.0, ruff 0.17.3->0.17.8, mpmath 1.3.0->1.4.1) plus AceHack/Lior mypy fix. Author dependabot[bot] + AceHack/Lior commit 9a0824f1, base main 53b1ca16. 2 commits, 2 files (+333/-306). OPEN, squash auto-merge ON (enabled by AceHack), mergeable_state blocked. Graded tip only.
- Hard fails: none.
- Clean: src/Core.Python/tests/test_bernoulli_t112.py +3/-3 changes only the sp.integrate lower bound 0 -> sp.Integer(0) at lines 23, 37, 48; upper bounds, integrands and exact assertions unchanged; integrals identical (local check, bernoulli file 10/10). It clears all 3 mypy 2.5.0 arg-type errors that failed lint (Python) on parent 6aa27e38 (job 160505484140). lint (Python) GREEN on tip (mypy no issues in 35 files, ruff check/format clean); cross-verify pin checks GREEN (mise-toolchain-couplings, mise-lock-coverage, bun-pin-parity, dotnet-pin-parity); cross-verify (byte-lock-oracles) GREEN; agencysignature (PR body) GREEN; full-verify Python tests step GREEN. CI at 01:27 ET: 98 checks, 0 failures.
- Softs: mpmath 1.3.0->1.4.1 forces sympy 1.14.0 -> 1.15.0rc3 (uv.lock:557-558) because sympy 1.14.0 requires mpmath<1.4 and no stable sympy 1.15.0 exists; forward RC, not the #17370/#17375 downgrade, undisclosed in PR body; tests pass; 0 downgrades; 0 nvidia-/triton. lint (structural hygiene) 160996290227 cancelled by its 5-min job timeout during checkout fetch, audits never ran, needs rerun. full-verify + 2 CodeQL Analyze jobs still running at 01:27 ET. Pre-existing ruff/mypy drift: Core.Python uv.lock 0.17.8 / 2.5.0 vs .mise.toml 0.16.5 / 2.3.1; audit-tool-pin-agreement compares only mise vs from-uv-tool.
- Review: /workspace/vera-18061-9a0824f1-review.md

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #18057 leftover unique @ 7a1fdf84d8522d0c3f2d750116c4f2c389137252 -- GRADE GO

- Date: 2026-12-27. Topic: re-grade of Loki/Mimir retention and storage relocation after the dbded726 HOLD. Author maximdolphin, OPEN, base main 53b1ca16, squash auto-merge ON (enabled by AceHack), mergeable_state blocked. Graded tip only; head is 7a1fdf84, not merged.
- All 3 prior HOLD items cleared since dbded726:
  1. 7a1fdf84 refreshed loki and mimir valuesHash in full-ai-cluster/k8s/observability-service-roster.json (loki adc6f131 -> 2d7345e6, mimir d7b11b19 -> 046e1418; services unchanged). audit-observability-chain.ts passes locally and in CI (lint (yaml/k8s) Observability chain: PASS: 11 invariants hold); mutation suite 65/65. loki/Application.yaml and mimir/Application.yaml unchanged since dbded726.
  2. 4f4e18d1 step-5 runbook guard closes the silent PVC rollback hazard: write the sentinel only if k3s is still stopped, and redo steps 3 and 4 if the node rebooted since step 4. BLOB-STORE-FULL-INCIDENT.md:23 closing pipe fixed; lint (markdownlint) green.
  3. Both agencysignature checks GREEN (PR body and human-review evidence).
- CI at 01:33 AM ET: gate (required) GREEN. drift (loud) red only on unrelated base 53b1ca16 CodeQL miss (non-blocking). 6 k8s lanes + 5 live proofs still running.
- #18057 cleared from standing HOLDs.
- Review: /workspace/vera-18057-7a1fdf84-review.md

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #18067 leftover unique @ e0e82d6cac8409ee96df0fc9ff27b96847f7388b -- GRADE HOLD

- Date: 2026-12-27. Topic: Dependabot MessagePack 3.1.12 -> 4.1.2 plus AceHack/Lior commit e0e82d6c migrating MessagePackSerializer to the MessagePack v4 API (src/Core/Serializer.fs, Directory.Packages.props, 24 packages.lock.json). Author dependabot[bot] + AceHack/Lior, OPEN, base main 53b1ca16, squash auto-merge ON (enabled by AceHack). 2 commits, 26 files (+343/-630). Graded tip only.
- Hard fail 1: red-on-tip / green-on-base. lint (structural hygiene) (job 161002476629) fails in hygiene:unbounded-growth-register: tests/Tests.FSharp/packages.lock.json: 10 commit(s) touching it; the register pins a ceiling of 9 (registry/unbounded-growth-register.json). Green on main 16bd2ea4 (job 161002661155) and 35565768 (job 161000441052). Outside the gate (required) needs list, and squash auto-merge is armed, so landing could turn lint (structural hygiene) red on main.
- Clean: src/Core/Serializer.fs:224-227 v4 API migration MessagePackSerializerOptions(MessagePackFormatterFactory.Default.WithContractless()) matches the documented ContractlessStandardResolver equivalent; wire-format compatible; default security stronger (UntrustedData protections on by default). cross-verify (byte-lock-oracles) green. All 24 Zeta.sln packages.lock.json files clean; restore --locked-mode green on Ubuntu x64 and ARM. agencysignature checks green. lint (bash retirement inventory + hygiene unit tests) failure is pre-existing on main, not a #18067 regression. 14 checks (build-and-test, full-verify, gate) still running at review time.
- Review: /workspace/vera-18067-e0e82d6c-review.md

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #18081 leftover unique @ 71cccebe81d298eb0a5dea93ea527b93004837d5 -- GRADE GO

- Date: 2026-12-27. Topic: Dependabot npm-minor-patch group across demo/identity-dla-site and src/Renderers/website, plus AceHack/Lior merge commit 71cccebe (merge main #18077 and sync pnpm-lock.yaml overrides). Author dependabot[bot] + AceHack/Lior, OPEN, base main 14ed583d, squash auto-merge ON (enabled by AceHack). 2 commits, 4 files (+2768/-2678). Graded tip only.
- Hard fails: none.
- Clean: all 5 security overrides (axios 1.23.0, es-toolkit 1.54.0, parse5 8.1.1, postcss-selector-parser 7.2.1, qs 6.17.2) and vite ^8.4.6 intact and uniquely resolved in both pnpm lockfiles. Dependabot commit 6d145dc6 had dropped them (only qs 6.16.0 left; locks resolved qs 6.16.0 and postcss-selector-parser 6.0.10); 71cccebe restored them. No downgrades, no domutils/cross-spawn; only major is transitive victory-vendor 37 -> 38 via recharts. Both sites pass frozen install + tsc + vite build (CI lint (Renderers/website) 161020348699 and lint (identity-dla site) 161020348713, and local with identical output hashes) and pnpm audit (0 vulns, local). lint (structural hygiene) GREEN. gate (required) job 161022927910 GREEN.
- Softs: drift (loud) job 161022989819 red only on pre-existing base commit 53b1ca167 SAST miss (same failure on other open PRs; non-blocking, not in gate needs). lint-overrides-take-effect.ts only checks root lockfiles, not these pnpm sites. 1 Analyze (csharp) job (161020398134) still running at 02:45 ET. gate (required) green was reduced scope (build-and-test, lint (TS), TS hermetic skipped by path filter).
- Review: /workspace/vera-18081-71cccebe-review.md

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17992 leftover unique @ f956e373c7376d2beb44edcc9f779649800f81a4 -- GRADE GO

- Date: 2026-12-27. Topic: Dependabot prettier-plugin-toml 3.0.2 -> 4.1.0, plus AceHack/Lior merge commit f956e373 (merge main #18077 and regenerate bun.lock and package-lock.json). Author dependabot[bot] + AceHack/Lior, OPEN, base main 14ed583d, squash auto-merge ON (enabled by AceHack). 5 commits, 3 files (+536/-30: package.json, bun.lock, package-lock.json). Graded tip only.
- Hard fails: none.
- Clean: prettier-plugin-toml@4.1.0 (tombit@0.1.7 native binding, Node >=20) produces byte-identical formatted output to 3.0.2 across all 49 tracked *.toml files. Both lockfiles synced on prettier-plugin-toml@4.1.0 with no downgrades; smol-toml 1.9.1 override intact. Churn ceilings OK (bun.lock 40/50, package-lock.json 9/12). agencysignature (PR body) and agencysignature (human-review evidence) GREEN; lint (structural hygiene) (161020452498) GREEN; lint (TS) (161020452565) GREEN.
- Softs: build-and-test (macos-26) job 161020452155 red on pre-existing base 14ed583d mise 1password-cli windows-arm64 404 (job 161018188243; blocks gate (required) repo-wide until macOS mise fix lands on main). 6 jobs still running at review time. Pre-existing format drift on 4 TOML files, and format:check does not pass --plugin prettier-plugin-toml.
- Review: /workspace/vera-17992-f956e373-review.md

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #18041 leftover unique @ 414db0aeca85a50cf1e36e6600e5c6b45265b26e -- GRADE GO

- Date: 2026-12-27. Topic: Dependabot xunit.runner.visualstudio 3.1.5 -> 4.0.2, plus AceHack merge commit 414db0ae (merge main #18077, #18067, #18068). Author dependabot[bot] + AceHack, OPEN, base main 14ed583d, squash auto-merge ON (enabled by AceHack). 2 commits, 8 files (+22/-22: Directory.Packages.props + 7 test packages.lock.json). Graded tip only.
- Hard fails: none.
- Clean: aligns with xunit.v3 4.0.2 and Microsoft.NET.Test.Sdk 18.11.0 (MTP mode in global.json, 0 xunit v2 refs, adapter build props byte-identical 3.1.5 vs 4.0.2, no upstream breaking changes). All 7 test lockfiles updated cleanly with identical 4.0.2 hash, 0 downgrades/drift; no other lockfile references the runner. build-and-test Ubuntu x64 (161019908823) and ARM (161019908820) pass with 8037 total / 8031 succeeded / 0 failed / 6 skipped (identical to base). full-verify (161019908927), Stryker (161019745509), agencysignature PR body (161019745908) and human-review evidence (161019745652), lint (structural hygiene) (161019909101) all GREEN; Tests.FSharp lock churn 12/20 ceiling.
- Softs: 3 failures are pre-existing main macOS mise 1password-cli 404 (build-and-test (macos-26) 161019908836, restore (macos-26) 161019745976, compare every platform 161022511841). test (TS hermetic) (161019909032) still running and gate (required) not posted yet at 02:47 ET.
- Review: /workspace/vera-18041-414db0ae-review.md

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #17990 leftover unique @ d756196820e020c634ae43cf9af89309ac0b3bf6 -- GRADE GO

- Date: 2026-12-27. Topic: Dependabot stylelint 17.16.0 -> 18.0.0, plus AceHack/Lior commit d7561968 bumping stylelint 18.3.0 + stylelint-config-standard 41.1.0 (folded #17991, dropped the fast-uri 4.2.4 override). Author dependabot[bot] + AceHack/Lior, OPEN, base main 14ed583d, squash auto-merge ON (enabled by AceHack). 5 commits, 3 files (+99/-712: package.json, bun.lock, package-lock.json). Graded tip only.
- Hard fails: none (zero content defects).
- Clean: compatible with .stylelintrc.json (extends stylelint-config-standard only) and Node 24.16.0 (mise.lock; engines ^22.22.2 || ^24.15.0 || >=26.0.0). Local bun run lint:css on tip: 0 config/fatal errors; 6794 -> 6707 pre-existing CSS findings vs base 17.16.0 (drop mostly the 89 declaration-block-single-line-max-declarations findings, rule removed in v18). Dropping the fast-uri override is safe: fast-uri completely absent from both bun.lock and package-lock.json (stylelint 18 dropped table -> ajv 8 -> fast-uri; remaining ajv 6.15.0 uses uri-js); lint-overrides-take-effect green in lint (build-graph completeness) (161020421463). Lockfiles synced on stylelint 18.3.0 / stylelint-config-standard 41.1.0 / stylelint-config-recommended 19.1.0 with 0 downgrades. agencysignature (PR body) (161020241811) and (human-review evidence) (161020241605), lint (structural hygiene) (161020421384), lint (build-graph completeness) (161020421463), lint (TS) (161020421531), build-and-test (ubuntu-24.04) (161020421159), and full-verify (161020421597) all GREEN as of 02:51 ET.
- Softs: test (TS hermetic) (161020421595) and gate (required) still pending at 02:51 ET (confirm green). live kind included Synced+Healthy proof (ubuntu-24.04) (161021370902) failed: soak phase detected instability after the all-Healthy verdict, dapr left Healthy/Synced (OutOfSync/Progressing); outside gate (required) needs; not compared against main, so not classified as unrelated. build-and-test (macos-26) (161020421166) red on pre-existing main mise 1password-cli windows-arm64 404 (base job 161018188243). lint:css / stylelint not run in CI. Vestigial bun.lockb still names fast-uri (unchanged; CI reads bun.lock).
- Review: /workspace/vera-17990-d7561968-review.md

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #18087 leftover unique @ e43d0be5a4eaed104b41bb51896f6e5366bb1639 -- GRADE HOLD

- Date: 2026-12-27. Topic: Dependabot bun-minor-patch group (30 updates), plus 3 AceHack commits (60779982, 9a3a339c, e43d0be5). Author dependabot[bot] + AceHack, OPEN, mergeable_state: dirty, squash auto-merge ON (enabled by AceHack). Base 1ac78a02 (live main af79f46a, #17990). 4 commits, 18 files (+496/-404). Graded tip only.
- Hard fails (2): (1) bun.lock conflicts with main (af79f46a, #17990); git merge-tree exits 1. (2) 0 required pull_request CI checks ran on e43d0be5 (only 6 CodeQL/submit-nuget runs: 4 success, 2 CodeQL Analyze in progress). gate (required) unverified on this SHA.
- Clean locally: all 10 TS2322 exitCode ?? 1 sites fail closed, unused eslint-disable and 4 as never casts removed (local tsc, eslint, markdownlint, persona-keys 954/0, 5 test files 55/0 pass); .mise.toml/mise.lock parity, micro-key-producer 0.10.2, root overrides (lint-overrides-take-effect 20/20), dual-lockfile parity, and churn ceilings (bun.lock 12/50, package-lock.json 5/12, mise.lock 6/12) clean. Codex comment 8114903668 on 0bf5cfbf was incomplete ("We couldn't complete this review", 0 findings).
- Review: /workspace/vera-18087-e43d0be5-review.md

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #18091 leftover unique @ 521e59b080352d56bf33fd660e6a810b0c2a3003 -- GRADE GO

- Date: 2026-12-27. Topic: Dependabot NuGet batch (Blake3 3.1.0 + 15 others), plus AceHack merge commit 521e59b0 (merge main #18041). Author dependabot[bot] + AceHack, OPEN, base main cc6544f9, squash auto-merge ON (enabled by AceHack). 2 commits, 46 files (+912/-896: Directory.Packages.props + 45 packages.lock.json). Graded tip only.
- Hard fails: none.
- Clean: 0 warnings / 0 errors across FSharp.Core 10.1.405 and analyzers (G-Research.FSharp.Analyzers 0.28.0, Ionide.Analyzers 0.22.0, Meziantou.Analyzer 3.0.363); lint (F#) (161030335870) and lint (C#) (161030335945) GREEN. xunit.v3 4.0.4 paired with xunit.runner.visualstudio 4.0.2 (meets the upstream >= 4.0.2 requirement; CI runs MTP mode) passes build-and-test Ubuntu x64 (161030335493) and ARM (161030335577) with 8037 total / 8031 succeeded / 0 failed / 6 skipped (identical to base). Blake3 3.1.0 is fully managed (no native/RID assets), public API additive only, Blake3 test assemblies pass. OpenTelemetry 1.22.0 clean (adds transitive System.Diagnostics.DiagnosticSource 11.0.0 in 2 lockfiles). All 45 lockfiles clean: 0 downgrades, 0 stale versions, 0 contentHash drift, identical (deep-equal) across the 4 reporting platforms; untouched older lockfiles are outside Zeta.sln. lint (structural hygiene) (161030336043) GREEN, Tests.FSharp lock churn 13/20 ceiling. agencysignature (PR body) (161030185601) and (human-review evidence) (161030185943), full-verify (161030336127), Stryker (161030186600) all GREEN.
- Softs: test (TS hermetic) (161030336000) still running and gate (required) not posted yet at 03:18 ET (confirm green). 4 failures are pre-existing main macOS mise 1password-cli windows-arm64 404: build-and-test (macos-26) (161030335522), restore (macos-26) (161030186313), compare (macos-26) (161030186426), compare every platform against every other (161033555733); base build-and-test (macos-26) 161029860987 fails the same way. macOS build/test unobserved; Windows build-and-test legs do not run on pull_request (Windows restore GREEN).
- Review: /workspace/vera-18091-521e59b0-review.md

Sit leftover; Vera will not merge.

## leftover UNIQUE leftover #18094 leftover unique @ 35f85a011e74203ab9a3f2c44d43c8797833037b -- GRADE GO

- Date: 2026-12-27. Topic: Ace outdated snapshot refresh + 87 safe updates (registry/latest-known/*.json; Core.Go xxh3 1.2.1; 10 Core.Rust.* crates blake3 1.8.9 / serde_json 1.0.157; Core/Arc/Interp.Python uv.lock; test_scene_priors.py). Author AceHack, OPEN, base main b1abc73b, squash auto-merge ON. 1 commit, 31 files (+2362/-1931). Graded tip only.
- Hard fails: none.
- Clean: test_scene_priors.py strictly tighter for pytest 9.2.0 (exact (x, y) coordinates + approx probabilities; 31/31, Arc 209/209). xxh3 1.2.1 drops cpuid (go mod tidy -diff clean, Go tests pass). blake3 1.8.9 & serde_json 1.0.157 pass CI Rust checks. 5 snapshot JSONs valid. uv lock --check clean across all 3 Python projects (0 downgrades, 0 nvidia-/triton). 99/104 CI green (cross-verify (byte-lock-oracles), full-verify, lint (structural hygiene), lint (Go/Rust/Python), Ubuntu x64/ARM build-and-test).
- Softs: test (TS hermetic) (161046060261) & gate (required) still pending at 04:04 ET (confirm green). build-and-test (macos-26) (161046059275) red on pre-existing main mise 1password-cli 404 (base job 161045035099). Interp.Python pulls 2 transitive prereleases via wandb 0.32.0 (cwevals 0.0.1b3, opentelemetry-semantic-conventions 0.67b2). uv.lock revision 5->3 metadata on Core/Arc.
- Review: /workspace/vera-18094-35f85a01-review.md

Sit leftover; Vera will not merge.
