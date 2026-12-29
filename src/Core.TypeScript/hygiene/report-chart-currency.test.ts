// src/Core.TypeScript/hygiene/report-chart-currency.test.ts
//
// The falsifiers for the currency report. Each block below fails if the
// specific defect it names comes back; a test that could not fail is not a
// test, so the three that matter most are stated as the inversions they guard:
//
//   1. an ABANDONED chart must not read as the healthiest thing in the tree
//   2. a coordinate we could not REACH must not read as up to date
//   3. the generated report must be byte-identical when nothing changed
//
// (1) is not hypothetical -- `minio` is at its newest published version and is
// the most dangerous dependency here, because upstream archived the repository.

import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { ChartCoordinate, RosterEntry } from "./audit-chart-target-revisions.ts";
import {
  serializeChartDates,
  writeChartDatesIfChanged,
  OCI_DATES_UNAVAILABLE,
  type ChartDatesEntry,
} from "./chart-publish-dates.ts";
import {
  classifyActivity,
  classifyBump,
  computeRow,
  countBehind,
  daysBetween,
  DORMANT_AFTER_DAYS,
  findCurrencyDrift,
  loadCurrencyBaseline,
  SNAPSHOT_STALE_AFTER_DAYS,
  newestStableVersion,
  QUIET_AFTER_DAYS,
  renderReport,
  type CurrencyRow,
} from "./report-chart-currency.ts";

const SNAPSHOT_AT = "2026-08-21T20:40:53Z";

function coordinate(overrides: Partial<ChartCoordinate> = {}): ChartCoordinate {
  return {
    manifest: "full-ai-cluster/k8s/applications/x/Application.yaml",
    appName: "x",
    sourceIndex: 0,
    repoURL: "https://charts.example.com",
    chart: "x",
    targetRevision: "1.0.0",
    kind: "helm-index",
    ...overrides,
  };
}

function rosterEntry(versions: readonly string[], overrides: Partial<RosterEntry> = {}): RosterEntry {
  return {
    repoURL: "https://charts.example.com",
    chart: "x",
    kind: "helm-index",
    fetchedAt: SNAPSHOT_AT,
    versions,
    ...overrides,
  };
}

function dates(created: Record<string, string>): ChartDatesEntry {
  return { source: "helm-index-created", created };
}

describe("gap arithmetic", () => {
  test("newest stable ignores pre-releases", () => {
    expect(newestStableVersion(["1.0.0", "2.0.0-rc1", "1.9.0"])).toBe("1.9.0");
  });

  test("newest stable is semver-ordered, not index-ordered", () => {
    // Helm indexes are not sorted, and `10.4.0` sorts BEFORE `7.7.10` as a
    // string. A lexical `newest` would report argo-cd as 195 releases behind
    // something older than its own pin.
    expect(newestStableVersion(["10.4.0", "7.7.10", "9.0.0"])).toBe("10.4.0");
  });

  test("behind counts only stable versions strictly greater than the pin", () => {
    expect(countBehind("1.0.0", ["0.9.0", "1.0.0", "1.0.1", "1.1.0", "2.0.0-rc1"])).toBe(2);
  });

  test("behind is null -- never 0 -- when the pin is not a plain version", () => {
    // 0 would read as "up to date". The two must not share a value.
    expect(countBehind(">=1.0.0", ["1.0.0", "2.0.0"])).toBeNull();
  });

  test("a v-prefixed pin is still a version", () => {
    expect(countBehind("v1.16.2", ["v1.16.2", "v1.17.0", "v1.21.1"])).toBe(2);
  });
});

describe("bump class -- a major and a patch must never share a column", () => {
  test("major", () => {
    expect(classifyBump("65.5.0", "88.5.3")).toBe("major");
  });
  test("minor", () => {
    expect(classifyBump("1.16.5", "1.20.1")).toBe("minor");
  });
  test("a 0.x minor is called out separately, because semver permits anything below 1.0.0", () => {
    expect(classifyBump("0.10.1", "0.14.2")).toBe("minor-0x");
  });
  test("0.x to 1.x is a major, not a 0.x minor", () => {
    expect(classifyBump("0.10.1", "1.11.1")).toBe("major");
  });
  test("patch", () => {
    expect(classifyBump("1.0.0", "1.0.9")).toBe("patch");
  });
  test("none when the pin is at or past the newest", () => {
    expect(classifyBump("5.4.0", "5.4.0")).toBe("none");
  });
  test("unknown when either side is not a version -- never silently `none`", () => {
    expect(classifyBump("main", "5.4.0")).toBe("unknown");
  });
});

describe("upstream activity", () => {
  test("day count is measured against the snapshot instant", () => {
    expect(daysBetween("2026-08-01T00:00:00Z", "2026-08-21T00:00:00Z")).toBe(20);
  });

  test("a missing date yields null, never 0", () => {
    // 0 days would mean "published today" -- the single most misleading value
    // an absent fact could take.
    expect(daysBetween("", SNAPSHOT_AT)).toBeNull();
    expect(daysBetween("not-a-date", SNAPSHOT_AT)).toBeNull();
  });

  test("bucket boundaries are inclusive at the named thresholds", () => {
    expect(classifyActivity(QUIET_AFTER_DAYS - 1)).toBe("active");
    expect(classifyActivity(QUIET_AFTER_DAYS)).toBe("quiet");
    expect(classifyActivity(DORMANT_AFTER_DAYS - 1)).toBe("quiet");
    expect(classifyActivity(DORMANT_AFTER_DAYS)).toBe("dormant");
  });

  test("unknown is its own bucket and is NOT active", () => {
    expect(classifyActivity(null)).toBe("unknown");
  });
});

describe("THE MINIO CASE -- behind is not unmaintained", () => {
  // The real numbers: charts.min.io published 5.4.0 on 2025-01-02 and nothing
  // since, while the repository that produces it was archived. A pure
  // versions-behind metric scores this the healthiest pin in the tree.
  const row = computeRow(
    coordinate({ appName: "minio", chart: "minio", targetRevision: "5.4.0" }),
    rosterEntry(["5.3.0", "5.4.0"]),
    dates({ "5.3.0": "2024-11-01T00:00:00Z", "5.4.0": "2025-01-02T09:00:00Z" }),
  );

  test("is zero versions behind", () => {
    expect(row.behind).toBe(0);
  });

  test("and is NOT reported as CURRENT", () => {
    expect(row.verdict).not.toBe("CURRENT");
    expect(row.verdict).toBe("DORMANT");
  });

  test("carries the last-publish date and the silence, so a reader can check the call", () => {
    expect(row.newestPublishedAt).toBe("2025-01-02T09:00:00Z");
    expect(row.silentDays).toBeGreaterThan(DORMANT_AFTER_DAYS);
    expect(row.activity).toBe("dormant");
  });

  test("a chart at its newest version WITH a live upstream still reads CURRENT", () => {
    // The control: without this, `DORMANT` could be produced by a rule that
    // simply never says CURRENT, which would pass the assertion above while
    // measuring nothing.
    const live = computeRow(
      coordinate({ targetRevision: "5.4.0" }),
      rosterEntry(["5.4.0"]),
      dates({ "5.4.0": "2026-08-20T00:00:00Z" }),
    );
    expect(live.verdict).toBe("CURRENT");
    expect(live.activity).toBe("active");
  });
});

describe("a check that did not run must never look like a check that passed", () => {
  test("no roster entry at all -> UNREACHABLE", () => {
    const row = computeRow(coordinate(), undefined, undefined);
    expect(row.verdict).toBe("UNREACHABLE");
    expect(row.activity).toBe("unreachable");
    expect(row.behind).toBeNull();
  });

  test("an unreachable repository -> UNREACHABLE, carrying the error verbatim", () => {
    const row = computeRow(
      coordinate({ targetRevision: "9.0.6" }),
      rosterEntry([], { unreachable: "GET https://code.forgejo.org/... -> HTTP 404" }),
      undefined,
    );
    expect(row.verdict).toBe("UNREACHABLE");
    expect(row.note).toContain("HTTP 404");
  });

  test("a roster entry with an empty version list is unreachable, not up to date", () => {
    const row = computeRow(coordinate(), rosterEntry([]), undefined);
    expect(row.verdict).toBe("UNREACHABLE");
  });

  test("versions known but dates never collected -> activity unknown, NOT active", () => {
    const row = computeRow(
      coordinate({ targetRevision: "0.12.1" }),
      rosterEntry(["0.12.1", "0.14.2"]),
      { source: "unavailable", unavailable: OCI_DATES_UNAVAILABLE, created: {} },
    );
    expect(row.activity).toBe("unknown");
    expect(row.silentDays).toBeNull();
    expect(row.behind).toBe(1);
    expect(row.note).toContain("tags, not publish timestamps");
  });

  test("a pin upstream never published is its own verdict, not `behind`", () => {
    const row = computeRow(
      coordinate({ targetRevision: "1.4.5" }),
      rosterEntry(["1.3.4", "3.2.1"]),
      dates({ "3.2.1": "2026-07-20T00:00:00Z" }),
    );
    expect(row.verdict).toBe("PIN-UNPUBLISHED");
  });

  test("a pin that is not a version at all is PIN-UNPARSEABLE, never CURRENT", () => {
    const row = computeRow(coordinate({ targetRevision: "main" }), rosterEntry(["1.0.0"]), dates({}));
    expect(row.verdict).toBe("PIN-UNPARSEABLE");
  });
});

describe("the report is byte-reproducible", () => {
  const rows: readonly CurrencyRow[] = [
    computeRow(
      coordinate({ appName: "minio", chart: "minio", targetRevision: "5.4.0" }),
      rosterEntry(["5.4.0"]),
      dates({ "5.4.0": "2025-01-02T09:00:00Z" }),
    ),
  ];

  test("renders identically twice -- no clock is read", () => {
    expect(renderReport(rows, ["platform"], SNAPSHOT_AT)).toBe(renderReport(rows, ["platform"], SNAPSHOT_AT));
  });

  test("the rendered text contains no instant other than the snapshot's", () => {
    // A `new Date()` anywhere in the renderer would make a weekly job rewrite
    // this file forever, and a diff that appears every week is a diff nobody
    // reads. The only ISO instant permitted in the output is `asOf`.
    //
    // The character class INCLUDES `.`: a first draft of this test used
    // `[\d:]+Z`, and a mutation that injected `new Date().toISOString()`
    // survived it -- the injected instant carries milliseconds, so the pattern
    // meant to catch it did not match it. A falsifier that cannot see the
    // defect it names is the vacuity class, caught here by mutation.
    const markdown = renderReport(rows, ["platform"], SNAPSHOT_AT);
    const instants = markdown.match(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g) ?? [];
    expect(new Set(instants)).toEqual(new Set([SNAPSHOT_AT]));
  });

  test("the renderer's own source reads no clock", () => {
    // The direct statement of the property, rather than an inference from one
    // sample of the output: two renders in the same millisecond are identical
    // even when the renderer IS reading the clock, so sampling alone cannot
    // establish this.
    const source = renderReport.toString();
    expect(source).not.toContain("new Date");
    expect(source).not.toContain("Date.now");
  });

  test("the DORMANT verdict reaches the rendered table, not just the model", () => {
    expect(renderReport(rows, [], SNAPSHOT_AT)).toContain("`DORMANT`");
  });

  test("git-path applications are named, so the report states its own scope", () => {
    expect(renderReport(rows, ["platform", "orleans"], SNAPSHOT_AT)).toContain("`orleans`");
  });
});

describe("the dates snapshot", () => {
  test("serializes key-sorted, so refreshes diff by content and not by hash order", () => {
    const a = serializeChartDates({ zeta: dates({ "1.0.0": "x" }), alpha: dates({ "1.0.0": "y" }) });
    const b = serializeChartDates({ alpha: dates({ "1.0.0": "y" }), zeta: dates({ "1.0.0": "x" }) });
    expect(a).toBe(b);
    expect(a.indexOf("alpha")).toBeLessThan(a.indexOf("zeta"));
  });

  test("re-writing identical content changes nothing and says so", () => {
    const dir = mkdtempSync(join(tmpdir(), "chart-dates-"));
    const path = join(dir, "published-chart-dates.json");
    const entries = { k: dates({ "1.0.0": "2026-01-01T00:00:00Z" }) };
    expect(writeChartDatesIfChanged(entries, path)).toBe(true);
    const first = readFileSync(path, "utf8");
    expect(writeChartDatesIfChanged(entries, path)).toBe(false);
    expect(readFileSync(path, "utf8")).toBe(first);
  });

  test("a changed date is written and reported as a change", () => {
    const dir = mkdtempSync(join(tmpdir(), "chart-dates-"));
    const path = join(dir, "published-chart-dates.json");
    writeFileSync(path, serializeChartDates({ k: dates({ "1.0.0": "2026-01-01T00:00:00Z" }) }));
    expect(writeChartDatesIfChanged({ k: dates({ "1.0.0": "2026-02-02T00:00:00Z" }) }, path)).toBe(true);
    expect(readFileSync(path, "utf8")).toContain("2026-02-02");
  });
});


describe("findCurrencyDrift — the offline drift band that runs on every PR", () => {
  const row = (over: Partial<CurrencyRow>): CurrencyRow => ({
    app: "demo",
    chart: "demo",
    repoURL: "https://example.invalid",
    manifest: "full-ai-cluster/k8s/applications/demo/Application.yaml",
    pinned: "1.0.0",
    pinnedPublishedAt: "2026-08-01T00:00:00Z",
    newestStable: "1.0.0",
    newestPublishedAt: "2026-08-01T00:00:00Z",
    behind: 0,
    bump: "none",
    activity: "active",
    silentDays: 3,
    verdict: "CURRENT",
    unorderableVersions: 0,
    note: "",
    ...over,
  });
  const FRESH = "2026-09-04T00:00:00Z";
  const NOW = new Date("2026-09-04T12:00:00Z");

  test("a current tree over a fresh snapshot reports nothing", () => {
    expect(findCurrencyDrift([row({})], FRESH, NOW)).toEqual([]);
  });

  /**
   * THE FALSIFIER THAT MATTERS MOST, and the one the whole mode exists for.
   *
   * Every row can be CURRENT and the answer still be worthless, because the
   * rows are read out of a committed snapshot: if nothing refreshed it, "none
   * behind" describes the snapshot rather than the world. That is the exact
   * shape that let six charts drift while a weekly job reported on them, and a
   * drift check that could be satisfied by an old snapshot would reproduce it.
   *
   * So: clean rows + stale snapshot MUST still be a finding, and an error.
   */
  test("clean rows over a STALE snapshot is still an error — currency is only as good as its snapshot", () => {
    const stale = "2026-08-01T00:00:00Z"; // 34 days before NOW
    const found = findCurrencyDrift([row({})], stale, NOW);
    expect(found).toHaveLength(1);
    expect(found[0]?.kind).toBe("snapshot-stale");
    expect(found[0]?.severity).toBe("error");
    // And it says the numbers under it are a floor, not a verdict.
    expect(found[0]?.message).toContain("FLOOR");
  });

  test("the staleness threshold is one missed weekly cadence, not an arbitrary number", () => {
    const justInside = new Date(Date.parse(FRESH) + (SNAPSHOT_STALE_AFTER_DAYS - 1) * 86400000);
    const justOutside = new Date(Date.parse(FRESH) + SNAPSHOT_STALE_AFTER_DAYS * 86400000);
    expect(findCurrencyDrift([row({})], FRESH, justInside)).toEqual([]);
    expect(findCurrencyDrift([row({})], FRESH, justOutside).map((f) => f.kind)).toEqual(["snapshot-stale"]);
  });

  test("an undated snapshot is refused, never treated as fresh", () => {
    const found = findCurrencyDrift([row({})], "", NOW);
    expect(found.map((f) => f.kind)).toEqual(["snapshot-undated"]);
    expect(found[0]?.severity).toBe("error");
  });

  test("a major bump is an ERROR and a minor one a WARNING — they are different errands", () => {
    const major = findCurrencyDrift(
      [row({ behind: 26, verdict: "BEHIND-MAJOR", newestStable: "2.0.0" })],
      FRESH,
      NOW,
    );
    expect(major[0]?.severity).toBe("error");
    expect(major[0]?.message).toContain("migration rather than a bump");

    const minor = findCurrencyDrift([row({ behind: 16, verdict: "BEHIND", newestStable: "1.16.0" })], FRESH, NOW);
    expect(minor[0]?.severity).toBe("warning");
  });

  test("a broken pin outranks being behind — UNREACHABLE is an error and is not reported as a bump", () => {
    const found = findCurrencyDrift(
      [row({ verdict: "UNREACHABLE", behind: 5, note: "registry refused" })],
      FRESH,
      NOW,
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.kind).toBe("UNREACHABLE");
    expect(found[0]?.severity).toBe("error");
  });

  test("DORMANT is an ERROR — you cannot stay on abandoned technology", () => {
    // warning -> error on 2026-09-05. Aaron: "DORMANT detection should just be a
    // failure, we can't stay on dormat technology we HAVE to upgrade so this is
    // no different than a red check." Being unable to move is WORSE than being
    // behind, not milder: no security fixes, no upgrade path. And `headscale`
    // wore this label for 563 days while its project shipped four server
    // releases -- the CHART had moved home. A warning invites waiting for a bump
    // that cannot arrive; an error makes you find out why.
    const found = findCurrencyDrift([row({ verdict: "DORMANT", silentDays: 562 })], FRESH, NOW);
    expect(found[0]?.severity).toBe("error");
    expect(found[0]?.message).toContain("replace-or-retire");
  });

  test("behind: null is NOT reported as current — an uncomputable count is not a zero", () => {
    // countBehind returns null when the pin cannot be ordered against upstream.
    // Reading that as "0 behind" would be the same conflation the four-register
    // discipline forbids: unknown is not a pass.
    expect(findCurrencyDrift([row({ behind: null, verdict: "CURRENT" })], FRESH, NOW)).toEqual([]);
    const unparseable = findCurrencyDrift([row({ behind: null, verdict: "PIN-UNPARSEABLE" })], FRESH, NOW);
    expect(unparseable[0]?.severity).toBe("error");
  });
});


describe("the baseline — carrying drift without ignoring it", () => {
  const row = (over: Partial<CurrencyRow>): CurrencyRow => ({
    app: "demo", chart: "demo", repoURL: "https://example.invalid",
    manifest: "m", pinned: "1.0.0", pinnedPublishedAt: "", newestStable: "1.0.0",
    newestPublishedAt: "", behind: 0, bump: "none", activity: "active",
    silentDays: 1, verdict: "CURRENT", unorderableVersions: 0, note: "", ...over,
  });
  const FRESH = "2026-09-05T00:00:00Z";
  const NOW = new Date("2026-09-05T06:00:00Z");
  const ack = (chart: string) => ({ chart, reason: "r", liftsWhen: "w", observed: "2026-09-05" });

  test("an ACKNOWLEDGED chart being behind is not a finding", () => {
    const behind = row({ chart: "gitlab", behind: 162, verdict: "BEHIND-MAJOR" });
    expect(findCurrencyDrift([behind], FRESH, NOW)).toHaveLength(1);
    expect(findCurrencyDrift([behind], FRESH, NOW, [ack("gitlab")])).toEqual([]);
  });

  test("an UNACKNOWLEDGED chart being behind still IS — carrying is per chart, not a blanket", () => {
    // gitlab must be PRESENT and behind, or acknowledging it is itself stale --
    // which the first version of this test tripped over, correctly.
    const found = findCurrencyDrift(
      [
        row({ chart: "gitlab", behind: 162, verdict: "BEHIND-MAJOR" }),
        row({ chart: "other", behind: 1, verdict: "BEHIND" }),
      ],
      FRESH,
      NOW,
      [ack("gitlab")],
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.kind).toBe("BEHIND");
    expect(found[0]?.message).toContain("other");
  });

  /**
   * THE FALSIFIER THAT KEEPS THE BASELINE FROM BECOMING A PARKING SPACE. An entry
   * for a chart that is no longer behind means the debt was paid and nobody
   * removed the note -- which silently grants that chart a pass the NEXT time it
   * drifts. Same defect as unacknowledged drift, pointed the other way.
   */
  test("a STALE acknowledgement is an error in its own right", () => {
    const found = findCurrencyDrift([row({ chart: "gitlab" })], FRESH, NOW, [ack("gitlab")]);
    expect(found).toHaveLength(1);
    expect(found[0]?.kind).toBe("stale-acknowledgement");
    expect(found[0]?.severity).toBe("error");
  });

  test("DORMANT counts as a finding for staleness — behind:0 is not 'not drifting'", () => {
    // The first predicate used `behind > 0` and convicted headscale's own entry
    // as stale, because a dormant chart has nothing to be behind OF.
    const dormant = row({ chart: "headscale", verdict: "DORMANT", behind: 0, silentDays: 563 });
    expect(findCurrencyDrift([dormant], FRESH, NOW, [ack("headscale")])).toEqual([]);
  });

  test("the committed baseline loads, and every entry carries reason + liftsWhen", () => {
    const live = loadCurrencyBaseline();
    // Empty (`[]`) is the target state: reached 38/38 CURRENT on 2026-12-28
    // when kube-prometheus-stack bumped to 96.11.0. Any future entry added
    // back still has to carry reason + liftsWhen below.
    expect(Array.isArray(live)).toBe(true);
    for (const e of live) {
      expect(e.reason.length).toBeGreaterThan(20);
      expect(e.liftsWhen.length).toBeGreaterThan(10);
    }
  });
});
