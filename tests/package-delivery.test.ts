// SPDX-License-Identifier: Apache-2.0
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import browserConfig from "./playwright.config.js";

test("M131-17 rebuilt and packed output excludes retired modules", () => {
  const root = mkdtempSync(join(tmpdir(), "natural-js-build-check-"));
  const npmCli = process.env.npm_execpath!;
  const run = (...args: string[]) => {
    const result = spawnSync(process.execPath, [npmCli, ...args], { cwd: root, encoding: "utf8" });
    expect(result.status, result.stdout + result.stderr).toBe(0);
    return result.stdout;
  };
  try {
    for (const name of ["package.json", "tsconfig.json"]) copyFileSync(name, join(root, name));
    mkdirSync(join(root, "src"));
    mkdirSync(join(root, "tools"));
    if (existsSync("tools/clean-build.mjs")) copyFileSync("tools/clean-build.mjs", join(root, "tools/clean-build.mjs"));
    writeFileSync(join(root, "src/index.ts"), "export const current = true;\n");
    const retired = join(root, "src/retired.ts");
    writeFileSync(retired, "export const obsolete = true;\n");
    run("run", "build");
    const obsolete = join(root, "build/retired.js");
    expect(existsSync(obsolete)).toBe(true);
    rmSync(retired);
    run("run", "build");
    const staleAfterBuild = existsSync(obsolete);
    writeFileSync(obsolete, "export const obsolete = true;\n");
    const [pack] = JSON.parse(run("pack", "--json"));
    const files: string[] = pack.files.map((entry: { path: string }) => entry.path);
    expect(files).toEqual(expect.arrayContaining(["build/index.d.ts", "build/index.js", "src/index.ts"]));
    expect({ staleAfterBuild, staleMembers: files.filter(file => file.startsWith("build/retired.")) })
      .toEqual({ staleAfterBuild: false, staleMembers: [] });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000);

test("M131-18 source tests require the Playwright-owned server", () => {
  expect(browserConfig.webServer).toMatchObject({ reuseExistingServer: false });
});

test("M131-19 the Git changelog links to the tracked migration entry", () => {
  const changelog = readFileSync("CHANGELOG.md", "utf8");
  const readme = readFileSync("README.md", "utf8");
  expect(changelog.match(/\]\((?:wiki|docs)\//g)).toBeNull();
  expect(changelog).toContain("](README.md#migrate-from-1x)");
  expect(readme).toMatch(/^## Migrate from 1\.x$/m);
});
