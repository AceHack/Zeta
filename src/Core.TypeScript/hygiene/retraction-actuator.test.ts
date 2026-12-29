import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  ACTUATOR_WORKFLOW,
  bd001OpenTicks,
  fetchAllCheckRuns,
  git,
  grantedScopes,
  isAttributable,
  isolateBreak,
  isSha,
  missingScopes,
  readEpisodes,
  redRunSubjectPaths,
  reportIncapacity,
  touchesVectors,
} from "./retraction-actuator";

// The edge's pure fact-computations. All DECISIONS are episode-protocol's
// (12 laws there); these tests cover only what the edge computes for it.

const sweep = (tick: number, rules: string[]) => ({ tick, findings: rules.map((rule) => ({ rule })) });

describe("bd001OpenTicks — trailing consecutive open sweeps", () => {
  test("counts only the trailing run", () => {
    expect(bd001OpenTicks([sweep(1, ["BD001"]), sweep(2, []), sweep(3, ["BD001"]), sweep(4, ["BD001"])])).toBe(2);
  });
  test("zero when the latest sweep is clean", () => {
    expect(bd001OpenTicks([sweep(1, ["BD001"]), sweep(2, ["MD022"])])).toBe(0);
  });
  test("order-independent input (ledger files sort by tick)", () => {
    expect(bd001OpenTicks([sweep(3, ["BD001"]), sweep(1, []), sweep(2, ["BD001"])])).toBe(2);
  });
});

describe("isolateBreak — first red after last green", () => {
  test("clean picture: newest red walks back to the first red, paired with its green predecessor", () => {
    expect(
      isolateBreak([
        { headSha: "r2", conclusion: "failure" },
        { headSha: "r1", conclusion: "failure" },
        { headSha: "g1", conclusion: "success" },
      ]),
    ).toEqual({ redHead: "r1", greenHead: "g1" });
  });
  test("newest completed run green ⇒ no break to isolate", () => {
    expect(isolateBreak([{ headSha: "g2", conclusion: "success" }, { headSha: "r1", conclusion: "failure" }])).toBeNull();
  });
  test("running runs are ignored for the picture; no green in window ⇒ null", () => {
    expect(isolateBreak([{ headSha: "x", conclusion: null }, { headSha: "r1", conclusion: "failure" }])).toBeNull();
  });
});

describe("touchesVectors — the byte-lock contract patterns", () => {
  test("golden vectors and cross-verification paths refuse", () => {
    expect(touchesVectors(["src/Core/golden-vectors-cbor.json"])).toBe(true);
    expect(touchesVectors(["tests/cross-verification/run.ts"])).toBe(true);
  });
  test("ordinary paths pass", () => {
    expect(touchesVectors(["src/Core.TypeScript/hygiene/x.ts", "docs/a.md"])).toBe(false);
  });
});

// ── The edge's ARGUMENTS are arguments, never a command line ─────────────────
//
// CodeQL `js/command-line-injection` (critical) on the old `execSync` wrapper: `head_sha`
// from the Actions API was concatenated into a shell command line in a job holding a
// `GH_TOKEN` with push access to `main`. The fix is `execFileSync` -- no shell at all --
// plus `isSha` on every value that reaches `git` as data, because removing the shell
// closes COMMAND injection and not ARGUMENT injection.

describe("git — no shell, so a metacharacter is data", () => {
  test("a `;` cannot start a second command; git rejects it as a revision", () => {
    // `execSync("git rev-parse HEAD; echo pwned")` returned "<sha>\npwned". With no shell
    // the whole string is one (invalid) revision, so git exits non-zero and this throws.
    expect(() => git("rev-parse", "HEAD; echo pwned")).toThrow();
  });
  test("an ordinary invocation is unaffected", () => {
    expect(git("rev-parse", "--is-inside-work-tree")).toBe("true");
  });
});

describe("isSha — the gate on every value that becomes a git argument", () => {
  test("accepts sha1 and sha256 shapes, and an abbreviation", () => {
    expect(isSha("3168e5411a2b3c4d5e6f708192a3b4c5d6e7f809")).toBe(true);
    expect(isSha("a".repeat(64))).toBe(true);
    expect(isSha("abcdef1")).toBe(true);
  });
  test("refuses what argument injection is made of", () => {
    // Each of these is a git OPTION or a shell fragment, not a revision. Under the old
    // code every one of them reached the command line for `git revert --no-edit <x>`.
    expect(isSha("--upload-pack=/tmp/evil")).toBe(false);
    expect(isSha("HEAD; echo pwned")).toBe(false);
    expect(isSha("$(id)")).toBe(false);
    expect(isSha("3168E5411A2B3C4D5E6F708192A3B4C5D6E7F809")).toBe(false); // ordinal: lowercase only
    expect(isSha("abcdef")).toBe(false); // shorter than any abbreviation git will resolve
    expect(isSha("")).toBe(false);
  });
});

// ── ATTRIBUTION + CAPABILITY (added 2026-08-26) ──────────────────────────────

describe("isAttributable — the asymmetry is the safety property", () => {
  test("an underivable subject (empty) WITHHOLDS the remedy", () => {
    // Flip this to true and an infrastructure outage licenses a revert.
    expect(isAttributable([], ["src/anything.ts"])).toBe(false);
  });

  test("a non-empty subject that does not intersect the diff is NOT attributable", () => {
    expect(isAttributable(["tools/setup/install.sh"], ["src/Core.TypeScript/x.ts"])).toBe(false);
  });

  test("intersection makes it attributable", () => {
    expect(isAttributable(["src/a.ts", "src/b.ts"], ["src/b.ts"])).toBe(true);
  });

  test("matching is EXACT repo-relative equality, not prefix or directory containment", () => {
    // Pinned deliberately: `stalled-pr-classifier.ts` (#15698) uses Set.has,
    // and two copies of one rule must not drift into two different rules.
    expect(isAttributable(["src/x/y.ts"], ["src/x/"])).toBe(false);
  });

  test("an empty candidate diff is never attributable", () => {
    expect(isAttributable(["src/a.ts"], [])).toBe(false);
  });
});

describe("redRunSubjectPaths — no deriver is wired, and it says so honestly", () => {
  test("returns the empty set, which makes every candidate unattributable", () => {
    // This is the CURRENT, correct state: the actuator never fetches job,
    // step, or annotation data for the red run, so there is no evidence from
    // which a subject could be derived. If someone wires a deriver, this test
    // is the one that should change — and its change is the review signal.
    expect(redRunSubjectPaths()).toEqual([]);
    expect(isAttributable(redRunSubjectPaths(), ["src/Core.TypeScript/hygiene/anything.ts"])).toBe(false);
  });
});

describe("capability preflight — incapacity must be LOUD on every run", () => {
  test("the live workflow does NOT grant pull-requests: write", () => {
    // The measurement this whole guard exists for. If someone grants the
    // scope, this test goes red and that is correct: the claim below about
    // never having fired stops being true and the comments must be revisited.
    const yaml = readFileSync(ACTUATOR_WORKFLOW, "utf8");
    expect(missingScopes(grantedScopes(yaml))).toContain("pull-requests: write");
  });

  test("grantedScopes reads the TOP-LEVEL block only", () => {
    const yaml = ["permissions:", "  contents: write", "  actions: read", "", "jobs:"].join("\n");
    expect(grantedScopes(yaml)).toEqual(["contents: write", "actions: read"]);
  });

  test("grantedScopes does not read a JOB-level block as the effective grant", () => {
    // Over-reporting here would silence the annotation for the wrong reason.
    const yaml = ["jobs:", "  sweep:", "    permissions:", "      pull-requests: write"].join("\n");
    expect(grantedScopes(yaml)).toEqual([]);
  });

  test("reportIncapacity emits a ::error annotation naming the missing scope", () => {
    const lines: string[] = [];
    const emitted = reportIncapacity(["pull-requests: write"], (s) => lines.push(s));
    expect(emitted).toBe(true);
    expect(lines).toHaveLength(1);
    expect(lines[0]!).toStartWith("::error ");
    expect(lines[0]!).toContain("pull-requests: write");
  });

  test("reportIncapacity is SILENT when nothing is missing — no crying wolf", () => {
    const lines: string[] = [];
    expect(reportIncapacity([], (s) => lines.push(s))).toBe(false);
    expect(lines).toHaveLength(0);
  });

  test("the failure path emits ::error rather than a bare log", () => {
    // Source-level, because the push branch lives inside the un-exported entry
    // block and cannot be reached by import. Before 2026-08-26 this branch
    // printed `actuator: push failed → ...` and exited 0.
    const src = readFileSync(new URL("./retraction-actuator.ts", import.meta.url), "utf8");
    expect(src).toContain("::error title=Retraction actuator failed to push::");
    expect(src).not.toContain("`actuator: push failed → ${machine.kind}");
  });
});

describe("readEpisodes — the ledger is untrusted input the moment it is parsed", () => {
  const ledgerWith = (pushedSha: unknown): string => {
    const dir = mkdtempSync(join(tmpdir(), "retraction-episodes-"));
    const path = join(dir, "retraction-episodes.json");
    writeFileSync(path, JSON.stringify({ "ep-1": { machine: { kind: "landed" }, updatedTick: 7, pushedSha } }));
    return path;
  };

  test("a well-formed sha survives unchanged", () => {
    const sha = "0123456789abcdef0123456789abcdef01234567";
    expect(readEpisodes(ledgerWith(sha))["ep-1"]?.pushedSha).toBe(sha);
  });

  test("a record with no pushedSha is kept, and the field stays absent", () => {
    const dir = mkdtempSync(join(tmpdir(), "retraction-episodes-"));
    const path = join(dir, "e.json");
    writeFileSync(path, JSON.stringify({ "ep-1": { machine: { kind: "idle" }, updatedTick: 3 } }));
    const out = readEpisodes(path);
    expect(out["ep-1"]?.updatedTick).toBe(3);
    expect("pushedSha" in out["ep-1"]!).toBe(false);
  });

  test("a pushedSha that is not a commit sha is REFUSED, never repaired", () => {
    // Each of these reaches `/commits/${pushedSha}/check-runs` as a URL PATH, and
    // that request's answer decides whether a commit is reverted. `..` leaves the
    // segment; `?` and `#` end the path entirely and re-aim the call.
    for (const bad of [
      "../../../users/someone",
      "0123456789abcdef0123456789abcdef01234567?x=1",
      "0123456789abcdef0123456789abcdef01234567#f",
      "0123456789ABCDEF0123456789abcdef01234567", // wrong case is a different object name
      "0123456",                                   // abbreviated
      "",
    ]) {
      expect(() => readEpisodes(ledgerWith(bad))).toThrow(/not a 40-character lowercase-hex commit sha/);
    }
  });

  test("a missing ledger file is an empty ledger, not a throw", () => {
    expect(readEpisodes(join(mkdtempSync(join(tmpdir(), "retraction-episodes-")), "absent.json"))).toEqual({});
  });
});

// ── check-runs pagination (081M2CYZ6CV087G0R003YXRW93) ───────────────────────

describe("fetchAllCheckRuns — never decide post_push_gate on a truncated page", () => {
  const SHA = "0123456789abcdef0123456789abcdef01234567";
  const makeRun = (name: string, conclusion: string | null = "success") => ({
    name,
    status: "completed",
    conclusion,
  });

  test("single page returns all runs in one request", async () => {
    const paths: string[] = [];
    const runs = await fetchAllCheckRuns(SHA, (path) => {
      paths.push(path);
      return Promise.resolve({ total_count: 2, check_runs: [makeRun("build-and-test (a)"), makeRun("lint")] });
    });
    expect(paths).toEqual([`/commits/${SHA}/check-runs?per_page=100&page=1`]);
    expect(runs).toHaveLength(2);
  });

  test("multi-page (132 check-runs) fetches page 2 and finds failing leg past index 100", async () => {
    const paths: string[] = [];
    const page1 = Array.from({ length: 100 }, (_, i) => makeRun(`other-${String(i)}`));
    const page2 = [
      ...Array.from({ length: 31 }, (_, i) => makeRun(`other-${String(100 + i)}`)),
      makeRun("build-and-test (windows)", "failure"),
    ];
    const runs = await fetchAllCheckRuns(SHA, (path) => {
      paths.push(path);
      if (path.endsWith("&page=1")) return Promise.resolve({ total_count: 132, check_runs: page1 });
      if (path.endsWith("&page=2")) return Promise.resolve({ total_count: 132, check_runs: page2 });
      return Promise.reject(new Error(`unexpected path: ${path}`));
    });
    expect(paths).toEqual([
      `/commits/${SHA}/check-runs?per_page=100&page=1`,
      `/commits/${SHA}/check-runs?per_page=100&page=2`,
    ]);
    expect(runs).toHaveLength(132);
    const legs = runs.filter((c) => c.name.startsWith("build-and-test"));
    expect(legs).toEqual([makeRun("build-and-test (windows)", "failure")]);
  });

  test("empty commit (total_count: 0) returns [] in one request", async () => {
    const paths: string[] = [];
    const runs = await fetchAllCheckRuns(SHA, (path) => {
      paths.push(path);
      return Promise.resolve({ total_count: 0, check_runs: [] });
    });
    expect(paths).toEqual([`/commits/${SHA}/check-runs?per_page=100&page=1`]);
    expect(runs).toEqual([]);
  });

  test("short read refuses instead of silently returning 100 of 132", async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => makeRun(`other-${String(i)}`));
    await expect(
      fetchAllCheckRuns(SHA, (path) => {
        if (path.endsWith("&page=1")) return Promise.resolve({ total_count: 132, check_runs: page1 });
        return Promise.resolve({ total_count: 132, check_runs: [] });
      }),
    ).rejects.toThrow(/short read.*132.*100/);
  });

  test("page-cap truncation refuses instead of silently dropping remaining pages", async () => {
    const page = Array.from({ length: 100 }, (_, i) => makeRun(`other-${String(i)}`));
    await expect(
      fetchAllCheckRuns(
        SHA,
        () => Promise.resolve({ total_count: 500, check_runs: page }),
        2,
      ),
    ).rejects.toThrow(/exceeded 2-page cap.*500.*200/);
  });

  test("malformed response (missing total_count or non-array check_runs) throws", async () => {
    await expect(fetchAllCheckRuns(SHA, () => Promise.resolve({ check_runs: [] }))).rejects.toThrow(
      /malformed total_count/,
    );
    await expect(fetchAllCheckRuns(SHA, () => Promise.resolve({ total_count: -1, check_runs: [] }))).rejects.toThrow(
      /malformed total_count/,
    );
    await expect(
      fetchAllCheckRuns(SHA, () => Promise.resolve({ total_count: 1, check_runs: "nope" })),
    ).rejects.toThrow(/malformed check_runs/);
    await expect(fetchAllCheckRuns(SHA, () => Promise.resolve(null))).rejects.toThrow(/malformed response/);
  });
});
