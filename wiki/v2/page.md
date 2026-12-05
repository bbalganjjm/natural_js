---
type: API Reference
title: Natural-JS 2.0 page runtime
description: Mount authored HTML with an independent CVC controller, lifecycle, cancellation, and output.
tags: [architecture, cvc, typescript]
status: draft
symbols: [PageContext, PageController, PageDefinition, PageAdvice, PageHandle, mountPage]
sources:
  - id: advice
    resource: ../../src/page/advice.ts
    title: Captured automatic advice and complete method restoration
    git_blob: bca295c532e60202899145fbafc5ad133906480a
  - id: advice-browser
    resource: ../../tests/browser/page-advice.spec.ts
    title: Automatic advice, class receivers, containers and ownership regressions
    git_blob: 9f086c2e1c7f4a21d94d9090ddde815625d1cd7f
  - id: page
    resource: ../../src/page/index.ts
    title: Public page entry and CVC exports
    git_blob: efa4076418c64621206648888d3d214d186caec7
  - id: runtime
    resource: ../../src/page/runtime.ts
    title: Shared page execution, inactive preparation and cleanup
    git_blob: de5cbd83c9a663d443beff1ca60fcef8bb2a1247
  - id: context-recipes
    resource: ../../tests/browser/core-context-outcomes.spec.ts
    title: Remote passive CSS, per-load metadata and page-local destinations
    git_blob: d96af52bc838af06d2064bfacb6e35e85591ad45
  - id: popup
    resource: ../../src/ui/popup-lifetime.ts
    title: Popup preload and retained page activation
    git_blob: b810c492e6dcb1c6627bd99932c3f56ba99be837
  - id: tabs
    resource: ../../src/ui/tabs.ts
    title: Authored Tab descriptors and per-selection activation
    git_blob: 3602409f2d60d5f1c34e535b27a50223b8608106
generated: { by: codex/gpt-6.2-sol, at: 2026-12-04T09:14:30Z }
verified:
  - { by: codex/gpt-6.2-sol, at: 2026-12-04T09:14:30Z }
---

The `./page` entry exports `mountPage`, its CVC types and [createHtmlInspector](html-inspection.md). Each mount creates a controller instance for one authored HTML root.[^page][^runtime]

# Summary

| Symbol | Signature | Returns |
|---|---|---|
| `mountPage` | `mountPage(host, definition, input?)` | `PageHandle<Output>` |
| `PageDefinition<Input, Output>` | `view`, optional `loadHtml`/`inspectHtml`/`advice`, `controller(context)` | Page declaration |
| `PageAdvice<Input, Output>` | `match(path, owner, page)`, `wrap(proceed, path, owner, page)` | Automatic method policy |
| `PageContext<Input, Output>` | `root`, `input`, `signal`, `own()`, `output()` | Controller context |
| `PageController` | Optional `init()`, `activate()`, `deactivate()`, `dispose()` | Lifecycle hooks |
| `PageHandle<Output>` | `ready`, `root`, `onOutput()`, lifecycle methods | Mounted page |

# Functions

## `mountPage(host, definition, input?)`

`host` is an `HTMLElement`. `definition.view` is a `URL` for fetched HTML, an existing `HTMLElement`, or a synchronous factory returning a detached `HTMLElement`. URL HTML must have exactly one element root. Both native Fetch and a custom loader use this same parser. Before insertion, the runner checks all descendants, including nested HTML template contents, and rejects executable elements (including `script` and `iframe`) and attributes such as inline event handlers, `srcdoc`, and `javascript:` URLs with `PAGE_HTML`. A generated root requires an empty host; an existing root must be the host or one of its descendants and remains in the DOM after disposal. Only one mount may claim the same existing root at a time. The runner does not remove a factory-returned already-connected element or an occupied host's existing content when rejecting that factory.[^runtime]

For URL views, optional loadHtml(url: URL, signal: AbortSignal): Promise<string> connects the application communicator or another explicit text loader. It is read once per mount, called plainly, and reused for reload. Later replacement or addition of loadHtml does not change that handle; borrowed/factory views do not call it. Omission retains native Fetch. The page owner still parses, checks IDs and manages controller/cancellation/cleanup; a late loader result cannot insert HTML or revive a disposed generation.[^runtime]

Optional `inspectHtml(source)` runs for URL views after the text loader and before parsing. The runner captures the callback at mount creation and reuses it for reload. The callback receives frozen `{ html, url, signal }`, with the original request URL as a string and the current generation's signal. It may return `void` or a promise. The runner awaits it and uses the original HTML for parsing. Cancellation prevents late inspection from mounting stale HTML. You can pass a [configured inspector](html-inspection.md) or write a direct check.[^runtime]

The controller factory is also captured once per mount, validated and called plainly for each generation. Returned controller hooks remain method calls, so class lifecycle methods retain their receiver. Later controller replacement does not change an existing handle; use a closure for deliberate live policy.[^runtime]

definition.view remains live between reloads. Each admitted mountPage generation reads it once for both root classification and loading, then checks whether its getter reloaded/disposed the page. Popup may perform its own earlier host preflight reads; this is not a global getter-count guarantee.[^runtime]

A missing or nonfunction controller, or a supplied nonfunction `loadHtml` or `inspectHtml`, raises `PAGE_OPTIONS` synchronously. A nonstring loader result raises `PAGE_LOAD`. Capturing a getter can throw synchronously. Custom loader failures use `PAGE_FETCH`, and inspection callback failures use `PAGE_INSPECTION`. Existing `FrameworkError` and `AbortError` values keep their owner across both callbacks. Native Fetch retains `PAGE_FETCH` and `PAGE_HTTP`. Ordinary native response-body read failures use `PAGE_INIT`.[^runtime]

The runner checks `id` uniqueness within the root and against `host.ownerDocument`. Repeated pages should use root-scoped selectors such as `data-field`; if an `id` is needed for a label or ARIA relation, make it unique across all live page instances. The runner does not rewrite IDs. IDs inside inert template contents are not live document IDs and do not participate in this check.[^runtime]

Keep passive styles inside the authored remote root or in an application stylesheet. A `<style>` element in the mounted root follows that root's lifetime and normal CSS selector rules. Scope its selectors in the authored CSS when sibling pages must keep their own appearance. Keep authored sibling elements outside the empty host used for a remote page.[^runtime][^context-recipes]

`mountPage(host, definition, input?)` initializes and activates the page as part of its first `ready`. `bindPopup` and the `prepare(mount, host)` entries in `bindTabs` use the same private runtime entry to load, validate, claim and initialize a page. An optional preload runs these steps in a hidden dialog or panel. The prepared page stays inactive and suppresses output until activation. All containers share the loader, controller setup, borrowed-root ownership, cancellation and cleanup.[^page][^runtime][^popup][^tabs]

# Automatic controller advice

Optional definition.advice is a readonly PageAdvice array. The runner copies the array and match/wrap references once at mount creation, including reload. It installs matching wrappers after controller creation and before init. Undefined or empty advice does not discover or claim methods. Shared frozen declarations are reusable across independent controllers.[^advice]

~~~ts
import type { PageDefinition } from "@bbalganjjm/natural_js/page";

const definition: PageDefinition = {
  view,
  controller: createController,
  advice: [{
    match: (path, _owner, page) => /^actions\./.test(path) && page.root.matches('[data-page="employees"]'),
    wrap: proceed => (...args) => {
      const result = proceed(...args);
      record(result);
      return result;
    }
  }]
};
~~~

view, createController and record belong to the application. This example targets synchronous actions. An async action uses an async returned wrapper and explicitly awaits proceed and its after/recovery work. The wrap factory itself must synchronously return a function. Native RegExp, root.matches and ordinary predicates choose targets; there is no pointcut registry or string interpreter.[^advice]

Discovery follows own enumerable string methods through nested plain objects. Root class init/activate/deactivate/dispose also participate. Put business actions in own method properties or a plain nested actions object. Arrays, nonplain child objects, ES class constructor values and the current PageContext identity are not traversed as controller fragments. Ordinary application input aliases remain discoverable. Accessors are read once per discovery. Cyclic edges stop; alias paths can match, but one declaration wraps each physical owner/key only once using its first matching path.[^advice]

match, wrap and produced wrappers are called plainly. The lexical proceed retains the original method owner through Reflect.apply, including class private-field receivers and borrowed invocation. Later declarations wrap earlier declarations. A non-async forwarder preserves immediate returns/throws and false/null/zero/undefined. The returned wrapper chooses argument/result replacement, zero/one/multiple proceeds and ordinary try/catch or async error recovery. Unmatched functions keep their identities.[^advice]

Root init/activate wrappers and retained proceeds check page cancellation. Arbitrary actions keep their own signal contract: check page.signal after awaited application work and before further work. Cleanup remains callable after abort. Common page readiness still cancels promptly; advice cannot cancel arbitrary user promises or undo their side effects.[^advice]

Each advised controller and selected method slot must have one advice owner. With nonempty advice, any already-claimed discovered slot is rejected before matching, even when this page's matcher would return false. A conflicting controller is rejected before adoption; it cannot be disposed as another page's failed setup. Keep genuinely shared services private and expose fresh page-owned forwarding methods. Selected slots must remain replaceable. Callback changes during installation produce a stale-slot error rather than being overwritten.[^advice]

Interception stays through controller and all owned cleanup, including partial installation failure. Release restores every still-owned wrapper identity and preserves actual external method replacements. An unrestorable owned wrapper keeps a blocked weak claim; create a fresh controller/owner rather than reusing stale page context. Cleanup continues and retains the existing first-failure rule. A cleanup promise that never settles also delays advice release.[^advice][^advice-browser]

Invalid declarations, discovery, matcher/factory results and install/restore failures use PAGE_ADVICE, api mountPage, and detail.phase with index/path when known. Phases are options, claim, discover, match, wrap, install and restore. Invalid asynchronous match/wrap results are rejected and drained. Ordinary intercepted user errors keep their original value for outer application recovery; Page lifecycle normalization still applies at its existing boundary.[^advice]

# Methods

| Handle member | Behavior |
|---|---|
| `ready` | Resolves after `init()` and first `activate()`; rejects on failure or cancellation. |
| `root` | Current HTML root, or `null` before loading and after cleanup. |
| `onOutput(listener)` | Subscribes to output and returns an unsubscribe function. Output is delivered only while active; reload or disposal during a listener stops delivery to the remaining listeners for that output. |
| `activate()`, `deactivate()` | Serialize lifecycle transitions and skip a duplicate active/inactive transition. |
| `reload()` | Aborts the current instance immediately, cleans it up, then creates a new instance with the original input. |
| `dispose()` | Aborts immediately, clears listeners and returns one cached complete-cleanup promise, including the same rejection for repeated/reentrant callers. |

`PageContext.signal` belongs to one instance; attach DOM listeners with `{ signal }` and pass it to requests. `own(dispose)` registers resource cleanup; a disposer registered after abort or cleanup begins runs immediately instead of joining the old cleanup stack. Cleanup runs `deactivate()` when activation started, then controller `dispose()`, then owned callbacks in reverse order. Generated roots are removed; borrowed roots remain. Cleanup continues after a failure and preserves the first failure, including null/undefined, after releasing the root claim/DOM. The public disposal promise is cached before abort listeners can reenter. Reload/dispose retain the instance being canceled, so pending initialization cannot hide its cleanup failure by clearing the live pointer. During canceled startup, ready retains AbortError while the initiating disposal/reload observes cleanup failure; an already-cleaned empty handle does not replay an old ready failure.[^runtime] An aborted HTML load, `init()`, or `activate()` rejects promptly even if that user promise never settles. A user `deactivate()`, `dispose()`, or owned cleanup callback that never settles can still delay the handle's cleanup promise.[^runtime]

The runtime installs its abort handling before invoking synchronous initialization. If initialization disposes its own mount and then throws, readiness rejects with `AbortError` and releases the host. Pages that contribute no IDs skip the document-wide collision scan. Pages with authored IDs still check duplicates inside the view and against the document.[^runtime]

# Pitfalls

`output()` during initialization or inactivity is ignored. A new controller is created on reload, so keep durable application data outside the controller. A factory must return a fresh detached root for each concurrent mount.

Cancellation rejects with a DOM `AbortError`. Synchronous controller, `loadHtml` and `inspectHtml` capture-getter errors propagate directly. Advice capture uses `PAGE_ADVICE`. Runner-created page-operation errors use `FrameworkError` with `api: "mountPage"`. Existing `FrameworkError` values retain their code and API, including communicator `REQUEST_HTTP` or `REQUEST_DECODE` and inspector `HTML_INSPECTION_BLOCKED`. Runner codes include `ROOT_MISSING`, `ROOT_IN_USE`, `HOST_NOT_EMPTY`, `DUPLICATE_ID`, `PAGE_HTML`, `PAGE_OPTIONS`, `PAGE_LOAD`, `PAGE_FETCH`, `PAGE_HTTP`, `PAGE_INSPECTION`, `CONTROLLER_INVALID`, `PAGE_INIT`, `PAGE_ACTIVATE`, `PAGE_DEACTIVATE`, `PAGE_ADVICE` and `PAGE_DISPOSE`.[^runtime]

Typed input or closures carry application caller capabilities, opener elements, parent identity/signal, request values and scope context. Input is not deep-cloned or frozen at runtime. The application owns parent-child cleanup and guards direct capabilities with its parent signal; there is no implicit lookup of another page's controller or metadata registry.[^runtime]

# Examples

```ts
import { mountPage } from "@bbalganjjm/natural_js/page";
import { createCommunicator } from "@bbalganjjm/natural_js/comm";

const comm = createCommunicator();
const host = document.querySelector<HTMLElement>("[data-page-host]")!;
const page = mountPage(host, {
  view: new URL("./editor.html", import.meta.url),
  loadHtml: (url, signal) => comm.request<string>({
    url, signal, decode: response => response.text()
  }),
  controller({ root, signal, output }) {
    return {
      init() {
        root.querySelector("[data-action=save]")?.addEventListener(
          "click", () => output("save"), { signal }
        );
      }
    };
  }
});
page.onOutput(value => console.log(value));
await page.ready;
await page.dispose();
```

# Related

[Documents](documents.md) retains dynamic pages and calls their existing lifecycle methods; [the shell example](shell-example.md) reuses a definition in main content, Documents and Popup. [The M1 contract](../governance/release-archive.md#m1-contract) defines the wider CVC design. [Communication](comm.md) accepts the same instance signal, and [architecture](architecture.md) defines ownership.

[^page]: Public page entry and CVC exports
[^runtime]: Shared page execution, inactive preparation and cleanup
[^context-recipes]: Remote view CSS and optional metadata execution
[^popup]: Popup preload and retained page activation
[^tabs]: Authored Tab descriptors and per-selection activation
[^advice]: Captured automatic advice and complete method restoration
[^advice-browser]: Automatic advice, class receivers, containers and ownership regressions
