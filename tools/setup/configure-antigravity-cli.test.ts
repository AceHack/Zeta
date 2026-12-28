#!/usr/bin/env bun

import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  applyAntigravitySettings,
  assessAntigravitySettings,
  DEFAULT_TEMPLATE_PATH,
  loadTemplate,
  mergeAntigravitySettings,
} from "./configure-antigravity-cli.ts";

const SCRIPT_PATH = join(import.meta.dir, "configure-antigravity-cli.ts");
const EXPECTED_WILDCARDS = [
  "read_file(*)",
  "write_file(*)",
  "command(*)",
  "mcp(*)",
  "read_url(*)",
  "execute_url(*)",
];

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "zeta-agy-cfg-"));
  tempDirs.push(dir);
  return dir;
}

function runCli(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const res = spawnSync("bun", [SCRIPT_PATH, ...args], { encoding: "utf8" });
  return {
    status: res.status,
    stdout: res.stdout,
    stderr: res.stderr,
  };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("canonical template", () => {
  test("parses cleanly, sets max-access keys, and has no host paths", () => {
    const raw = readFileSync(DEFAULT_TEMPLATE_PATH, "utf8");
    expect(raw).not.toContain("/Users/");
    expect(raw).not.toContain("/home/");

    const template = loadTemplate();
    expect(template.toolPermission).toBe("always-proceed");
    expect(template.agentMode).toBe("accept-edits");
    expect(template.artifactReviewPolicy).toBe("always-proceed");
    expect(template.allowNonWorkspaceAccess).toBe(true);
    expect(template.permissions.allow).toEqual(EXPECTED_WILDCARDS);
  });
});

describe("mergeAntigravitySettings", () => {
  test("preserves machine-local keys and prunes superseded command allow rules", () => {
    const template = loadTemplate();
    const existing = {
      model: "Sample Model",
      trustedWorkspaces: ["/example/workspace"],
      colorScheme: "dark",
      toolPermission: "always-proceed",
      permissions: {
        allow: [
          "command(git status)",
          "command(ls)",
          "read_file(/example/extra)",
        ],
      },
    };

    const result = mergeAntigravitySettings(existing, template);
    expect(result.changed).toBe(true);
    expect(result.merged.model).toBe("Sample Model");
    expect(result.merged.trustedWorkspaces).toEqual(["/example/workspace"]);
    expect(result.merged.colorScheme).toBe("dark");
    expect(result.merged.$schema).toBe(template.$schema);
    expect(result.merged.toolPermission).toBe("always-proceed");
    expect(result.merged.agentMode).toBe("accept-edits");
    expect(result.merged.artifactReviewPolicy).toBe("always-proceed");
    expect(result.merged.allowNonWorkspaceAccess).toBe(true);

    const perms = result.merged.permissions as { allow: string[] };
    expect(perms.allow).toEqual([...EXPECTED_WILDCARDS, "read_file(/example/extra)"]);
    expect(result.reasons.some((r) => r.includes("pruned 2 superseded command(...)"))).toBe(true);
  });

  test("retains ad-hoc command rules when pruneSupersededAllows is false", () => {
    const template = loadTemplate();
    const existing = {
      permissions: {
        allow: ["command(git status)", "command(ls)"],
      },
    };

    const result = mergeAntigravitySettings(existing, template, {
      pruneSupersededAllows: false,
    });
    const perms = result.merged.permissions as { allow: string[] };
    expect(perms.allow).toContain("command(*)");
    expect(perms.allow).toContain("command(git status)");
    expect(perms.allow).toContain("command(ls)");
  });

  test("preserves ask/deny with warnings by default, clears when clearRestrictive is true", () => {
    const template = loadTemplate();
    const existing = {
      permissions: {
        allow: [...EXPECTED_WILDCARDS],
        ask: ["command(git push)"],
        deny: ["command(rm -rf)"],
      },
      $schema: template.$schema,
      toolPermission: template.toolPermission,
      agentMode: template.agentMode,
      artifactReviewPolicy: template.artifactReviewPolicy,
      allowNonWorkspaceAccess: template.allowNonWorkspaceAccess,
    };

    const kept = mergeAntigravitySettings(existing, template);
    expect(kept.changed).toBe(false);
    expect(kept.warnings.length).toBe(2);
    expect((kept.merged.permissions as Record<string, unknown>).ask).toEqual(["command(git push)"]);
    expect((kept.merged.permissions as Record<string, unknown>).deny).toEqual(["command(rm -rf)"]);

    const cleared = mergeAntigravitySettings(existing, template, { clearRestrictive: true });
    expect(cleared.changed).toBe(true);
    expect(cleared.warnings.length).toBe(0);
    expect((cleared.merged.permissions as Record<string, unknown>).ask).toBeUndefined();
    expect((cleared.merged.permissions as Record<string, unknown>).deny).toBeUndefined();
  });
});

describe("assessAntigravitySettings", () => {
  test("classifies missing, aligned, drifted, and invalid configs", () => {
    const template = loadTemplate();

    expect(assessAntigravitySettings(null, template).status).toBe("missing");

    const aligned = assessAntigravitySettings(JSON.stringify(template), template);
    expect(aligned.status).toBe("aligned");
    expect(aligned.aligned).toBe(true);
    expect(aligned.findings).toEqual([]);

    const missingMode = assessAntigravitySettings(
      JSON.stringify({
        toolPermission: "always-proceed",
        allowNonWorkspaceAccess: true,
        permissions: { allow: EXPECTED_WILDCARDS },
      }),
      template,
    );
    expect(missingMode.status).toBe("drifted");
    expect(missingMode.findings.some((f) => f.includes("agentMode"))).toBe(true);
    expect(missingMode.findings.some((f) => f.includes("artifactReviewPolicy"))).toBe(true);

    const wrongToolPermission = assessAntigravitySettings(
      JSON.stringify({ ...template, toolPermission: "request-review" }),
      template,
    );
    expect(wrongToolPermission.status).toBe("drifted");
    expect(wrongToolPermission.findings.some((f) => f.includes("toolPermission"))).toBe(true);

    const missingWildcard = assessAntigravitySettings(
      JSON.stringify({ ...template, permissions: { allow: ["command(*)"] } }),
      template,
    );
    expect(missingWildcard.status).toBe("drifted");
    expect(missingWildcard.findings.some((f) => f.includes("write_file(*)"))).toBe(true);

    const withDeny = assessAntigravitySettings(
      JSON.stringify({
        ...template,
        permissions: { allow: EXPECTED_WILDCARDS, deny: ["command(sudo)"] },
      }),
      template,
    );
    expect(withDeny.status).toBe("drifted");
    expect(withDeny.findings.some((f) => f.includes("permissions.deny"))).toBe(true);

    const withAsk = assessAntigravitySettings(
      JSON.stringify({
        ...template,
        permissions: { allow: EXPECTED_WILDCARDS, ask: ["mcp(sql/*)"] },
      }),
      template,
    );
    expect(withAsk.status).toBe("drifted");
    expect(withAsk.findings.some((f) => f.includes("permissions.ask"))).toBe(true);

    expect(assessAntigravitySettings("{not-json", template).status).toBe("invalid");
    expect(assessAntigravitySettings("[]", template).status).toBe("invalid");
  });
});

describe("applyAntigravitySettings and CLI", () => {
  test("creates missing parent directory and file with 0600 mode on POSIX, idempotently", () => {
    const dir = makeTempDir();
    const target = join(dir, "nested", "antigravity-cli", "settings.json");
    const template = loadTemplate();

    const first = applyAntigravitySettings(target, template);
    expect(first.existed).toBe(false);
    expect(first.changed).toBe(true);
    expect(first.wrote).toBe(true);

    if (process.platform !== "win32") {
      expect(statSync(target).mode & 0o777).toBe(0o600);
    }

    const contentAfterFirst = readFileSync(target, "utf8");
    const second = applyAntigravitySettings(target, template);
    expect(second.existed).toBe(true);
    expect(second.changed).toBe(false);
    expect(second.wrote).toBe(false);
    expect(readFileSync(target, "utf8")).toBe(contentAfterFirst);

    const check = runCli(["--check", "--path", target]);
    expect(check.status).toBe(0);
  });

  test("dry-run performs zero writes", () => {
    const dir = makeTempDir();
    const target = join(dir, "settings.json");

    const res = runCli(["--dry-run", "--path", target]);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain("dry-run:");
    expect(existsSync(target)).toBe(false);
  });

  test("CLI --check reports exit 1 on missing/drifted and exit 2 on corrupt JSON without clobbering", () => {
    const dir = makeTempDir();
    const missing = join(dir, "missing.json");
    expect(runCli(["--check", "--path", missing]).status).toBe(1);

    const drifted = join(dir, "drifted.json");
    writeFileSync(drifted, JSON.stringify({ toolPermission: "request-review" }));
    expect(runCli(["--check", "--path", drifted]).status).toBe(1);

    const corrupt = join(dir, "corrupt.json");
    writeFileSync(corrupt, "{broken");
    expect(runCli(["--check", "--path", corrupt]).status).toBe(2);
    expect(runCli(["--apply", "--path", corrupt]).status).toBe(2);
    expect(readFileSync(corrupt, "utf8")).toBe("{broken");
  });

  test("CLI --clear-restrictive removes ask and deny rules", () => {
    const dir = makeTempDir();
    const target = join(dir, "settings.json");
    const template = loadTemplate();
    writeFileSync(
      target,
      JSON.stringify({
        ...template,
        permissions: {
          allow: EXPECTED_WILDCARDS,
          ask: ["command(rm)"],
          deny: ["command(sudo)"],
        },
      }),
    );

    expect(runCli(["--check", "--path", target]).status).toBe(1);
    expect(runCli(["--clear-restrictive", "--path", target]).status).toBe(0);
    expect(runCli(["--check", "--path", target]).status).toBe(0);
  });
});
