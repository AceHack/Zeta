import { describe, expect, test } from "bun:test";
import {
  parseDockerfileFromImages,
  parsePinnedRefContainers,
  parseWorkflowRunnerLabels,
} from "./outdated-inventory.ts";
import {
  parseRoslynCompilerVersion,
  readMiseToolPin,
  readNuGetPackageVersion,
  rewriteDockerRepoTag,
  rewriteFromUvToolRuff,
  rewriteGlobalJsonSdk,
  rewriteGoModVersion,
  rewriteMiseToolPin,
  rewriteNuGetPackageVersion,
  rewriteRunnerLabel,
  rewriteTargetFramework,
} from "./toolchain-upgrade.ts";

describe("outdated-inventory docker and github-runners parsers", () => {
  test("parsePinnedRefContainers extracts container repo and tag", () => {
    const sample = [
      "# comment",
      "container full-ai-cluster/orleans-silo/Dockerfile mcr.microsoft.com/dotnet/sdk:10.0-noble sha256:abc",
      "npm-advisory package.json npm:quantum-circuit!mathjs@7 0.9.250",
    ].join("\n");
    const got = parsePinnedRefContainers(sample, "tools/setup/manifests/pinned-refs");
    expect(got).toHaveLength(1);
    expect(got[0]?.name).toBe("mcr.microsoft.com/dotnet/sdk");
    expect(got[0]?.current).toBe("10.0-noble");
  });

  test("parseDockerfileFromImages handles --platform and digest pins", () => {
    const df = "FROM --platform=$BUILDPLATFORM oven/bun:1.3.14-alpine@sha256:deadbeef AS build\nFROM scratch\n";
    const got = parseDockerfileFromImages(df, "Dockerfile");
    expect(got).toHaveLength(1);
    expect(got[0]?.name).toBe("oven/bun");
    expect(got[0]?.current).toBe("1.3.14-alpine");
  });

  test("parseWorkflowRunnerLabels finds runs-on and matrix labels", () => {
    const wf = `
jobs:
  a:
    runs-on: macos-15
  b:
    strategy:
      matrix:
        os: [ubuntu-24.04, ubuntu-24.04-arm, macos-26, windows-2025]
`;
    const got = parseWorkflowRunnerLabels(wf, ".github/workflows/x.yml");
    expect(got.map((d) => d.current)).toEqual([
      "macos-15",
      "ubuntu-24.04",
      "ubuntu-24.04-arm",
      "macos-26",
      "windows-2025",
    ]);
  });
});

describe("toolchain-upgrade pure rewriters", () => {
  test("rewriteMiseToolPin handles scalar and inline table entries", () => {
    const toml = [
      "[tools]",
      'dotnet = "10.0.403"',
      'rust = { version = "1.99.0-beta.3", components = ["rustfmt"] }',
      '"pipx:ruff" = "0.16.5"',
      '"1password-cli" = { version = "2.34.1", os = ["linux", "macos", "windows/x64"] }',
    ].join("\n");
    const updated = rewriteMiseToolPin(
      rewriteMiseToolPin(
        rewriteMiseToolPin(rewriteMiseToolPin(toml, "dotnet", "11.0.101"), "rust", "1.101.0"),
        "pipx:ruff",
        "0.17.8",
      ),
      "1password-cli",
      "2.44.0",
    );
    expect(readMiseToolPin(updated, "dotnet")).toBe("11.0.101");
    expect(readMiseToolPin(updated, "rust")).toBe("1.101.0");
    expect(readMiseToolPin(updated, "pipx:ruff")).toBe("0.17.8");
    expect(readMiseToolPin(updated, "1password-cli")).toBe("2.44.0");
    expect(updated).toContain('os = ["linux", "macos", "windows/x64"]');
  });

  test("rewriteNuGetPackageVersion updates target package only", () => {
    const xml = [
      '<PackageVersion Include="Microsoft.CodeAnalysis.CSharp" Version="5.9.0" />',
      '<PackageVersion Include="Microsoft.CodeAnalysis.Analyzers" Version="5.9.0" />',
      '<PackageVersion Include="FSharp.Core" Version="10.1.405" />',
    ].join("\n");
    const next = rewriteNuGetPackageVersion(xml, "Microsoft.CodeAnalysis.CSharp", "5.13.0");
    expect(readNuGetPackageVersion(next, "Microsoft.CodeAnalysis.CSharp")).toBe("5.13.0");
    expect(readNuGetPackageVersion(next, "Microsoft.CodeAnalysis.Analyzers")).toBe("5.9.0");
    expect(readNuGetPackageVersion(next, "FSharp.Core")).toBe("10.1.405");
  });

  test("rewriteGlobalJsonSdk, rewriteTargetFramework, rewriteDockerRepoTag, rewriteRunnerLabel, rewriteGoModVersion, rewriteFromUvToolRuff", () => {
    expect(rewriteGlobalJsonSdk('{ "sdk": { "version": "10.0.403" } }', "11.0.101")).toContain('"11.0.101"');
    expect(rewriteTargetFramework("<TargetFramework>net10.0</TargetFramework>", 10, 11)).toBe(
      "<TargetFramework>net11.0</TargetFramework>",
    );
    expect(rewriteDockerRepoTag("mcr.microsoft.com/dotnet/sdk:10.0-noble@sha256:abc", "mcr.microsoft.com/dotnet/sdk", "11.0-noble")).toBe(
      "mcr.microsoft.com/dotnet/sdk:11.0-noble@sha256:abc",
    );
    expect(rewriteRunnerLabel("runs-on: macos-26\nruns-on: macos-26-intel", "macos-26", "xcode-27")).toBe(
      "runs-on: xcode-27\nruns-on: macos-26-intel",
    );
    expect(rewriteGoModVersion("module zeta\n\ngo 1.26.0\n", "1.27.5")).toContain("go 1.27.5");
    expect(rewriteFromUvToolRuff("ruff==0.16.5\n", "0.17.8")).toBe("ruff==0.17.8\n");
    expect(parseRoslynCompilerVersion("5.9.0-1.26379.115 (abc123)")).toBe("5.9.0");
  });
});
