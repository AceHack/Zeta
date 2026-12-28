#!/usr/bin/env bun
/**
 * Idempotent provisioner and drift checker for Antigravity CLI settings.
 *
 * Antigravity CLI reads global permission policy from
 * `~/.gemini/antigravity-cli/settings.json` and has no project-level
 * settings.json file. This script merges Zeta's canonical template into the
 * local config while preserving machine-local keys such as `model` and
 * `trustedWorkspaces`.
 */

import {
  chmodSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export interface AntigravityPermissions {
  allow?: string[];
  ask?: string[];
  deny?: string[];
  [key: string]: unknown;
}

export interface AntigravityCliSettingsTemplate {
  $schema: string;
  toolPermission: string;
  agentMode: string;
  artifactReviewPolicy: string;
  allowNonWorkspaceAccess: boolean;
  permissions: {
    allow: string[];
  };
}

export interface MergeOptions {
  /** Drop specific `command(...)` entries once `command(*)` is present. Defaults to true. */
  pruneSupersededAllows?: boolean;
  /** Remove `permissions.ask` and `permissions.deny` entries when true. Defaults to false. */
  clearRestrictive?: boolean;
}

export interface MergeResult {
  merged: Record<string, unknown>;
  changed: boolean;
  reasons: string[];
  warnings: string[];
}

export type AssessmentStatus = "aligned" | "drifted" | "missing" | "invalid";

export interface Assessment {
  status: AssessmentStatus;
  aligned: boolean;
  findings: string[];
}

export interface ApplyOptions extends MergeOptions {
  dryRun?: boolean;
}

export interface ApplyResult extends MergeResult {
  targetPath: string;
  existed: boolean;
  wrote: boolean;
}

export const DEFAULT_TEMPLATE_PATH = join(
  import.meta.dir,
  "templates",
  "antigravity-cli-settings.json",
);

const REQUIRED_TOP_LEVEL_KEYS = [
  "toolPermission",
  "agentMode",
  "artifactReviewPolicy",
  "allowNonWorkspaceAccess",
] as const;

export function defaultSettingsPath(homeDir?: string): string {
  return join(homeDir ?? homedir(), ".gemini", "antigravity-cli", "settings.json");
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readOptionalUtf8(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw err;
  }
}

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}

function canonicalizeForEquality(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeForEquality);
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const entry = value[key];
      if (entry !== undefined) {
        out[key] = canonicalizeForEquality(entry);
      }
    }
    return out;
  }
  return value;
}

function deepEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(canonicalizeForEquality(a)) === JSON.stringify(canonicalizeForEquality(b));
}

function isSpecificCommandRule(rule: string): boolean {
  return rule.startsWith("command(") && rule.endsWith(")") && rule !== "command(*)";
}

function parseJsonObject(raw: string, label: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`${label} is not valid JSON: ${detail}`);
  }
  if (!isPlainObject(parsed)) {
    throw new Error(`${label} must contain a JSON object at the root`);
  }
  return parsed;
}

export function loadTemplate(
  templatePath: string = DEFAULT_TEMPLATE_PATH,
): AntigravityCliSettingsTemplate {
  const raw = readFileSync(templatePath, "utf8");
  const parsed = parseJsonObject(raw, templatePath);

  if (typeof parsed.$schema !== "string" || parsed.$schema.length === 0) {
    throw new Error(`${templatePath} is missing string field "$schema"`);
  }
  if (typeof parsed.toolPermission !== "string") {
    throw new Error(`${templatePath} is missing string field "toolPermission"`);
  }
  if (typeof parsed.agentMode !== "string") {
    throw new Error(`${templatePath} is missing string field "agentMode"`);
  }
  if (typeof parsed.artifactReviewPolicy !== "string") {
    throw new Error(`${templatePath} is missing string field "artifactReviewPolicy"`);
  }
  if (typeof parsed.allowNonWorkspaceAccess !== "boolean") {
    throw new Error(`${templatePath} is missing boolean field "allowNonWorkspaceAccess"`);
  }
  if (!isPlainObject(parsed.permissions)) {
    throw new Error(`${templatePath} is missing object field "permissions"`);
  }
  const allow = readStringArray(parsed.permissions.allow);
  if (allow.length === 0) {
    throw new Error(`${templatePath} must declare a non-empty "permissions.allow" array`);
  }

  return {
    $schema: parsed.$schema,
    toolPermission: parsed.toolPermission,
    agentMode: parsed.agentMode,
    artifactReviewPolicy: parsed.artifactReviewPolicy,
    allowNonWorkspaceAccess: parsed.allowNonWorkspaceAccess,
    permissions: { allow },
  };
}

export function mergeAntigravitySettings(
  existing: Record<string, unknown>,
  template: AntigravityCliSettingsTemplate,
  opts: MergeOptions = {},
): MergeResult {
  const pruneSupersededAllows = opts.pruneSupersededAllows ?? true;
  const clearRestrictive = opts.clearRestrictive ?? false;

  const merged: Record<string, unknown> = { ...existing };
  const reasons: string[] = [];
  const warnings: string[] = [];

  const templateScalars: Record<string, unknown> = {
    $schema: template.$schema,
    toolPermission: template.toolPermission,
    agentMode: template.agentMode,
    artifactReviewPolicy: template.artifactReviewPolicy,
    allowNonWorkspaceAccess: template.allowNonWorkspaceAccess,
  };

  for (const [key, desired] of Object.entries(templateScalars)) {
    if (merged[key] !== desired) {
      const prev = merged[key] === undefined ? "<unset>" : JSON.stringify(merged[key]);
      reasons.push(`${key}: ${prev} -> ${JSON.stringify(desired)}`);
      merged[key] = desired;
    }
  }

  const existingPerms = isPlainObject(existing.permissions) ? existing.permissions : {};
  const nextPerms: Record<string, unknown> = { ...existingPerms };

  const existingAllow = readStringArray(existingPerms.allow);
  const dedupedAllow: string[] = [];
  const seen = new Set<string>();

  for (const rule of template.permissions.allow) {
    if (!seen.has(rule)) {
      seen.add(rule);
      dedupedAllow.push(rule);
    }
  }

  const hasWildcardCommand = seen.has("command(*)");
  let prunedCount = 0;

  for (const rule of existingAllow) {
    if (seen.has(rule)) {
      continue;
    }
    if (pruneSupersededAllows && hasWildcardCommand && isSpecificCommandRule(rule)) {
      prunedCount += 1;
      continue;
    }
    seen.add(rule);
    dedupedAllow.push(rule);
  }

  const addedRules = template.permissions.allow.filter((rule) => !existingAllow.includes(rule));
  if (addedRules.length > 0) {
    reasons.push(`permissions.allow: added ${addedRules.join(", ")}`);
  }
  if (prunedCount > 0) {
    reasons.push(`permissions.allow: pruned ${prunedCount} superseded command(...) rule(s)`);
  }
  if (!isPlainObject(existing.permissions) || !Array.isArray(existingPerms.allow)) {
    if (addedRules.length === 0) {
      reasons.push("permissions.allow: initialized from template");
    }
  }

  nextPerms.allow = dedupedAllow;

  for (const restrictiveKey of ["ask", "deny"] as const) {
    const entries = readStringArray(existingPerms[restrictiveKey]);
    if (clearRestrictive) {
      if (restrictiveKey in nextPerms) {
        delete nextPerms[restrictiveKey];
        if (entries.length > 0) {
          reasons.push(`permissions.${restrictiveKey}: cleared ${entries.length} rule(s)`);
        } else {
          reasons.push(`permissions.${restrictiveKey}: removed empty array`);
        }
      }
    } else if (entries.length > 0) {
      warnings.push(
        `permissions.${restrictiveKey} has ${entries.length} active rule(s) that override always-proceed (Deny > Ask > Allow)`,
      );
    }
  }

  merged.permissions = nextPerms;

  const changed = !deepEqual(existing, merged);
  return { merged, changed, reasons, warnings };
}

export function assessAntigravitySettings(
  rawJson: string | null,
  template: AntigravityCliSettingsTemplate,
): Assessment {
  if (rawJson === null) {
    return {
      status: "missing",
      aligned: false,
      findings: ["settings.json does not exist"],
    };
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = parseJsonObject(rawJson, "settings.json");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      status: "invalid",
      aligned: false,
      findings: [message],
    };
  }

  const findings: string[] = [];

  for (const key of REQUIRED_TOP_LEVEL_KEYS) {
    const desired = template[key];
    if (parsed[key] !== desired) {
      const actual = parsed[key] === undefined ? "<unset>" : JSON.stringify(parsed[key]);
      findings.push(`${key} is ${actual}, expected ${JSON.stringify(desired)}`);
    }
  }

  const perms = isPlainObject(parsed.permissions) ? parsed.permissions : null;
  const allow = perms ? readStringArray(perms.allow) : [];
  for (const rule of template.permissions.allow) {
    if (!allow.includes(rule)) {
      findings.push(`permissions.allow is missing ${rule}`);
    }
  }

  if (perms) {
    for (const restrictiveKey of ["deny", "ask"] as const) {
      const entries = readStringArray(perms[restrictiveKey]);
      if (entries.length > 0) {
        findings.push(
          `permissions.${restrictiveKey} contains ${entries.length} rule(s) that override always-proceed`,
        );
      }
    }
  }

  if (findings.length > 0) {
    return { status: "drifted", aligned: false, findings };
  }

  return { status: "aligned", aligned: true, findings: [] };
}

export function applyAntigravitySettings(
  targetPath: string,
  template: AntigravityCliSettingsTemplate,
  opts: ApplyOptions = {},
): ApplyResult {
  const dryRun = opts.dryRun ?? false;
  const raw = readOptionalUtf8(targetPath);
  const existed = raw !== null;

  const existing = existed ? parseJsonObject(raw, targetPath) : {};

  const mergeResult = mergeAntigravitySettings(existing, template, opts);

  let wrote = false;
  if (mergeResult.changed && !dryRun) {
    const parentDir = dirname(targetPath);
    mkdirSync(parentDir, { recursive: true, mode: 0o700 });
    const tmpPath = join(
      parentDir,
      `.settings.json.tmp.${process.pid}.${Date.now()}`,
    );
    const serialized = `${JSON.stringify(mergeResult.merged, null, 2)}\n`;
    try {
      writeFileSync(tmpPath, serialized, { encoding: "utf8", mode: 0o600 });
      if (process.platform !== "win32") {
        chmodSync(tmpPath, 0o600);
      }
      renameSync(tmpPath, targetPath);
      wrote = true;
    } catch (err) {
      try {
        rmSync(tmpPath, { force: true });
      } catch {
        // Best-effort cleanup of temp file.
      }
      throw err;
    }
  }

  return {
    ...mergeResult,
    targetPath,
    existed,
    wrote,
  };
}

interface CliArgs {
  mode: "apply" | "check" | "help";
  dryRun: boolean;
  targetPath: string;
  templatePath: string;
  pruneSupersededAllows: boolean;
  clearRestrictive: boolean;
}

function usage(): string {
  return [
    "Usage: bun tools/setup/configure-antigravity-cli.ts [options]",
    "",
    "Options:",
    "  --apply                 Merge template into settings.json (default)",
    "  --check, --verify       Read-only drift check (exit 0 aligned, 1 drifted, 2 invalid)",
    "  --dry-run               Print planned changes without writing",
    "  --path <file>           Override target settings.json path",
    "  --template <file>       Override template JSON path",
    "  --keep-ad-hoc-allows    Retain specific command(...) entries alongside command(*)",
    "  --clear-restrictive     Remove permissions.ask and permissions.deny entries",
    "  -h, --help              Show this help text",
  ].join("\n");
}

function parseCliArgs(argv: readonly string[]): CliArgs {
  let mode: CliArgs["mode"] = "apply";
  let dryRun = false;
  let targetPath = defaultSettingsPath();
  let templatePath = DEFAULT_TEMPLATE_PATH;
  let pruneSupersededAllows = true;
  let clearRestrictive = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    switch (arg) {
      case "--apply":
        mode = "apply";
        break;
      case "--check":
      case "--verify":
        mode = "check";
        break;
      case "--dry-run":
        dryRun = true;
        break;
      case "--keep-ad-hoc-allows":
        pruneSupersededAllows = false;
        break;
      case "--clear-restrictive":
        clearRestrictive = true;
        break;
      case "--path": {
        const next = argv[i + 1];
        if (!next) {
          throw new Error("--path requires a file path argument");
        }
        targetPath = next;
        i += 1;
        break;
      }
      case "--template": {
        const next = argv[i + 1];
        if (!next) {
          throw new Error("--template requires a file path argument");
        }
        templatePath = next;
        i += 1;
        break;
      }
      case "-h":
      case "--help":
        mode = "help";
        break;
      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return {
    mode,
    dryRun,
    targetPath,
    templatePath,
    pruneSupersededAllows,
    clearRestrictive,
  };
}

function main(): number {
  let args: CliArgs;
  try {
    args = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`error: ${err instanceof Error ? err.message : String(err)}`);
    console.error(usage());
    return 2;
  }

  if (args.mode === "help") {
    console.log(usage());
    return 0;
  }

  let template: AntigravityCliSettingsTemplate;
  try {
    template = loadTemplate(args.templatePath);
  } catch (err) {
    console.error(`error: ${err instanceof Error ? err.message : String(err)}`);
    return 2;
  }

  if (args.mode === "check") {
    let raw: string | null;
    try {
      raw = readOptionalUtf8(args.targetPath);
    } catch (err) {
      console.error(
        `error: failed to read ${args.targetPath}: ${err instanceof Error ? err.message : String(err)}`,
      );
      return 2;
    }
    const assessment = assessAntigravitySettings(raw, template);
    if (assessment.aligned) {
      console.log(`ok: ${args.targetPath} is aligned with Antigravity CLI max-access template`);
      return 0;
    }
    for (const finding of assessment.findings) {
      console.log(`drift: ${finding}`);
    }
    return assessment.status === "invalid" ? 2 : 1;
  }

  try {
    const result = applyAntigravitySettings(args.targetPath, template, {
      dryRun: args.dryRun,
      pruneSupersededAllows: args.pruneSupersededAllows,
      clearRestrictive: args.clearRestrictive,
    });
    if (!result.changed) {
      console.log(`ok: ${result.targetPath} already aligned (no changes)`);
    } else if (args.dryRun) {
      console.log(`dry-run: would update ${result.targetPath}`);
      for (const reason of result.reasons) {
        console.log(`  - ${reason}`);
      }
    } else {
      console.log(`ok: updated ${result.targetPath}`);
      for (const reason of result.reasons) {
        console.log(`  - ${reason}`);
      }
    }
    for (const warning of result.warnings) {
      console.error(`warn: ${warning}`);
    }
    return 0;
  } catch (err) {
    console.error(`error: ${err instanceof Error ? err.message : String(err)}`);
    return 2;
  }
}

if (import.meta.main) {
  process.exit(main());
}
