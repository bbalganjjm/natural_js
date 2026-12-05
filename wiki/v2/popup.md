---
type: UI Component
title: openPopup
description: Open, preload and retain CVC pages in authored native dialogs with scoped results.
tags: [ui, popup, cvc, accessibility]
status: draft
symbols: [openPopup, PopupHandle, bindPopup, PopupBinding, PopupOpening]
sources:
  - id: entry
    resource: ../../src/ui/index.ts
    title: Public Popup exports
    git_blob: 9b5ac17dce9f917d3e161e47c4e9c81760292635
  - id: popup
    resource: ../../src/ui/popup.ts
    title: Popup lifecycle and result
    git_blob: 5d5e02151d41323c7073f319886433301abcb97a
  - id: lifetime
    resource: ../../src/ui/popup-lifetime.ts
    title: Reusable Popup binding and opening lifetimes
    git_blob: b810c492e6dcb1c6627bd99932c3f56ba99be837
  - id: inactive-page
    resource: ../../src/page/runtime.ts
    title: Shared initialization and activation paths
    git_blob: de5cbd83c9a663d443beff1ca60fcef8bb2a1247
  - id: lifetime-browser
    resource: ../../tests/browser/popup-lifetime.spec.ts
    title: Preload retention retry and request order browser cases
    git_blob: 9121c1436d28052821be82621373a8e4996e2f83
  - id: dialog-dom
    resource: ../../src/ui/dialog-dom.ts
    title: Shared dialog shell claims and native modal focus
    git_blob: 9a25a5716adc6e433a295ac750ec3a97b394e298
  - id: dialog
    resource: ../../src/ui/dialog.ts
    title: Authored retained Dialog presentation
    git_blob: 079098bded036f8a11ee5087a90247fc0535a1bf
  - id: alert
    resource: ../../src/ui/alert.ts
    title: Authored Alert over the shared modal owner
    git_blob: f3b80c84d1b51990fad90094234846e24d53f72d
  - id: page
    resource: ../../src/page/index.ts
    title: Shared CVC page runtime
    git_blob: efa4076418c64621206648888d3d214d186caec7
generated: { by: codex/gpt-6.2-sol, at: 2026-11-28T18:54:16Z }
---

`openPopup` mounts a `PageDefinition` inside an existing `<dialog>`. The author owns its title, close button, HTML, and CSS; the wrapper owns the modal lifetime, first result, and its private page handle.[^popup][^page]

# Quick start

```html
<button type="button" data-open>Choose</button>
<dialog data-picker aria-label="Choose employee">
  <h2>Choose employee</h2>
  <div data-page-host></div>
  <form method="dialog"><button>Cancel</button></form>
</dialog>
```

```ts
import { openPopup } from "@bbalganjjm/natural_js/ui";
import type { PageDefinition } from "@bbalganjjm/natural_js/page";

const picker: PageDefinition<void, string> = {
  view: new URL("./picker.html", import.meta.url),
  controller({ root, signal, output }) {
    return {
      init() {
        root.querySelector("[data-pick]")?.addEventListener(
          "click", () => output("Kim"), { signal }
        );
      }
    };
  }
};
const dialog = document.querySelector<HTMLDialogElement>("[data-picker]")!;
document.querySelector("[data-open]")?.addEventListener("click", async event => {
  (event.currentTarget as HTMLButtonElement).focus({ preventScroll: true });
  try {
    const popup = openPopup(dialog, picker);
    const choice = await popup.result;
    if (choice !== undefined) console.log(choice);
  } catch (error) {
    console.error(error);
  }
});
```

The controller emits a result from an active page event; output during `init` or initial `activate` is ignored by `mountPage`. Use the same URL or fresh-root factory definition in main content, Popup, and Tabs to create independent controllers. A borrowed `HTMLElement` view can have only one live mount.[^page][^popup]

# Constructor

`openPopup<Input, Output>(dialog: HTMLDialogElement, definition: PageDefinition<Input, Output>, input?: Input): PopupHandle<Output>` opens one connected authored dialog. It needs exactly one direct `[data-page-host]` child. That host is empty for a URL/factory view or already contains the borrowed view root. Invalid, detached, already-open, or malformed hosts fail synchronously with `FrameworkError`. Each successful opening has a new handle and controller.[^entry][^popup]

# Methods

| Member | Behavior |
|---|---|
| `ready` | Resolves after the page initializes and first activates; rejects if loading fails or the page is canceled. |
| `result` | Resolves with the first active output or `undefined` after ordinary close and cleanup; disposal or detachment rejects only if no output/ordinary close was already reserved. Page or cleanup failure rejects. |
| `close()` | Closes without choosing a value when no output was reserved; waits for result settlement. |
| `dispose()` | Ends this opening and releases its page and listeners. Repeated disposal is safe. |

The first output or ordinary close reserves the result. A later `dispose()` cannot replace that reserved value. An ordinary close during loading resolves `result` to `undefined` after cleanup while pending `ready` rejects with `AbortError`. Direct disposal before either terminal cause rejects an unsettled result with `AbortError`. A cleanup failure rejects `result` even after a value was chosen. Await `result` before reopening the same dialog.[^popup]

# Events

| Event | Handler | Behavior |
|---|---|---|
| Native `cancel`, `close`, or `method=dialog` | Browser dialog behavior | Uncanceled close settles without a value unless page output came first; `this` follows the native event. |
| Page `output(value)` | CVC controller | First active output closes this opening and becomes its result. |

# Behavior

The wrapper restores focus to the connected opener unless focus is inside an open dialog that does not contain the opener. The native dialog provides modal behavior; the wrapper keeps Tab and Shift+Tab inside the dialog at focus boundaries and allows the newly focused control to scroll into view. It also scrolls the current dialog focus into view after opening and after the CVC page becomes ready. An owning CVC page should register `context.own(() => popup.dispose())`. Detaching the dialog or its page host aborts an opening with no earlier reserved output or ordinary close; a reserved result survives detachment unless cleanup fails. The wrapper observes only while that opening lives. No visual overlay or global popup service is generated.[^popup]

Use [openAlert](alert.md) to bind authored confirmation and dismissal controls. Alert shares Popup's modal lifetime and supplies its own private CVC definition. Use [bindDialog](dialog.md) for a retained authored shell with scoped focus or title movement. Popup and Dialog share the shell claim and modal focus handling.[^popup][^alert][^dialog][^dialog-dom]

# Reusable Popup

Use `bindPopup(dialog, definition, options?)` for hidden preload, reopening with the same controller, or creating a fresh controller for each opening. Supply a named authored dialog and one direct `[data-page-host]`. The shell uses [Dialog](dialog.md) for modality, focus and optional authored movement and scroll controls.[^lifetime][^popup][^dialog]

```ts
const picker = bindPopup(dialog, employeePage, {
  input: { directory },
  preload: true,
  openData: { query: "" },
  onOpen({ root, data, signal, output }) {
    connectPicker(root, data?.query ?? "", output, signal);
  }
});
own(picker.dispose);
const opening = picker.open({ data: { query: "Kim" }, opener });
const employee = await opening.result;
```

| Option | Contract |
|---|---|
| `input` | Fixed typed `PageContext.input` for each controller created by this binding. |
| `preload` | Defaults to `false`. When true, binding starts one load and initialization while the dialog is closed. Await the binding's `ready` to inspect that attempt. An opening during preload shares it. |
| `lifetime` | Defaults to `"retain"`. A completed opening deactivates its page and retains its DOM and controller. `"recreate"` disposes the page on close and starts a fresh controller next time. Use a URL or factory for fresh DOM. |
| `modal`, `escape` | Both default to `true`. Nonmodal pages use native nonmodal presentation. Escape follows the opening's close guard when enabled. |
| `openData`, `closeData` | Defaults for omitted data. A successful explicit open sets the next opening's default. `closeData` supplies the default for each close. |

A binding's `open({ data?, opener? })` creates one `PopupOpening` with its own `ready`, `result`, `close(data?)` and `dispose()`. Await settlement before requesting another opening. Opening metadata defaults to the currently focused element when no opener is supplied. The actual focus owner at native presentation determines focus restoration. Pass application caller information through the typed data or fixed CVC input.[^lifetime][^lifetime-browser]

| Callback | When it runs |
|---|---|
| `onLoad(root)` | Once per successful preload or cold opening of a page. A preload calls it while hidden. A cold opening calls it after native show, CVC activation and `onOpen`. |
| `onOpen({ root, data, opener, signal, output, close })` | After each successful show and activation. Capture this signal and publisher for the opening's asynchronous work. The signal aborts when this opening ends. Its old publisher becomes inactive. |
| `beforeClose(context)` | Before an explicit close, an active output, or an Escape request. Return `false` to keep the opening active. |
| `onClose(context)` | After an accepted close, focus restoration and retained-page deactivation or recreated-page disposal. A `reason: "output"` context carries `value`. `"request"`, `"cancel"` and `"native"` carry `data`. All contexts include `openData` and `opener`. |

An opening's `result` resolves to the accepted output or `undefined` after an ordinary close. A forced disposal, detachment or failure rejects an unsettled result. Closing during loading or activation aborts that attempt so a later opening can retry. An authored `<form method="dialog">` and direct `dialog.close()` take the forced native-close route and notify `onClose`. Use `opening.close()` for an authored control that should honor `beforeClose`. Register the binding with CVC `own`. [Page runtime](page.md) describes shared loading, activation and disposal.[^lifetime][^inactive-page][^lifetime-browser]

Use `PageContext.output` from current active controller interactions. A retained controller's `PageContext.signal` covers the controller lifetime across openings. For delayed work that should end on close, capture `signal` and `output` from that opening's `onOpen`.[^lifetime][^inactive-page]

# Pitfalls

Keep the close button and accessible name in authored dialog HTML, outside `[data-page-host]`. Author CSS must constrain and scroll a dialog taller than the viewport; the M7 example uses `max-height: calc(100dvh - 2rem)` and `overflow-y: auto`. Focus scrolling cannot repair a dialog whose own box extends past the viewport. A pointer click does not focus its button in every browser, so focus the opener before `openPopup` when that button should regain focus. Do not reuse a borrowed view in two live containers. Treat `ready` as page readiness and `result` as complete close and cleanup; an early `ready` rejection can accompany an ordinary-close `result` of `undefined`.[^popup][^page]

# Related

[The page runtime](page.md) defines `PageDefinition`, controller output, and cleanup. [Tabs](tabs.md) uses the same page runner. [The page-container example](page-containers-example.md) shows two authored layouts. [The M7 plan](../governance/release-archive.md#m7-plan) records the accepted container boundary.

[^entry]: Public Popup exports
[^popup]: Popup lifecycle and result
[^lifetime]: Reusable Popup binding and opening lifetimes
[^inactive-page]: Shared initialization and activation paths
[^lifetime-browser]: Preload retention retry and request order browser cases
[^dialog-dom]: Shared dialog shell claims and native modal focus
[^dialog]: Authored retained Dialog presentation
[^alert]: Authored Alert over the shared modal owner
[^page]: Shared CVC page runtime
