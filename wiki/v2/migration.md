---
type: Guide
title: Migrating a 1.x screen to Natural-JS 2.0
description: Move a 1.x search/list/detail screen, changed-row save, and Popup or Tab page to scoped ESM APIs.
tags: [project, migration, cvc, form]
status: draft
sources:
  - id: reconciliation
    resource: ni:///sha-256;6Ou3SCI-r6dTZDG2zgnHxMpbnXjIu6-7MyyguDQQ328
    archive_member: docs/implementation/evidence/m83-final-reconciliation-v2.json
    title: Accepted legacy workflow dispositions and executable witnesses
    git_blob: f26df99a4599d376aa99a98b595cc634ebb8042e
  - id: control-recipes
    resource: ../../tests/browser/legacy-control-workflows.spec.ts
    title: Server page ranges, Select occurrence identity and List save recipes
    git_blob: d6bb6898f7646dc1779e7147898b996ed76222b2
  - id: shell-recipes
    resource: ../../tests/browser/legacy-shell-workflows.spec.ts
    title: Document load ownership and authored close notifications
    git_blob: d1fe330e6e4f13afc5e5f3ef4c05331a396576db
  - id: period-recipes
    resource: ../../tests/browser/date-period.spec.ts
    title: Authored year and month controls, bounds and restoration
    git_blob: b8e0fa5a96192f91ce0104bb736cdd6c9b43c6e0
  - id: grid-reconciliation
    resource: ni:///sha-256;iX30vm8O4LIGJnSxUfzHS0plG2xx8Q10c4eeM0ulI24
    archive_member: docs/implementation/evidence/m1099-grid-reconciliation.json
    title: Exact Grid surface, dynamic, contract and original acceptance evidence
    git_blob: 34021f10aa7d0ddd951bad6b516a00139493baf2
  - id: joined-grid
    resource: ../../tests/browser/grid-joins.spec.ts
    title: Connected Grid declarations, retained details and page-owned handles
    git_blob: c03b9e541e741dcd32fb4c3e9812f8fe8ff4f5e4
  - id: grid-recipes
    resource: ../../tests/browser/grid-recipes.spec.ts
    title: Authored Grid search reset, column positions and late field recipes
    git_blob: 8173bff465baed86042b7c24fdaad664e413d8d6
  - id: document-retention
    resource: ../../tests/browser/document-retention.spec.ts
    title: Document capacity, retained-state eviction and authored overflow
    git_blob: 9086349f24a78f48b6be349d8ed8fd7ed7a113c3
  - id: document-bulk-menu
    resource: ../../tests/browser/document-bulk-menu.spec.ts
    title: Authored document menu, bulk-close refusal and confirmed navigation
    git_blob: 2a4bd75e0c76f06ebcb063a750966faae32c3f8b
  - id: document-requests
    resource: ../../tests/browser/document-requests.spec.ts
    title: Scoped Documents request progress, cancellation and authored busy controls
    git_blob: 80da5b8fdd4ad4af980b6c1161e13d2ce074e22f
  - id: legacy-document-requests
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/v1/docs/ui-shell/documents.md
    title: Preserved Documents request filters, indicator, exclusions and callbacks
    git_blob: e8eda96aaca636de7ba3e4ca88209d0219a21820
  - id: documents-sdi
    resource: ../../tests/browser/documents-sdi.spec.ts
    title: Authored SDI, typed metadata and native History restoration
    git_blob: 2e2e1f9644c8c56305586a8f033deebaffb90601
  - id: source-app-browser
    resource: ../../tests/browser/m517-app.spec.ts
    title: Application attempted writes, composition and current-selection recipes
    git_blob: 714629ae50914506169a249a91cc4f291151cb98
  - id: source-hooks-browser
    resource: ../../tests/browser/source-bindings.spec.ts
    title: Per-own-key observation, field assignment and retry regressions
    git_blob: 08d29b89f929fdc8a0d82e29b787f33cb6764b8c
  - id: data-projections
    resource: ../../tests/browser/data-projections.spec.ts
    title: Executed source sharing, normalization and configured wire projection
    git_blob: 40c77d54ede4430e8b8f9a460a34758cc8ca1ba8
  - id: omissions
    resource: https://github.com/bbalganjjm/natural_js/blob/d57925ae61eee0b3cc0b3968e89607ec8307cd8b/docs/implementation/evidence/m32-approved-omissions.json
    title: Explicit approval of exactly five workflow omissions
    git_blob: bd15aa6337a470741434ce52358e611bd40704bd
  - id: html-inspection
    resource: ../../src/page/html-inspection.ts
    symbol: createHtmlInspector
    title: Scoped runtime HTML rule and finding policy
    git_blob: 1800c7e9e5bc4c1e8504af5a439d2089350de55a
    symbol_sha1: 1d87e1e191f3
  - id: xhr
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/employee-xhr.ts
    title: Application-only native employee sender
    git_blob: 865d8a4f5f95e0e211a9dd2e33fe90d3569b4662
  - id: scroll-example
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m10/scroll-boundary.ts
    title: Page-owned native wheel boundary composition
    git_blob: 867a1415807c1911c9647135457b264fc69c8d8e
  - id: legacy-screen
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/v1/docs/examples/template/search-grid-detail-horizontal.md
    title: Preserved 1.x search, grid, detail, and save example
    git_blob: add6d13e3001ac86ea246e330a0287a3fc057d1f
  - id: legacy-comm
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/v1/src/natural.architecture.js
    title: Preserved 1.x page loading and request serialization
    git_blob: 6a2a3ec3eacc37ed37e23e2cf51491fffc1565b2
  - id: legacy-ui
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/v1/src/natural.ui.js
    title: Preserved 1.x Form, Grid, Popup, and Tab behavior
    git_blob: 50229404558dabe92cdea2d02cd1c45a2481cf49
  - id: legacy-pagination
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/v1/docs/ui/pagination.md
    title: Preserved 1.x page sets, navigation info and bind callbacks
    git_blob: f7e7eb9081bac1eac94ae90a78958d71de6041a2
  - id: legacy-button
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/v1/docs/ui/button.md
    title: Preserved 1.x Button state, setup and visual options
    git_blob: f04d663c2b8f1d82d592dac83cb4810b9d664c00
  - id: legacy-alert
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/v1/docs/ui/alert.md
    title: Preserved 1.x modal messages and confirmation callbacks
    git_blob: 8bd5a5bfa861c28584b80058762d4c46b692acec
  - id: legacy-data
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/v1/src/natural.data.js
    title: Preserved 1.x data sync and rule dispatch
    git_blob: fe1db485648b4837702cf1c321934b6a78c1344b
  - id: package
    resource: ../../package.json
    title: Implemented 2.0 ESM package entries
    git_blob: 54c784ab43f709415f4422dab0172df7c1dc7d73
  - id: page
    resource: ../../src/page/index.ts
    title: Page definition, scoped root, output, and lifecycle
    git_blob: efa4076418c64621206648888d3d214d186caec7
  - id: popup-lifetime
    resource: ../../src/ui/popup-lifetime.ts
    title: Reusable Popup opening and instance lifetimes
    git_blob: b810c492e6dcb1c6627bd99932c3f56ba99be837
  - id: tabs-policies
    resource: ../../src/ui/tabs.ts
    title: Prepared Tab policies and activation callbacks
    git_blob: 3602409f2d60d5f1c34e535b27a50223b8608106
  - id: tree-selection
    resource: ../../src/ui/tree.ts
    title: Typed Tree identity and authored selection
    git_blob: b6ff754288a3106bb159fd80708d10fced99748e
  - id: rows
    resource: ../../src/data/index.ts
    title: RowId, changes, and immutable row values
    git_blob: 8d7cc62921aa8d312595035aa37ba9555a437f30
  - id: comm
    resource: ../../src/comm/index.ts
    title: Explicit request payload, decoder, and cancellation
    git_blob: 9fa5534fcaa71e390603e0523e3a415bd564d98c
  - id: ui
    resource: ../../src/ui/index.ts
    title: Public UI bindings and rule types
    git_blob: 9b5ac17dce9f917d3e161e47c4e9c81760292635
  - id: pagination
    resource: ../../src/ui/pagination.ts
    title: Controlled page requests, fixed sets and quiet updates
    git_blob: 2e630b02b0838894f64e0d08d81c2b97c0cc4e7a
  - id: button
    resource: ../../src/ui/button.ts
    title: Bound action availability and owned setup
    git_blob: 171e45f5b2828320e854b96fee0318731c15bce8
  - id: alert
    resource: ../../src/ui/alert.ts
    title: Authored modal confirmation, dismissal and cleanup
    git_blob: f3b80c84d1b51990fad90094234846e24d53f72d
  - id: message
    resource: ../../src/ui/message.ts
    title: Authored contextual content, expiry and block ownership
    git_blob: e13f689c35c75f42ae3930e78e9f03e80ce0c7e8
  - id: dialog
    resource: ../../src/ui/dialog.ts
    title: Authored retained Dialog and movement controls
    git_blob: 079098bded036f8a11ee5087a90247fc0535a1bf
  - id: choice-mutations
    resource: ../../tests/browser/choice-mutation.spec.ts
    title: Native and generated choice mutation and reset witnesses
    git_blob: b58fb0a549ad9728e557bc973fba62f8d1208c78
  - id: choice-owners
    resource: ../../tests/browser/choice-mutation-owners.spec.ts
    title: Form and repeated choice mutation ownership witnesses
    git_blob: 0cbb1d188a4b96b242ed62ca349d5d66fdc53953
  - id: date-editor
    resource: ../../src/ui/date-editor.ts
    title: Shared dialog attachment and scoped date-field lifecycle
    git_blob: d52ca643adf72878c7573b8d04a061ce683454be
  - id: form
    resource: ../../src/ui/form.ts
    title: Form fields, drafts, and validation
    git_blob: 455b508e4c7fbd16a9f4a54806c07593566d69ba
  - id: grid
    resource: ../../src/ui/grid.ts
    title: Grid row field dispatch and validation
    git_blob: 7695c48de32234f8975d902dfd214adf20ca5801
  - id: viewport
    resource: ../../src/ui/grid-viewport.ts
    title: Measured Grid viewport, anchoring and cleanup
    git_blob: 272224f6d0d3f3dd9da1185136125f3aac289fa2
  - id: viewport-browser
    resource: ../../tests/browser/grid-viewport.spec.ts
    title: Viewport logical scopes, typed paste and lifecycle regressions
    git_blob: 7f9fa2682892fd17da27935d13d355dc86f4d741
  - id: blocks
    resource: ../../src/ui/grid-row-blocks.ts
    title: Authored logical row blocks and native adjacent merging
    git_blob: 71d2218d3cf773d875bb423f8a324d5db70077ab
  - id: blocks-browser
    resource: ../../tests/browser/grid-row-blocks.spec.ts
    title: Multi-row identity, logical paste, merging and native geometry regressions
    git_blob: 29925f3b06132277a2628b258db900ed6669bc98
  - id: native
    resource: ../../src/ui/native-control.ts
    title: Shared native value, display and constraint contracts
    git_blob: 8b6916d7fc47da38e4c2520164766036bf9931aa
  - id: render
    resource: ../../src/ui/field-render.ts
    title: Explicit field rendering without HTML string evaluation
    git_blob: 676d0e69a7cfc6eafab93b3abf5cd32c1a5a4a6c
  - id: controls-browser
    resource: ../../tests/browser/grid-controls.spec.ts
    title: Native groups, validation timing, display and isolation regressions
    git_blob: 6df9b6e36371f8547a3366ea60e1afc9f70e5d56
  - id: list
    resource: ../../src/ui/list.ts
    title: List row field dispatch and validation
    git_blob: e4f70c1617e61d86e0064bdd25a244e35d5933d8
  - id: rules
    resource: ../../src/ui/rules.ts
    title: Private declarative rule dispatch
    git_blob: e628ab746b5fc09d31b653551c13d207ed3ec58b
  - id: input-mask
    resource: ../../src/ui/input-mask.ts
    title: Stateful manual generic and numeric masks
    symbol: createInputMask
    git_blob: 4137932e53cfa89816258652d2f7a5d82f1d73d9
    symbol_sha1: 3b3d788a808a
  - id: core-workflows
    resource: ../../tests/browser/core-legacy-outcomes.spec.ts
    title: Scoped application selection, raw dataset rules and native lifecycle recipes
    git_blob: 90ebaa09b581e161efbaa78194d0efb76609aacf
  - id: scoped-lookup
    resource: ../../tests/browser/core-scoped-lookup.spec.ts
    title: Independent page-owned Form and Message lookups and native callback receivers
    git_blob: 12a483d2ae2ef00d2254ffcfe248f6151065c3c5
  - id: formats
    resource: ../../src/ui/format-rules.ts
    title: Retained formatter and internal mask/date operations
    git_blob: 0c2255f127a472d82a22772d6f25b3809330c008
  - id: validators
    resource: ../../src/ui/validate-rules.ts
    title: Retained validators, equalTo, and byte rules
    git_blob: 0d445885653b6a21252c01dad27baad3223a4ead
  - id: employee
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/employees.ts
    title: Runnable search/list/detail controller and save flow
    git_blob: 7bcaab8a919524e3c7d1d11144c7fe69e7df8ddc
  - id: employee-runner
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/main.ts
    title: Runnable employee page mounting
    git_blob: 91fa62094e7a1906587e5a2e9f7eff34c681b8f2
  - id: employee-view
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/side.html
    title: Authored employee screen markers
    git_blob: d7f443973ed642ddc01b31e3aa67e24847440048
  - id: containers
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m7/main.ts
    title: Runnable main, Popup, and keyed Tab page flow
    git_blob: 96e37e19f8596b57caffe0845a121b2c626db875
  - id: containers-view
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m7/side.html
    title: Authored dialog and Tab markup
    git_blob: 0ea08c34a50524406eaffde2a550f4fc39be5de3
  - id: employee-test
    resource: ../../tests/browser/m4-screen.spec.ts
    title: Search, validation, payload, and cancellation browser checks
    git_blob: d0e02c5f17b1d9bb17b9e5c9819f676c9a97788a
  - id: containers-test
    resource: ../../tests/browser/m7-screen.spec.ts
    title: Popup and Tab browser checks
    git_blob: 2904228d8f2af00941b5a9bffa4d76f8ecf5a00f
  - id: format-test
    resource: ../../tests/format-rules.test.ts
    title: Retained formatter catalog and mask/date checks
    git_blob: 5a9a95ad044f295e76bcc683f6b470cf63eb2824
  - id: validator-test
    resource: ../../tests/validate-rules.test.ts
    title: Retained validator catalog, byte, and equalTo checks
    git_blob: 95036684db9e663af1b723bd85e48fb89efc9278
  - id: rules-test
    resource: ../../tests/rules.test.ts
    title: Declarative dispatch and combined-name checks
    git_blob: 4786e6c24182b9d7e6468b6315c05d73c8e4047f
generated: { by: codex/gpt-6, at: 2026-12-05T10:33:35Z }

---

Migrate one screen at a time. Keep its authored HTML and CVC roles, then use scoped page handles, stable row identities and explicit request bodies. Run the corresponding 2.0 example before transferring the application-specific rules and endpoint policy.[^legacy-screen][^employee][^containers]

# Goal

| 1.x screen mechanism | 2.0 owner |
|---|---|
| `N(view).cont(...)` and `N(container).comm(pageUrl).submit()` | `mountPage(host, { view, controller }, input)` |
| `N(selector, view)` and jQuery event methods | `context.root.querySelector(...)` and `addEventListener(..., { signal: context.signal })` |
| Element `id` as a data key; selected grid index | `data-field="path"` and store-local `RowId` |
| `N.ds`, `grid.data("modified")`, row `rowStatus` | Caller-owned `Rows`, `rows.changes()`, and an explicit server payload |
| `grid.bind(batch, "append")` | `rows.append(batch)` loads clean rows without discarding existing identities/edits |
| `grid.add()` using native template values | `grid.defaults()`, an application-owned typed factory, then `rows.add(value)` |
| `N.comm(...).submit(callback)` | `await createCommunicator(...).request({ url, method, json, signal, decode })` |
| `N.popup.open(data)` and `cont.caller.close(result)` | `openPopup(dialog, definition, input)` and page `output(result)` |
| `tab.open(index, data)` and `N.docs` page lookup | Keyed `bindTabs` entries and scoped `bindDocuments` handles |

Import `FrameworkError` from the root ESM entry and features from `./page`, `./data`, `./ui` or `./comm`. The 2.0 package uses Apache-2.0. The archived 1.x package and guides retain their LGPL-2.1 license.[^package][^ui] See [package and licensing](package.md) and the [preserved 1.x bundle](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/v1/docs/index.md).

The [final feature reconciliation](../governance/release-archive.md#m83-final-reconciliation-v2) records the 1.x workflow dispositions, verified 2.0 equivalents and known limits. The [consolidated decision](../governance/release-archive.md#omission-decision) authorizes only O01–O05.[^reconciliation][^omissions]

# Prerequisites

Read the [1.x search/Grid/detail example](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/v1/docs/examples/template/search-grid-detail-horizontal.md) for the archived controller and payload. From the [archived example checkout](https://github.com/bbalganjjm/natural_js/tree/7a3be74487a53a98124739790d4d8ab395c62703), build and serve the TypeScript examples.[^legacy-screen][^employee][^containers]

```sh
npm ci
npm run build
npm run example
```

Open the route on `http://127.0.0.1:4173`. Each controller shows how its screen's authored markup, options and cleanup fit together.[^employee][^containers][^package]

| Workflow | Demo routes and controller | Focused check |
|---|---|---|
| Search, detail, hidden drafts and save | `/m4/side.html`, `/m4/stack.html` · [employees.ts](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/employees.ts) | [m4-screen.spec.ts](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/browser/m4-screen.spec.ts) checks invalid and failed saves, cancellation and raw payloads. |
| Native choices, rules and shared Rows | `/m5/choices.html` · [choices.ts](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m5/choices.ts) | [m519-shared-controls-demo.spec.ts](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/browser/m519-shared-controls-demo.spec.ts) checks generated catalogs and Form/Grid/List synchronization. |
| Advanced Grid and repeatable failure cases | `/m10/demo.html` · [demo.ts](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m10/demo.ts) | [m10-demo.spec.ts](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/browser/m10-demo.spec.ts) checks protected or invalid paste, authored details and bounded rendering. |
| Main page, Popup and keyed Tabs | `/m7/side.html`, `/m7/stack.html` · [main.ts](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m7/main.ts) | [m7-screen.spec.ts](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/browser/m7-screen.spec.ts) checks reused definitions and separate simultaneous workspaces. |
| Tree, DatePicker and dependent Form | `/m11/side.html`, `/m11/stack.html` · [main.ts](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m11/main.ts) | [tree-date-screen.spec.ts](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/browser/tree-date-screen.spec.ts) checks per-page values and cleanup. |
| Documents and Notify | `/m12/side.html`, `/m12/stack.html` · [main.ts](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m12/main.ts) | [m12-shell.spec.ts](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/browser/m12-shell.spec.ts) checks retained pages, guarded close, and retry and cleanup after a failed or canceled load. |

# Steps

## 1. Create a page and scope its work

The 1.x example registers an inline `N(...).cont({...})` controller. Its view is inserted by `N.comm`, which runs the inline script and starts `init`. In 2.0, `mountPage` receives an explicit view and controller; a URL view is fetched as HTML without executing embedded scripts. Use a fresh-root factory or URL for simultaneous pages. Query only within `root`, register listeners with `signal`, and register component and subscription cleanup with `own`.[^legacy-screen][^legacy-comm][^page]

```ts
// The executable version is examples/vite/m4/main.ts plus employees.ts.
import { mountPage } from "@bbalganjjm/natural_js/page";
import { createEmployees } from "./employees.js";

const page = mountPage(host, {
  view: () => template.content.firstElementChild!.cloneNode(true) as HTMLElement,
  controller: context => createEmployees(context, async () => ({
    pageSizes: [{ label: "2", value: 2 }, { label: "5", value: 5 }], pageSize: 5
  }))
}, { close() { void page.dispose(); } });
await page.ready;
```

This compact extract supplies literal sample setup and assumes an HTMLElement host and an HTMLTemplateElement template. The complete [m4/main.ts](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/main.ts) instead requests and validates the setup asset before component construction. The controller receives `root`, `input`, `signal`, and `own` per page instance. Dispose the page before removing its host so an aborted request cannot write into a closed view. After an explicit close, return focus to a connected external control; the M4 caller uses its Open button.[^page][^employee-runner][^employee-test]

For remote CVC views, supply optional PageDefinition.loadHtml(url, signal) when HTML must share application communication policy. Close over createCommunicator and request text with decode: response => response.text(); keep the explicit controller module and pass the complete definition to each container. Native and custom loading share root/template/ID validation, cancellation and cleanup, including rejection of nested executable templates. Use owned child hosts for add/retain-old replacement and keep its activation/retirement policy distinct from in-place reload. See [the page contract](page.md) and [container recipes](page-containers-example.md).[^page][^comm]

Replace cont.caller, opener/request/context lookups with a concrete typed input object or closure; pass only the capabilities and metadata that page uses. Register child disposal/output unsubscription before awaiting readiness, and guard direct parent capabilities with the parent signal. Controller factories are captured/plain per mount while their returned lifecycle methods retain the controller receiver. View is read once per admitted generation and may change between reloads. Repeated disposal observes one cached result; preserve the difference between canceled ready and a failing initiating cleanup. See [the page lifetime contract](page.md).[^page]

For a former `instance(name)` query, keep the concrete handles by element in the page that binds them. Enumerate within `context.root` in DOM order, then apply the name and arity each caller expects. A single element can own separate Form and Message handles. Release the captured entries when the owner retires and pass an explicit receiver when a migrated callback uses `this`.[^page][^scoped-lookup]

Move configured controller advice to PageDefinition.advice: match selects native method paths/view/custom predicates, and wrap returns an ordinary sync or async wrapper around lexical proceed. Discovery runs automatically before init through own methods and nested plain objects, with root class lifecycle support; no per-method assignment or string advice-type engine is needed. Preserve synchronous results by choosing a synchronous wrapper, and await async after/recovery explicitly. Public actions must exist before init even when their private bindings await setup. Root init/activate proceeds stop after abort; arbitrary actions check their own page signal and cleanup remains callable. See [automatic advice](page.md#automatic-controller-advice) and the executed employee policy.[^page][^employee]


Use ordinary typed request/component/event/action objects for former Natural-TEMPLATE declarations, with returned handles stored separately. Await dependent code/data requests, construct components, bind source, connect owned native/custom events and await explicit actions before init completes. The [employee declaration mode](employee-example.md#asynchronous-typed-declarations) demonstrates requested-group batching/filtering, current-payload requests, empty-query/null-selection defaults and ordered business-ID selection through the common Page lifetime. The [installed browser recipe](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/consumers/browser/main.js) separately executes reusable Select declarations with raw 0/false/empty/null; the [installed TypeScript witness](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/consumers/ts/check.ts) checks their types. Framework-specific editing/generated-control outcomes retain their separate owners.[^employee][^page]

List's `beforeRowBind` and `onRowBind` supply the same `{ row, elements, own }` context as Grid, with one LI. Use the former for work on the attached clone before projection and the latter for work after values and placement. Register custom resources with `own` for cleanup. Pure sorting retains unchanged resources. View exit and re-entry release and reacquire them. The [List contract](list.md#row-binding-and-owned-resources) defines synchronous errors and cleanup.[^list]

## 2. Bind fields and select a row by identity

Replace repeated `id="name"` and index-based `form.bind(index, data)` with authored field paths and one shared `Rows` store. In M4, the search Form is local, while Grid, List, and detail Form receive the same `rows`. A Grid selection passes `{ id, row }`; the controller forwards that `id` to List and detail Form. A sort, filter, or page change cannot move the edit to another row because selection and drafts follow `RowId`, not display position.[^legacy-ui][^rows][^employee]

```html
<tr data-row-template>
  <th scope="row"><button type="button" data-select-row><span data-field="name"></span></button></th>
  <td data-field="profile.team"></td>
</tr>
<form data-role="detail">
  <label>Email <input type="email" data-field="email" data-validate='[["email"],["companyEmail"]]'></label>
  <small data-error-for="email"></small>
</form>
```

These are shortened M4 markup extracts. Copy the complete [side](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/side.html) or [stack](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/stack.html) screen to retain the required table, list, form, labels, and actions. `data-role` and `data-action` are application selectors; `data-field`, `data-row-template`, `data-validate`, and `data-error-for` are binding markers. Repeated templates must not contain fixed DOM IDs. `RowId` is local to one store and is not a business key to send to the server.[^employee-view][^page][^rows]

## Edit rows in an authored List

Enable `bindList(root, { rows, editable: true })` for a List that previously exposed a Form for each item. Keep authored labels and field paths and pass the store's `RowId` to the List. `list.rowForm(id)` returns `null` outside the mounted view. Use its `read()` for committed marked fields, `prepare()` for a checked native snapshot, and `validate()` to check and present that row's drafts without writing them to Rows.[^legacy-ui][^list][^form]

Replace a legacy `list.val(row, key)` read with `list.value(id)[key]`. `list.value(id)` gives the whole committed row, including rows outside the current view. Replace `list.val(row, key, value)` writes with `rows.set(id, key, value)` or `rows.setMany([{ id, values: patch }])` using the affected top-level data keys. The List reacts to the Rows update. `list.update()` repaints the List and `list.update(id, fields?)` repaints one mounted editor. Both keep `onBind` quiet. `list.reveal(id)` pages only to rows admitted by the current filter. With `revealInvalid: true`, List validation attempts to reveal and focus the first reachable issue while still reporting filtered issues. See [editable List](list.md#editable-rows).[^legacy-ui][^list][^rows]

## Select and check authored List rows

Use an authored `button[type=button][data-select-row]` for keyboard and pointer selection. When a legacy `select` or `multiselect` option also made the row surface clickable, enable `selectOnRowClick`. Map `multiselect` to `multiple` and single-mode `unselect` to `toggleSelection`. Pass `hover: true` and update application CSS to target `[data-list-hover] > li:hover`. Use `[data-row-active]`, `[data-row-selected]` and `[data-row-checked]` to style each projected state.[^legacy-ui][^list]

Use `list.select(id)` and `list.selected()` to coordinate a detail view. Replace a legacy multiple `select(row, isAppend)` with `list.setSelected(ids)`. To append, combine existing `list.selectedIds()` with the new RowIds in a `Set` before passing the complete array. Use `beforeSelect` for active vetoes, `beforeSelectionChange` for membership vetoes, and `onSelect` or `onSelectionChange` for committed changes. If a legacy `onSelect` handler used rejected attempts, move that work into the before hook that returns `false`. Convert any remaining positional inputs through the intended `list.rowIds(scope)` before writing state.[^legacy-ui][^list][^rows]

Replace `checkAllTarget` or `checkSingleTarget` with `input[type=checkbox][data-check-row]` and use `checkMode: "single"` for exclusive checks. Replace the legacy `checkAll` selector with an authored checkbox bearing an explicit `data-check-all` scope and pass it via `checkAllControls`. Replace `check(row, isAppend)` with `setChecked` and `check()` with `checkedIds()`. In multiple check mode, combine existing and new check IDs before `setChecked` to append. The checkbox controls have their own state and can be used in a read-only or editable List.[^legacy-ui][^list]

Replace multiple-selection `data("selected")` with `list.selectedIds().map(id => list.value(id))` and `data("checked")` with `list.checkedIds().map(id => list.value(id))`. For a single-selection read, use `list.selected()` and call `value(id)` when it returns an ID. Membership reads preserve source order and can include off-page rows. For a current-page result in display order, filter `list.rowIds("visible")` through the membership before reading values. Use an application map for field projection.[^legacy-ui][^list][^rows]

## Create and manipulate List rows

Replace legacy template-default insertion with an application factory that reads `list.defaults()` and supplies a complete business row to `list.add(value, before?)`. Convert an old insertion index through the intended `rowIds` scope before passing the anchor. Pass `null` for the tail. An omitted anchor follows `addTop`. Set `addSelect: true` to request selection after insertion, including an eligible row outside the visible page. An application that needs to display the new row can explicitly call `list.reveal(id)`. Copy, reorder, remove and revert through `rows.copy`, `rows.move`, `rows.remove` and `rows.revert` with RowIds.[^legacy-ui][^list][^rows]

Use `rows.append(values)` for legacy `bind(batch, "append")` and `rows.replace(values)` for a full replacement. Use the List's `onBind` for the completed current page after initial binding, replacement, nonempty append, explicit view changes and `refresh()`. Keep `update()` for repainting without the completion callback. The result includes the loaded, filtered and visible counts. Use a Rows subscription for counters that also need ordinary data edits.[^legacy-ui][^list][^rows]

Use an authored `button[type=button][data-row-action]` with `onRowAction` for a repeatable action such as Copy or Remove. The handler receives the live RowId, its current snapshot and the native event. Keep resource hooks for setup and cleanup of a particular LI. Keep `onSelect` for active selection changes. See [List actions and ownership](list.md#row-actions).[^legacy-ui][^list]

For a changed-row List save, collect changed live RowIds and any live IDs with pending drafts. Validate each of those IDs, including filtered or off-page drafts, before serialization. Use `list.validate()` when the command is meant to check every live row. The [List save regression](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/browser/legacy-control-workflows.spec.ts) exercises both policies, including a hidden invalid draft that blocks the request.[^list][^control-recipes]

## Data values and configured projections

Normalize rich source values explicitly before Rows: read required inherited/hidden business properties, convert dates/numeric domains deliberately and replace cyclic references with business keys. The store copies own enumerable object keys and indexed arrays into detached frozen values; nullable and omitted properties remain distinct from invalid stored undefined. Array metadata is not copied, while object symbol keys reject the supplied value. [Rows source values](data.md#source-values-and-application-conversion) defines the exact boundary.[^rows][^data-projections]

Replace mapFromKeys with request-local application projection over requested plus configured extra keys. Keep literal-key access separate from safe data-field paths. Explicitly copy a fixed policy or read a live policy at payload time, retaining 0/false/empty/null/nested/business metadata. Resolve active/batch/check/view/change membership by existing IDs and choose hidden-row inclusion deliberately. Reserve a distinct wire operation key when business status/rowStatus exists; use original delete payload or last display only as the server contract requires. The [executed projection fixture](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/browser/data-projections.spec.ts) and installed consumers demonstrate actual Request JSON and same-store versus separate-store ownership.[^rows][^data-projections]

Share the same `Rows` instance across Form, Grid and List. Creating another store from equal data creates independent identity and subscriptions. Use `Form.read()` for committed marked fields, `Form.prepare()` for checked native input, and `rows.get(id)?.value` for the complete committed business record. Keep the application factory and selection checkpoint in the controller.[^rows][^form][^data-projections]

## Entered creation and complete checkpoints

Replace entered-value creation with form.prepare(), inspect its returned validation result, and pass successful native values to an application factory that returns a complete row before rows.add. Keep form.defaults() for captured creation, form.read() for committed marked data and form.validate() for validating/reconciling existing-row drafts. Preparation supplies no schema, implicit business defaults or record insertion. It neither publishes issues nor changes the old row.[^form][^rows][^employee]

For selection-time restoration, retain the live RowSnapshot.value and call rows.restore(id, checkpoint). This replaces complete content, including removal of later optional keys, while preserving framework identity/order and the received original. Explicitly release/rebind the Form when the command should discard its UI draft. Revert remains received-checkpoint restoration. A loaded deletion may stay visible as a disabled Form preview; a received deletion remains authoritative and a physically removed insert cannot be resurrected. The [employee example](employee-example.md) keeps all three workflows separate without another store or generic factory.[^form][^rows][^employee]

## 3. Validate before sending changed rows

The 1.x template reads `grid.data("modified")`; changed row objects contain `rowStatus`, and `dataIsArray: true` is needed to send the entire array. The M4 screen instead validates the current and hidden drafts, reads `rows.changes()`, and sends only changes. It validates every nondeleted changed row by ID, so an off-page invalid row sends zero save requests. `rows.changes()` includes internal IDs for UI checks; the controller deliberately omits them from JSON.[^legacy-screen][^legacy-comm][^employee][^employee-test]

```ts
async function saveChanges(): Promise<void> {
  const detailResult = detail.validate();
  if (!detailResult.valid) return reportIssue(detailResult.issues[0]);
  const gridResult = grid.validate();
  if (!gridResult.valid) return reportIssue(gridResult.issues[0]);

  for (const change of rows.changes()) {
    if (change.status === "delete") continue;
    const fieldResult = detail.validate(change.id);
    if (!fieldResult.valid) return reportIssue(fieldResult.issues[0]);
    const rowResult = grid.validate(change.id);
    if (!rowResult.valid) return reportIssue(rowResult.issues[0]);
  }

  const changes = rows.changes();
  if (!changes.length) return;
  await comm.request<void>({
    url: "employees/save", method: "POST",
    json: changes.map(({ status, value }) => ({ status, value })),
    signal, decode: () => undefined
  });
}
```

The extract runs inside the employee controller. Read the final change set after validation, which can commit an accepted draft. The [complete controller](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/employees.ts) handles pending search, save locks, errors, refresh and cleanup. Use the page signal for request cancellation, `POST` and `json` for these endpoints, and `decode: () => undefined` for their empty 204 save response.[^employee][^comm][^form][^grid]

```json
[{ "status": "update", "value": { "id": "E-101", "email": "ada@example.com" } }]
```

The JSON above shows the 2.0 envelope shape, not the full M4 fixture. Adapt an existing server that expects a 1.x row with embedded `rowStatus`; current createCommunicator does not automatically convert legacy payloads. `RowId` stays out of the body, while a business `value.id` remains available. Form formatting changes display text only, so the payload contains raw typed values. The exact M4 body is [expected-save.json](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/expected-save.json).[^rows][^employee][^comm]

For incoming legacy rows, separate framework metadata explicitly. The application below accepts absent rowStatus as clean and rejects other noncanonical flags. The data core never interprets a business rowStatus property.[^rows][^comm]

```ts
import type { RowState } from "@bbalganjjm/natural_js/data";

function receive(input: { employeeNo: string; name: string; rowStatus?: unknown }[]): RowState<{ employeeNo: string; name: string }>[] {
  return input.map(({ employeeNo, name, rowStatus }) => {
    const status = rowStatus === undefined ? "clean" : rowStatus;
    if (status !== "clean" && status !== "insert" && status !== "update" && status !== "delete") {
      throw new Error("Unsupported employee rowStatus");
    }
    return { value: { employeeNo, name }, status };
  });
}
rows.replaceState(receive(response)); // appendState for an additional received page.
```

State loaders preserve the received value AND status as the revert checkpoint. Reverting a received update/insert/deletion retains that status; no earlier server value is invented. Ordinary add/copy inserts still disappear on revert. For full-store first-position insertion/movement, use entries({ includeDeleted: true })[0]?.id so a leading deletion remains an ordering anchor.[^rows]

Choose the server's payload with plain objects. A legacy server that expects current deleted values can use the explicit branch below; modern received-original deletion uses change.value for every status. Project business keys, never spread RowSnapshot or send its internal id. A business employeeNo is independent of RowId.[^rows][^comm]

```ts
const payload = rows.changes().map(change => {
  const value = change.status === "delete" ? rows.get(change.id)!.value : change.value;
  return { employeeNo: value.employeeNo, name: value.name, rowStatus: change.status };
});
await communicator.request({ url: "employees", method: "POST", json: payload, signal });
// A scalar endpoint instead receives json: payload[0], after checking its count.
const query = new URLSearchParams({ q: JSON.stringify(payload) });
await communicator.request({ url: "employees?" + query, method: "GET", signal,
  decode: response => response.text() });
```

M3.2 adds optional captured send(request): Promise<Response> to the existing communicator. Keep Fetch by default; use the [employee XHR sender](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/employee-xhr.ts) for finite-body native progress and browser-managed authentication, preserving prepared bytes, cancellation and application-owned native response metadata. Its documented subset rejects unsupported Fetch policies; it is outside the package and adds no utility library.[^comm][^xhr]

| Approved 1.x exclusion | Migration action |
|---|---|
| O01 synchronous blocking requests | Await asynchronous requests and keep pending state, timeout and cancellation in the page. |
| O02 JSONP | Use ordinary JSON HTTP with CORS or an application backend for JSONP-only endpoints. |
| O03 automatic response-script execution and controller discovery | Load authored HTML and register its controller as a separate ESM module. Pass the explicit definition to each CVC container. |
| O04 JavaScript string-filter compilation | Turn allowed application criteria into typed Grid or List predicates. |
| O05 inspection or reprioritization of another library's jQuery handlers | Retain the listeners the application owns and express their action order in its own code. |

The [approved decision](../governance/release-archive.md#omission-decision) defines the exact limits for these five cases. Keep ordinary response handling, remote HTML views, predicate filtering and owned events.[^omissions][^reconciliation]

Choose the array or scalar body explicitly. Set `method: "POST"` for a POST and build query parameters with `URLSearchParams`. The communicator owns the HTTP request, decoding, errors and cancellation. Consult the reconciled C05 and C10 cases when matching a legacy endpoint's payload or date and value conversion.[^rows][^comm][^reconciliation]

## Keep communication policy explicit

Compose legacy request phases with ordinary typed application functions: normalize/stop before comm.request, prepare a native Request, process a native Response, transform the awaited decoded result, handle a chosen error in catch and release invocation-local state in finally. The existing prepare/after callbacks are captured at communicator creation; decode is captured per request. All three are plain calls, so replace legacy receiver-dependent logic with explicit closures/arguments. Replacing callback properties later does not update an existing communicator.[^comm][^legacy-comm]

The two-layout employee controller wraps its existing search/save calls with one page-local pending counter and owned aria-busy restoration. It joins page/caller signals once and uses no URL-keyed registry or common filter engine. A supplied application completion function must state its own primary-error policy; the [communication contract](comm.md) and installed consumers demonstrate direct try/catch/finally composition.[^employee][^comm]

For inherited xhr factories, native upload/download progress or username/password challenge authentication, use the explicit captured send(Request): Promise<Response> seam. The application-only employee sender demonstrates fresh native ownership, exact buffered multipart bytes, cancellation and native metadata. An Authorization-header recipe alone does not reproduce browser-managed challenge behavior. This sender supports a finite documented subset; native Fetch retains other credentials/cache/redirect policies. Ordinary headers, encoded q JSON/repeated fields, FormData/raw bodies, XML/charset/empty decoding and conditional HTTP 304 handling use native APIs and explicit endpoint recipes. No AjaxSettings serializer, converter graph or cache library is added.[^comm][^legacy-comm][^employee]

## 4. Move rules without dropping Form behavior

Keep the 1.x JSON tuple syntax on fields: `data-format='[["commas"]]'` and `data-validate='[["required"],["email"]]'`. `bindForm` compiles these names through the private UI rule runner; Grid and List use that runner for row fields. The retained formatter family reaches internal mask, date, and time operations, and the validator family reaches date/time, byte count, and combined names.[^form][^rules][^formats][^validators]

For selected scalar `N.formatter`/`N.validator` calls, use `createRules(rules).format(value, context)` or `.validate(value, context)` with explicit `field`, `values` and `rowId` context (`rowId: null` when there is no row). Use `createInputMask` for stateful manual generic or numeric input; application code owns native events, raw values and commits. Map datasets with application code. Generic `N.date` remains absent; the retained `date` and `time` formatter rules remain available through field declarations or `createRules`. See [standalone rules and manual masks](rules.md).[^rules][^input-mask][^formats][^ui]

For dataset and single-row calls, keep the RowId and map its raw field values through the same rule owner. Format a trimmed copy when the old dataset always trimmed it. Keep ordered passing and failing validation `checks` when the application consumes them. For input outside a Form binding, the application can expose raw text and validate that input alone using page-owned listeners. See [standalone rules](rules.md#standalone-rules).[^rules][^core-workflows]

`RuleSet` adds application rules, messages, or a locale per binding; a field parser converts entered strings to raw JSON values when needed. Literal locale/message values are creation snapshots; captured synchronous functions can read current scope state for each generated failed-rule message. Scoped `byteWidth` captures a positive integer (default 3) or synchronous provider for omitted built-in byte widths. See [live message policy](rules.md#literal-and-live-message-policy) and [omitted byte widths](rules.md#omitted-byte-widths). Adopt rule-only HTML or captured `rules.fields` entry changes with `Form.rescan()` or `Grid`/`List.refresh()`; see [explicit bound declaration adoption](rules.md#explicit-bound-declaration-adoption).[^form][^grid][^list][^rules][^validators][^ui]

Use explicit typed scope objects, forwarding functions and identity-checked native Maps for legacy context and service lookup. Grid, List and Tree capture one `Rows` store. A communicator captures its base URL. Create another owner when the application needs a different store or base URL.[^form][^rules][^ui][^comm][^scoped-lookup]

| Change | 2.0 behavior |
|---|---|
| Custom validation | `rules: { validate: { companyEmail: value => value.endsWith("@example.com") || "Use a company email." } }`, as in M4. |
| Numeric display | `data-format='[["commas"]]'` plus an application `parse` for a numeric raw field; a displayed comma is never stored in `Rows`. |
| Cross-field `equalTo` | `[["equalTo","profile.password"]]` compares with the same row's safe `data-field` path. A 1.x jQuery selector argument such as `"#password"` must be changed. |
| Date and mask | Keep `data-format` for display and add `data-date-input` for a native day or month field or `data-date-input="month"` for a text month field. Pass `dateEditor: { dialog }` to Form, Grid, or editable List. The [attached date editor](datepicker.md#attached-date-editor) covers compact raw values, inclusive bounds, open-on-focus and close/selection vetoes.[^date-editor] |

| Retained family | Reachable path | Focused check |
|---|---|---|
| 23 formatter names, including `mask`, `generic`, `numeric`, `date`, and `time` | Bindings read `data-format` or typed field rules; `createRules(rules).format` reads typed field rules. Both use the shared runner and private `builtinFormats`. | [format-rules.test.ts](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/format-rules.test.ts) checks names and display behavior; [Form](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/browser/form.spec.ts), [Grid](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/browser/grid.spec.ts), and [List](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/browser/list.spec.ts) browser checks exercise binding. |
| 35 validator names plus 6 combined spellings, including `equalTo` and byte rules | Bindings read `data-validate` or typed field rules; `createRules(rules).validate` reads typed field rules. Both use the shared runner and private `builtinValidators`; `RuleSet.validate` may override locally. | [validate-rules.test.ts](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/validate-rules.test.ts) checks names, corrected arguments, byte counting, and `equalTo`; [rules.test.ts](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/rules.test.ts) checks declaration aliases and overrides. |

The catalog tests enumerate every retained name. Static searches for calls to individual rules miss runtime dispatch from authored attributes, so these declarations and their internal dependencies remain part of the Form contract.[^form][^grid][^list][^rules][^formats][^validators][^format-test][^validator-test][^rules-test]

The 1.x `equalTo` name failed in declarative rule lists because dispatch lowercased it while its function was camel-cased. 2.0 resolves it case-insensitively and reads the peer value from `RuleContext.values` in the same Form or row. Form's invalid input stays as a row-keyed draft outside `Rows`; call `validate()` before save rather than using `read()` as the save gate.[^legacy-data][^validators][^form]

## 5. Replace Popup caller data and Tab positions

The 1.x popup used `open(row)` and a popup controller's `cont.caller.close(result)`; Tabs used `open(index, data)` and matched buttons to panels by position. In 2.0, pass typed `input` to a `PageDefinition`, emit `output(value)` from an active page event, await `openPopup(...).result`, and pair authored Tabs with `data-tab`/`data-panel` keys. Popup uses one connected native `<dialog>` with a direct `[data-page-host]` child. Tabs keeps visited pages and cancels superseded pending loads.[^legacy-ui][^page][^containers][^containers-view]

```html
<section data-tabs>
  <div role="tablist" aria-label="Employee views">
    <button type="button" role="tab" data-tab="people">People</button>
  </div>
  <section role="tabpanel" data-panel="people" hidden></section>
  <p data-tab-error role="alert" hidden></p>
</section>
<dialog data-picker-dialog aria-label="Choose employee">
  <div data-page-host></div>
  <form method="dialog"><button>Cancel</button></form>
</dialog>
```

The full M7 controller defines one `picker` and uses `openPopup(dialog, picker, input)` for each opening. Its `bindTabs` call supplies factories for all three authored keys: People and Preview mount the picker, while Help mounts its inline page. A Tabs binder with only a People factory would require markup containing only that key. It awaits Popup `result` before another opening, accepts `undefined` for ordinary cancel, and disposes the opening, Tabs, and main page before removing a workspace. The same picker definition also mounts in main content; every picker mount gets its own controller and scoped root. On workspace removal, the M7 caller returns focus to Add screen and ignores expected cancellation of pending main or Tab readiness. Popup result cancellation remains a separate reported path.[^containers][^containers-view][^page][^containers-test]

Migrate `N.docs` single-document screens with [Documents](documents.md) in `mode: "sdi"`. Author the panel, empty state and alert. Open your existing page definition through its `prepare(mount, host, { caller, document })` factory. Pass application arguments in typed metadata and use `update` for title or metadata changes. A duplicate open keeps the existing factory and page. An explicit reload prepares a new page with the latest metadata. MDI uses the same factories with authored tabs.[^documents-sdi]

For legacy request attributes consumed on the next page load, keep a pending object in the shell and take its values inside `prepare`. A retained activation can reuse the current page without consuming those values. When the application reloads a page, explicitly merge any saved inputs and pending values in the factory. Run application load observers from a newly initialized page or a shell callback scoped to that load. The [Documents load recipe](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/browser/legacy-shell-workflows.spec.ts) exercises this distinction through duplicate open, reload and state eviction.[^shell-recipes][^documents-sdi]

In MDI, set `maxTabs` and `maxStateful` for entry and retained-page limits. Use `evictState(key)` for 1.x `removeState` behavior and keep `close(key)` for removing the tab. Pass `addLast: false` for 1.x front insertion. Author the overflow region and optional tab menu. For the old Close All choice that keeps the active entry, confirm and call `closeAll({ keepActive: true })`. The Documents guide shows the optional redirect and last-tab CSS.[^document-retention][^document-bulk-menu]

Replace `docsFilter__` with the factory's scoped `request(communicator, options)` or an explicit shell `documents.request`. The emitting document keeps its key through staged initialization or while retained offscreen. Move `entireLoadExcludeURLs` to `requestProgress.exclude` and the aggregate hooks to `requestProgress.onChange`. Use `start` for the first counted request, `error` for an individual failure and `state.pending === 0` on a terminal event for batch completion. Use `total` for the current batch's admitted request count. Author a labelled native progress element and an optional blocking region with reachable cancel controls outside it. See [Documents](documents.md) for reset, cancellation and counter details.[^legacy-document-requests][^document-requests]

When the application stores the document and nested tab in the address, write History from committed activation or from a completed nested tab selection. Let an application allowlist map query values to existing document and tab keys. Restore them on initial navigation and `popstate` and skip the echo write. Preserve unrelated query parameters.[^documents-sdi]

## 6. Replace legacy helpers and Grid mechanisms

| Boundary | 1.x examples | Migration |
|---|---|---|
| Browser and JavaScript APIs | `N()`/jQuery selectors and events, `N.button`, plain `N.alert`, generic `N.ajax`, simple string/array/date operations | Use scoped DOM queries, `addEventListener`, native buttons/dialogs, `fetch` through `createCommunicator` when its cancellation and hooks help, and standard JavaScript operations. |
| Framework shell | `N.notify`, `N.docs` | [Notify](notify.md) supports passive authored content, native actions and per-item expiry. Convert the old seven-second display time to `timeout: 7000`. Use an authored fixed region with insets and `z-index` for positioning and layering. Use the action's `element` where a legacy callback read its receiver. Documents supports single-panel and tabbed modes, typed metadata and guarded CVC transitions. Use authored overflow controls and a menu for MDI. Scoped request progress remains assigned to Documents. |
| Application configuration and policies | `N.context` settings, generic `N.message` locale lookup, `N.data` filter and sort, Natural-TEMPLATE `p.`/`c.`/`e.` declarations and API envelopes | Use typed options, application translations, predicates and comparators, direct functions, and explicit payload conversion. |
| Cleanup, declarations and diagnostics | Global `N.gc`, runtime string declarations and optional `N.code` inspection | Use page-owned cleanup, typed declarations, explicit controllers and [runtime inspection](html-inspection.md). |

Keep the `./ui` formatter, validator, mask, date and byte rules that the application reaches through field declarations. Use the [rule guide](rules.md) for scalar, dataset and manual input recipes. Check helper dependencies through source calls, authored declarations, configuration, callbacks, shared row forms and external contracts before removing a helper.[^rules][^formats][^validators][^reconciliation]

Use stable authored Grid column keys for resize, reorder and visibility. `initialPage: { page, size }` limits the logical page. `viewport: { root, estimate, overscan? }` limits mounted DOM within it. Keep active selection, selected membership and checked membership separate. Use quoted TSV through opt-in native paste or `grid.paste(text, { id, field })`. The default paste policy checks full validation. With `pasteValidation: "integrity"`, run `grid.validate("changed")` before saving. Follow the [Grid contract](grid.md) and the [working Grid demo](grid-demo.md) for native row blocks, merging and layout.[^grid][^viewport][^blocks][^grid-reconciliation]

Use a page-owned map from table elements to Grid handles for `instance("grid")` lookup. Query within the CVC root to preserve DOM order. Remove only the captured handle during cleanup. For a row field authored after bind, attach a scoped Form in the row slot and use `form.rescan()` and `form.refresh([field])` with shared Rows. At save, validate the Grid and its scoped Form. See the [Grid contract](grid.md) for row and viewport ownership.[^joined-grid][^grid-recipes][^grid][^form]

For editable file metadata, validate an authored local Form with `form.prepare()` and save its file name string to the current selected RowId. Reset the file input when switching records. Use the browser's File separately for any upload. If an endpoint expects the old browser-reported file input string, read `input.value` in the application and save that string explicitly.[^joined-grid][^form][^grid-reconciliation]

To preserve a legacy numeric column chooser, capture the authored index-to-key mapping before any reorder. Resolve numeric selections with that mapping and apply visibility through `grid.setColumns()`. For a new search that clears the prior view, reset sort, application and column filters, and page explicitly before calling `rows.replace()`. These operations keep the Grid and its authored header mounted.[^grid-recipes][^grid]

Replace row-local radio names/duplicate field IDs with `data-field` groups: Grid compiles members across the record and allocates a unique native radio name per clone, while static Form groups keep their explicit authored form/name contract. One unmarked single checkbox is boolean, repeated checkboxes and multiple Selects always use arrays, and radio is string/null. This removes 1.x's selection-count-dependent scalar/array shape. Nested Grid Select options preserve raw scalar types. Native date/time/month/week/color/hidden values are strings; Grid number/range inputs require application parsers, and unsupported types follow the engine's native text fallback. File upload stays outside JSON Rows. Array clipboard values use a JSON array inside one normally quoted TSV cell; protected groups still consume one field position. See [Grid](grid.md) for the complete value/paste contract.[^grid][^form][^native][^controls-browser]

Move 1.x `checkSingleTarget` behavior to `checkMode: "single"`, which atomically replaces one checked ID through existing hooks; proposals containing multiple eligible IDs fail unchanged. Use Grid `validateOn: "blur"` for focus-out scalar commits or `"manual"` for explicit validation; the default `"change"` preserves input drafts and change commits. `revealInvalid: true` reveals the first current-page error without changing page/filter. Native programmatic text limits, effective disabled state and value sanitization are shared with Form/List.[^grid][^native][^controls-browser]

Move `fRules` and `vRules` field declarations to `RuleSet.fields` and keep named functions in `RuleSet.format` and `RuleSet.validate`. An explicit format or validation list replaces that field's HTML list. Use `[]` to clear a list and omit the property to inherit it. Shared and local options merge catalogs and field kinds explicitly. See [shared rules](rules.md) for validation and parser timing.[^ui][^grid][^rules]

Replace 1.x `html: true` display with a Form/Grid/List `render` callback returning application-created fresh same-document DOM, literal text or `null`. Strings are never evaluated as HTML; application code owns trusted content and sanitization. Preflight protects other fields/controls/errors, and `UI_RENDER` identifies configuration, ownership, callback or asynchronous-return failures. Form restores original custom-render children on disposal without resetting ordinary inputs. Both List modes use the same explicit renderer owner and restore the authored template on disposal. An image `data-field` writes `src` and preserves `alt`, removing `src` for null/empty values.[^render][^form][^list][^native]

For a large local Grid, supply an authored ancestor scroll region with finite height and stable table/column widths, then pass `viewport: { root: scrollRegion, estimate: 48 }`. Overscan defaults to three logical rows per side; measurements refine the estimate rather than clipping wrapping content. `grid.reveal(id)` scrolls a current logical-page row to the nearest edge without selecting or focusing it; filtered-out/off-page IDs reject with `GRID_VIEWPORT_ROW`. Existing `"visible"` check scope, selection ranges and paste refer to the whole logical page, including unmounted rows. Nested choice plans and cached detached HTML-validation controls let offscreen paste/validation work without creating every target row. Native table ARIA positions include static/header/footer rows, and spacers stay hidden from accessibility. One focused row may remain attached across distant scrolling; other offscreen controls are released. The caller still owns progressive data requests and cancellation.[^grid][^viewport][^viewport-browser]

For a 1.x multi-row tbody record, mark one authored `<tbody data-row-template>` and keep all record tr children inside it. Grid repeats those tr blocks within the same tbody under one RowId; the existing single-tr form remains valid. Keep rowspans within that record; source rowspan 0 is normalized on clones. Replace cosmetic merge classes/options with a display-only first-row cell marked `data-merge="path"` and spanning the complete block. Raw nested scalar keys merge hierarchically in authored column order after sort/filter/page; interactive cells remain separate. Merge boundaries preserve focused display fields and bounded viewport windows. Clipboard lines address logical records, with fields ordered by physical row and current column order, including fields temporarily suppressed by merging. Native ARIA indexes count every physical tr. See [Grid](grid.md) for exact markup, protection, errors and cleanup, and the [interactive demo](grid-demo.md) for both authored layouts.[^grid][^blocks][^blocks-browser]

Move loaded-page append to `rows.append(batch)`, which keeps fetched records clean and emits one batch event. Repeated `rows.add` would mark fetched records inserted and change the save payload. Existing IDs, pending edits and tombstones survive append; Form keeps its current row and invalid draft without rebinding. `entries()` remains live-only; use `entries({ includeDeleted: true })` when an application needs retained snapshots. CVC/controller code still owns requests and cancellation. Use `progressive` and `renderMore()` for already-loaded Grid rows. Own bottom-scroll and requests in the page. Use the viewport option to bound mounted records independently of logical admission.[^grid-reconciliation][^rows][^form][^grid]

Use `statusFilter`/`setStatusFilter` to include retained deleted rows. Their display keeps the last committed raw values, including edits made before removal; `rows.changes()` deliberately uses the original loaded value for a delete payload. `rows.original(id)` reads that immutable baseline without adding fields to business JSON or `RowSnapshot`. It returns `undefined` for inserted, copied or missing rows. Shown deleted editors stay disabled and ineligible; an authored row action can call `rows.revert(id)` to restore the received checkpoint. Clean loads return to clean; explicit state loads retain their received status. Paste treats intermediate deleted rows as protected lines without shifting later data.[^rows][^grid]

Replace 1.x `data_changed` presentation with authored CSS/text using each physical row's `data-row-status`, the table's `data-changed`, and each bound field member's `data-field-changed`. Field flags compare committed raw paths against the loaded original, so nested siblings are independent and formatting or invalid drafts cannot mark a field changed. Inserted fields receive `"false"`; show insertion through row status. Grid restores its original template on disposal. Rows-backed Form restores each authored field flag or its absence; a local Form leaves the attribute application-owned. See [Form](form.md#loaded-value-changes) and [Grid](grid.md#field-change-markers) for focus, groups and structured values.[^form][^grid]

Replace template-input extraction with `grid.defaults()` and an application factory that supplies the complete business row before `rows.add`. Defaults contain captured native controls/groups/Selects plus own parser results, not display text/images or a promise that all fields of T exist. Replace rowHandlerBeforeBind/rowHandler with synchronous `beforeRowBind`/`onRowBind` over `{ row, elements, own }`; callbacks use stable RowId and register widget disposal. Before hooks see rows attached to their table; they are document-connected only when the table root is connected. After hooks see bound records; synchronous mode also finishes placement first. Progressive mode commits shared placement/merge geometry before onBind, so layout-position-dependent work belongs in that completion callback. Connect the root before initializing or measuring layout-dependent widgets. The callbacks do not veto or recompile field structure. Use `grid.refresh()` for explicit binding retry while preserving drafts and identity.[^grid]

Replace generated empty HTML with one authored static `tr[data-empty]` or `tbody[data-empty]`. Use `onBind` for completed initial/replace/append/explicit-view/refresh results; it uses the uniform GridBindResult defined in step 9, including available/first/last. Ordinary mutations and viewport scrolling do not emit completion; use Rows subscriptions for counters needing those updates. The original nonpaged isFirstPage defect is not copied into a boolean compatibility API.[^grid][^rows]

## 7. Compose row details and resize authored areas

For legacy Grid more/detail workflows, author a detail view and run it through the same PageDefinition in main content or openPopup. Share Rows with bindForm, validate the current ID before previous/next and authored close/native cancel, then re-read grid.rowIds(scope) because validation can commit edits that change ordering/filter membership. Skip tombstones before Form binding; filtered cross-page placement uses the raw filtered array, including shown tombstones. Keep detail identity independent of selection/veto rules, and leave store-scope filters intact. Removal/replacement unbinds stale details; forced disposal always cleans up. The runnable Grid demo marks its detail Select with the same nested data-options/data-option-label/data-option-value paths as Grid. Form owns option refresh, raw numeric selection and target-row validation; remove manual option generation, string-to-code maps and pre-Form subscription ordering. A marked Form requires Rows and rejects string parsers; local/unmarked authored choices keep their existing contract. No new public option-map API or navigation manager is introduced.[^grid][^form][^page][^containers]

Replace vertical-resize wrappers with `heightResize` on an authored ancestor and labelled `type="button"` handle, with explicit minimum and maximum border-box pixels. The binding owns pointer and keyboard cleanup. Use `reveal(id, { block: "center" })` in a selection, check or add handler that should scroll to a row. The measured viewport accounts for both sticky edges. For nonvirtual scrolling, author scroll padding and margins and use the page-owned wheel boundary recipe when the browser needs it.[^grid][^viewport][^scroll-example]

## 8. Preserve selection, filter and recovery workflows

Use `grid.setFilter(predicate)` or `list.setFilter(predicate)` with a typed function over raw row values. Pass `null` to clear. Translate saved criteria into that function in application code. Check `GRID_FILTER` or `LIST_FILTER` when a JavaScript caller passes an invalid type. Keep predicates, sort comparators and their business policy in the application.[^grid][^list][^omissions]

For legacy single selection with unselect enabled, use `toggleSelection: true`. For legacy multiselect, set both `multiple` and `toggleSelection` to `true`. Native unmodified activation toggles active identity in single mode. In multiple mode it toggles membership and clears active identity when removing a member. Programmatic `select` stays absolute. Use `selectOnRowClick: true` for row-area activation while native inputs retain their own behavior.[^grid]

Keep data-filter-search for preview and add a type=button data-apply-filter="key" for explicit matching-value application and plain Enter. Blank Apply clears; no match selects none. Other-column exclusions now remain visible as zero-count choices, and explicit selections survive. Legacy All that also clears search is an application handler that clears the input and calls setColumnFilter(key,null); the existing clear marker alone still preserves search.[^grid]

Compose a native column chooser from complete columns() state. Exclude an authored actions/recovery column from business choices and force it visible for those writes. This supports hiding every business column without allowing an invalid all-physical-hidden layout. Derive shown/total, All and mixed state from live columns; do not copy the old unmaintained count element or maintain another state store.[^grid]

Replace legacy `fixedcol` correction values and split-table positioning with `GridColumn.pinned: true` on a leading visible prefix. Retain flags when changing widths; supply intended pin flags when reordering. Hidden keys retain flags but do not consume visible slots. A native group/empty/detail cell crossing the pin boundary scrolls normally; author separate cells if its parts need independent pinning. The existing column owner measures actual cell starts and restores only its owned geometry/marker. Author backgrounds/stacking and ordinary overflow; do not copy headers, calculate preferred-width offsets in application code or add per-row observers. The same detail controller can use a reduced authored field template; omitted fields remain unchanged.[^grid]

The Grid demo retains native `overscroll-behavior: contain` and a small page-owned wheel boundary listener because the tested Windows Firefox/WebKit engines do not enforce CSS-only containment. It follows the dominant axis, preserves interior/nested scrolling and Ctrl zoom, and uses the page's abort signal for cleanup. This preserves the old wheel-boundary workflow without a public input engine. It is a bounded wheel recipe, not a full touch/overscroll polyfill; keyboard and touch retain native behavior.[^scroll-example]

For action scroll, check successful resulting identity/state and current rowIds("visible") before reveal. Use the last requested ID for selection/check centering, center indexed insertion, start/end for front/end insertion, and end for a nonempty batch appended to a previously nonempty store. Opt-out, veto, errors and offpage/filtered targets do not scroll or change page/filter. To show the last invalid visible row, disable first-invalid reveal, call validate(), collect issue IDs, then scan the current visual page in reverse and reveal its last issue at center. Issue array order is store order and may differ after sorting. Preserve focus; application code owns the policy. The [demo](grid-demo.md) exercises these compositions.[^grid]

## 9. Replace delayed and scroll-prefix binding

For a List, move legacy `scrollPaging.size` and `createRowDelay` to `progressive: { size, delay }`. List owns the admission cursor. Read `available` in the completed result for the admitted row count in place of the old `idx` and `limit` fields. Author the scrolling ancestor and pass it as `scroll.root` for automatic continuation at its bottom. Use an authored More button with `list.renderMore()` for short or nonoverflowing content. Use `list.whenBound()` for completion and `list.cancelBinding()` for a retained view you may resume. For a page that releases its view, dispose the List through the existing page lifecycle. The List keeps each admitted LI until it leaves the view.[^legacy-ui][^list]

Enable `appendScroll`, `addScroll`, `selectScroll`, `checkScroll` and `validateScroll` explicitly to keep the corresponding 1.x defaults. Use `list.reveal(id, { block: "center" })` for application navigation by RowId. Author CSS height and overflow on the scroll area. Use `heightResize: { root, handle, min, max }` for a labeled native resize button. See [List scrolling and height](list.md#scroll-and-height) for scope and restoration.[^legacy-ui][^list]

For a Grid, use progressive: { size: 100, delay: 0 }, await whenBound(), then await renderMore() from an authored Next button, a scoped bottom-scroll handler or an application auto-loop. Positive delay retains per-created-record yielding during a chunk; default zero uses cooperative batches. With viewport, only materialized records incur work; offscreen IDs are logical admission. Omit progressive to keep default synchronous behavior.[^grid]

onBind now receives one frozen GridBindResult in every mode: existing total/filtered/visible/mounted/event plus available/first/last. Default synchronous and empty results use first/last true and available=visible. Logical records may contain multiple tr; viewport mounted counts must not be substituted for logical prefix completion. This explicitly extends the unpublished 2.0 beta result shape; update exact object comparisons, not just TypeScript aliases.[^grid]

Cancel/replacement rejects the old operation with AbortError. cancelBinding returns a retained snapshot and renderMore resumes; field/hook/late-window failures remain observable and retryable. Register CVC ownership before awaiting, wire the standard abort signal to immediate Grid.dispose, and guard late UI results by current handle/signal. A forced cleanup after abort must not access released UI; ordinary retained deactivate can cancel and activate can resume. See the [progressive contract](../governance/release-archive.md#m10-progressive-plan) and [demo](grid-demo.md).[^grid][^page]

Do not copy the old zero-delay recursion, nonpaged first=false anomaly, empty-append rebind, missing-tail append or uncanceled timer/FIFO behavior. The current explicit continuation handles short nonoverflowing content; the same Rows/viewport retain identities, edits, drafts and focus without a second loader.[^grid]

## 10. Separate Form display callbacks from source normalization

Grid captures `beforeRowBind`, `onRowBind` and `onBind` once. Use the explicit context and closures for instance state. A forwarding callback such as `onBind: result => policy.complete?.(result)` lets the application change its policy later. To migrate `this.select(0)`, await the assigned handle's `whenBound()` in the controller. Check that the page, request and binding are current before selecting a visible RowId. The employee example offers this as `?selection=first`.[^source-app-browser][^grid][^legacy-ui]

For the old bind loop's key-by-key observation, use beforeSourceBind/onSourceBind and SourceBindContext<T> on Form, Grid or List. Present own top-level keys run in Object.keys order around their assigned native work, including zero-target keys. Returns are ignored and raw Rows stay unchanged. These are separate from field value replacements: [shared callbacks](value-callbacks.md) defines literal keys, nested/dependency assignment, bind/val phase, accepted full-row retry and Form selected refresh. Materialize intentional inherited business properties before loading Rows; do not copy prototype iteration into presentation.[^ui][^form][^grid][^list][^source-hooks-browser]

Replace onBeforeBindValue/onBindValue with beforeBindValue/onBindValue on a Rows-backed Form, Grid or List. Both receive value and ValueBindContext: phase is bind/val, rowId is explicit and element is the primary actual bound element (the fieldset for an empty generated group). Before runs before display; after observes it and may replace projected raw once. Undefined keeps the current value; false, zero, null and empty string are actual replacements. No this/jQuery collection or global registry is supplied.[^form][^legacy-ui]

Returns now affect display only. The old bind loop also visited unbound keys and wrote callback returns into its mutable dataset. Its val-before received old data; val-after could change data after notification without another DOM write. Preserve intentional business normalization in application receive/decode/parse code or an explicit Rows write instead of relying on those inconsistent side effects. Native boolean checkboxes and numeric choice maps need no old number/boolean-to-string workaround.[^form][^rows][^legacy-ui]

```ts
// Decode the server's business code before loading; normalization includes unbound keys.
const received = response.map(row => ({ ...row, active: row.active === "Y" }));
rows.replace(received);
// An intentional later source change participates in tracking and notification.
rows.set(id, "active", true);
```

Form's optional value pipeline deliberately preserves the local result when shared returns undefined and substitutes the original input when local returns undefined. It is an application policy, not the legacy special-before flow. For valid synchronous special-before callbacks, call local(raw, context), pass its result unchanged to shared, including undefined or false, and return the shared result unchanged. Shared undefined leaves the original raw presentation input under the modern field pipeline. For after/whole composition, local exact false skips only the shared tail; otherwise call shared with the original modern arguments. It does not veto framework binding. Preserve context.phase and forward unsupported thenables immediately as described in [Form composition](form.md), rather than hide an asynchronous result. The executed application recipe covers both ordinary results and explicit live forwarding. Callbacks on a local DOM-only Form remain outside this Rows-backed contract.[^form][^legacy-ui][^source-app-browser]

Use Form's existing render for structured/custom DOM and format for text display. Value callbacks accept only checked native-compatible projections; they do not define inverse parsing. Focused text shows source raw, and callbacks defer until blur. Validation/save still sees actual raw and invalid drafts. The reduced Grid detail template demonstrates a boolean employment label without modifying its stored boolean.[^form]

## 11. Keep local input and source-backed Form ownership explicit

Use a DOM-local Form for authored search inputs. Effective formatters write display without replacing entered raw; local read stays unparsed, while validation and defaults parse separate candidates. Focus exposes editable raw, blur restores valid display and bind(null) refreshes after programmatic native changes. Native reset buttons restore current native defaults without making a request. Cleanup follows default action, respects cancellation and flushes completed work before a later local read/validate/input, including a binding inside an outer native form. beforeBindValue/onBindValue remain Rows-only.[^form]

Legacy N([]).form(...).bind(0, data) still owned a dataset. Use createRows([normalizedRecord]) and bind its RowId for received/business records. Read rows.get(id).value when the complete record, including unbound keys, is needed; Form.read intentionally includes only marked fields. Use Rows.set for source changes and Rows.revert for an existing received checkpoint. Unbound-key normalization belongs in the application receive/factory step, not in a hidden display callback pass.[^rows][^form][^legacy-ui]

The [source ownership recipes](form-source.md) observe the full raw record in whole `beforeBind` and `onBind`, and own a `Rows` subscription for committed updates. Use an explicit application function before `rows.set` when the legacy workflow reacted to equal attempts or used the previous value. Capture the previous snapshot, run the precommit policy, normalize the requested value and reject a superseded snapshot before committing. A postcommit subscriber error leaves the committed data in place and later listeners still run.[^source-app-browser][^rows][^form][^legacy-ui]

Legacy add() captured live input values and kept an inserted row through revert. Ordinary Rows.add has no checkpoint; revert removes that insert. Preserve the add-time reset outcome with the existing received-state operation:[^rows][^legacy-ui]

```ts
// root authors data-field="name" and data-field="amount" with value="1200".
const input = bindForm(root);
const defaults = input.read(); // Raw native input, even while text is formatted.
const rows = createRows<{ name: string; amount: number; source: string }>();
const [id] = rows.appendState([{ status: "insert", value: {
  name: String(defaults.name ?? ""), amount: Number(defaults.amount), source: "screen"
} }]);
input.dispose();
const editor = bindForm(root, { rows });
editor.bind(id);
rows.set(id, "amount", 2400);
rows.revert(id); // Retains id and insert status; restores the received insert value.
```

Choose ordinary add when cancellation should remove the inserted row. A legacy live InitialData snapshot is not automatically a native default: before binding, set defaultValue/defaultChecked/defaultSelected when Reset fields must restore a preset. Otherwise capture an explicit application default record/checkpoint as above. Rows-backed native reset policy remains application-owned; use explicit data operations rather than implying a row-wide write from the browser reset event.[^rows][^form][^legacy-ui]

The two employee search layouts demonstrate uppercase display, raw request text, native field reset and independent CVC lifetimes. Restore captured fields calls `unbind()` followed by full `refresh()`. The first call restores the captured fields, and the second resumes local automatic handling.[^employee][^employee-view][^form]

Form.defaults returns captured native creation values of active adopted bindings with own parsers; it excludes static/images, option-source lists and business-only keys. Use an application factory to supply complete T before Rows.add or appendState. Unbind restores the live captured binding view and selected native files, clears the current draft/errors and detaches the current RowId without modifying committed Rows. Unlike legacy's retained row index, the restored view cannot write defaults into the old record. Keep the RowId and Rows when source access is needed; explicitly bind an ID to resume. Other-row drafts survive. Full local refresh resumes automatic handling, while rescan, selected refresh and explicit read/validate do not.[^form][^rows][^legacy-ui]

Captured UI restoration preserves authored nodes, image attribute absence and selected option occurrences. Use an application `File` and `FormData` for uploads. Native reset uses current native defaults, `rows.revert()` uses the received checkpoint, and `rescan()` captures each new binding while keeping compatible captures.[^form][^legacy-ui]

Legacy Form onBeforeBind/onBind becomes beforeBind/onBind with explicit FormBindContext<T>: root, immutable full raw row and original revert event or null. Ordinary returns do not cancel binding. Use beforeBindValue/onBindValue for field presentation; normalize source explicitly through Rows. Whole hooks surround full bind/refresh and current live-row revert, not construction, field edits or selected refresh. The CVC employee detail updates its current-row state through onBind.[^form][^legacy-ui]

Replace legacy selective bind(row,data,cols) with a full bind(id) for an identity switch, then refresh(["field.path"]) only when refreshing the current row. This prevents untouched old controls from writing into another record. Selection preflights every field/selected typed option source, keeps drafts/errors and focused entered text, and skips unselected choice rebuilding. With source hooks enabled, selected refresh can also name a present own raw key; exact compiled field paths take precedence, assigned native work stays partial and it does not accept a complete row checkpoint. Refresh does not rediscover inserted/removed markup or restore captured live defaults.[^form][^legacy-ui]

## 12. Rediscover authored fields explicitly

Replace legacy cache:false lookup with rescan at the application DOM-change boundary, followed by refresh when values should be projected. There is no cache flag or per-bind query. The department toggle in both employee layouts removes/reinserts authored HTML while preserving stored department edits and other fields' invalid input.[^form][^legacy-ui][^employee][^employee-test]

```ts
departmentHost.append(departmentFields);
detail.rescan();
detail.refresh(["profile.department"]);
```

Resolve any affected draft or local issue before retiring its field. Let a pending native reset finish. To change a bound field annotation, detach the field, rescan to release it, edit the detached markup, then reattach and rescan to adopt it. See [Form rediscovery](form.md#field-rediscovery) for compatible fields, preflight and recovery. Use the scoped Form recipe for an application-authored field inside a mounted Grid row.[^form][^grid-recipes]

## Form shared configuration

Replace a 1.x ui.form configuration mutation with an application-owned FormOptions<T> object imported by its callers, then pass { ...shared, ...local, rows } to bindForm. Keep Rows and controller state instance-local. Standard object spread differs from jQuery.extend: omit a property to inherit, and use own undefined to remove a copied hook or restore an ordinary default. A former null-disabled callback becomes undefined; false remains an explicit boolean override.[^legacy-ui][^ui][^form]

Merge nested maps and each field's format/validate kinds explicitly. Ordered tuples replace rather than concatenate; [] clears. [Form presets](form.md#shared-options-and-callback-composition) gives the executed local-then-shared value pipeline and separate original-input/false-tail notification recipe. Capture references, preserve context/phase, forward thenables, and treat the entire composition as one callback. The old option mutation, wrapper stacking and lost phase/output are not migration guarantees.[^legacy-ui][^form]

Use `ValueBindContext` for Rows-backed value callbacks and a stable forwarding function for a deliberately live application policy. Form, Grid and List refresh can reproject unchanged visible values while preserving committed Rows. Use per-source-key observers for binding timing and the explicit application write recipe for old-value or equal-attempt policy.[^ui][^form][^grid][^list][^source-app-browser]

## Generated radio and checkbox choices

Replace the old codes → Select.bind → Form sequence with an authored named fieldset/template. Form, editable Grid and both List modes compile `data-field` plus nested `data-options`, `data-option-label` and `data-option-value`; [bindChoiceGroup](choice-group.md) remains available for an explicit common catalog/default selection before Form. Use string choice codes and explicit initial `value`; normalize business codes before loading Rows. Wrapping labels retain native interaction without per-item fixed IDs, generated forms or HTML-label evaluation. A generated checkbox group always reads an array, including zero or one choice. This corrects the old count-dependent scalar collapse rather than copying it.[^grid][^list][^legacy-ui][^form]

The [two-instance example](choice-groups-example.md) shows radio/default capture, checkbox validation, Rows reversion, live Fruit catalogs and CVC cleanup. Register group disposal before Form disposal so reverse cleanup releases Form first. While adopted, change values through native Form edits or Rows. Catalog edits use Form's replacement owner, and direct selection writes and disposal stay locked.[^form][^choice-owners]

Catalog replacement preserves committed values, current and hidden drafts, captured creation values and validation issues. Finish pending Form and native reset work first. Use the release and rescan workflow for structural changes and rescan rule-only markup edits before mutating a catalog. See [choice groups](choice-group.md) for selection precedence, unavailable choices, rollback and focus.[^form][^choice-owners]

A single coded checkbox uses an explicit pair, for example `<input type="checkbox" data-field="active" value="Y" data-unchecked-value="N">`. Native edits write Y/N once; unknown, missing or null raw values stay raw and fail choice validation instead of becoming N. Unmarked single checkboxes retain booleans. Captured creation defaults, native reset and received Rows reversion remain separate.[^native][^form][^grid][^list]

List now accepts the existing explicit `render` map for fresh same-document nodes, literal text or null. Default binding remains text; no received HTML/script is evaluated. See [List](list.md) for target restrictions and the opt-in to edit its data controls.[^list][^render]

## Select indexes, catalog edits and reset

| 1.x workflow | 2.0 call |
|---|---|
| Read or set `index()` | Read `indexes()` for a zero-based array, including `[]` for no selection. Write `setIndexes([index])` for one occurrence or pass multiple positions to a multiple Select or checkbox group. |
| Read or set `val()` | Read `value()` or call `setValue(rawValue)`. Keep numeric, boolean and string codes distinct on native Selects. |
| Rebind a catalog with `bind(data)` | Map application records to `{ label, value, disabled? }` and call `setChoices(choices)`. Use `appendChoices(choices)` to extend the generated common catalog. |
| Bind a native Select with `append: false` | Pass `retainAuthored: false` to `bindSelect` to start with generated options only. Disposal restores the original options. |
| Remove a code | Call `removeChoices(code)` with the exact raw value. Native Selects remove all matching authored/common occurrences. Generated groups remove their matching common string code. Edit the application source separately if it also changes. |
| `reset(true)` on a native Select | Call `reset("first")`. Use `reset()` for current native defaults and `reset("clear")` for no selection. The clear mode also unchecks every generated radio/checkbox member. |
| Read choice data with `data()` or `data(false)` | Keep the original typed records in application code or Rows. Build the choice labels and raw values from those records. |
| Read selected data with `data(true)` | Use `indexes()` to look up selected positions in the current application choice order. On a native Select, skip authored positions and account for the common choices followed by the row suffix. This preserves separate records with equal raw codes. |
| Find the control or a descendant with `context(selector)` | Retain the authored element you pass to the binder and query descendants from that element. |

Indexes reflect the current catalog and shift when an earlier option is removed. Use positions to distinguish duplicate raw occurrences and an unselected single Select from a selected null option. Pass `onChange(value, event)` once at construction. It receives native changes without an implicit receiver. Use a closure for application state and make any application update explicit after a programmatic edit.[^legacy-ui][^ui][^choice-mutations]

Use catalog edits on a standalone handle or through Form adoption. For a Grid/List template, edit the common catalog before capture or after component disposal. Update a nested `data-options` suffix through Rows, and keep persistent selection in raw codes. See [native Select](select.md) and [generated choices](choice-group.md) for selection shapes, defaults and ownership errors.[^form][^grid][^list][^choice-owners]

## Migrate Pagination sets and bind callbacks

| 1.x workflow | 2.0 call |
|---|---|
| `pageNo`, `countPerPage`, `totalCount` | Confirm `{ page, size, total }` with `set` and read `state()`. The controller owns the data. |
| `countPerPageSet` and previous/next group | Set `windowSize: 10` for the former default. Author `data-page-prev-set` and `data-page-next-set` to jump to the first page of the adjacent group. `data-page-prev` and `data-page-next` move one page. |
| Change either size and reset to the first page | Apply `{ page: 1, size }` to the data view, then confirm the actual state. Pass `{ windowSize }` as the second argument to `set` when changing the group size. |
| `currPageNavInfo()` | Read `navigation()` for the confirmed range, or receive navigation for the proposed page as the third `onPage` argument. `firstPage` and `lastPage` are inclusive. |
| `onChange` selected data and row numbers | Apply the request, then read `list.rowIds("visible")` or `grid.rowIds("visible")` in the view's order. With a caller-owned ordered array, use `slice(startIndex, endIndex)`. In a nonempty result the first one-based row number is `startIndex + 1`, and the last is `endIndex`. |
| `blockOnChangeWhenBind: true` | Bind and call `set` for redraws without requesting data. `onPage` runs for native actions only. |

For the former `blockOnChangeWhenBind: false`, call the same application handler explicitly after creating the pager. This runs the initial data action with no synthetic click. Use the same handler for a programmatic reload when needed.[^legacy-pagination][^pagination][^grid][^list]

```ts
import { bindPagination, type PageRequest } from "@bbalganjjm/natural_js/ui";

const initial = { page: 1, size: 20, total: 0 };
const pager = bindPagination(root, { state: initial, windowSize: 10, onPage: apply });
apply({ page: initial.page, size: initial.size });

function apply(request: PageRequest): void {
  grid.setPage(request);
  list.setPage(request);
  pager.set(grid.page()!);
}
```

This local recipe assumes a pager root and a Grid and List bound to the same loaded Rows. For server paging, let the request use `navigation.startIndex` and `endIndex`, then set the confirmed page and total after the latest response. Convert to an inclusive legacy last index with `endIndex - 1` for a nonempty range. Abort the previous request when a new one starts. Copy the [server paging regression](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/browser/legacy-control-workflows.spec.ts) for the initial request and supersession sequence.[^pagination][^control-recipes]

Keep authored action labels in the HTML. Supply `locale` and `messages` to localize generated page numbers, accessible names and status. A scoped provider can read the current application policy, and a quiet `set` redraws it. See [Pagination](pagination.md).[^pagination]

## Migrate Button state and setup

| 1.x workflow | 2.0 call |
|---|---|
| `disable: true`, `disable()` or `enable()` | Pass `disabled: true` when binding, or call `setDisabled(true)` or `setDisabled(false)` on the handle. Read `disabled()` for effective availability. |
| `N(context).button()` and `instance("button")` | Pass each authored element to `bindButton` and keep its handle in the controller. Register its disposal with the page `own` function. |
| `context(selector)` | Keep the element and use native `querySelector` for its descendants. |
| `onBeforeCreate`, `onCreate` | Use `beforeCreate({ element, own })` and `onCreate({ element, handle, own })`. Register resources that should be released from either hook with `own`. |
| `size`, `color`, `type` and selection styling | Use CSS classes or other authored styling. A native command within a form usually declares `type="button"`. |

Use a native button for a command, or retain an authored anchor for existing routes or commands. The binder temporarily detaches a disabled link's destination and restores its exact raw `href`. Keep business action handlers as native listeners. Capture input guards preserve normal browser listener order.[^legacy-button][^button]

Replace legacy shared defaults with a scoped application preset. To preserve local-first creation hook ordering, use a closure that calls the local function and then calls the shared function when the local result permits it. For example, skip the shared function after a local `false` in a migrated hook. [Button](button.md) describes input scope, callback ownership and restoration.[^legacy-button][^button][^page]

## Migrate authored alerts and confirmations

| 1.x workflow | 2.0 call |
|---|---|
| `N(window).alert({ msg }).show()` | Author a named modal `<dialog>` with one `data-alert-ok` control. Call `openAlert(dialog, { message })` with a separate `data-alert-message` slot. Use an application template string for text substitutions. Keep authored markup in the slot when no runtime message is supplied. |
| `confirm: true`, Cancel and a title-close action | Mark the Cancel and title-close buttons with `data-alert-cancel`. Read `result.action` for the accepted outcome. |
| `onOk`, `onCancel` and return `0` to veto | Read `action` and `reason` in `beforeClose` and return `false` to keep the dialog open. Apply approved application work after `result` or in `onClose`. |
| `escClose`, `overlayClose` | Pass `escape` and `backdrop`. Set `backdrop: true` to carry over backdrop dismissal. |
| `onBeforeShow`, `onShow` | Pass `beforeOpen` and `onOpen`. `ready` also confirms that setup and the open hook have finished. |
| `closeMode: "remove"` and `onRemove` | Set `removeOnClose: true` and observe accepted closure in `onClose`. Register `dispose` with the page to force cleanup when the view ends. |
| `closeMode: "hide"` and `onHide` | Keep the default closed authored shell, observe closure in `onClose`, and call `openAlert` again when needed. Each opening has its own promise and cleanup. |
| Localized `message`, title and Button appearance | Supply localized action labels, accessible name and authored CSS. Put the resolved plain message in `message`. |

Use the handle's `close()` for controller-driven dismissal with the same veto as authored actions. A direct `dialog.close()` produces the `native` reason. Test for `action === "ok"` before committing a destructive operation. [Alert](alert.md) documents typed results, aborted opening and exact hook order.[^legacy-alert][^alert][^page]

## Migrate contextual messages

| 1.x workflow | 2.0 call |
|---|---|
| Input tooltip or message beside an element | Author an adjacent region and bind it with `bindMessage`. For an input, point `aria-describedby` to the message content's unique ID. Keep Form's validation error markup in its own region. |
| Window or element message placement | Bind a region in the document or the relevant element layout. Author its positioning and styles in CSS. Use [Alert](alert.md) when the workflow needs modal confirmation. |
| `msg` and `vars` | Call `show(textOrLines, { values })` for a string or several lines. Supply `{0}` and other indexed placeholders in the text. Interpolation keeps values literal. |
| Rich `html: true` message | Move passive formatting into a local authored `<template>` and pass it to `show`. Put runtime substitutions in its text nodes. |
| `input.displayTimeout` | Pass `timeout` explicitly in milliseconds. To keep the former shipped duration, pass 7000. The remainder pauses while focus or the pointer is inside the message region. |
| Replace or remove the current message | Call `show` again to replace it. Use the returned dismissal, an authored `data-message-dismiss` action or `clear()`. Dispose the binding through the CVC owner to restore the original markup. |
| Element overlay blocking | Pass a separate `{ block: target }` to `bindMessage`. Message applies native inert input blocking to that scope during the presentation. Keep the message and its dismiss action outside the blocked subtree. |

Pass localized strings and write descriptive action names in the authored layout. [Message](message.md) describes the passive markup allowed in templates, release order and keyboard focus.[^legacy-alert][^message][^form]

## Migrate retained dialogs

| 1.x workflow | 2.0 call |
|---|---|
| `modal: false` for an interactive tool panel | Author a `<dialog>` and call `bindDialog(dialog, { modal: false })`. The controller attaches the panel's actions to its authored controls. |
| `hide()` and later `show()` on the same dialog | Use the `DialogHandle` methods. They reuse the authored elements and edits. Reopening clamps retained movement to the current viewport, and native focus can adjust scrolling. |
| `remove()` at teardown | Call `dispose()` to close and release the binding. Remove the authored shell through its application owner when it has reached the end of its lifetime. |
| `draggable` and title movement | Mark a named `type="button"` control in the title with `data-dialog-move`. Pointer drag and focused arrow keys share the same viewport bounds under [Dialog's layout coordinate requirements](dialog.md#move-and-scroll). |
| `top`, `left`, `width`, `height` and dynamic positioning | Author placement and size in CSS. Dialog constrains its retained movement on viewport or dialog size changes. |
| `alwaysOnTop` | Native modality places a modal dialog in the top layer. Use authored position and stacking rules for nonmodal panels. |
| `windowScrollLock` and scrollable dialog content | Author a scrollable area and mark it `data-dialog-scroll` to contain vertical wheel input. Application CSS defines any document scrolling policy. |
| `saveMemory` | Keep the authored shell for reopening. Scope and release the application's temporary inputs in the controller. |

[Dialog](dialog.md) holds the shell claim through hiding and releases it on disposal. Use a separate authored shell for simultaneous Dialog, Alert or Popup openings.[^legacy-alert][^dialog][^page]

If an Alert or Popup used application width and height functions, call those functions before each opening and apply their result to the authored shell. Use the Popup's `onOpen` for measurements that require an already visible page.[^reconciliation][^popup-lifetime]

## Migrate reusable popups

Use `bindPopup(dialog, definition, { preload: true })` to start loading and initializing a CVC page while hidden. The default retained lifetime replaces `closeMode: "hide"`. Set `lifetime: "recreate"` for a new controller on each opening. A URL or factory provides fresh markup for recreation. Pass fixed controller input separately from `openData` and `closeData`. Replace a string-named controller method with a typed `onOpen` callback and pass application caller data explicitly.[^legacy-ui][^popup-lifetime][^page]

Put code that depends on visible geometry in `onOpen`. `onLoad` runs while hidden after preloading and after `onOpen` on a cold opening. Use `beforeClose` for work that must run before hiding or can veto closure. `onClose` and `result` follow closure and cleanup. An authored close button can call the current opening's `close(data)`. Retained asynchronous work captures that opening's publisher and abort signal. See [Popup](popup.md#reusable-popup) for the data and lifecycle contract.[^popup-lifetime]

## Migrate tab activation and overflow

Give each authored tab a keyed prepared entry with `prepare: mount => mount(definition, input)`. Use `preload: true` for hidden initialization and `lifetime: "recreate"` for stateless visits. Choose `initial` explicitly or mark one enabled entry `active: true`. Choose a random enabled initial key in application code when needed. Pass activation arguments to `select(key, data)` and replace named opening methods with typed `onOpen` callbacks. Carry controller or opener data in the instance input or selection data.[^legacy-ui][^tabs-policies][^page]

Use `suppressInitialActivate` for `blockOnActiveWhenCreate`. It suppresses the initial `onActivate` without removing the first page's load or open callbacks. Call `setDisabled` to reconcile the selected tab and focus. Replace `tabScroll` with an authored `data-tab-scroll` region and optional first and last controls. CSS sets the local size and overflow. See [Tabs](tabs.md) for callback order and teardown.[^tabs-policies]

## Migrate Tree identity and selection

Put the old display `key` in an authored `data-tree-label` with a `data-field`. Return the old `val` in the Tree's typed `key` callback. A parent callback returns the matching domain key, or `null` for a root. Map an old `level === 1` marker there. Look up the selected business key with `selectedKey()` and activate one with `selectKey()`. Use `selected()` for the stable Rows identity.[^legacy-ui][^tree-selection][^rows]

Use `folderSelectable: false` for leaf-only selection. Use `onActivate` for repeated selectable actions and access to the actual node element before selection. Use `onSelect` for committed changes and clearing. Replace legacy `expand()` and `collapse(true)` with `expandAll()` and `collapseAll({ openFirstRoot: true })`. See [Tree](tree.md) for focus and data-mutation behavior.[^tree-selection]

Author one native checkbox marked `data-tree-check` on each repeated node. Use `setChecked(id, checked)` for a branch action, `checkedIds("leaves")` for checked work items, and `checkedIds("all")` when mixed ancestors matter. Keep selected detail rows separate from the checked work set. Move old per-item check callbacks to `onCheck` and use its scoped checked leaf IDs directly.[^tree-selection]

## Migrate DatePicker period controls

Use a named authored calendar and `mode: "month"` for a standalone `monthonly` picker. Author the month panel for month selection, and keep year and month navigation separate from committing a value. A labelled single select with `data-date-year` can keep the year choices from the old screen. For an editable field, mark `data-date-input` or `data-date-input="month"`, then pass `dateEditor: { dialog }` to the binding. Configure inclusive date bounds and `holidays.once` or `holidays.recurring` in the application. See [DatePicker](datepicker.md) for compact raw values, keyboard opening and the authored controls. The [period regression](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/browser/date-period.spec.ts) shows both direct navigation and restoration of the original year choice on disposal.[^date-editor][^period-recipes]

# Verify

In the [archived example checkout](https://github.com/bbalganjjm/natural_js/tree/7a3be74487a53a98124739790d4d8ab395c62703), run the focused browser spec for the migrated workflow from the demo table. Use the installed JS and TypeScript consumer check to verify imports from the packed package.[^package][^employee-test][^containers-test]

```sh
npm run test:consumers
npm run test:browser -- tests/browser/m4-screen.spec.ts tests/browser/m7-screen.spec.ts
```

In M4, a valid save sends only the changed raw rows matching `examples/vite/m4/expected-save.json`; invalid visible or hidden drafts send no save request, and closing during delayed work leaves no late update. In M7, Popup result/cleanup and keyed Tabs work in two authored layouts with two live workspaces. The regular browser checks exercise executable workspace TypeScript screens; `test:consumers` checks packed JavaScript and TypeScript imports, while `test:packed-browser` exercises a separate installed CVC/Form/Grid browser screen from an exact tarball.[^employee-test][^containers-test]

# Pitfalls

For legacy runtime HTML diagnostics, set `PageDefinition.inspectHtml` to a [configured inspector](html-inspection.md). Select the lexical migration rules and add named application rules for app-specific checks. Use `onFinding` for diagnostics, `exclude` for exact text fragments and `abortOnError: true` to stop a fetched view on `Blocker` or `Critical`. Use the report's source URL and line for the raw HTML. Move controller code into explicit ESM modules and use their source maps for executable-code debugging.[^html-inspection][^page][^omissions]

- `read()` on a row-bound Form excludes invalid drafts, so a plausible record from `read()` is not evidence that save may proceed. Check `validate()` and changed rows, including off-page ones.[^form][^employee]
- `Rows.replace()` gives new IDs and clears prior changes; keep durable business identifiers in `value`, and never send store-local IDs as business keys.[^rows]
- `mountPage` does not run scripts embedded in fetched HTML. Move controller code into an ESM module, and keep repeated markup free of fixed IDs. It rejects duplicate IDs and unsafe executable HTML.[^page]
- A Popup result settles after close and cleanup. Await `result` before reopening its dialog; pass a fresh view factory or URL when a definition can be mounted more than once.[^page][^containers]
- Check built-in rule arguments and documented 1.x differences in [Form](form.md) and [Rules](rules.md) before copying a declaration. Put intentional overrides in the binding's `RuleSet`.[^form][^rules]

# Next

For add, move and copy, resolve a target RowId from the intended view before passing `beforeId` to `rows.add`, `rows.move` or `rows.copy`. Omit the anchor to put an item at the end. Use `rows.append` for clean loaded rows and generate a unique business key when an inserted copy needs one. See [Rows](data.md) for order, received checkpoints and the exact save projection.[^rows]

After all required features, the [M13 review and remediation gate](../governance/release-archive.md#m13-review-plan) precedes personal testing and separately requested release work.

Use [page](page.md), [Rows](data.md), [Form](form.md), [communication](comm.md), [Popup](popup.md), and [Tabs](tabs.md), [Documents](documents.md), and [Notify](notify.md) for exact signatures. For a narrower implementation start, inspect `examples/vite/m4/employees.ts` and `examples/vite/m7/main.ts`; their authored views and focused tests show the entire working routes.[^employee][^containers]

The [shared value callback guide](value-callbacks.md) defines the common native replacement, phase, cache, focus and reentry boundary. Whole Form observers do not automatically fan out to Grid/List rows; their existing row/completion owners remain distinct.[^form][^grid][^list]

[^tree-selection]: Typed Tree identity, authored selection and cascaded checks
[^legacy-screen]: Preserved 1.x search, grid, detail, and save example
[^legacy-comm]: Preserved 1.x page loading and request serialization
[^legacy-ui]: Preserved 1.x Form, Grid, Popup, and Tab behavior
[^legacy-pagination]: Preserved 1.x page sets, navigation info and bind callbacks
[^pagination]: Controlled page requests, fixed sets and quiet updates
[^legacy-button]: Preserved 1.x Button state, setup and visual options
[^button]: Bound action availability and owned setup
[^legacy-alert]: Preserved 1.x modal messages and confirmation callbacks
[^alert]: Authored modal confirmation, dismissal and cleanup
[^message]: Authored contextual content, expiry and block ownership
[^dialog]: Authored retained Dialog and movement controls
[^popup-lifetime]: Reusable Popup opening and instance lifetimes
[^tabs-policies]: Prepared Tab policies and activation callbacks
[^legacy-data]: Preserved 1.x data sync and rule dispatch
[^package]: Implemented 2.0 ESM package entries
[^page]: Page definition, scoped root, output, and lifecycle
[^html-inspection]: Scoped runtime HTML rule and finding policy
[^rows]: RowId, changes, and immutable row values
[^omissions]: Explicit approval of exactly five workflow omissions
[^xhr]: Application-only native employee sender
[^comm]: Explicit request payload, decoder, and cancellation
[^ui]: Public UI bindings and rule types
[^choice-mutations]: Native and generated choice mutation and reset witnesses
[^choice-owners]: Form and repeated choice mutation ownership witnesses
[^date-editor]: Shared dialog attachment, field identity, callbacks and cleanup
[^form]: Form fields, drafts, and validation
[^joined-grid]: Actual scoped Grid instance lookup and connected behavior
[^grid-recipes]: Authored search reset, numeric column selection and late field browser cases
[^grid]: Grid row field dispatch and validation
[^viewport]: Measured Grid viewport, anchoring and cleanup
[^viewport-browser]: Viewport logical scopes, typed paste and lifecycle regressions
[^blocks]: Authored logical row blocks and native adjacent merging
[^blocks-browser]: Multi-row identity, logical paste, merging and native geometry regressions
[^list]: List row field dispatch and validation
[^native]: Shared native value, display and constraint contracts
[^render]: Explicit field rendering without HTML string evaluation
[^controls-browser]: Native groups, validation timing, display and isolation regressions
[^rules]: Private declarative rule dispatch
[^core-workflows]: Executed legacy core workflows with their application-owned policies
[^scoped-lookup]: Page-scoped heterogeneous handle lookup and cleanup
[^input-mask]: Stateful manual generic and numeric masks
[^formats]: Retained formatter and internal mask/date operations
[^validators]: Retained validators, equalTo, and byte rules
[^employee]: Runnable search/list/detail controller and save flow
[^employee-runner]: Runnable employee page mounting
[^employee-view]: Authored employee screen markers
[^containers]: Runnable main, Popup, and keyed Tab page flow
[^containers-view]: Authored dialog and Tab markup
[^employee-test]: Search, validation, payload, and cancellation browser checks
[^containers-test]: Popup and Tab browser checks
[^format-test]: Retained formatter catalog and mask/date checks
[^validator-test]: Retained validator catalog, byte, and equalTo checks
[^rules-test]: Declarative dispatch and combined-name checks
[^scroll-example]: Page-owned native wheel boundary composition

[^data-projections]: Executed source sharing, normalization and configured wire projection

[^source-hooks-browser]: Per-own-key observation, field assignment and retry regressions

[^source-app-browser]: Application attempted writes, composition and current-selection recipes
[^documents-sdi]: Authored SDI, typed metadata and native History restoration
[^document-retention]: Document capacity, retained-state eviction and authored overflow
[^document-bulk-menu]: Authored document menu, bulk-close refusal and confirmed navigation
[^document-requests]: Scoped Documents request progress, cancellation and authored busy controls
[^legacy-document-requests]: Preserved Documents request filters, indicator, exclusions and callbacks

[^grid-reconciliation]: Exact Grid surface, dynamic, contract and original acceptance evidence
[^reconciliation]: Accepted legacy workflow dispositions and executable witnesses
[^control-recipes]: Server page ranges, Select occurrence identity and List save recipes
[^shell-recipes]: Document load ownership and authored close notifications
[^period-recipes]: Authored year and month controls, bounds and restoration
