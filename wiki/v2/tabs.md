---
type: UI Component
title: bindTabs
description: Bind authored keyed tabs with CVC preload, activation data, disabled state and local scroll.
tags: [ui, tabs, cvc, accessibility]
status: draft
symbols: [bindTabs, TabHandle]
sources:
  - id: entry
    resource: ../../src/ui/index.ts
    title: Public Tabs exports
    git_blob: 9b5ac17dce9f917d3e161e47c4e9c81760292635
  - id: tabs
    resource: ../../src/ui/tabs.ts
    title: Tabs lifecycle and ARIA binding
    git_blob: 3602409f2d60d5f1c34e535b27a50223b8608106
  - id: page
    resource: ../../src/page/index.ts
    title: Shared CVC page runtime
    git_blob: efa4076418c64621206648888d3d214d186caec7
  - id: coordinator
    resource: ../../src/ui/tab-pages.ts
    title: Private shared page-tab transitions and keyboard helpers
    git_blob: f710e2619d79fbef8028a98f30e2e3610e25d520
  - id: scroll
    resource: ../../src/ui/tab-scroll.ts
    title: Authored scroll region geometry and pointer ownership
    git_blob: ef451fed3d43de7225f3ac06e9cf8f7c2b6c39e7
  - id: policies
    resource: ../../tests/browser/tabs-policies.spec.ts
    title: Activation preload disabled focus and scroll regression cases
    git_blob: 28e6801c34c11f0ee9789b63f4f8b8ee3c98f3f5
generated: { by: codex/gpt-6.2-sol, at: 2026-12-04T09:14:31Z }
verified:
  - { by: codex/gpt-6.2-sol, at: 2026-12-04T09:14:31Z }
---

`bindTabs` connects authored tab buttons and panels by matching keys. It lazily mounts or preloads CVC pages and retains or recreates controllers according to each entry's policy. Authors supply the layout, labels and styles.[^tabs][^page]

# Quick start

```html
<section data-tabs>
  <div role="tablist" aria-label="Workspace">
    <button type="button" role="tab" data-tab="people">People</button>
    <button type="button" role="tab" data-tab="help">Help</button>
  </div>
  <section role="tabpanel" data-panel="people" hidden></section>
  <section role="tabpanel" data-panel="help" hidden></section>
  <p data-tab-error role="alert" hidden></p>
</section>
```

```ts
import { mountPage } from "@bbalganjjm/natural_js/page";
import { bindTabs } from "@bbalganjjm/natural_js/ui";

const root = document.querySelector<HTMLElement>("[data-tabs]")!;
const tabs = bindTabs(root, {
  initial: "people",
  pages: {
    people: host => mountPage(host, peopleDefinition),
    help: host => mountPage(host, helpDefinition)
  }
});
await tabs.ready;
await tabs.select("help");
```

A URL or fresh-root factory definition can be reused in another Tab, main content, or Popup. A borrowed inline view belongs to only one live page and stays in its panel after disposal.[^page][^tabs]

# Constructor

`bindTabs<Data>(root, options)` returns a `TabHandle<Data>`. Use a connected `[data-tabs]` root, one named `[role=tablist]`, matching `button[type=button][role=tab][data-tab]` and `[role=tabpanel][data-panel]` keys, and one `[data-tab-error][role=alert]`. The `pages` keys match the authored keys exactly. A legacy-style factory returns a page with `ready`, `activate`, `deactivate` and `dispose` and includes its first activation in `ready`. The prepared entry form separates initialization from activation. A factory that activates as part of `ready` calls `onLoad` when its `ready` resolves.[^entry][^tabs][^page]

| Option | Default | Meaning |
|---|---|---|
| `initial` | Enabled `active` entry or first enabled button | Explicit first key must be enabled. With no enabled key, the initial selection is empty. |
| `pages` | — | Keyed page factory or prepared entry for every authored tab. |
| `onLoad({ key, button, panel })` | — | Runs once per successful page initialization, including hidden preload. |
| `onActivate({ key, button, panel, data })` | — | Runs after CVC activation and before the requested selection commits. |
| `suppressInitialActivate` | `false` | Suppresses the initial `onActivate` callback. The initial page still loads, activates and runs its `onOpen`. |
| `errorText` | `Tab could not be opened.` | Text placed in the authored alert region after a page transition fails. |

Invalid markup, duplicate authored IDs, unknown or disabled keys, and duplicate live binding raise `FrameworkError` with an API-specific code.[^tabs]

# Methods

| Member | Behavior |
|---|---|
| `ready` | Resolves when the initial page is active or when every tab starts disabled. Independent preloads can finish later. |
| `selected()` | Returns the visible selected key, including a target still loading, or `null` if no page could be activated. |
| `select(key, data?)` | Selects a keyed enabled tab and passes its activation data to the callbacks. A newer key or different data supersedes a pending activation. Selecting the current tab reveals it and leaves that activation in place. |
| `setDisabled(key, disabled)` | Writes the native button state and waits for the resulting selection reconciliation when needed. |
| `reveal(key)` | Brings a keyed button into the authored tab scroll region without selecting it or moving focus. |
| `dispose()` | Cancels pending work, disposes page handles and restores owned attributes and listeners. Repeated disposal is safe. |

# Prepared entries

```ts
const tabs = bindTabs<{ team: string }>(root, {
  initial: "people",
  pages: {
    people: { prepare: mount => mount(peoplePage, { directory }) },
    reports: {
      prepare: mount => mount(reportPage),
      preload: true,
      lifetime: "recreate",
      onOpen({ panel, data }) { showTeam(panel, data?.team); }
    }
  }
});
own(tabs.dispose);
await tabs.ready;
await tabs.select("reports", { team: "Engineering" });
```

The entry's `prepare(mount, host)` returns the page made by the supplied `mount(definition, input?)`. Supply fixed CVC input in `mount` and per-selection data in `select`. Set `preload: true` to initialize while hidden. The first selection shares a prepared page. `lifetime: "retain"` is the default. `"recreate"` disposes that controller after a successful departure or when a failed replacement cannot restore the disabled page. Set `active: true` on one enabled entry to choose the initial key without an `initial` override. Set `disabled: true` to disable an entry at binding. Each actual opening runs the entry's `onOpen` after `onActivate`. These callbacks finish synchronously. Put async controller work in the CVC lifecycle.[^tabs][^page][^policies]

Native button or fieldset disablement removes the tab from selection and roving focus. If the requested tab becomes disabled, the binder selects the next enabled key in authored order and wraps at the end. With no enabled keys it deactivates and clears the selection, preserving retained pages for reactivation. A selection moves focus from a focused tab button to its target and preserves existing focus outside the group.[^tabs][^coordinator][^policies]

# Events

| Event | Handler | Behavior |
|---|---|---|
| Native `click` on a tab button | Binder | Selects its keyed page; `this` follows the native event. |
| `Left`/`Right` or vertical `Up`/`Down`; `Home`/`End` | Binder | Moves focus among enabled tabs without activating them. |
| `Enter`/`Space` | Binder | Activates the focused tab. |

# Behavior

The binder pairs tabs by `data-tab` and `data-panel`, never by position. It adds document-unique IDs only when required for `aria-controls` and `aria-labelledby`, checks authored ID collisions, and keeps one tab in the page Tab sequence with roving `tabindex`. The selected tab has `aria-selected=true`, its panel is visible, and a loading panel has `aria-busy=true`. An empty panel receives `tabindex=0` so keyboard users can enter it.[^tabs]

Switching deactivates the prior page before revealing and activating the target. A retained page reactivates on revisit. A failed or canceled page is disposed so selection can retry. If a new page or its hook fails, the binder tries to restore the previous eligible page. Failed recovery shows the authored alert and leaves selection empty. A newer selection supersedes pending activation.[^tabs][^page][^coordinator]

Static Tabs and dynamic Documents share the private page transition, cache and keyboard helpers. One CVC runtime loads and activates their pages.[^coordinator][^page]

Selected panels receive a Tab stop when the binder finds no enabled, visible descendant Tab stop. Inactive and authored focus attributes remain owned by the shell lifecycle. Final Tabs disposal waits for in-flight page cleanup and preserves its rejection, including when cancellation interrupts initialization.[^tabs][^coordinator]

# Local overflow

Put `data-tab-scroll` on the authored tablist or a wrapper around it. Set its overflow and size in CSS. To add endpoints, place paired named `button[type=button]` controls marked `data-tab-first` and `data-tab-last` outside that region. The buttons use `aria-disabled` at the edges. Keyboard focus and selection reveal the target within that viewport, including RTL and vertical layouts. Desktop mouse drag scrolls past a movement threshold. Ordinary clicks still activate and touch uses native scrolling.[^scroll][^policies]

If the layout changes after binding, the scroll owner observes the authored viewport and updates the endpoint states. The application can change the width in CSS or in its layout code without scheduling a recalculation.[^scroll][^policies]

# Pitfalls

A custom TabPage whose pending operation never settles after `dispose()` can block later selections; use `mountPage` or implement the same cancellation contract. A borrowed inline page root must already be inside its Tab panel; it cannot be mounted simultaneously in a Popup. Page output while a Tab is inactive is ignored by the page runtime. The author supplies tab names, error region, visible focus styles, and panel content; this binder does not provide a theme or document-tab model.[^tabs][^page]

# Related

[Documents](documents.md) provides a dynamic keyed set with guarded close and explicit reload. [The page runtime](page.md) defines the lifecycle that Tab factories return. [Popup](popup.md) can mount the same fresh-root definition. [The page-container example](page-containers-example.md) shows two authored layouts. [The M7 plan](../governance/release-archive.md#m7-plan) records fixed Tabs scope.

[^entry]: Public Tabs exports
[^tabs]: Tabs lifecycle and ARIA binding
[^page]: Shared CVC page runtime

[^coordinator]: Private shared page-tab transitions and keyboard helpers
[^scroll]: Authored scroll region geometry and pointer ownership
[^policies]: Activation preload disabled focus and scroll regression cases
