/**
 * redis-valkey-aof-self-heal.test.ts -- falsifiers for shared `redis` Valkey AOF durability
 * and self-repair (full-ai-cluster/k8s/applications/redis/Application.yaml, valkey-helm 0.12.0).
 *
 * Follow-up to #18023 (docs/ops/GITLAB-VALKEY-HARD-SHUTDOWN.md):
 *   A. DECLARED SHAPE -- `valkeyConfig` pins the durability flags and `extraInitContainers`
 *      runs `aof-repair` locked down against the chart's `valkey-data` volume at `/data`.
 *   B. THE SCRIPT, EXECUTED -- runs the exact `aof-repair` script extracted from Application.yaml
 *      against a stub `valkey-check-aof` over every volume state (fresh, empty dir, healthy,
 *      NUL tail, idempotence, unrepairable base, missing manifest, bounded backups, backup failure).
 */

import { describe, expect, test } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { parse as parseYaml } from "yaml";

const REPO_ROOT = resolve(import.meta.dir, "../../..");
const REDIS_APP = resolve(REPO_ROOT, "full-ai-cluster/k8s/applications/redis/Application.yaml");

const Declared = {
  initContainer: "aof-repair",
  dataVolume: "valkey-data",
  dataMountPath: "/data",
  dataDirEnv: "DATA_DIR",
  keepBackupsEnv: "KEEP_BACKUPS",
} as const;

const OnDisk = {
  aofDir: "appendonlydir",
  manifest: "appendonly.aof.manifest",
  backupRoot: "aof-repair-backups",
  base: "appendonly.aof.1.base.rdb",
  incr: "appendonly.aof.1.incr.aof",
} as const;

const PinnedConfigDirectives: Readonly<Record<string, string>> = {
  appendonly: "yes",
  appendfsync: "everysec",
  "aof-use-rdb-preamble": "yes",
  "aof-load-truncated": "yes",
  "no-appendfsync-on-rewrite": "no",
  "auto-aof-rewrite-percentage": "100",
  "auto-aof-rewrite-min-size": "64mb",
  save: "3600 1 300 100 60 10000",
};

type Doc = Record<string, unknown>;

const dig = (v: unknown, ...path: Array<string | number>): unknown =>
  path.reduce<unknown>(
    (acc, key) =>
      acc === null || typeof acc !== "object" ? undefined : (acc as Record<string | number, unknown>)[key],
    v,
  );

function valuesObject(): Doc {
  const app = parseYaml(readFileSync(REDIS_APP, "utf8")) as unknown;
  const vo = dig(app, "spec", "source", "helm", "valuesObject") as Doc | undefined;
  if (!vo) throw new Error("redis Application.yaml missing spec.source.helm.valuesObject");
  return vo;
}

function repairContainer(): Doc {
  const inits = (valuesObject()["extraInitContainers"] ?? []) as Doc[];
  const found = inits.find((c) => c["name"] === Declared.initContainer);
  if (!found) throw new Error(`no extraInitContainer named ${Declared.initContainer} in redis Application.yaml`);
  return found;
}

const envOf = (container: Doc): Record<string, string> =>
  Object.fromEntries(
    ((container["env"] ?? []) as Doc[])
      .filter((e) => typeof e["value"] === "string")
      .map((e) => [String(e["name"]), String(e["value"])]),
  );

const repairScript = (): string => String((repairContainer()["args"] as unknown[])[0]);
const keepBackups = (): string => envOf(repairContainer())[Declared.keepBackupsEnv]!;

function parseValkeyConfig(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.search(/\s/);
    if (idx === -1) continue;
    out[trimmed.slice(0, idx)] = trimmed.slice(idx).trim();
  }
  return out;
}

describe("shared redis (valkey-helm) declares durability and AOF self-repair", () => {
  test("aof-repair extraInitContainer mounts valkey-data at /data and fails closed", () => {
    const c = repairContainer();
    const mount = ((c["volumeMounts"] ?? []) as Doc[]).find((m) => m["name"] === Declared.dataVolume);
    expect(mount?.["mountPath"]).toBe(Declared.dataMountPath);
    expect(envOf(c)[Declared.dataDirEnv]).toBe(Declared.dataMountPath);
    expect(repairScript()).toContain("set -eu");
    expect(repairScript()).not.toMatch(/heal_aof\s*(\|\||;|&&)/);
    expect(repairScript()).not.toContain("{{");
  });

  test("aof-repair container is locked down: non-root, read-only root, no capabilities, bounded", () => {
    const c = repairContainer();
    const sc = c["securityContext"] as Doc;
    expect(sc["runAsNonRoot"]).toBe(true);
    expect(sc["allowPrivilegeEscalation"]).toBe(false);
    expect(sc["readOnlyRootFilesystem"]).toBe(true);
    expect(dig(sc, "capabilities", "drop")).toEqual(["ALL"]);
    expect(dig(c, "resources", "requests", "memory")).toBeDefined();
    expect(dig(c, "resources", "limits", "memory")).toBeDefined();
    expect(Number(keepBackups())).toBeGreaterThan(0);
  });

  test("valkeyConfig pins durability flags explicitly", () => {
    const cfgRaw = String(valuesObject()["valkeyConfig"] ?? "");
    const cfg = parseValkeyConfig(cfgRaw);
    for (const [key, value] of Object.entries(PinnedConfigDirectives)) {
      expect(cfg[key]).toBe(value);
    }
  });
});

const GOOD_AOF = "*3\r\n$3\r\nSET\r\n$1\r\na\r\n$1\r\n1\r\n";
const NUL_TAIL = "\0".repeat(682);
const MANIFEST_TEXT = `file ${OnDisk.base} seq 1 type b\nfile ${OnDisk.incr} seq 1 type i\n`;
const BROKEN_BASE = "REDIS-BASE-THAT-NO-FIX-CAN-MEND";

const STUB_CHECK_AOF = `#!/bin/sh
fix=0; [ "\${1:-}" = "--fix" ] && { fix=1; shift; }
manifest="$1"
bad=0
for f in $(sed -n 's/^file \\([^ ]*\\) .*/\\1/p' "$manifest"); do
  case "$f" in
    *.rdb) grep -q 'NO-FIX-CAN-MEND' "$f" && bad=1 ;;
    *.aof) [ "$(tr -d '\\000' < "$f" | wc -c)" -ne "$(wc -c < "$f")" ] && bad=1 ;;
  esac
done
[ "$fix" -eq 0 ] && exit $bad
read -r answer
[ "$answer" = "y" ] || exit 1
for f in $(sed -n 's/^file \\([^ ]*\\.aof\\) .*/\\1/p' "$manifest"); do
  tr -d '\\000' < "$f" > "$f.cut" && mv "$f.cut" "$f"
done
`;

const STUB_DATE = `#!/bin/sh
n=$(cat "$STUB_DATE_STATE" 2>/dev/null || echo 0)
n=$((n + 1))
echo "$n" > "$STUB_DATE_STATE"
printf '20261208T%06dZ\\n' "$n"
`;

interface Sandbox {
  dataDir: string;
  bin: string;
  dispose: () => void;
}

function sandbox(): Sandbox {
  const root = mkdtempSync(join(tmpdir(), "redis-aof-heal-"));
  const dataDir = join(root, "data");
  const bin = join(root, "bin");
  mkdirSync(dataDir);
  mkdirSync(bin);
  for (const [name, body] of [
    ["valkey-check-aof", STUB_CHECK_AOF],
    ["date", STUB_DATE],
  ] as const) {
    writeFileSync(join(bin, name), body, "utf8");
    chmodSync(join(bin, name), 0o755);
  }
  return { dataDir, bin, dispose: () => rmSync(root, { recursive: true, force: true }) };
}

function seedAof(s: Sandbox, opts: { incr?: string; base?: string; manifest?: boolean } = {}): string {
  const dir = join(s.dataDir, OnDisk.aofDir);
  mkdirSync(dir);
  if (opts.manifest !== false) writeFileSync(join(dir, OnDisk.manifest), MANIFEST_TEXT, "utf8");
  writeFileSync(join(dir, OnDisk.base), opts.base ?? "REDIS-BASE", "utf8");
  writeFileSync(join(dir, OnDisk.incr), opts.incr ?? GOOD_AOF, "utf8");
  return dir;
}

function runRepair(s: Sandbox): { code: number; out: string } {
  const r = Bun.spawnSync(["sh", "-c", repairScript()], {
    env: {
      PATH: `${s.bin}${delimiter}${process.env["PATH"] ?? ""}`,
      [Declared.dataDirEnv]: s.dataDir,
      [Declared.keepBackupsEnv]: keepBackups(),
      STUB_DATE_STATE: join(s.dataDir, "..", "date-state"),
    },
    stdout: "pipe",
    stderr: "pipe",
  });
  return { code: r.exitCode ?? 1, out: r.stdout.toString() + r.stderr.toString() };
}

const read = (...p: string[]): string => readFileSync(join(...p), "utf8");
const backupsOf = (s: Sandbox): string[] => {
  try {
    return readdirSync(join(s.dataDir, OnDisk.backupRoot)).sort();
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
};

function withSandbox(body: (s: Sandbox) => void): () => void {
  return () => {
    const s = sandbox();
    try {
      body(s);
    } finally {
      s.dispose();
    }
  };
}

describe("redis aof-repair script, executed", () => {
  test(
    "fresh volume (absent or empty appendonlydir) is untouched",
    withSandbox((s) => {
      expect(runRepair(s).code).toBe(0);
      expect(readdirSync(s.dataDir)).toEqual([]);
      mkdirSync(join(s.dataDir, OnDisk.aofDir));
      expect(runRepair(s).code).toBe(0);
      expect(backupsOf(s)).toEqual([]);
    }),
  );

  test(
    "healthy AOF is left byte-identical with no backup",
    withSandbox((s) => {
      const dir = seedAof(s);
      expect(runRepair(s).code).toBe(0);
      expect(read(dir, OnDisk.incr)).toBe(GOOD_AOF);
      expect(readdirSync(s.dataDir)).toEqual([OnDisk.aofDir]);
    }),
  );

  test(
    "NUL-padded AOF is backed up and repaired idempotently",
    withSandbox((s) => {
      const dir = seedAof(s, { incr: GOOD_AOF + NUL_TAIL });
      expect(runRepair(s).code).toBe(0);
      expect(read(dir, OnDisk.incr)).toBe(GOOD_AOF);
      const [stamp] = backupsOf(s);
      expect(stamp).toBeDefined();
      expect(read(s.dataDir, OnDisk.backupRoot, stamp!, OnDisk.incr)).toBe(GOOD_AOF + NUL_TAIL);

      // Second pass is a no-op
      expect(runRepair(s).code).toBe(0);
      expect(backupsOf(s)).toEqual([stamp!]);
    }),
  );

  test(
    "unrepairable base or missing manifest is backed up and moved aside",
    withSandbox((s) => {
      seedAof(s, { base: BROKEN_BASE, incr: GOOD_AOF + NUL_TAIL });
      expect(runRepair(s).code).toBe(0);
      expect(existsSync(join(s.dataDir, OnDisk.aofDir))).toBe(false);
      expect(backupsOf(s)).toHaveLength(1);

      seedAof(s, { manifest: false, incr: GOOD_AOF });
      expect(runRepair(s).code).toBe(0);
      expect(existsSync(join(s.dataDir, OnDisk.aofDir))).toBe(false);
      expect(backupsOf(s)).toHaveLength(2);
    }),
  );

  test(
    "backup retention is bounded to KEEP_BACKUPS",
    withSandbox((s) => {
      const keep = Number(keepBackups());
      const dir = seedAof(s, { incr: GOOD_AOF + NUL_TAIL });
      for (let i = 0; i < keep + 2; i++) {
        expect(runRepair(s).code).toBe(0);
        writeFileSync(join(dir, OnDisk.incr), GOOD_AOF + NUL_TAIL, "utf8");
      }
      expect(backupsOf(s)).toHaveLength(keep);
    }),
  );

  test(
    "backup failure exits non-zero without touching the AOF",
    withSandbox((s) => {
      const dir = seedAof(s, { incr: GOOD_AOF + NUL_TAIL });
      // Block backup root creation with a regular file
      writeFileSync(join(s.dataDir, OnDisk.backupRoot), "not-a-dir", "utf8");
      expect(runRepair(s).code).not.toBe(0);
      expect(read(dir, OnDisk.incr)).toBe(GOOD_AOF + NUL_TAIL);
    }),
  );
});
