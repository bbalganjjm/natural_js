---
type: UI Component
title: bindDocuments
description: Bind keyed CVC documents to authored tabs or a single panel with typed metadata and guarded transitions.
tags: [ui, documents, cvc, accessibility]
status: draft
symbols: [bindDocuments, DocumentHandle]
sources:
  - id: shell-workflows
    resource: ../../tests/browser/legacy-shell-workflows.spec.ts
    title: Explicit remote request metadata and committed close notifications
    git_blob: d1fe330e6e4f13afc5e5f3ef4c05331a396576db
  - id: documents
    resource: ../../src/ui/documents.ts
    title: Authored document templates, keyed entries and close policy
    git_blob: ccfea2223f3969f5c0656eccfd7da860e9949696
  - id: pages
    resource: ../../src/ui/tab-pages.ts
    title: Private shared static and dynamic page-tab coordination
    git_blob: f710e2619d79fbef8028a98f30e2e3610e25d520
  - id: page
    resource: ../../src/page/index.ts
    title: Existing CVC page lifecycle
    git_blob: efa4076418c64621206648888d3d214d186caec7
  - id: browser
    resource: ../../tests/browser/documents.spec.ts
    title: Dynamic document browser checks
    git_blob: 153d53803a071dad845cb8c56f90f7f23a677cbb
  - id: sdi
    resource: ../../tests/browser/documents-sdi.spec.ts
    title: SDI replacement, metadata, transition guards and native History cases
    git_blob: 2e2e1f9644c8c56305586a8f033deebaffb90601
  - id: sdi-close-focus
    resource: ../../tests/browser/documents-sdi-close-focus.spec.ts
    title: External and empty-state focus after the last document closes
    git_blob: 5de137c2543c2dae9275458f5e67794916b3712b
  - id: scroll
    resource: ../../src/ui/tab-scroll.ts
    title: Shared tab overflow, focus reveal and scroll controls
    git_blob: ef451fed3d43de7225f3ac06e9cf8f7c2b6c39e7
  - id: retention
    resource: ../../tests/browser/document-retention.spec.ts
    title: Capacity, guarded retained-state eviction and authored overflow cases
    git_blob: 9086349f24a78f48b6be349d8ed8fd7ed7a113c3
  - id: bulk-menu
    resource: ../../tests/browser/document-bulk-menu.spec.ts
    title: Bulk-close snapshots, authored menu keyboard flows and confirmed navigation
    git_blob: 2a4bd75e0c76f06ebcb063a750966faae32c3f8b
  - id: requests
    resource: ../../src/ui/document-requests.ts
    title: Document-scoped request admission, accounting, cancellation and authored progress
    git_blob: f992edf3b16efa22e5d53257f1b97f6d53bf2c63
  - id: communication
    resource: ../../src/comm/index.ts
    symbol: createCommunicator
    title: Communicator request transport, response decoding and abort
    git_blob: 9fa5534fcaa71e390603e0523e3a415bd564d98c
    symbol_sha1: 9c20830f8e3a
  - id: requests-browser
    resource: ../../tests/browser/document-requests.spec.ts
    title: Concurrent and excluded requests, generation scope, reset and native progress
    git_blob: 80da5b8fdd4ad4af980b6c1161e13d2ce074e22f
generated: { by: codex/gpt-6.2-sol, at: 2026-12-04T09:14:29Z }
verified:
  - { by: codex/gpt-6.2-sol, at: 2026-12-04T09:14:29Z }
---

`bindDocuments` opens keyed CVC pages in authored document tabs (MDI) or a single authored panel (SDI). Use metadata and committed activation to connect the shell to application behavior such as browser History.[^documents][^pages][^page]

# Quick start

```html
<section data-documents>
  <div role="tablist" aria-label="Documents">
    <template data-document-tab-template>
      <span>
        <button type="button" role="tab" data-document-tab>
          <span data-document-title></span>
        </button>
        <button type="button" data-document-close>Close document</button>
      </span>
    </template>
  </div>
  <div data-document-items></div>
  <div data-document-panels>
    <template data-document-panel-template>
      <section role="tabpanel"></section>
    </template>
  </div>
  <p data-document-empty>No open documents</p>
  <p data-document-error role="alert" hidden></p>
</section>
```

```ts
import { mountPage } from "@bbalganjjm/natural_js/page";
import { bindDocuments } from "@bbalganjjm/natural_js/ui";

const documents = bindDocuments(root, {
  beforeClose: key => !hasUnsavedChanges(key) || window.confirm("Discard changes?")
});
await documents.open("employee:42", {
  title: "Employee 42",
  page: host => mountPage(host, employeeDefinition, { employeeId: 42 })
});
await documents.select("employee:42");
await documents.reload("employee:42");
await documents.close("employee:42");
await documents.dispose();
```

`root`, `employeeDefinition` and `hasUnsavedChanges` are application-owned values. A duplicate key selects its existing document. Call `update` to change its title or metadata. Close and reopen to replace its factory.[^documents]

For SDI, author the panel, empty state and alert. Pass `prepare` to let Documents prepare the CVC instance before activation.[^documents][^sdi]

```html
<section data-documents>
  <div data-document-panels>
    <template data-document-panel-template><section></section></template>
  </div>
  <p data-document-empty>Choose an employee</p>
  <p data-document-error role="alert" hidden></p>
</section>
```

```ts
import { bindDocuments } from "@bbalganjjm/natural_js/ui";

const documents = bindDocuments<{ employeeId: number }>(root, { mode: "sdi", beforeClose: mayClose });
await documents.open("employee", {
  title: "Employee 42",
  data: { employeeId: 42 },
  prepare(mount, _host, { document }) {
    return mount(employeeDefinition, { employeeId: document.data!.employeeId });
  }
});
documents.update("employee", { title: "Employee 42 · active" });
```

# Constructor

`bindDocuments<Metadata>(root, options?)` returns `DocumentHandle<Metadata>`. Supply a connected `[data-documents]` root containing separate panel, empty and error regions. `[data-document-panels]` contains only its panel template. Use `[data-document-empty]` for the empty state and `[data-document-error][role="alert"]` for failures.[^documents]

In MDI also author one named `role="tablist"` and a separate empty `[data-document-items]` host. The tab template has one wrapper with sibling native tab and close buttons and a text-only title marker inside the tab. The panel template contains an empty `role="tabpanel"` root. In SDI, use an empty `section` or an empty element with `role="region"` as the panel template root. Documents supplies its title as the panel name when the author provides none. Templates reject fixed IDs, executable content, inline event handlers and nested document binders.[^documents]

# Options

| Option | Default | Responsibility |
|---|---|---|
| `mode` | `"mdi"` | Use document tabs or select `"sdi"` for a single document panel. |
| `beforeClose` | Permit close | Return a boolean or a promise of a boolean for a close or SDI replacement. |
| `beforeActivate`, `beforeDeactivate` | — | Check an incoming or leaving document. The same hooks can be set on a descriptor. |
| `onActivate`, `onDeactivate` | — | Observe a committed transition. The same hooks can be set on a descriptor. |
| `maxTabs` | `0` | Limit MDI entries. Zero allows any count. |
| `maxStateful` | `0` | Limit MDI page instances retained after the switch and its cleanup finish. Zero allows any count. |
| `addLast` | `true` | Append new MDI entries. Pass `false` to insert at the front. |
| `beforeEvict`, `onEvict` | — | Guard or observe MDI page-state eviction. The same hooks can be set on a descriptor. |
| `requestProgress` | — | Optional `{ block, exclude, onChange }` for requests started through Documents. Set `block: true` to make the authored region inert while counted work is pending. The default is `false`. |
| `errorText` | Document could not be opened or closed. | Text for the authored error alert. |

One descriptor supplies `title` and exactly one factory. `prepare(mount, host, { caller, document, request })` returns the existing page handle produced by `mount(definition, input)` and is required in SDI. MDI also accepts `page(host, { caller, document, request })` for a ready/activate/deactivate/dispose handle. A direct `mountPage` factory includes initial activation in its ready phase. `data` supplies application metadata. MDI keeps an inactive page by default and disposes it after a successful switch when the descriptor uses `lifetime: "recreate"`.[^documents][^pages][^page]

Enable authored progress with `requestProgress: {}`. Put at most one native `progress[data-document-progress]` and one `[data-document-request-region]` in the same Documents shell. Blocking requires the region and keeps the progress outside it. Invalid progress configuration uses `DOCUMENT_PROGRESS`.[^documents][^requests]

Both limits accept nonnegative safe integers. A new MDI key at `maxTabs` rejects with `DOCUMENT_CAPACITY` before allocating its tab or page. An existing key can still select at capacity. The limits and tab insertion policy apply only to MDI.[^documents][^retention]

When the retained-state limit delays creation of an MDI entry, repeated opens of its key share the original promise and captured factory. This includes opens from a guard's cancellation callback. Once the entry exists, opening its key selects it.[^documents][^retention]

# Methods

| Member | Behavior |
|---|---|
| `open(key, descriptor, navigation?)` | Adds and selects the document or selects an existing key without consuming its new descriptor. |
| `select(key, navigation?)` | Selects an open key. A later selection can supersede pending work. |
| `selected()` | Returns the visible key or `null`. MDI can report a loading target. SDI reports the committed key. |
| `keys()` | Returns an independent readonly key array. SDI exposes its committed key only. MDI follows the current visual order and includes entries whose page failed or lost its retained page. |
| `metadata(key)` | Reads the frozen `{ key, title, data }` snapshot. The application owns its data value. |
| `update(key, patch)` | Changes the title or replaces data in a new snapshot. Use `{ data: undefined }` to clear data. The current controller and input stay intact. |
| `close(key)` | Runs the guard. Resolves `false` for a refusal and `true` after removal or for an absent key. Repeated in-flight closes share the operation. |
| `closeAll({ keepActive }?)` | Closes the current entry snapshot through `close` and returns frozen `closed` and `refused` arrays. Pass `{ keepActive: true }` to retain the currently selected entry. |
| `stateful(key)` | Reports whether the entry currently has an owned page instance. |
| `evictState(key)` | In MDI releases the page, keeps the entry and returns `true`. A refusal returns `false`. An MDI entry with no page resolves `true`. A committed SDI entry resolves `false`. |
| `request(communicator, options)` | Sends an explicitly shell-owned request. Its progress events have `key: null`. The factory's `request` accepts the same arguments and captures its own document key. |
| `requestState()` | Reads the frozen snapshot for the latest batch. A shell tracks requests through these entry points even when it has no progress markup. |
| `resetRequestProgress()` | Clears the snapshot and restores authored progress. Live calls keep their own promises and signals. Their later terminal results leave the new batch unchanged. |
| `reload(key, navigation?)` | Runs transition guards and recreates the page from the existing factory with current metadata. |
| `dispose()` | Aborts owned work, disposes pages, removes generated nodes and restores authored state. Repeated calls share cleanup. |

Pass `{ source: "menu" }` or another application string in `navigation`. Unknown keys use `DOCUMENT_KEY` and a permitted close blocks new work with `DOCUMENT_CLOSING`. A transition guard can refuse with `DOCUMENT_VETO`. Invalid guard results use `DOCUMENT_GUARD`. Superseded work rejects with `AbortError`. Operational calls after disposal use `DOCUMENT_DISPOSED` and the current key and key list become empty.[^documents][^pages]

# Events

| Handler | Context and order |
|---|---|
| `beforeDeactivate(context)`, `beforeActivate(context)` | For each phase the shell runs first and the relevant entry runs second. The leaving phase precedes the incoming phase. Receive `{ caller, document, related, reason, source, signal }` and return `false` to refuse. A true or undefined result allows the phase. A promise is supported. |
| `onDeactivate(context)`, `onActivate(context)` | Use the same ordering after a successful commit. Receive the same context without `signal` and finish synchronously. `caller.selected()` returns the committed target at this point. |
| `beforeEvict(context)` | The shell runs before the evicted entry. Receive `{ caller, document, incoming, signal }`. Return false to refuse, true or undefined to allow, or a promise of either. |
| `onEvict(context)` | After successful page disposal, observe the same context without `signal`. The shell runs before the entry. Finish synchronously. |
| `requestProgress.exclude({ key, url })` | Return true to send without affecting progress, events or blocking. The string URL is captured before communicator preparation. The request retains the same scope and signal. |
| `requestProgress.onChange(state, event)` | Receives frozen snapshots in transition order after the current progress and region attributes render. The first counted request emits `start` and further arrivals emit `add`. Each counted terminal result emits `success`, `error` or `abort`. These events include the captured `key` and `url`. An `error` also carries `cause`. A `reset` event contains only its phase. During a reentrant update the DOM can already reflect a newer snapshot. Reset retires pending notifications from the previous accounting generation. Documents reports observer failures independently of the request result. |

Transition hooks use ordinary function calls. `document` is the metadata of the entry for that phase and `related` is the other metadata snapshot or `null`. Reasons are `"open"`, `"select"`, `"reload"` and `"close"` for the next selection after closing. Selecting an already active key does not emit another commit.[^documents][^pages][^sdi]

# Behavior

The original templates stay in place. In SDI, the binder clones the authored panel and uses the document title as its accessible name if the author supplied none. In MDI, each entry clones a tab wrapper and panel, allocates document-unique tab, title and panel IDs, writes the title as text and connects ARIA references. Only the tab buttons belong to the tablist through aria-owns. Generated sibling close buttons stay outside its logical children. The binder restores the original role and ownership attributes on disposal. With no entries, MDI uses the named list as a group. Opening an entry restores the tablist and its authored orientation.[^documents]

Exactly one tab has roving `tabindex`. Native close buttons stay accessible in the separate item host. Left/Right, or Up/Down for vertical orientation, and Home/End move focus. Enter/Space selects and Delete uses the same guard as the native close button. A permitted selected close prefers the next tab in order, then the previous tab. When the last focused document closes and focus falls to the document body during disposal, Documents uses an available control in the authored empty state or its container. A controller that focuses an external control during disposal keeps that focus.[^documents][^sdi-close-focus]

SDI keeps the current document through replacement authorization and preparation. The coordinator deactivates the current page before the target activates. If target activation fails, the previous instance can reactivate. If recovery loses that instance, SDI clears its key and shows the authored empty state. Successful commit switches the public key and retires the old page. A newer open cancels the pending candidate. A repeated open of the pending key returns the same promise, including from a cancellation callback. MDI uses the same coordinator and restores the previously committed selection if a superseding guard refuses after an interrupted transition. A failed or canceled page handle is released, and an MDI entry can retry with `select`.[^documents][^pages][^page][^sdi]

Guard rejection or failure leaves the entry intact. Binder disposal cancels a pending guard promptly, even if the application promise never settles. Closing an uncommitted SDI candidate cancels its preparation and preserves the committed entry when recovery succeeds. A canceled candidate's cleanup failure keeps its original rejection while the shell restores the previous page when possible. Repeated closes of the same key share one promise through cancellation and cleanup. Permitted close removes DOM after page cleanup. Final disposal waits for page cleanup, including concurrent close or reload removals. If SDI loses its prior generation during reload or recovery, the binder clears the stale key and shows the authored error. It transfers owned focus after the old page's cleanup, including when a committed observer fails. If the application moved focus elsewhere, the binder preserves it. Cleanup preserves the first rejection value, including null or undefined.[^documents][^pages][^sdi]

At the retained-state limit, MDI asks to evict the least recently activated page before preparing an uncached target. `beforeEvict` receives the incoming key. A refusal rejects with `DOCUMENT_VETO`. When the target activates, Documents announces the committed selection and then awaits release of the authorized page. A cleanup failure can reject the operation after that commit. A failed or superseded preparation leaves the previous cached page available. An outgoing `lifetime: "recreate"` page frees its own slot.[^documents][^pages][^retention]

An explicit `evictState` passes `incoming: null`. It keeps the tab, metadata and empty panel wrapper. Evicting the active document clears selection and shows the empty state. After approval, Documents checks whether the evicted panel owns focus. It restores that focus to the tab unless the application moved it elsewhere during cleanup. Selecting the retained entry prepares a fresh page. Use `close` to remove the entry and run its close guard.[^documents][^pages][^retention]

Closing a pending MDI open cancels its admission. The close guard applies only to existing documents. Repeated closes share the same promise. An open of the pending key during that close rejects with `DOCUMENT_CLOSING`. If an interrupted switch left the committed page inactive, Documents restores that retained page while the close still owns the transition. Failed reactivation leaves the empty state and shows the authored alert. The staged close keeps its own result or cleanup error. A removed page stays closed and a newer selection continues.[^documents][^pages]

In a bulk close Documents visits captured entries in visual order and closes the selected entry last. A refusal leaves that entry open and the batch visits the remaining entries. An error rejects the call after preserving any completed closes. An entry replaced under the same key after the snapshot stays outside the batch. `keepActive` preserves the selection captured when `closeAll` starts.[^documents][^bulk-menu]

For MDI overflow, place the tablist and item host in the same authored `[data-tab-scroll]` region. Size it and set overflow in CSS. Optional paired named `[data-tab-first]` and `[data-tab-last]` buttons sit outside the region. Documents reveals the selected or focused tab in the region. It shares pointer and edge handling with [Tabs](tabs.md).[^documents][^scroll][^retention]

An optional authored auto popover lists open documents in visual order. Each cloned menu item has a native select button and a named close button. The active item has `aria-current="true"`. Select uses `source: "menu"` and reveals the tab in an authored scroll region. Without that region, menu selection puts the chosen tab first. Close uses the same guard as the tab button. The browser handles Escape, outside dismissal and returning popover focus to its trigger. Disposal closes an open menu and removes generated entries while preserving the authored popover and trigger. Focus already outside the menu stays there.[^documents][^scroll][^bulk-menu]

A selected MDI panel with no usable descendant Tab stop is itself reachable by keyboard. Final shell disposal preserves a pending page's cleanup failure after canceling initialization.[^documents][^pages]

## Request scope

Use the factory's `request` during CVC initialization or later actions. Its owner is that page instance, including an SDI candidate still being prepared or an inactive MDI page retained in the cache. If Documents retires the instance through close, reload, state eviction, recreation or SDI replacement, its scope aborts. Disposal of the shell aborts all its scopes and its explicit shell requests. The caller's optional signal combines with the scope. The communicator handles transport, status and decoding while Documents accounts for the operation. A caller-supplied Communicator implementation must honor the supplied abort signal.[^documents][^pages][^requests][^communication]

Keep one-shot application inputs until a page factory actually consumes them. Merge previous and pending values explicitly before an application reload. Capture the referrer and route policy at request start if the app needs to reject a response after unrelated browser navigation. Give recreated controllers fresh capabilities and release retained capabilities with their CVC owner.[^documents][^page][^shell-workflows]

For a close notification, observe the close promise settling and publish when its document key has been removed. An MDI close guard can attach an observer to the same coalesced close promise without awaiting it inside the guard. This lets one application policy see native, menu and bulk close outcomes after settlement and selection recovery.[^documents][^shell-workflows]

## Request progress

Each shell starts a new batch when its first included request arrives with no current requests pending. The snapshot contains these counts.[^requests][^requests-browser]

| Field | Meaning |
|---|---|
| `pending` | Included requests still waiting for transport, decoding or another communicator phase. |
| `total` | All included requests admitted to this batch so far. |
| `completed` | Included requests that returned, failed or aborted. |
| `failed` | The completed requests that failed. |
| `aborted` | The completed requests that aborted. |

`pending + completed` equals `total`. A single failure settles only its own request. A later aborted signal alone leaves the failure classification unchanged. Documents counts an `AbortError` rejection or a rejection with the aborted signal's reason as an abort. The last snapshot stays readable until the next batch starts or the app resets it. Reset emits an all-zero snapshot. Disposal restores the authored state without another progress event. Other shells have independent request counts.[^documents][^requests][^requests-browser]

While counted work is pending, the native progress element is visible with `max=total` and `value=completed`. The authored region gets `aria-busy="true"`. With blocking enabled Documents also sets the region's native `inert`. Keep the labelled progress and any cancel controls outside that region. Completion, reset and disposal restore the authored attributes managed by Documents. The app owns `inert` when blocking is off.[^requests][^requests-browser]

# Pitfalls

`beforeClose` owns business dirty-state policy. `reload` runs the transition guards and recreates page-local state. Use those guards or confirm in the application when reload would discard a draft. Keep durable Rows above the page instance when they must survive reload. Generated view factories or URLs can be reused in main content, Documents and Popup. Borrowed inline roots belong to one live mount.[^documents][^page]

A never-settling deactivate or cleanup callback can delay disposal. Applications own URL mapping, writes and popstate handling. Automated checks cover authored states and keyboard flows. Manual assistive-technology review remains open.[^page][^browser][^sdi]

# Examples

Use the application route key and nested tab key in query parameters. Store a document's most recent nested tab in its metadata. Write the URL from a committed document activation or after a nested tab selection succeeds. Read the initial address and Back/Forward through an allowlist of application routes. Call the same document and tab methods to restore them and suppress duplicate writes from restoration. The source case uses `source: "history"` for that purpose and keeps unrelated query parameters.[^sdi]

## Authored document menu

Place the popover outside the tab, panel, empty and alert regions. Keep one item template in its items host. Documents associates each native select button with its title through a document-unique ID. Titles can repeat.[^documents][^bulk-menu]

```html
<button type="button" popovertarget="report-menu">Open reports</button>
<div id="report-menu" popover data-document-menu>
  <ul data-document-menu-items>
    <template data-document-menu-template>
      <li>
        <button type="button" data-document-menu-select><span data-document-menu-title></span></button>
        <button type="button" data-document-menu-close aria-label="Close report">×</button>
      </li>
    </template>
  </ul>
</div>
```

To match the 1.x last-tab display, hide the close controls through authored CSS. The default allows closing the last entry. Use `beforeClose` if the application must enforce that restriction for every caller.[^bulk-menu]

```css
[data-document-items] > :only-child [data-document-close],
[data-document-menu-items] > li:only-of-type [data-document-menu-close] {
  display: none;
}
```

## Confirmed bulk close

Compose [Alert](alert.md) with the shell. Pass the optional application destination only after the user approves. Skip navigation if a document refuses or a close fails.[^bulk-menu]

```ts
async function closeDocuments(destination?: URL): Promise<void> {
  const { action } = await openAlert(confirmDialog, {
    message: destination ? "Close all reports and go home?" : "Close the other reports?"
  }).result;
  if (action !== "ok") return;
  const { refused } = await documents.closeAll({ keepActive: !destination });
  if (destination && refused.length === 0 && documents.keys().length === 0) location.assign(destination);
}
```

## Progress and cancellation

Place the status and the cancel button beside the busy region inside the Documents shell.[^requests][^requests-browser]

```html
<div data-document-request-region>
  <!-- Authored document controls and panels -->
</div>
<progress data-document-progress aria-label="Report requests" hidden></progress>
<button type="button" data-cancel-report>Cancel report</button>
```

```ts
const documents = bindDocuments(root, {
  requestProgress: { block: true, exclude: ({ url }) => url === "/health" }
});

await documents.open("report", {
  title: "Report",
  prepare(mount, _host, { request }) {
    return mount(reportDefinition, {
      load: (signal?: AbortSignal) => request(comm, { url: "/report", signal, decode: response => response.text() })
    });
  }
});
```

`comm` is the application's [Communicator](comm.md). Pass an `AbortController.signal` to the load or shell request. Connect the authored cancel button to that controller's `abort()` for the duration of the action. Use the CVC signal as a caller signal when you want cancellation to follow the CVC action as well.[^documents][^requests][^communication]

# Related

[Tabs](tabs.md) handles a fixed authored set. [Notify](notify.md) announces application messages. [The shell example](shell-example.md) connects this binder to caller-owned Rows and a single CVC definition. [Popup](popup.md) owns modal results.

[^documents]: Authored document templates, keyed entries and close policy
[^pages]: Private shared static and dynamic page-tab coordination
[^page]: Existing CVC page lifecycle
[^browser]: Dynamic document browser checks
[^sdi]: SDI replacement, metadata, transition guards and native History cases
[^sdi-close-focus]: External and empty-state focus after the last document closes
[^scroll]: Shared tab overflow, focus reveal and scroll controls
[^retention]: Capacity, guarded retained-state eviction and authored overflow cases
[^bulk-menu]: Bulk-close snapshots, authored menu keyboard flows and confirmed navigation
[^requests]: Document-scoped request admission, accounting, cancellation and authored progress
[^communication]: Communicator request transport, response decoding and abort
[^requests-browser]: Concurrent and excluded requests, generation scope, reset and native progress
[^shell-workflows]: Application-owned remote metadata, route guard, close settlement and authored notification
