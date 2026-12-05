---
type: UI Component
title: bindButton
description: Control activation and teardown for authored native buttons and anchors.
tags: [ui, button, accessibility]
status: draft
symbols: [bindButton, ButtonHandle]
sources:
  - id: entry
    resource: ../../src/ui/index.ts
    title: Public Button binder and handle
    git_blob: 9b5ac17dce9f917d3e161e47c4e9c81760292635
  - id: button
    resource: ../../src/ui/button.ts
    title: Button state, activation, and owned hooks
    git_blob: 171e45f5b2828320e854b96fee0318731c15bce8
  - id: browser
    resource: ../../tests/browser/button.spec.ts
    title: Native actions, anchor input, and Button lifecycle cases
    git_blob: 02bcbed271984acd358dbfe236bab47ec8bf646e
  - id: page
    resource: ../../src/page/index.ts
    title: CVC lifecycle and cleanup registration
    git_blob: efa4076418c64621206648888d3d214d186caec7
generated: { by: codex/gpt-6.2-sol, at: 2026-11-28T16:29:34Z }
---

`bindButton` manages the availability and setup lifetime of one authored control. Application code supplies labels, styles and native click handlers.[^entry][^button]

# Quick start

```html
<button type="button" data-save>Save</button>
<a href="/help" data-help>Help</a>
```

Use a page controller's `own` function to release each binding with the view.[^button][^page]

```ts
import { bindButton } from "@bbalganjjm/natural_js/ui";

const save = bindButton(root.querySelector<HTMLButtonElement>("[data-save]")!, {
  onCreate({ element, own }) {
    element.addEventListener("click", saveRecord);
    own(() => element.removeEventListener("click", saveRecord));
  }
});
own(save.dispose);

const help = bindButton(root.querySelector<HTMLAnchorElement>("[data-help]")!);
own(help.dispose);
help.setDisabled(true);
```

# Constructor

`bindButton(element, options?)` returns a `ButtonHandle`. Pass a `<button>`, `<input type="button">` or `<a>`. Each element can have one live binding.[^entry][^button]

| Option | Contract |
|---|---|
| `disabled?: boolean` | Initial own disabled state. Omission reads the native `disabled` property or an anchor's `aria-disabled="true"` after `beforeCreate`. |
| `beforeCreate({ element, own })` | Runs before Button captures authored state and installs input handling. Use it for application setup that should precede initial state. |
| `onCreate({ element, handle, own })` | Runs after initial state and input handling are installed. The typed `handle` can change availability. |

Hooks use synchronous calls without an implicit receiver. Register a synchronous cleanup with `own` during either hook. Button removes its listeners and releases registered cleanup in reverse registration order on disposal. On a setup failure it also attempts cleanup and keeps the setup error. Application code owns changes it makes in a hook and can register their restoration with `own`.[^button][^browser]

# Methods

| Method | Behavior |
|---|---|
| `disabled()` | Returns effective unavailability, including a native disabled fieldset or an ancestor marked hidden, inert or `aria-disabled="true"`. |
| `setDisabled(value)` | Changes this handle's disabled state. Inherited state can still block activation. |
| `dispose()` | Releases Button and hook-owned listeners and restores the managed authored state. Repeated disposal is safe. |

`BUTTON_ELEMENT`, `BUTTON_OPTIONS` and `BUTTON_OWNED` identify invalid element, invalid options and duplicate binding. `BUTTON_HOOK` identifies failed hooks or invalid cleanup registration. If cleanup fails, Button attempts every registered release before raising `BUTTON_CLEANUP`. A read or change after disposal raises `BUTTON_DISPOSED`.[^button]

# Activation and focus

- Native buttons and button inputs keep their type, click, keyboard and enabled form behavior. Button controls their native disabled property and restores the authored disabled attribute on disposal.[^button][^browser]
- An enabled anchor with an `href` keeps its destination and native Enter behavior. An ordinary link keeps the browser's Space behavior. An anchor with `role="button"` also supports Space through click on key release.[^button][^browser]
- An href-less anchor with button semantics supports Enter through click on key press and Space through click on key release. It receives a `button` role and a tab stop when those attributes are needed. A different authored role retains its own keyboard semantics. A pending Space activation clears on blur, disable or disposal.[^button][^browser]
- Disabling an anchor removes its live `href`, sets `aria-disabled="true"` and removes it from sequential focus with `tabindex="-1"`. An ordinary link retains its link role, and an explicit authored role stays in place. Enabling or disposing restores the captured raw destination, including empty or absent values. For a dynamic destination, update the authored `href` while the anchor is enabled.[^button][^browser]

The disabled guard cancels click, auxiliary click, pointer, mouse and touch activation events and Enter or Space input as they reach the bound element. Subsequent target and bubble listeners receive no blocked activation. Native capture order still applies, so an earlier capture listener may already have run. Application code owns direct calls to its action functions.[^button][^browser]

A trusted mouse event on a child of a disabled native `<button>` can bypass that button in the browser event path. Button also guards mouse actions on its current descendants. A `MutationObserver` tracks changes to that subtree. The old Button stops guarding a child as soon as the child moves outside it, and disposal removes the observer and descendant listeners.[^button][^browser]

# Related

[UI contracts](ui.md) lists `ButtonHandle` with the other native controls. [The page runtime](page.md) owns controller lifetime and `own`.

[^entry]: Public Button binder and handle
[^button]: Button state, activation, and owned hooks
[^browser]: Native actions, anchor input, and Button lifecycle cases
[^page]: CVC lifecycle and cleanup registration
