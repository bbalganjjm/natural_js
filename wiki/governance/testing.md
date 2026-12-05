---
type: Playbook
title: Focused and acceptance testing
description: Choose explicit affected tests, diagnose with one worker, and retain complete same-source and same-archive acceptance.
tags: [meta, testing, performance]
status: draft
sources:
  - id: resource-shards
    resource: ni:///sha-256;JqUdc1OO6DhG84skE4-3sPzRpxtuhnLFFaVCtB-Ro2E
    archive_member: docs/implementation/evidence/m75-runtime-receipt.json
    title: Complete Chromium collection after repeated Windows import resource failures
    git_blob: cc536ffd3d6ca203f4d1bbc00a284d96c615a560
  - id: calibration
    resource: ni:///sha-256;ep1iIreAUkO7W6luDMIbOeYDuvS7CCg2-Xq6Ej68eCc
    archive_member: docs/implementation/evidence/m519-worker-calibration.json
    title: Final M5.19 same-input two and four worker observations
    git_blob: f646c13396c0a4707fc32de1fc09bd458efb2e96
  - id: scripts
    resource: ../../package.json
    title: Installed test commands and development dependencies
    git_blob: 54c784ab43f709415f4422dab0172df7c1dc7d73
  - id: browser
    resource: ../../tests/playwright.config.ts
    title: File-level browser projects and retained failure traces
    git_blob: aefa5e8957586ffe1ea052ed287d157e625e3b1e
  - id: unit
    resource: ../../vitest.config.ts
    title: Unit file discovery
    git_blob: 1e62aef2fc2a875f82a105eae8c255844a9af45c
  - id: compiler
    resource: ../../tsconfig.json
    title: Strict framework compilation without ambient Node globals
    git_blob: c4fd0bf523412e3c3d7f14bc256552120a3353ee
  - id: consumers
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tools/check-consumers.mjs
    title: Installed JavaScript and TypeScript checks
    git_blob: 8fdec6db768f8fb12635d3003aefb792f4526b44
  - id: packed
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tools/check-packed-browser.mjs
    title: Exact installed archive browser checks
    git_blob: 47ba810fad3df87a24b1cb7c7902b404d89a0503
generated: { by: codex/gpt-6, at: 2026-12-05T10:33:35Z }
---

> In the current repository, run `npm ci`, `npm run build`, `npm run typecheck`, `npm test` and `npm run docs:check`. Use `npm pack` for the local package. The browser and consumer commands below use the [archived example checkout](https://github.com/bbalganjjm/natural_js/tree/7a3be74487a53a98124739790d4d8ab395c62703) and its example server. See the [archive guide](release-archive.md) for the original evidence.

# Scope

Run commands from the repository root with the installed dependencies. Use explicit test files for development feedback. Complete milestone acceptance still requires the whole agreed suite; a focused pass establishes only that group's behavior. The stage plan and raw evidence own measured timings and the final worker choice.[^scripts][^browser]

# Rules

- Select tests by changed owner and its callers. Shared native, rule, catalog or lifetime changes also include the affected Form/Grid/List and installed consumers. Keep feature cases in separate files so Playwright can use file-level workers; cases within each file remain sequential. Do not create a duplicate test-group registry.
- Start a new failure with one worker and one case. This workspace's final M5.19 paired group selected four workers for all three engines; the commands below use that setting. Start unmeasured environments at two and compare before choosing four. Use one shard by default. Do not use `fullyParallel`, retries or skips to obtain acceptance.[^calibration]
- Run engines sequentially. Do not overlap browser suites, package checks or performance benchmarks, including another agent's processes. The existing nine binding and twenty-one viewport budgets keep two warmups and five measured runs each.
- Preserve failed attempts, exact source identities, list/run reports and traces. A later pass does not establish the cause of an earlier process, import or timeout failure. Counts come from actual collection/results, never a static proposal.
- Strictly type-check changed browser specs before browser setup. Node declarations are development-only; framework compilation retains `types: []`. Do not suppress diagnostics or invent ambient stubs.[^compiler]

# Procedures

## Develop and diagnose

```sh
npm run typecheck
npm test -- tests/rules.test.ts
npm exec -- tsc --ignoreConfig --strict --types node --noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext --lib ES2022,DOM tests/browser/coded-checkbox.spec.ts tests/browser/generated-row-controls.spec.ts tests/browser/list-render.spec.ts
npm run test:browser -- tests/browser/coded-checkbox.spec.ts tests/browser/generated-row-controls.spec.ts tests/browser/list-render.spec.ts --project=chromium --workers=4 --retries=0
npm run test:browser -- tests/browser/coded-checkbox.spec.ts --project=chromium --workers=1 --retries=0 --grep "exact case title"
```

Replace the example files and case title with the changed feature's actual files. Add connected existing control, callback, rule and reset cases when their shared owner changes. `npm test -- <file>` uses the existing Vitest include pattern; no new runner is required.[^unit]

For Firefox in this Windows workspace, the locally provisioned engine is under `node_modules/.cache/playwright-m6`; set `PLAYWRIGHT_BROWSERS_PATH` for that invocation and restore the previous environment value afterwards. Other machines use their own installed Playwright browser location. Do not copy an environment-specific cache path into package scripts.[^browser]

The source Playwright runner starts its own example server on `127.0.0.1:4173`. Stop a separate example server on that port before the run. An occupied port fails before any browser case executes, so results are tied to the checkout that launched the tests.[^browser]

## Select browser workers

On the final source map, list an explicit affected group with at least four independent files. Run that exact group at two and four workers on Chromium, then Firefox, then WebKit, serially. Compare only clean runs with identical test identities and zero skips/retries. Select four only when the measured group finishes sooner; otherwise retain two. Resource/process errors require preserving the failure and falling back to two. Run the final complete engine suite at its selected setting. This group comparison cannot establish whole-suite speed or stability.

The recorded final input has 245 entries. Its explicit five-file/91-case group completed at two/four workers in 14.756/13.717 seconds for Chromium, 37.040/35.220 for Firefox and 22.669/20.061 for WebKit. These are aggregate wall times from one serial pair per engine, with zero errors/skips/retries. They establish this group's observed result only; they do not measure full-suite speed, resource stability or token use.[^calibration]

## Complete acceptance

Run build, source types, strict example types and all unit tests, then create one actual unpublished archive. Verify installed JS/TS and all five browser paths against that exact tarball and SHA-256. Run the original thirty isolated performance budgets and complete source suites in Chromium, Firefox and WebKit with the recorded per-engine worker policy.[^consumers][^packed]

```sh
npm run test:consumers -- --tarball <actual.tgz> --sha256 <actual-sha256>
npm run test:packed-browser -- --tarball <actual.tgz> --sha256 <actual-sha256> --browser chromium
npm run test:browser -- --project=chromium --workers=4 --retries=0
npm run docs:check -- --changed
npm run docs:check
```

Repeat installed browser checks for `firefox`, `webkit`, `chrome` and `edge`, and complete source suites for Firefox/WebKit. Use the engine's recorded worker choice; the example uses this workspace's selected four. Use the existing stage driver when immutable source maps, commands, archive identity and acceptance receipts are required; keep transient evidence tooling out of the public package and permanent npm scripts.

# Checks

- Focused success is reported with exact files/cases, engine and workers, separately from final acceptance.
- Final source and archive hashes match every accepted command. Original case identities and performance budgets remain covered.
- Keyboard, focus, labels/ARIA, unique IDs, repeated controls, two CVC layouts and cleanup are checked. WebKit is mandatory; actual macOS/iOS Safari is the agreed hardware exclusion.
- Report measured durations rather than estimated speedups. Actual token counts, manual assistive technology, OS IME/clipboard and personal feature validation remain separate from automated passes.
- Update implemented contracts, index/log and source fingerprints in the same change. See [Repository workflow](repository-workflow.md) for independent verification and document checks.

# Exceptions

Documentation-only edits require semantic/link and document checks, not a new runtime acceptance claim. A single-case regression need not rerun the whole suite during every edit; final runtime milestone acceptance still requires its complete agreed gates.

If a complete browser run repeatedly fails with a recorded resource error, preserve those attempts and run smaller shards sequentially on the same source. Compare the union of passed test identities with the unsharded collection, with no duplicates, skips or retries. Record the workers, shard count and reason. On this Windows workspace, the M7.5 receipt records two Chromium import resource failures and a clean complete run with one worker and twelve serial shards.[^resource-shards]

[^scripts]: Installed test commands and development dependencies
[^browser]: File-level browser projects and retained failure traces
[^unit]: Unit file discovery
[^compiler]: Strict framework compilation without ambient Node globals
[^consumers]: Installed JavaScript and TypeScript checks
[^packed]: Exact installed archive browser checks
[^calibration]: Final M5.19 same-input two and four worker observations
[^resource-shards]: Exact Chromium collection and serial shard union on the same M7.5 source
