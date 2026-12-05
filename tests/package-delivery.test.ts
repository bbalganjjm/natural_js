// SPDX-License-Identifier: Apache-2.0
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix, sep } from "node:path";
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

test("npm consumers can follow the README to agent instructions and wiki topics", () => {
  const result = spawnSync(process.execPath, [process.env.npm_execpath!, "pack", "--dry-run", "--ignore-scripts", "--json"], { encoding: "utf8" });
  expect(result.status, result.stdout + result.stderr).toBe(0);
  const [pack] = JSON.parse(result.stdout);
  const paths = new Set<string>(pack.files.map((entry: { path: string }) => entry.path));
  const readme = readFileSync("README.md", "utf8");
  for (const path of ["AGENTS.md", "wiki/index.md", "wiki/v2/index.md", "wiki/governance/repository-workflow.md"]) {
    expect(readme).toContain(`](${path})`);
  }
  const pages = ["AGENTS.md", ...globSync("wiki/**/*.md").map(path => path.split(sep).join("/"))];
  for (const page of pages) {
    expect(paths, page).toContain(page);
    const prose = readFileSync(page, "utf8")
      .replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*\r?$/gm, "")
      .replace(/`[^`\n]*`/g, "");
    for (const [, href] of prose.matchAll(/\[[^\]\n]*\]\(([^)\s]+)\)/g)) {
      const [target] = href.split("#");
      if (!target || /^[a-z][\w+.-]*:/i.test(target)) continue;
      expect(paths, `${page} links to ${href}`).toContain(posix.join(posix.dirname(page), target));
    }
  }
});

test("M131-19 the Git changelog links to the tracked migration entry", () => {
  const changelog = readFileSync("CHANGELOG.md", "utf8");
  const readme = readFileSync("README.md", "utf8");
  expect(changelog.match(/\]\((?:wiki|docs)\//g)).toBeNull();
  expect(changelog).toContain("](README.md#migrate-from-1x)");
  expect(readme).toMatch(/^## Migrate from 1\.x$/m);
});
