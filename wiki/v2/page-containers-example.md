---
type: Example
title: CVC pages in main content, Popup, and Tabs
description: One picker PageDefinition shares Rows across main content, Popup, and People and Preview Tabs in two authored MDI layouts.
tags: [ui-shell, cvc, example, accessibility]
status: draft
sources:
  - id: lifetime
    resource: ../../tests/browser/page-lifecycle.spec.ts
    title: Typed two-parent metadata and complete page disposal witnesses
    git_blob: 2fabdc9550aaa43db734a8fbbb1cb10d1f276403
  - id: loading
    resource: ../../tests/browser/page-loading.spec.ts
    title: Communicator HTML loading across all four containers and owned hosts
    git_blob: 012acb1c6b531e8cb644da7c5cd95f27c57bc804
  - id: page
    resource: ../../src/page/index.ts
    title: Shared PageDefinition loading and lifetime owner
    git_blob: efa4076418c64621206648888d3d214d186caec7
  - id: controller
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m7/main.ts
    title: Shared page definition and container ownership
    git_blob: 96e37e19f8596b57caffe0845a121b2c626db875
  - id: side
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m7/side.html
    title: Authored side-by-side layout
    git_blob: 0ea08c34a50524406eaffde2a550f4fc39be5de3
  - id: stack
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m7/stack.html
    title: Authored stacked layout
    git_blob: 587c20e109977fc12a091d84248f8d80f3526daf
  - id: base-css
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m7/base.css
    title: Authored dialog and tab layout at narrow viewports
    git_blob: 87005c54e21b878e55ab49abe5a247e1b3c1fa4e
  - id: browser
    resource: ../../tests/browser/m7-screen.spec.ts
    title: Cross-container and MDI browser checks
    git_blob: 2904228d8f2af00941b5a9bffa4d76f8ecf5a00f
generated: { by: codex/gpt-6, at: 2026-12-05T10:33:35Z }
---

The M7 Vite example mounts one picker `PageDefinition` independently in main content, a native dialog Popup, and the People and Preview Tab panels. A caller-owned `Rows` store shares the selected person across two authored MDI layouts without repeated DOM IDs.[^controller][^side][^stack]

# Scenario

In the [archived example checkout](https://github.com/bbalganjjm/natural_js/tree/7a3be74487a53a98124739790d4d8ab395c62703), run `npm run example` and open `/m7/side.html` or `/m7/stack.html`. Open another workspace to keep two MDI instances alive, choose a person in each container, switch among People, Help, and Preview, and use Preview's picker button to choose through that workspace's Popup.[^side][^stack][^browser]

# Components used

| Component | Role |
|---|---|
| `mountPage` | Independent controller instances for main content and the People and Preview Tab pages. |
| `createRows` | Caller-owned shared selection data across picker page instances and workspaces. |
| `openPopup` | One native dialog opening, choice result, and cleanup. |
| `bindTabs` | Keyed People, borrowed inline Help, and Preview pages with manual activation. |
| Native `<dialog>` | Authored modal for the plain Dialog case. |

# View

`examples/vite/m7/side.html` places main content before Tabs; `stack.html` reverses the order. Each authored screen has a main host, three keyed Tab buttons and panels, an alert region, a connected native dialog with a direct `[data-page-host]`, and a picker view template. The Preview panel keeps an empty `[data-preview-host]` for its page and a separate authored `[data-preview-output]` for results. The CSS files define two different layouts; the framework creates no layout or theme. All data markers can repeat when another workspace is cloned because they are scoped to its root. Tabs generates document-unique IDs only for ARIA references. Shared authored CSS lets Tabs wrap and constrains tall dialogs to an internally scrollable viewport area; the framework supplies focus behavior, not the layout.[^side][^stack][^base-css][^controller]

# Controller

`examples/vite/m7/main.ts` defines the picker once. Its view factory clones the authored picker template into a fresh root. The application creates one `Rows<{ selected: string }>` store and passes it to every picker mount. The controller uses the CVC signal for event listeners, subscribes to shared selection updates with `own` for cleanup, and emits a picked person through `output`. Main, People Tab, and Preview Tab each mount that definition with independent inputs and subscribe to output; Popup receives the same definition and awaits its result. The Help Tab borrows its prewritten inline root without shared Rows. A choice returned by the Popup opened from Preview also updates Preview's authored output. Each workspace owns its main page, Tabs handle, Popup opening, and event controller, and releases them before removing its root. Explicit removal returns focus to the external Add screen button; expected `AbortError` from canceled main or Tab readiness is not reported as an application failure.[^controller][^browser]

# How it works

The People and Preview Tab picker buttons open the same workspace's Popup while their Tab page remains mounted. A Popup choice opened from Preview appears in both the Popup output and Preview's authored output. Arrow keys move Tab focus without selecting; Enter or Space activates the focused page. Switching away deactivates a page; returning reactivates its retained controller. Popup result completion waits until its dialog is closed and its page is released, so a later opening can use the same host. A second workspace repeats the markers but gets different page instances and ARIA IDs. A choice in either workspace changes the shared Rows value and updates every mounted picker, while Page output remains local to its own container.[^controller][^browser]

# Variations

For a server-authored view, replace the picker factory with a `URL`; keep the same controller and use a separate mount for each container. An optional captured loadHtml(url, signal) can call the application communicator with a text decoder. The same complete definition works in main content, Popup, Tabs and Documents; containers add no second loader. Actual loader witnesses observe prepared headers and transformed text in all four containers.[^loading][^page]

For destination/add operations, create one application-owned child host per page. To retain the old page until a candidate is ready, stage the candidate in a separate connected hidden/inert host, then retire the old handle. Candidate IDs must be absent or document-unique. Candidate ready already includes activation before reveal; old cleanup is a commit boundary, not rollback. The application disposes failed or superseded candidate handles and removes their child hosts; a PageHandle does not remove its caller-owned host. Existing in-place reload removes its previous instance before loading, so it has a different retention policy.[^loading][^page]

Additional caller capabilities, opener elements, parent/request values and scope context belong in concrete typed input or closures. Register child disposal and output unsubscription with the parent PageContext before awaiting readiness. Guard direct parent capabilities with its signal; page output independently enforces the child active/current/canceled lifetime. The lifecycle witnesses exercise Popup and Documents under two separate parents without a global controller or metadata registry.[^lifetime][^page]

A borrowed `HTMLElement` view can be mounted in one live container at a time. A plain Dialog needs only authored `<dialog>` markup and native `showModal()`/`close()`.[^controller]

# Pitfalls

The example's `find` helper is local application code, not a Natural-JS selector API. Shared `Rows` belongs to the application and is disposed on page unload; per-page subscriptions are released by `context.own`. When adding a Tab, add a keyed button and panel to both HTML layouts, a matching factory in `main.ts`, and focused tests in `tests/browser/m7-screen.spec.ts`. Keep the factory-view page host empty and put authored results in a separate element inside the panel. Keep authors' CSS and labels intact. Close a workspace through its handles before removing its DOM root.[^controller][^browser]

# Related

[Popup](popup.md), [Tabs](tabs.md), and [the page runtime](page.md) define the public contracts. [The employee example](employee-example.md) exercises Rows/Form/Grid data binding; this example focuses on page containers.

[^lifetime]: Typed two-parent metadata and complete page disposal witnesses
[^loading]: Communicator HTML loading across all four containers and owned hosts
[^page]: Shared PageDefinition loading and lifetime owner
[^controller]: Shared page definition and container ownership
[^side]: Authored side-by-side layout
[^stack]: Authored stacked layout
[^base-css]: Authored dialog and tab layout at narrow viewports
[^browser]: Cross-container and MDI browser checks
