---
type: UI Component
title: bindDialog
description: Show or hide a retained authored dialog with native focus and bounded movement.
tags: [ui, dialog, accessibility]
status: draft
symbols: [bindDialog, DialogHandle]
sources:
  - id: entry
    resource: ../../src/ui/index.ts
    title: Public Dialog binder and handle
    git_blob: 9b5ac17dce9f917d3e161e47c4e9c81760292635
  - id: dialog
    resource: ../../src/ui/dialog.ts
    title: Retained Dialog presentation, movement, and resources
    git_blob: 079098bded036f8a11ee5087a90247fc0535a1bf
  - id: dialog-dom
    resource: ../../src/ui/dialog-dom.ts
    title: Shared dialog claims, modal focus, and opener restoration
    git_blob: 9a25a5716adc6e433a295ac750ec3a97b394e298
  - id: scroll
    resource: ../../src/ui/dom-state.ts
    title: Scoped wheel containment and authored styles
    git_blob: ee0b3269392b74d429772a53230f19159dd798a9
  - id: browser
    resource: ../../tests/browser/dialog.spec.ts
    title: Retained layout, input, scope and Dialog teardown cases
    git_blob: 8dfab693463a8228eb5a0391451c9f77c79b373c
generated: { by: codex/gpt-6.2-sol, at: 2026-11-28T18:16:33Z }
---

`bindDialog` adds show, hide and optional movement to an authored native dialog. Hiding keeps the same elements and drafts for reopening. The application supplies the layout, contents, styling and actions.[^entry][^dialog][^browser]

# Quick start

```html
<dialog aria-label="Edit details" data-details>
  <header><button type="button" data-dialog-move aria-label="Move edit dialog">Edit details</button></header>
  <div data-dialog-scroll><label>Name <input type="text"></label></div>
  <form method="dialog"><button>Close</button></form>
</dialog>
```

```ts
import { bindDialog } from "@bbalganjjm/natural_js/ui";

const dialog = root.querySelector<HTMLDialogElement>("[data-details]")!;
const details = bindDialog(dialog, { modal: false });
own(details.dispose);
details.show();
```

# Constructor

`bindDialog(dialog, options?)` returns a `DialogHandle`. The native `<dialog>` must be connected and closed, with an authored `aria-label` or `aria-labelledby` that names it. The same shell has one owner at a time across Dialog, [Popup](popup.md) and [Alert](alert.md). A hidden Dialog retains its claim until disposal.[^entry][^dialog][^dialog-dom]

| Option | Contract |
|---|---|
| `modal?: boolean` | Defaults to `true` and uses native `showModal()`. `false` uses native `show()` and leaves the surrounding UI interactive. |
| `escape?: boolean` | Defaults to `true`. Escape can request closure while focus belongs to this dialog. `false` blocks the native cancel request. |

| Marker | Authored element |
|---|---|
| `data-dialog-move` | Optional named, focusable `<button type="button">`. A title bar can contain this movement control. |
| `data-dialog-scroll` | Optional scroll element. Author its size and overflow. Dialog contains vertical wheel input within this scope while open. |

# Show, hide and focus

| Method | Behavior |
|---|---|
| `show()` | Opens the connected authored shell. Calling it again during the same opening leaves the existing opening in place. |
| `hide()` | Closes the shell and releases the current opening's resources. The authored markup, edited values and position are available on the next opening. |
| `dispose()` | Closes and releases the binding. Restores managed style, keyboard and close policy attributes. The authored shell remains available for a new binding. Repeated disposal is safe. |

Use the handle for programmatic show and hide. Author controls can close the shell through native dialog behavior, including `method="dialog"`. An old queued native `close` event leaves an immediately reopened dialog in place. Detaching the dialog or moving its marked move button or scroll element outside its dialog scope ends the opening and releases its resources. Restore those elements to the dialog scope before the next `show()`. Register `dispose` with the owning CVC page.[^dialog][^browser]

Native modality determines focus and input scope. An authored `autofocus` can set the initial target. Modal Dialog uses the same Tab boundary and opener restoration as Popup. A nonmodal Dialog leaves Tab navigation and interaction outside the shell available. Hiding it preserves focus already outside the shell. If the opener should regain focus after modal interaction, focus it explicitly before `show()`.[^dialog][^dialog-dom][^browser]

Dialog temporarily uses `closedby="closerequest"` while bound. Disposal restores the author's value.[^dialog]

# Move and scroll

Use a primary pointer on the move button to drag. Focus the button and use the arrow keys to move 10 CSS pixels, or hold Shift to move one pixel. Escape or pointer cancellation restores the starting position of an active drag. The binding releases pointer capture and movement listeners when the opening ends.[^dialog][^browser]

Movement stays inside the layout viewport when the dialog fits. For an oversized dialog, movement keeps its handle reachable. Reopening and resizing clamp the retained position to the current viewport. Dialog owns the `translate` property for movement, restores the authored value on disposal and leaves other transforms in place. Author CSS controls the dialog's size, layout and scroll limits. Native modal top-layer behavior supplies modal stacking.[^dialog][^browser]

Viewport clamping uses the viewport's axes and scale. In a movable nonmodal layout, keep ancestor transforms from changing those axes or scale.[^dialog]

The marked scroll region contains vertical wheel actions at its boundaries while open and releases that behavior on hide or disposal. Author CSS controls the scrollable area. Reopening uses the same scroll element and its native scroll state. Native focus placement can scroll a clipped control into view.[^dialog][^scroll][^browser]

Invalid shells, duplicate ownership, invalid options and invalid markup report `DIALOG_HOST`, `DIALOG_ACTIVE`, `DIALOG_OPTIONS` or `DIALOG_MARKUP`. A failed native opening reports `DIALOG_OPEN`. Calling `show` after disposal raises `DIALOG_DISPOSED`.[^dialog]

# Related

[Popup](popup.md) mounts an application page in a modal dialog. [Alert](alert.md) adds confirmation and dismissal results. See the [migration guide](migration.md#migrate-retained-dialogs) for legacy hide, stacking and drag settings.

[^entry]: Public Dialog binder and handle
[^dialog]: Retained Dialog presentation, movement, and resources
[^dialog-dom]: Shared dialog claims, modal focus, and opener restoration
[^scroll]: Scoped wheel containment and authored styles
[^browser]: Retained layout, input, scope and Dialog teardown cases
