---
type: Guide
title: Natural-JS 2.0 package
description: Build and verify the unpublished Apache-2.0 ESM package and its five entry points.
tags: [setup, package, typescript]
status: draft
sources:
  - id: package
    resource: ../../package.json
    title: 2.0 package and public exports
    git_blob: 54c784ab43f709415f4422dab0172df7c1dc7d73
  - id: ui
    resource: ../../src/ui/index.ts
    title: UI runtime exports
    git_blob: 9b5ac17dce9f917d3e161e47c4e9c81760292635
  - id: page
    resource: ../../src/page/index.ts
    title: CVC mount and HTML inspection exports
    git_blob: efa4076418c64621206648888d3d214d186caec7
  - id: clean-build
    resource: ../../tools/clean-build.mjs
    title: Generated build directory cleanup
    git_blob: 89d5192b939c6a2431773c9d86fe4abae66ad3e4
  - id: delivery-regression
    resource: ../../tests/package-delivery.test.ts
    title: Build, archive and verification regressions
    git_blob: ad81aefa6dd38a94bc3988a25b8dd609fddb557c
  - id: compiler
    resource: ../../tsconfig.json
    title: 2.0 TypeScript build settings
    git_blob: c4fd0bf523412e3c3d7f14bc256552120a3353ee
  - id: consumers
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tools/check-consumers.mjs
    title: Installed JavaScript and TypeScript consumer checks
    git_blob: 8fdec6db768f8fb12635d3003aefb792f4526b44
  - id: packed-browser
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tools/check-packed-browser.mjs
    title: Exact-archive browser consumer checks
    git_blob: 47ba810fad3df87a24b1cb7c7902b404d89a0503
  - id: license
    resource: ../../LICENSE
    title: Apache License 2.0 text for the new package
    git_blob: d645695673349e3947e8e5ae42332d0ac3164cd7
generated: { by: codex/gpt-6.2-sol, at: 2026-12-05T10:58:42Z }

---

Build and pack the version declared in the root manifest to check the public ESM entry points and generated declarations. The package attaches behavior to authored HTML, including native `<dialog>` elements through [bindDialog](dialog.md).[^package][^ui]

# Goal

Produce ESM JavaScript and generated declarations from one strict TypeScript source tree, then install the packed result in separate JavaScript and TypeScript consumers.

# Prerequisites

Release checks use Node.js 24.18.0 and npm 11.16.0 on Windows. Run commands from the repository root. The LGPL-2.1 source, package, and guides are preserved in the [1.x Git archive](https://github.com/bbalganjjm/natural_js/tree/7a3be74487a53a98124739790d4d8ab395c62703/v1).

# Steps

```sh
npm ci
npm run build
npm run typecheck
npm test
npm run docs:check
npm pack
```

| Entry | Runtime exports and contracts |
|---|---|
| `.` | [FrameworkError](framework-error.md) |
| `./page` | [mountPage and CVC types](page.md), [createHtmlInspector](html-inspection.md) |
| `./data` | [createRows and row types](data.md) |
| `./comm` | [createCommunicator and request types](comm.md) |
| `./ui` | [19 HTML-binding and rule entries with their types](ui.md) |

Each entry has generated JavaScript and declarations. Import type names with `import type`. The archive includes `src/` with `build/` so the declaration and JavaScript source maps resolve to the TypeScript sources. The archive also includes the repository’s agent instructions, the referenced writing standard at `docs/writing-guide.md`, and the [wiki entry point](../index.md). Use the repository checkout for tests and maintenance tools.[^package][^compiler][^page][^ui]

# Verify

`npm run build` cleans the generated `build/` directory before emitting JavaScript, declarations and maps. `npm pack` runs that same build and writes the tarball. Run `npm test` after the build. Run `npm run docs:check` to check the wiki and `npm run docs:check -- --changed` when updating sources. Use `npm run docs:stamp -- <concept>` after comparing that concept with its sources. The package-delivery test checks that the archive includes the agent instructions and every wiki page. It also checks the local Markdown link targets in those documents.[^package][^clean-build][^delivery-regression]

The archived browser and installed-consumer runs belong to the [original release evidence](../governance/release-archive.md#archived-release). The retained browser specs and fixtures can be adapted when a new example server is available.

# Browser and publication scope

The original release acceptance ran Playwright Chromium, Firefox and WebKit and installed Chrome and Edge on Windows. The scope excludes actual Safari on macOS and iOS. Applications define their own HTML and CSS and must verify that composition for accessibility.[^packed-browser]

The candidate is available as a local tarball. Registry publication requires approval of the exact release artifact and action.

The exact @types/node development dependency and its type-only undici-types lock entry support strict changed-browser-spec checks before browser startup. Framework tsconfig retains types: [] so Node globals do not become framework ambient types. Use [focused and acceptance testing](../governance/testing.md) for explicit file groups, worker calibration and complete acceptance; these declarations add no runtime package dependency.[^package][^compiler]

# Pitfalls

Use the root scripts for 2.0. The archive contains the Apache-2.0 source, declarations, JavaScript, wiki, agent instructions, their writing standard, README and license. The checked-out 2.0 source has its own Apache-2.0 package. The LGPL-2.1 source, types and bundles remain in their Git archive.[^package][^license]

# Next

Start a 1.x move with [migration](migration.md) and a first screen with the [employee example](employee-example.md). The [release snapshot](../governance/release-archive.md#archived-release) identifies the verified package and archived work records.

[^package]: 2.0 package and public exports
[^compiler]: 2.0 TypeScript build settings
[^license]: Apache License 2.0 text for the new package

[^ui]: UI runtime exports
[^page]: CVC mount and HTML inspection exports
[^consumers]: Installed JavaScript and TypeScript consumer checks
[^packed-browser]: Exact-archive browser consumer checks

[^clean-build]: Cleanup is confined to the generated package build directory.
[^delivery-regression]: Repeat build and actual npm archive membership.
