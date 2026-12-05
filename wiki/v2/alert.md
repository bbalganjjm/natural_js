---
type: UI Component
title: openAlert
description: Confirm or dismiss an authored modal dialog with one typed result and shared CVC cleanup.
tags: [ui, alert, dialog, accessibility]
status: draft
symbols: [openAlert, AlertHandle]
sources:
  - id: entry
    resource: ../../src/ui/index.ts
    title: Public Alert opening and handle
    git_blob: 9b5ac17dce9f917d3e161e47c4e9c81760292635
  - id: alert
    resource: ../../src/ui/alert.ts
    title: Authored message, typed outcomes, and close policies
    git_blob: f3b80c84d1b51990fad90094234846e24d53f72d
  - id: popup
    resource: ../../src/ui/popup.ts
    title: Shared modal opening, focus, and cleanup
    git_blob: 5d5e02151d41323c7073f319886433301abcb97a
  - id: button
    resource: ../../src/ui/button.ts
    title: Native and anchor action availability
    git_blob: 171e45f5b2828320e854b96fee0318731c15bce8
  - id: browser
    resource: ../../tests/browser/alert.spec.ts
    title: Authored Alert input, outcomes and nested lifetime cases
    git_blob: 1f379f2143d2ed903b4da162bb3fb6d21b593173
generated: { by: codex/gpt-6.2-sol, at: 2026-11-28T17:02:56Z }
---

`openAlert` connects an existing modal dialog to a confirmation or dismissal result. The application supplies HTML, labels, CSS and the decision that follows the result.[^entry][^alert]

# Quick start

```html
<dialog aria-label="Confirm removal" data-removal>
  <p data-alert-message></p>
  <button type="button" data-alert-cancel autofocus>Keep</button>
  <button type="button" data-alert-ok>Remove</button>
</dialog>
```

```ts
import { openAlert } from "@bbalganjjm/natural_js/ui";

const dialog = root.querySelector<HTMLDialogElement>("[data-removal]")!;
const confirmation = openAlert(dialog, { message: "Remove the selected employee?" });
own(confirmation.dispose);
if ((await confirmation.result).action === "ok") removeSelectedEmployee();
```

# Constructor

`openAlert(dialog, options?)` returns an `AlertHandle`. Supply a connected `<dialog>` with an authored `aria-label` or `aria-labelledby` that names it. Mark one OK control with `data-alert-ok`. Mark any Cancel or close controls with `data-alert-cancel`. Actions accept a `<button>`, `<input type="button">` or `<a>`, share [Button](button.md) availability and use native activation. Give each action its own element. Author localized action labels in the HTML.[^alert][^button][^browser]

| Option | Contract |
|---|---|
| `message?: string` | Writes plain text to a separate `data-alert-message` HTML element. Keep that slot in the dialog through `beforeOpen`. Use a text container such as a paragraph. Cleanup restores its original child nodes. Omitting `message` retains the authored content. |
| `escape?: boolean` | Defaults to `true`. A native close request such as Escape proposes a cancel outcome. |
| `backdrop?: boolean` | Defaults to `false`. A trusted primary-pointer gesture that starts and ends outside the dialog bounds can propose a cancel outcome. |
| `removeOnClose?: boolean` | Defaults to `false`. After normal closure, removes the closed dialog before focus restoration and `onClose`. |
| `beforeOpen(dialog)` | Runs before the message is projected and the native dialog opens. |
| `onOpen(dialog)` | Runs after the dialog opens and its action controls initialize. `ready` resolves after this hook completes. |
| `beforeClose(candidate)` | Receives the frozen proposed outcome. Return `false` to keep the dialog open. Return `true` or `undefined` to accept it. |
| `onClose(outcome)` | Receives the accepted outcome after the modal releases its resources, restores markup, applies optional removal and restores focus. `result` settles after this hook completes. |

The hooks are synchronous and run without an implicit receiver. Alert uses native modality and temporarily sets `closedby="closerequest"` so Escape and backdrop follow its own dismissal policy. Cleanup restores the authored attribute. Use a non-executable message container. `script`, `style` and `template` elements are invalid message slots.[^alert][^popup][^browser]

# Results and lifetime

| Member | Behavior |
|---|---|
| `ready: Promise<void>` | The authored dialog is open and its action controls and open hook have finished setup. |
| `result` | Settles once with the frozen accepted outcome, after cleanup and focus restoration. |
| `close(): Promise<boolean>` | Proposes `{ action: "close", reason: "api" }`. Resolves `true` after accepted closure. A veto, unavailable opening or superseded attempt resolves `false`. |
| `dispose(): Promise<void>` | Forces release. Disposal or detachment before an outcome wins rejects `result` with `AbortError`. Repeated disposal is safe. |

| Trigger | `action` | `reason` |
|---|---|---|
| OK control | `ok` | `ok` |
| Cancel or title-close control | `cancel` | `cancel` |
| Native close request through the Escape policy | `cancel` | `escape` |
| Enabled backdrop dismissal | `cancel` | `backdrop` |
| Controlled `close()` | `close` | `api` |
| Direct native closure | `close` | `native` |

`beforeClose` applies to the enabled managed actions and `close()`. Direct native `dialog.close()` settles with `reason: "native"` and skips that guard. Register `dispose` with the containing CVC page. Await `result` before reopening the same dialog. An already accepted outcome survives a later disposal unless cleanup or `onClose` fails.[^alert][^popup][^browser]

# Focus and errors

Use authored `autofocus` to choose the initial target. In a destructive confirmation, this can be the Cancel control. Focus the opener explicitly when invoking Alert from a pointer handler and the opener should regain focus. The shared modal owner keeps keyboard focus inside the topmost dialog and restores the surviving opener when the opening ends. Author CSS for the dialog's visual design and scroll bounds.[^alert][^popup][^browser]

Malformed hosts, action markup and options fail with `ALERT_HOST`, `ALERT_MARKUP` or `ALERT_OPTIONS`. A failed `beforeOpen` throws synchronously. A failed `onOpen` rejects readiness and the result. A failed close guard rejects the result after cleanup, and a failed `onClose` rejects an already closed result. Hook errors carry `ALERT_HOOK`. Forced disposal before acceptance skips optional removal and `onClose`.[^alert][^popup][^browser]

# Related

[Popup](popup.md) uses the same modal owner to host an application page. [Button](button.md) describes authored action availability. The [migration guide](migration.md#migrate-authored-alerts-and-confirmations) maps legacy confirmation and close policies.

[^entry]: Public Alert opening and handle
[^alert]: Authored message, typed outcomes, and close policies
[^popup]: Shared modal opening, focus, and cleanup
[^button]: Native and anchor action availability
[^browser]: Authored Alert input, outcomes and nested lifetime cases
