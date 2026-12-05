---
type: UI Component
title: bindPagination
description: Connect authored page and set controls to controlled navigation and localized status.
tags: [ui, pagination, accessibility]
status: draft
symbols: [bindPagination]
sources:
  - id: server-browser
    resource: ../../tests/browser/legacy-control-workflows.spec.ts
    title: Real first page request, inclusive server ranges and stale cancellation
    git_blob: d6bb6898f7646dc1779e7147898b996ed76222b2
  - id: entry
    resource: ../../src/ui/index.ts
    title: Public page types and Pagination export
    git_blob: 9b5ac17dce9f917d3e161e47c4e9c81760292635
  - id: pagination
    resource: ../../src/ui/pagination.ts
    title: Pagination binding runtime
    git_blob: 2e630b02b0838894f64e0d08d81c2b97c0cc4e7a
  - id: windows-browser
    resource: ../../tests/browser/pagination-windows.spec.ts
    title: Page sets, focus, localization, and synchronized layout regressions
    git_blob: 39d4bffb7ad8a1f6219b1cb928c2975ed41cd429
generated: { by: codex/gpt-6.2-sol, at: 2026-12-04T00:44:45Z }
verified:
  - { by: codex/gpt-6.2-sol, at: 2026-12-04T00:44:45Z }
---

`bindPagination` connects authored buttons to a data view. A native activation requests a page. The application applies the request and confirms the resulting state with `set`.[^pagination]

# Quick start

```html
<nav data-role="pages" aria-label="Employee pages">
  <button type="button" data-page-prev-set>Previous set</button>
  <button type="button" data-page-prev>Previous page</button>
  <button type="button" data-page-template><span data-page-number></span></button>
  <button type="button" data-page-next>Next page</button>
  <button type="button" data-page-next-set>Next set</button>
  <output data-page-status></output>
</nav>
```

```ts
import { bindPagination } from "@bbalganjjm/natural_js/ui";

const root = document.querySelector<HTMLElement>('[data-role="pages"]')!;
const state = { page: 1, size: 20, total: 83 };
const pages = bindPagination(root, {
  state,
  windowSize: 3,
  onPage(request) {
    pages.set({ ...request, total: pages.state().total });
  }
});
```

# Constructor

`bindPagination(root, options)` returns a `PaginationHandle`. Give the HTML root at least one authored action or numeric button template.[^entry][^pagination]

| Option | Contract |
|---|---|
| `state: PageInput` | `page` and `size` are positive safe integers and `total` is a nonnegative safe integer. Pagination computes `pages` and clamps `page` to the last available page, or 1 when empty. |
| `onPage(request, event, navigation)` | Required callback for a native request. Receives the requested `PageRequest`, original event, and navigation for the proposed page. |
| `windowSize?: number` | A positive safe integer for fixed consecutive page groups. Omit it and the numeric range centers around the current page with up to five buttons. If the root has set actions, omission uses fixed groups of five. |
| `locale?: string \| (() => string)` | Optional BCP 47 locale for numbers. The default uses English digits. Numbers omit grouping separators. |
| `messages` | Optional message object or synchronous function returning one. See [Localize generated text](#localize-generated-text). |

| Marker | Meaning |
|---|---|
| `data-page-first`, `data-page-prev`, `data-page-next`, `data-page-last` | At most one authored button per action. Previous and next move one page. |
| `data-page-prev-set`, `data-page-next-set` | At most one authored button per action. Requests the first page of the adjacent set. The first and last sets disable the unavailable direction. |
| `data-page-template` | Optional one authored button for numbered buttons. Its subtree may not contain a fixed DOM `id`. |
| `data-page-number` | Optional descendant of the numeric template whose text becomes the page number. Without it, the button text becomes the number. |
| `data-page-status` | Optional status element. The default text is `Page X of Y` or `No pages`. Pagination adds `aria-live="polite"` if absent. |

Invalid state, window size, label configuration and markup raise `PAGINATION_STATE`, `PAGINATION_WINDOW`, `PAGINATION_LABELS` and `PAGINATION_MARKUP` respectively. Numeric templates with fixed IDs raise `DUPLICATE_ID`. A second live binding of the same root raises `PAGINATION_OWNED`. An invalid bind or update leaves the current authored view in place.[^pagination]

# Methods

| Method | Behavior |
|---|---|
| `state()` | Returns the current immutable `PageState`. |
| `navigation()` | Returns the frozen navigation info for the confirmed state. |
| `set(state, { windowSize }?)` | Confirms the new state and updates the range, labels and focus. Supplying `windowSize` changes the fixed group size. Calls no `onPage` callback. |
| `dispose()` | Removes generated buttons and the listener. Restores the authored template, disabled states, status child nodes and `aria-live`, and any owned root `tabindex`. Repeated disposal is safe. |

Reads and updates after disposal raise `PAGINATION_DISPOSED`.[^pagination]

# Navigation info

Both the confirmed `navigation()` snapshot and the candidate snapshot passed to `onPage` provide these fields.[^entry][^pagination]

| Field | Meaning |
|---|---|
| `windowSize` | Configured group size, or 5 when omitted. |
| `set`, `sets` | One-based group containing the page and total group count. Both are zero when empty. |
| `firstPage`, `lastPage` | Inclusive ends of the numbered range, even without a numeric template. Both are zero when empty. In centered mode the range can cross group boundaries. |
| `startIndex`, `endIndex` | Zero-based half-open row indexes. Use `records.slice(startIndex, endIndex)` with a caller-owned ordered sequence. Both indexes are zero when empty. |

With `windowSize: 3`, pages 4, 5 and 6 belong to set 2. The previous-set action requests page 1 and the next-set action requests page 7 when it exists.[^pagination][^windows-browser]

# Events

| Event | Handler | Behavior |
|---|---|---|
| Native button `click` | `onPage({ page, size }, event, navigation)` | Requests a different in-range page. The callback is captured once and called without an implicit receiver. The pager keeps its confirmed state until the application calls `set`. |

Binding and programmatic updates are quiet. Apply the initial page explicitly in the controller when startup should load data. A handled action prevents native form submission. A click that has already been canceled, a disabled control or the current page issues no request.[^pagination]

# Localize generated text

An optional `messages` object can supply `page(page)` for a numbered button's accessible name, `status(page, pages)` for the status, or `empty` for the empty status. The functions receive formatted number strings and return nonempty plain text. Omit a field to use its built-in English phrase. Keep the names of authored action buttons in the HTML.[^pagination][^windows-browser]

The binder captures literal policy and function references at construction. Pass a synchronous `locale` or `messages` provider that reads application state to change generated text on an existing binding. Call `pages.set(pages.state())` to redraw after updating that state. Each instance has its own policy.[^pagination]

# Behavior

Generated numbered buttons use the generated `aria-label` for their accessible name. Clones drop the template's `aria-labelledby`, and the original template retains that attribute. The current numbered button receives `aria-current="page"`.[^pagination]

An overlapping numbered button retains its DOM node. When a focused owned control disappears or becomes unavailable, focus moves to the current numbered button, an enabled authored action, or the pager root in that order. If application code directs focus outside the pager, Pagination leaves it there. Native buttons retain their keyboard behavior and authored CSS.[^pagination][^windows-browser]

# Pitfalls

A List or Grid filter can change `total` and clamp its page. Apply the request to the data view, then pass its resulting `PageState` to `set`. Apply the same request to both views if they share one pager. A server-backed controller updates the pager after receiving the accepted result. The binder owns the controls and navigation math. The application owns rows, requests and visual design.[^entry][^pagination][^windows-browser]

For a nonempty one-based inclusive server range, send `navigation.startIndex + 1` and `navigation.endIndex`. The latter is the exclusive zero-based end, capped at the known total. Start page one explicitly. Cancel a superseded request and confirm only the latest live result with the returned total. If a response makes the requested page invalid, resolve the clamped page before publishing its rows and pager state.[^server-browser][^pagination]

# Related

[Grid](grid.md) and [List](list.md) offer local page slices. [UI contracts](ui.md) defines `PageRequest`, `PageState`, and `PaginationHandle`.

[^entry]: Public page types and Pagination export
[^pagination]: Pagination binding runtime
[^windows-browser]: Page sets, focus, localization, and synchronized layout regressions
[^server-browser]: Page startup, server ranges and request ownership across navigation
