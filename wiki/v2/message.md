---
type: UI Component
title: bindMessage
description: Present one authored contextual message with live text, optional expiry and scoped blocking.
tags: [ui, message, accessibility]
status: draft
symbols: [bindMessage, MessageHandle]
sources:
  - id: entry
    resource: ../../src/ui/index.ts
    title: Public Message binder and handle
    git_blob: 9b5ac17dce9f917d3e161e47c4e9c81760292635
  - id: message
    resource: ../../src/ui/message.ts
    title: Contextual text, replacement, expiry, and blocking
    git_blob: e13f689c35c75f42ae3930e78e9f03e80ce0c7e8
  - id: passive
    resource: ../../src/ui/passive-template.ts
    title: Shared passive text template validation and cloning
    git_blob: 012ad3f66c5a0d4431efc61e5f0bdbf03a4695f5
  - id: browser
    resource: ../../tests/browser/message.spec.ts
    title: Contextual Message rendering, focus, and lifetime cases
    git_blob: dcc3ec3bceb2f2dba88e150422db3ab3f0373ee2
  - id: form
    resource: ../../src/ui/form.ts
    title: Independent Form validation and field description ownership
    git_blob: 455b508e4c7fbd16a9f4a54806c07593566d69ba
  - id: button
    resource: ../../src/ui/button.ts
    title: Authored dismiss control ownership
    git_blob: 171e45f5b2828320e854b96fee0318731c15bce8
generated: { by: codex/gpt-6.2-sol, at: 2026-11-29T00:03:31Z }
verified:
  - { by: codex/gpt-6.2-sol, at: 2026-11-29T00:03:31Z }
---

`bindMessage` presents one current message in a caller's HTML. Place the region beside an input, inside an element layout or at document level. The application chooses its placement, labels and styling.[^entry][^message]

# Quick start

```html
<label>Account <input aria-describedby="account-hint"></label>
<aside data-account-notice>
  <p id="account-hint" data-message-content></p>
  <button type="button" data-message-dismiss>Dismiss</button>
</aside>
```

```ts
import { bindMessage } from "@bbalganjjm/natural_js/ui";

const region = root.querySelector<HTMLElement>("[data-account-notice]")!;
const hint = bindMessage(region);
own(hint.dispose);
hint.show(["Check the account for {0}.", "You can keep editing."], { values: [accountName] });
```

An input's authored `aria-describedby` points to the message content. Use a document-unique ID for every live instance. A Form can use the same input and add its independent error description.[^message][^form][^browser]

# Authored markup

`bindMessage(root, { block }?)` returns a `MessageHandle`. The HTML region can contain one `data-message-content` element. With no marked slot, the root is the content element. Give an optional `data-message-dismiss` action its own element outside the content slot. A `<button>`, `<input type="button">` or `<a>` uses [Button](button.md) availability and activation.[^entry][^message][^button]

Message uses the same live content element throughout the binding. It provides `aria-live="polite"` when the author supplied no `aria-live` value. It applies `data-message-active` to the region and shows the dismiss action while a message is present. Keep the live element available to assistive technology. Place any visual emphasis or viewport positioning in authored CSS.[^message][^browser]

# Show and dismiss

| Method | Contract |
|---|---|
| `show(content, options?)` | Replaces the current presentation. Accepts a string, readonly array of lines or authored `HTMLTemplateElement`. Returns a function that dismisses only that presentation. An empty string or line array clears the region. |
| `clear()` | Ends the current presentation, removes its content and hides the dismiss action. |
| `dispose()` | Ends the presentation. Releases owned listeners, timers and blocking. Restores the authored content nodes, root attributes, live value and dismiss visibility. Repeated disposal is safe. |

For plain text, a line array uses `<br>` elements between lines. `values` accepts indexed strings, numbers, booleans and `null`. A single pass replaces `{0}`, `{1}` and other supplied indexes in text. Missing indexes keep their tokens. Substituted values remain literal text.[^message][^browser]

For richer messages, pass a local authored `<template>` of passive HTML. It can use elements such as `p`, `strong`, `em`, `code`, `ul` and `li`. Allowed attributes are `class`, `lang`, `dir` and `title`. Substitution applies only to cloned text nodes. Templates with executable elements, interactive controls, fixed IDs or other unsupported markup fail before replacing the current message.[^message][^passive][^browser]

# Expiry and blocking

`timeout` accepts integers from 0 to 2,147,483,647 milliseconds. Its default and 0 keep the message until dismissal, replacement or clearing. A positive value sets an expiry and requires a connected region. The remaining time pauses while focus or the pointer is inside the region. Replacement starts the new interval. The old dismissal and timer can no longer clear it.[^message][^browser]

Pass `block` to make a separate connected element inert while the message is current. The message and blocked elements must be in the same document and outside each other's subtrees. One live presentation can hold a particular blocking element. Keep the message and its dismiss action available outside that subtree. If focus was inside the block, Message moves it to the available dismiss action or to the message root. Ending the presentation restores the authored inert state and returns focus when the message still owns it.[^message][^browser]

Detaching a timed or blocked region ends that presentation. Removing its content slot or dismiss action also ends it. Detaching the blocked scope releases the block and ends the message.[^message][^browser]

The binder reports `MESSAGE_ROOT`, `MESSAGE_MARKUP`, `MESSAGE_OPTIONS`, `MESSAGE_CONTENT` and `MESSAGE_BLOCK` for invalid inputs or unavailable scopes. `MESSAGE_OWNED` identifies a second live binding on the same root. After disposal, showing or clearing raises `MESSAGE_DISPOSED`. A disposal during preparation also prevents the pending message from replacing authored content.[^message]

# Related

[Form](form.md) owns field validation and its error description. [Alert](alert.md) owns modal confirmation. [Notify](notify.md) maintains a list of notifications. See the [migration guide](migration.md#migrate-contextual-messages) for legacy message contexts, variables and timeouts.

[^entry]: Public Message binder and handle
[^message]: Contextual text, replacement, expiry, and blocking
[^passive]: Shared passive HTML content rules
[^browser]: Contextual Message rendering, focus, and lifetime cases
[^form]: Independent Form validation and field description ownership
[^button]: Authored dismiss control ownership
