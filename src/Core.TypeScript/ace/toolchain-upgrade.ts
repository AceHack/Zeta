// toolchain-upgrade.ts -- coordinated coupled upgrades for language build chains,
// Docker base images, and GitHub Actions runner OSes.
//
// Why this exists alongside `outdated.ts` and `refresh-pins.ts`:
//   - `ace outdated` tells you WHAT is behind across all 8 ecosystems (offline from snapshots).
//   - `ace refresh` re-resolves a single container digest pin with a mandatory remeasure.
//   - `ace upgrade` computes and applies ALL coupled sites that must move TOGETHER when a
//     language runtime/SDK or OS moves — e.g. bumping .NET 10 -> 11 requires moving:
//       .mise.toml (dotnet) + global.json + Directory.Build.props (TargetFramework) +
//       explicit net<old>.0 refs + Directory.Packages.props (FSharp.Core, System.IO.Hashing,
//       System.Numerics.Tensors, Microsoft.Extensions.DependencyInjection*, and the exact
//       bundled Roslyn compiler version for Microsoft.CodeAnalysis.{Analyzers,CSharp}) +
//       mcr.microsoft.com/dotnet/* Dockerfiles & pinned-refs + packages.lock.json!
//
// Design invariant (clone-at-tag-stays-sufficient):
//   `ace upgrade` rewrites committed manifests in the working tree and runs local verifiers.
//   It NEVER commits, never pushes, and leaves every repo buildable with zero Ace present.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { collectRepoPins, defaultStalenessPolicy, loadSnapshots, NETWORK_RESOLVERS } from "./outdated.ts";
import { ECOSYSTEMS, type Ecosystem } from "./outdated-inventory.ts";

export const TOOLCHAIN_CHAINS = [
  "dotnet",
  "rust",
  "go",
  "python",
  "bun",
  "node",
  "java",
  "zig",
  "k8s",
  "docker",
  "github-runners",
] as const;

export type ToolchainChain = (typeof TOOLCHAIN_CHAINS)[number];

export interface FileEdit {
  readonly path: string;
  readonly description: string;
  readonly before: string;
  readonly after: string;
}

export interface UpgradePlan {
  readonly chain: ToolchainChain;
  readonly current: string;
  readonly target: string;
  readonly edits: readonly FileEdit[];
  readonly postSteps: readonly string[];
  readonly verifiers: readonly string[];
  readonly notes: readonly string[];
}

export interface ApplyResult {
  readonly chain: ToolchainChain;
  readonly target: string;
  readonly filesWritten: readonly string[];
  readonly verifiersPassed: readonly string[];
  readonly verifiersFailed: readonly { readonly cmd: string; readonly exitCode: number }[];
  readonly notes: readonly string[];
}

export function isToolchainChain(s: string): s is ToolchainChain {
  return (TOOLCHAIN_CHAINS as readonly string[]).includes(s);
}

// -- pure text transformers (unit-tested without disk or network) --------------------------

/** Replace a tool pin in `.mise.toml` or `.mise.full.toml`, preserving inline tables and comments. */
export function rewriteMiseToolPin(toml: string, key: string, newVersion: string): string {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const tableRe = new RegExp(`^([ \\t]*(?:"${escaped}"|${escaped})[ \\t]*=[ \\t]*\\{[^\\n]*\\bversion[ \\t]*=[ \\t]*")([^"]+)(")`, "gmu");
  let out = toml.replace(tableRe, `$1${newVersion}$3`);
  if (out !== toml) return out;
  const scalarRe = new RegExp(`^([ \\t]*(?:"${escaped}"|${escaped})[ \\t]*=[ \\t]*")([^"]+)(")`, "gmu");
  out = toml.replace(scalarRe, `$1${newVersion}$3`);
  return out;
}

/** Read a single tool pin version from `.mise.toml` / `.mise.full.toml`. */
export function readMiseToolPin(toml: string, key: string): string | null {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const tableRe = new RegExp(`^[ \\t]*(?:"${escaped}"|${escaped})[ \\t]*=[ \\t]*\\{[^\\n]*\\bversion[ \\t]*=[ \\t]*"([^"]+)"`, "mu");
  const tm = tableRe.exec(toml);
  if (tm?.[1] !== undefined) return tm[1];
  const scalarRe = new RegExp(`^[ \\t]*(?:"${escaped}"|${escaped})[ \\t]*=[ \\t]*"([^"]+)"`, "mu");
  const sm = scalarRe.exec(toml);
  return sm?.[1] ?? null;
}

/** Replace `<PackageVersion Include="<id>" Version="..."/>` in `Directory.Packages.props`. */
export function rewriteNuGetPackageVersion(xml: string, packageId: string, newVersion: string): string {
  const escaped = packageId.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const re = new RegExp(`(<PackageVersion\\b[^>]*\\bInclude="${escaped}"[^>]*\\bVersion=")([^"]+)(")`, "gu");
  return xml.replace(re, `$1${newVersion}$3`);
}

/** Read `<PackageVersion Include="<id>" Version="..."/>` from `Directory.Packages.props`. */
export function readNuGetPackageVersion(xml: string, packageId: string): string | null {
  const escaped = packageId.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const re = new RegExp(`<PackageVersion\\b[^>]*\\bInclude="${escaped}"[^>]*\\bVersion="([^"]+)"`, "u");
  return re.exec(xml)?.[1] ?? null;
}

/** Replace `sdk.version` in `global.json` while preserving JSON formatting. */
export function rewriteGlobalJsonSdk(json: string, newSdkVersion: string): string {
  return json.replace(/("version"\s*:\s*")([^"]+)(")/u, `$1${newSdkVersion}$3`);
}

/** Replace `<TargetFramework>netX.0</TargetFramework>` in MSBuild props/project files. */
export function rewriteTargetFramework(xml: string, fromMajor: number, toMajor: number): string {
  const from = `net${String(fromMajor)}.0`;
  const to = `net${String(toMajor)}.0`;
  return xml.replaceAll(from, to);
}

/** Replace `FROM .../<repo>:<oldTag>` or `pinned-refs` container tag for a given repo. */
export function rewriteDockerRepoTag(text: string, repo: string, newTag: string): string {
  const needle = `${repo}:`;
  let out = "";
  let pos = 0;
  while (pos < text.length) {
    const hit = text.indexOf(needle, pos);
    if (hit < 0) {
      out += text.slice(pos);
      break;
    }
    const prev = hit > 0 ? text[hit - 1] ?? "" : "";
    const atBoundary = prev === "" || /\s/u.test(prev) || prev === "/" || prev === "=" || prev === '"' || prev === "'";
    if (!atBoundary) {
      out += text.slice(pos, hit + needle.length);
      pos = hit + needle.length;
      continue;
    }
    const tagStart = hit + needle.length;
    let tagEnd = tagStart;
    while (tagEnd < text.length) {
      const ch = text[tagEnd] ?? "";
      if (ch === "@" || /\s/u.test(ch)) break;
      tagEnd++;
    }
    if (tagEnd === tagStart) {
      out += text.slice(pos, tagStart);
      pos = tagStart;
      continue;
    }
    out += `${text.slice(pos, tagStart)}${newTag}`;
    pos = tagEnd;
  }
  return out;
}

/** Replace a concrete runner label token in GitHub workflow YAML. */
export function rewriteRunnerLabel(yaml: string, fromLabel: string, toLabel: string): string {
  const escaped = fromLabel.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const re = new RegExp(`(?<![A-Za-z0-9_.-])${escaped}(?![A-Za-z0-9_.-])`, "gu");
  return yaml.replace(re, toLabel);
}

/** Replace Rust toolchain version in workflow cache globs and `install-rust-wasm32.sh`. */
export function rewriteRustCouplings(text: string, fromVersion: string, toVersion: string): string {
  return text.replaceAll(fromVersion, toVersion);
}

/** Rewrite `go X.Y[.Z]` directive in `go.mod`. */
export function rewriteGoModVersion(goMod: string, newGoVersion: string): string {
  const parts = newGoVersion.replace(/^go/u, "").split(".");
  const majorMinor = `${parts[0] ?? "1"}.${parts[1] ?? "26"}.${parts[2] ?? "0"}`;
  return goMod.replace(/^go\s+\d+\.\d+(?:\.\d+)?$/mu, `go ${majorMinor}`);
}

/** Rewrite `ruff==X.Y.Z` in `tools/setup/manifests/from-uv-tool`. */
export function rewriteFromUvToolRuff(text: string, newVersion: string): string {
  return text.replace(/^(ruff==)(\S+)/gmu, `$1${newVersion}`);
}

/** Extract `X.Y.Z` from `dotnet exec <sdk>/Roslyn/bincore/csc.dll -version` output. */
export function parseRoslynCompilerVersion(output: string): string | null {
  const m = /(\d+\.\d+\.\d+)/u.exec(output.trim());
  return m?.[1] ?? null;
}

/** Probe installed .NET SDK's bundled Roslyn compiler version (returns null if SDK absent). */
export function probeInstalledRoslynVersion(sdkVersion: string): string | null {
  const roots = [
    process.env["DOTNET_ROOT"],
    join(process.env["HOME"] ?? "", ".local/share/mise/dotnet-root"),
    "/usr/local/share/dotnet",
  ].filter((p): p is string => typeof p === "string" && p.length > 0);
  for (const root of roots) {
    const csc = join(root, "sdk", sdkVersion, "Roslyn", "bincore", "csc.dll");
    if (!existsSync(csc)) continue;
    try {
      const dotnetBin = existsSync(join(root, "dotnet")) ? join(root, "dotnet") : "dotnet";
      const out = execFileSync(dotnetBin, ["exec", csc, "-version"], { encoding: "utf8" });
      return parseRoslynCompilerVersion(out);
    } catch {
      return null;
    }
  }
  return null;
}

/** Pick the newest NuGet version whose major matches `targetMajor` (for .NET 11 coupled packages). */
async function newestNuGetForMajor(packageId: string, targetMajor: number): Promise<string | null> {
  const url = `https://api.nuget.org/v3-flatcontainer/${encodeURIComponent(packageId.toLowerCase())}/index.json`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { versions?: unknown };
    if (!Array.isArray(data.versions)) return null;
    const candidates = data.versions
      .filter((v): v is string => typeof v === "string" && !/[-+]/u.test(v))
      .filter((v) => v.startsWith(`${String(targetMajor)}.`));
    return candidates[candidates.length - 1] ?? null;
  } catch {
    return null;
  }
}

/** Resolve latest version from committed snapshot first, falling back to live resolver when missing. */
function snapshotLatest(root: string, eco: Ecosystem, name: string): string | null {
  const snaps = loadSnapshots(root, [eco]);
  const snap = snaps.byEcosystem.get(eco);
  return snap?.packages[name]?.latest ?? null;
}

function readIfExists(abs: string): string | null {
  try {
    return readFileSync(abs, "utf8");
  } catch {
    return null;
  }
}

function walkFilesBounded(dir: string, maxDepth: number, match: (rel: string) => boolean, base = dir, depth = 0): string[] {
  if (depth > maxDepth) return [];
  let entries: import("node:fs").Dirent[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const e of entries) {
    if (e.name === ".git" || e.name === "node_modules" || e.name === "bin" || e.name === "obj" || e.name === ".venv" || e.name === "target") {
      continue;
    }
    const full = join(dir, e.name);
    const rel = full.slice(base.length + 1);
    if (e.isDirectory()) {
      out.push(...walkFilesBounded(full, maxDepth, match, base, depth + 1));
    } else if (e.isFile() && match(rel)) {
      out.push(rel);
    }
  }
  return out;
}

function addEditIfChanged(edits: FileEdit[], path: string, description: string, before: string, after: string): void {
  if (before !== after) edits.push({ path, description, before, after });
}

// -- chain planners ------------------------------------------------------------------------

export async function planChainUpgrade(
  root: string,
  chain: ToolchainChain,
  explicitTarget?: string,
): Promise<UpgradePlan> {
  const misePath = ".mise.toml";
  const miseText = readIfExists(join(root, misePath)) ?? "";
  const fullMisePath = ".mise.full.toml";
  const fullMiseText = readIfExists(join(root, fullMisePath)) ?? "";
  const edits: FileEdit[] = [];
  const postSteps: string[] = [];
  const verifiers: string[] = [];
  const notes: string[] = [];

  if (chain === "dotnet") {
    const current = readMiseToolPin(miseText, "dotnet") ?? "unknown";
    const resolved = explicitTarget ?? snapshotLatest(root, "mise", "dotnet") ?? (await resolveLive("mise", "dotnet")) ?? current;
    const curMajor = Number(current.split(".")[0] ?? "10");
    const tgtMajor = Number(resolved.split(".")[0] ?? String(curMajor));
    addEditIfChanged(edits, misePath, `dotnet ${current} -> ${resolved}`, miseText, rewriteMiseToolPin(miseText, "dotnet", resolved));

    const globalJson = readIfExists(join(root, "global.json"));
    if (globalJson !== null) {
      addEditIfChanged(edits, "global.json", `sdk.version -> ${resolved}`, globalJson, rewriteGlobalJsonSdk(globalJson, resolved));
    }

    const propsPath = "Directory.Build.props";
    const buildProps = readIfExists(join(root, propsPath));
    if (buildProps !== null && tgtMajor !== curMajor) {
      addEditIfChanged(
        edits,
        propsPath,
        `TargetFramework net${String(curMajor)}.0 -> net${String(tgtMajor)}.0`,
        buildProps,
        rewriteTargetFramework(buildProps, curMajor, tgtMajor),
      );
      // Update explicit net<old>.0 mentions in project files and .github/workflows/
      const tfmFiles = walkFilesBounded(
        root,
        5,
        (rel) => rel.endsWith(".csproj") || rel.endsWith(".fsproj") || (rel.startsWith(".github/workflows/") && rel.endsWith(".yml")),
      );
      for (const rel of tfmFiles) {
        const body = readIfExists(join(root, rel));
        if (body !== null && body.includes(`net${String(curMajor)}.0`)) {
          addEditIfChanged(edits, rel, `net${String(curMajor)}.0 -> net${String(tgtMajor)}.0`, body, rewriteTargetFramework(body, curMajor, tgtMajor));
        }
      }
    }

    const pkgsPath = "Directory.Packages.props";
    const pkgProps = readIfExists(join(root, pkgsPath));
    if (pkgProps !== null) {
      let nextPkgs = pkgProps;
      const roslyn = probeInstalledRoslynVersion(resolved);
      if (roslyn !== null) {
        nextPkgs = rewriteNuGetPackageVersion(nextPkgs, "Microsoft.CodeAnalysis.Analyzers", roslyn);
        nextPkgs = rewriteNuGetPackageVersion(nextPkgs, "Microsoft.CodeAnalysis.CSharp", roslyn);
        notes.push(`Matched Microsoft.CodeAnalysis.{Analyzers,CSharp} to installed SDK ${resolved} bundled Roslyn ${roslyn}.`);
      } else {
        notes.push(
          `SDK ${resolved} is not installed locally yet; after \`mise install dotnet@${resolved}\`, re-run \`ace upgrade --apply dotnet --to ${resolved}\` to auto-match Microsoft.CodeAnalysis.{Analyzers,CSharp} to its exact bundled Roslyn version.`,
        );
      }
      if (tgtMajor !== curMajor) {
        for (const id of [
          "FSharp.Core",
          "System.IO.Hashing",
          "System.Numerics.Tensors",
          "Microsoft.Extensions.DependencyInjection",
          "Microsoft.Extensions.DependencyInjection.Abstractions",
        ]) {
          const newest = await newestNuGetForMajor(id, tgtMajor);
          if (newest !== null) {
            nextPkgs = rewriteNuGetPackageVersion(nextPkgs, id, newest);
          }
        }
      }
      addEditIfChanged(edits, pkgsPath, `coupled NuGet pins for .NET ${resolved}`, pkgProps, nextPkgs);
    }

    const pinnedRefsPath = "tools/setup/manifests/pinned-refs";
    const pinnedRefs = readIfExists(join(root, pinnedRefsPath));
    if (pinnedRefs !== null && tgtMajor !== curMajor) {
      let nextRefs = pinnedRefs;
      for (const img of ["mcr.microsoft.com/dotnet/sdk", "mcr.microsoft.com/dotnet/runtime", "mcr.microsoft.com/dotnet/aspnet"]) {
        const tag = `${String(tgtMajor)}.0-noble`;
        nextRefs = rewriteDockerRepoTag(nextRefs, img, tag);
      }
      addEditIfChanged(edits, pinnedRefsPath, `.NET base image tags -> ${String(tgtMajor)}.0-noble`, pinnedRefs, nextRefs);
      notes.push("Verify MCR tag availability (`11.0-noble` vs `11.0`) and refresh sha256 digests with `ace refresh` (`refresh-pins.ts`).");
    }

    postSteps.push(
      `mise install dotnet@${resolved}`,
      "dotnet restore Zeta.sln --force-evaluate",
      "dotnet restore Zeta.sln --locked-mode",
      "bun src/Core.TypeScript/ace/ace.ts outdated --refresh",
    );
    verifiers.push(
      "bun src/Core.TypeScript/hygiene/audit-dotnet-pin-parity.ts",
      "bun src/Core.TypeScript/hygiene/audit-codeanalysis-sdk-match.ts",
      "bun src/Core.TypeScript/hygiene/audit-fsharp-core-comes-from-nuget-org.ts",
    );
    return { chain, current, target: resolved, edits, postSteps, verifiers, notes };
  }

  if (chain === "rust") {
    const current = readMiseToolPin(miseText, "rust") ?? "unknown";
    const resolved = explicitTarget ?? snapshotLatest(root, "mise", "rust") ?? (await resolveLive("mise", "rust")) ?? current;
    addEditIfChanged(edits, misePath, `rust ${current} -> ${resolved}`, miseText, rewriteMiseToolPin(miseText, "rust", resolved));
    if (fullMiseText.length > 0) {
      addEditIfChanged(edits, fullMisePath, `rust ${current} -> ${resolved}`, fullMiseText, rewriteMiseToolPin(fullMiseText, "rust", resolved));
    }
    const wfFiles = walkFilesBounded(root, 3, (rel) => rel.startsWith(".github/workflows/") && rel.endsWith(".yml"));
    for (const rel of [...wfFiles, "tools/setup/install-rust-wasm32.sh"]) {
      const body = readIfExists(join(root, rel));
      if (body !== null && current !== "unknown" && body.includes(current)) {
        addEditIfChanged(edits, rel, `rust cache/default ${current} -> ${resolved}`, body, rewriteRustCouplings(body, current, resolved));
      }
    }
    postSteps.push(`mise install rust@${resolved}`, "MISE_LOCKED=0 mise lock", "bun src/Core.TypeScript/ace/ace.ts outdated --refresh");
    verifiers.push("bun src/Core.TypeScript/hygiene/audit-mise-toolchain-couplings.ts");
    notes.push("Verify Feldera dbsp compiles cleanly (no ICE) before promoting Rust pin.");
    return { chain, current, target: resolved, edits, postSteps, verifiers, notes };
  }

  if (chain === "go") {
    const current = readMiseToolPin(miseText, "go") ?? "unknown";
    const resolved = explicitTarget ?? snapshotLatest(root, "mise", "go") ?? (await resolveLive("mise", "go")) ?? current;
    const lintCur = readMiseToolPin(miseText, "golangci-lint") ?? "unknown";
    const lintLat = snapshotLatest(root, "mise", "golangci-lint") ?? (await resolveLive("mise", "golangci-lint")) ?? lintCur;
    let nextMise = rewriteMiseToolPin(miseText, "go", resolved);
    if (lintCur !== "unknown" && lintLat !== lintCur) nextMise = rewriteMiseToolPin(nextMise, "golangci-lint", lintLat);
    addEditIfChanged(edits, misePath, `go ${current} -> ${resolved}, golangci-lint ${lintCur} -> ${lintLat}`, miseText, nextMise);
    const goMod = readIfExists(join(root, "src/Core.Go/go.mod"));
    if (goMod !== null) {
      addEditIfChanged(edits, "src/Core.Go/go.mod", `go directive -> ${resolved}`, goMod, rewriteGoModVersion(goMod, resolved));
    }
    postSteps.push("cd src/Core.Go && go mod tidy", "bun src/Core.TypeScript/ace/ace.ts outdated --refresh");
    verifiers.push("cd src/Core.Go && go test ./...");
    return { chain, current, target: resolved, edits, postSteps, verifiers, notes };
  }

  if (chain === "python") {
    const current = readMiseToolPin(miseText, "python") ?? "unknown";
    const resolved = explicitTarget ?? snapshotLatest(root, "mise", "python") ?? (await resolveLive("mise", "python")) ?? current;
    let nextMise = rewriteMiseToolPin(miseText, "python", resolved);
    for (const tool of ["uv", "pipx:ruff", "pipx:mypy", "pipx:semgrep", "pipx:yamllint"]) {
      const c = readMiseToolPin(nextMise, tool);
      const l = snapshotLatest(root, "mise", tool) ?? (await resolveLive("mise", tool));
      if (c !== null && l !== null && l !== c) nextMise = rewriteMiseToolPin(nextMise, tool, l);
    }
    addEditIfChanged(edits, misePath, `python toolchain pins -> python ${resolved}`, miseText, nextMise);
    const ruffLat = readMiseToolPin(nextMise, "pipx:ruff");
    const fromUv = readIfExists(join(root, "tools/setup/manifests/from-uv-tool"));
    if (fromUv !== null && ruffLat !== null) {
      addEditIfChanged(edits, "tools/setup/manifests/from-uv-tool", `ruff==${ruffLat}`, fromUv, rewriteFromUvToolRuff(fromUv, ruffLat));
    }
    postSteps.push("MISE_LOCKED=0 mise lock", "bun src/Core.TypeScript/ace/ace.ts outdated --refresh");
    verifiers.push("bun test src/Core.TypeScript/hygiene/audit-tool-pin-agreement.test.ts", "bun src/Core.TypeScript/lint/lint-python.ts");
    return { chain, current, target: resolved, edits, postSteps, verifiers, notes };
  }

  if (chain === "bun" || chain === "node" || chain === "java" || chain === "zig") {
    const current = readMiseToolPin(miseText, chain) ?? "unknown";
    const resolved = explicitTarget ?? snapshotLatest(root, "mise", chain) ?? (await resolveLive("mise", chain)) ?? current;
    addEditIfChanged(edits, misePath, `${chain} ${current} -> ${resolved}`, miseText, rewriteMiseToolPin(miseText, chain, resolved));
    if (chain === "zig" && fullMiseText.length > 0) {
      addEditIfChanged(edits, fullMisePath, `zig ${current} -> ${resolved}`, fullMiseText, rewriteMiseToolPin(fullMiseText, "zig", resolved));
      notes.push("Rebuilding dla-canonical-zig.wasm and updating audit-mise-toolchain-couplings.provenance.json is required for zig bumps.");
    }
    if (chain === "bun") {
      notes.push("Update oven/bun Dockerfile tags & pinned-refs digests via `ace upgrade --plan docker` / `refresh-pins.ts`.");
    }
    postSteps.push("MISE_LOCKED=0 mise lock", "bun src/Core.TypeScript/ace/ace.ts outdated --refresh");
    verifiers.push("bun src/Core.TypeScript/hygiene/audit-mise-lock-coverage.ts");
    return { chain, current, target: resolved, edits, postSteps, verifiers, notes };
  }

  if (chain === "k8s") {
    let nextFull = fullMiseText;
    const summary: string[] = [];
    for (const tool of ["k3d", "kind", "kubectl", "helm", "github:yannh/kubeconform"]) {
      const c = readMiseToolPin(nextFull, tool);
      const l = snapshotLatest(root, "mise", tool) ?? (await resolveLive("mise", tool));
      if (c !== null && l !== null && l !== c) {
        nextFull = rewriteMiseToolPin(nextFull, tool, l);
        summary.push(`${tool}: ${c}->${l}`);
      }
    }
    addEditIfChanged(edits, fullMisePath, `k8s tools: ${summary.join(", ") || "current"}`, fullMiseText, nextFull);
    notes.push("gator is intentionally held at the Gatekeeper chart pin in open-policy-agent/Application.yaml.");
    postSteps.push("MISE_LOCKED=0 MISE_ENV=full mise lock", "bun src/Core.TypeScript/ace/ace.ts outdated --refresh");
    verifiers.push("bun src/Core.TypeScript/hygiene/audit-mise-lock-coverage.ts");
    return { chain, current: "full-tier", target: summary.join(", ") || "current", edits, postSteps, verifiers, notes };
  }

  if (chain === "docker") {
    const pinnedRefsPath = "tools/setup/manifests/pinned-refs";
    const pinnedRefs = readIfExists(join(root, pinnedRefsPath)) ?? "";
    const pins = collectRepoPins(root).deps.filter((d) => d.ecosystem === "docker");
    const snaps = loadSnapshots(root, ["docker"]);
    const snap = snaps.byEcosystem.get("docker");
    const seen = new Set<string>();
    const moves: string[] = [];
    let nextRefs = pinnedRefs;
    for (const p of pins) {
      if (seen.has(p.name)) continue;
      seen.add(p.name);
      const latest = snap?.packages[p.name]?.latest ?? (await resolveLive("docker", p.name));
      if (latest !== null && latest !== p.current) {
        nextRefs = rewriteDockerRepoTag(nextRefs, p.name, latest);
        moves.push(`${p.name}: ${p.current}->${latest}`);
      }
    }
    addEditIfChanged(edits, pinnedRefsPath, `docker tags: ${moves.join(", ") || "current"}`, pinnedRefs, nextRefs);
    postSteps.push("bun src/Core.TypeScript/ace/refresh-pins.ts --verify", "bun src/Core.TypeScript/ace/ace.ts outdated --refresh --ecosystem docker");
    verifiers.push("bun src/Core.TypeScript/ace/refresh-pins.ts --verify");
    notes.push("Run `bun src/Core.TypeScript/ace/refresh-pins.ts --refresh <ref>` for each moved base image to re-pin its sha256 digest and re-build.");
    return { chain, current: "pinned-refs", target: moves.join(", ") || "current", edits, postSteps, verifiers, notes };
  }

  // github-runners
  const inv = collectRepoPins(root).deps.filter((d) => d.ecosystem === "github-runners");
  const snap = loadSnapshots(root, ["github-runners"]).byEcosystem.get("github-runners");
  const moves = new Map<string, string>();
  for (const r of inv) {
    const latest = snap?.packages[r.name]?.latest ?? (await resolveLive("github-runners", r.name));
    if (latest !== null && latest !== r.current) moves.set(r.current, latest);
  }
  const wfFiles = walkFilesBounded(root, 3, (rel) => rel.startsWith(".github/workflows/") && (rel.endsWith(".yml") || rel.endsWith(".yaml")));
  for (const rel of wfFiles) {
    const body = readIfExists(join(root, rel));
    if (body === null) continue;
    let next = body;
    for (const [from, to] of moves) {
      // Keep deliberate Ubuntu 22.04 jammy shield intact
      if (rel.includes("jammy") && from === "ubuntu-22.04") continue;
      next = rewriteRunnerLabel(next, from, to);
    }
    addEditIfChanged(edits, rel, `runner labels updated`, body, next);
  }
  const moveStr = [...moves.entries()].map(([f, t]) => `${f}->${t}`).join(", ") || "current";
  postSteps.push("bun src/Core.TypeScript/ace/ace.ts outdated --refresh --ecosystem github-runners");
  verifiers.push("actionlint", "bun src/Core.TypeScript/lint/runner-version-freshness.ts");
  return { chain, current: "workflows", target: moveStr, edits, postSteps, verifiers, notes };
}

async function resolveLive(eco: Ecosystem, name: string): Promise<string | null> {
  const resolver = NETWORK_RESOLVERS[eco];
  if (resolver === undefined) return null;
  const r = await resolver(name);
  return "latest" in r ? r.latest : null;
}

/** Apply an UpgradePlan atomically to disk and run its verification commands. */
export function applyUpgradePlan(root: string, plan: UpgradePlan, skipVerify = false): ApplyResult {
  const filesWritten: string[] = [];
  for (const e of plan.edits) {
    const abs = join(root, e.path);
    if (!existsSync(dirname(abs))) continue;
    writeFileSync(abs, e.after, "utf8");
    filesWritten.push(e.path);
  }
  const verifiersPassed: string[] = [];
  const verifiersFailed: { cmd: string; exitCode: number }[] = [];
  if (!skipVerify) {
    for (const cmd of plan.verifiers) {
      const r = spawnSync("bash", ["-lc", cmd], { cwd: root, stdio: "inherit" });
      const code = r.status ?? 1;
      if (code === 0) verifiersPassed.push(cmd);
      else verifiersFailed.push({ cmd, exitCode: code });
    }
  }
  return {
    chain: plan.chain,
    target: plan.target,
    filesWritten,
    verifiersPassed,
    verifiersFailed,
    notes: plan.notes,
  };
}

export function renderUpgradePlan(plan: UpgradePlan): string {
  const lines: string[] = [
    `ace upgrade plan: ${plan.chain}  (${plan.current} -> ${plan.target})`,
    `  edits: ${String(plan.edits.length)} file(s)`,
  ];
  for (const e of plan.edits) lines.push(`    - ${e.path}: ${e.description}`);
  if (plan.postSteps.length > 0) {
    lines.push("  post-steps:");
    for (const s of plan.postSteps) lines.push(`    $ ${s}`);
  }
  if (plan.verifiers.length > 0) {
    lines.push("  verifiers:");
    for (const v of plan.verifiers) lines.push(`    ✓ ${v}`);
  }
  if (plan.notes.length > 0) {
    lines.push("  notes:");
    for (const n of plan.notes) lines.push(`    ! ${n}`);
  }
  return lines.join("\n");
}

export async function planAllChains(root: string): Promise<readonly UpgradePlan[]> {
  const out: UpgradePlan[] = [];
  for (const chain of TOOLCHAIN_CHAINS) {
    out.push(await planChainUpgrade(root, chain));
  }
  return out;
}

export { ECOSYSTEMS, defaultStalenessPolicy };
