---
id: 081M2CYZ6CV087G0R003YXRW93
type: bug
state: done
priority: P2
slug: retraction-actuator-reads-only-the-first-100-check-runs-of-1
title: "retraction-actuator reads only the first 100 check-runs of 132 to decide post-push pass"
created: 2026-09-13T08:43:31.611Z
completed: 2026-12-29T06:30:27.996Z
depends_on: []
composes_with: []
---

# retraction-actuator reads only the first 100 check-runs of 132 to decide post-push pass

<!-- Work-item body. ZetaId-keyed (conflict-free, time-sortable). "Backlog" is a
     STATE = this folder; completion moves the file to workitems/done/YYYY/MM/.
     Identity is the zetaid prefix — resolve cross-refs by `081M2CYZ6CV087G0R003YXRW93-*.md` glob. -->

## Measurement (2026-09-13)

`src/Core.TypeScript/hygiene/retraction-actuator.ts:586`:

```ts
const checks = (await gh(`/commits/${pushedSha}/check-runs?per_page=100`)) as {...};
const legs = checks.check_runs.filter((c) => c.name.startsWith("build-and-test"));
if (legs.length > 0 && legs.every((c) => c.status === "completed")) {
  const pass = legs.every((c) => c.conclusion === "success");
```

`check-runs` caps at 100 per page. Measured on `main` head `2110850a6`:

| | |
|---|---|
| checks on the commit | **132** |
| returned by that call | **100** |
| invisible | **32** |
| `build-and-test` legs | 5, at indices 38, 39, 44, 45, 47 |

**NOT CURRENTLY BITING.** All five legs land inside the window today, so `pass` is
computed over the full set. This is filed as latent, not active, and the number above
is the evidence for both halves of that claim.

**WHY IT IS STILL A DEFECT.** Nothing holds the legs at those indices. The API does not
document a stable order, the roster grows (a `cross-verify` leg was added on 2026-09-13,
taking the total from 131 to 132), and the window is a fixed 100. If a leg ever falls past
index 100 the actuator has two failure modes, both silent:

- some legs visible -> `pass` is computed over a SUBSET, so a failing leg beyond the
  window reads as a pass, and the actuator records a post-push gate that never validated;
- no legs visible -> `legs.length === 0`, the branch is skipped, and it logs
  "post-push gate still running" every tick, forever.

This drives an automated retraction decision, which is what raises it above cosmetic.

**THE GENERAL SHAPE.** A truncated list is byte-for-byte indistinguishable from a short
one: both are "a JSON array with fewer items than you expected". The same defect was hit
three separate ways by hand on 2026-09-13 — a PR reported "0 failing" with 3 real failures
(127 checks), a watcher printed `SETTLED failing=0` over the same head, and a
code-scanning query reported alert #798 absent from every ref when `main` carries 786
alerts and #798 sits below the first page.

**FIX.** Page until exhausted and compare against `total_count`, which the same response
carries — then a short read is detectable rather than invisible. `forward-action-report.ts`
already does this correctly (`&page=${page}`); this call site and any future one should use
one shared helper rather than each remembering.
