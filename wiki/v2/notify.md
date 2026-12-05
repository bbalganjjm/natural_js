---
type: UI Component
title: bindNotify
description: Bind authored notification content, native actions, expiry, and stable announcement regions.
tags: [ui, notification, accessibility]
status: draft
symbols: [bindNotify, NotifyHandle]
sources:
  - id: notify
    resource: ../../src/ui/notify.ts
    title: Notification markup, announcements, focus and cleanup
    git_blob: 4b42e43b3a94589f53865f642b623bcd5a7fa97a
  - id: dom
    resource: ../../src/ui/dom-state.ts
    title: Private attribute restoration and document-unique IDs
    git_blob: ee0b3269392b74d429772a53230f19159dd798a9
  - id: passive
    resource: ../../src/ui/passive-template.ts
    title: Shared passive text template validation and cloning
    git_blob: 012ad3f66c5a0d4431efc61e5f0bdbf03a4695f5
  - id: actions
    resource: ../../tests/browser/notify-actions.spec.ts
    title: Authored actions, announcement text, optional expiry and teardown
    git_blob: 0093699931de744b586cde810d9c85f9065e6f36
  - id: browser
    resource: ../../tests/browser/notify.spec.ts
    title: Notification browser checks
    git_blob: f8cb8b10e94e88e719df4f0f1063c5d45d12238b
generated: { by: codex/gpt-6.2-sol, at: 2026-11-29T00:03:31Z }
verified:
  - { by: codex/gpt-6, at: 2026-10-05T08:49:05Z }
  - { by: codex/gpt-6.2-sol, at: 2026-11-29T00:03:31Z }
---

bindNotify attaches message insertion, dismissal and accessible state to caller-authored HTML. Each binding owns only its cloned items and announcement changes. Each item can expose a native action and an expiry. The application owns placement, layout and styling. Use an authored fixed region with insets and the application's stacking level when a notice must sit above adjacent content.[^notify]

# Quick start

```html
<section data-notify aria-label="Notifications">
  <ol data-notify-list>
    <li data-notify-template>
      <span data-notify-message></span>
      <button type="button" data-notify-close>Dismiss</button>
      <button type="button" data-notify-action>Retry</button>
      <a data-notify-link>Open details</a>
    </li>
  </ol>
  <p class="visually-hidden" data-notify-status role="status"></p>
  <p class="visually-hidden" data-notify-alert role="alert"></p>
</section>
```

```ts
import { bindNotify } from "@bbalganjjm/natural_js/ui";
const root = document.querySelector<HTMLElement>("[data-notify]")!;
const notifications = bindNotify(root);
const dismiss = notifications.show("Saved.");
notifications.show("Save failed.", { urgent: true, action: { run({ dismiss }) {
  retrySave();
  dismiss();
} } });
notifications.show("Import completed.", { timeout: 5000, action: { href: "#import-log" } });
dismiss();
notifications.clear();
notifications.dispose();
```

The application supplies visually-hidden CSS that keeps the announcement elements available. Do not use hidden, inert, aria-hidden, display:none or visibility:hidden on these elements or their ancestors.[^notify]

# Constructor

bindNotify(root: HTMLElement): NotifyHandle requires a connected data-notify root named by aria-label or distinct existing aria-labelledby IDs. Its role must be absent or region. One ul/ol[data-notify-list] contains only one direct li[data-notify-template]. The template contains one text-only data-notify-message and up to one of each named native control: button[type=button][data-notify-close], button[type=button][data-notify-action], and a[data-notify-link]. Keep the slots separate. Separate data-notify-status[role=status] and data-notify-alert[role=alert] elements stay outside that list. Nested notification roots within the repeated template, fixed repeated IDs and additional interactive controls are rejected before mutation. Live semantics on the root/list/template are rejected; only the two stable announcement elements should announce messages.[^notify]

# Methods

| Member | Behavior |
|---|---|
| show(message: string \| HTMLTemplateElement, options?): () => void | Adds one cloned item from nonempty text or a passive template. `urgent: true` uses the assertive channel. Other messages use the polite channel. Returns an idempotent dismissal function. |
| clear(): void | Removes owned items and clears both announcement regions. |
| dispose(): void | Removes listeners/items, restores the original template, attributes and announcement nodes, and releases ownership. Repeated disposal is safe. |

show and clear after disposal raise NOTIFY_DISPOSED. A retained dismissal function becomes a safe no-op after disposal. Invalid message or expiry options raise NOTIFY_MESSAGE. An invalid action or missing matching slot raises NOTIFY_ACTION. Invalid markup/names/ownership use NOTIFY_ROOT, NOTIFY_MARKUP, NOTIFY_NAME or NOTIFY_OWNED. Repeated/colliding authored IDs use DUPLICATE_ID. All errors identify api bindNotify.[^notify]

# Behavior

The binder detaches the original item template and caches the positions of the message and controls. Strings remain literal text. An authored `HTMLTemplateElement` can contain passive text structure such as `p`, `ul`, `strong`, or `code` and the attributes `class`, `dir`, `lang`, and `title`. The binder clones the approved fragment and sends its text to the chosen announcement channel. Invalid content leaves existing entries intact. Generated unique IDs link each authored control to its message.[^notify][^dom][^passive]

Stable regions have aria-live polite/assertive and aria-atomic true. Updating a channel inserts a fresh text node even when a message repeats. Visible message items do not have live semantics, avoiding a second announcement from the list. Dismissing the last announced item clears that channel; it does not reannounce older messages. New messages never take keyboard focus.[^notify]

Removing a focused item checks following items, then preceding items. It considers controls that remain in their items, prefers the close button before the configured action and falls back to the named notification region. clear/dispose move focus to the region only when an owned item contained focus. Unrelated focus stays in place. Entries default to persistent.[^notify]

# Actions and expiry

Pass `action: { run }` to show the authored button. The callback receives `{ element, event, dismiss }` without a receiver and controls dismissal. Pass `action: { href }` to show the authored link. The browser handles navigation and keyboard activation. Fragment links target the current document. Relative paths use its base URL. HTTP(S), mailto and tel are supported. Each item shows only the configured action slot. Moving the link out of its item revokes it.[^notify][^actions]

`timeout` accepts a finite number from 0 to 2,147,483,647 milliseconds. A positive value expires that item. Pointer hover and focus pause its remaining time. Removing an item stops its timer, and clearing or disposing the binder releases the current entries and announcement state.[^notify][^actions]

# Pitfalls

The template must be available and not hidden; binding replaces it with an internal position anchor. Use an outer application HTML template when assembling multiple screens. The two announcement regions can be visually hidden using application CSS but remain available to assistive technology. Urgent messages should be reserved for application conditions requiring interruption; there is no message-category registry or translation system.[^notify]

The application supplies accessible names for authored controls. The automated checks cover DOM and keyboard behavior. Manual assistive-technology review remains open.[^browser][^actions]

Use a message slot that accepts the chosen rich content. For example, use a `div` for paragraphs and lists.[^passive]

# Related

[Documents](documents.md) provides dynamic CVC page containers. [The shell example](shell-example.md) composes both binders with Form, Rows and Popup. [UI contracts](ui.md) lists the public entry.

[^notify]: Notification markup, announcements, focus and cleanup
[^dom]: Private attribute restoration and document-unique IDs
[^browser]: Notification browser checks
[^passive]: Shared passive HTML content rules
[^actions]: Authored actions, announcement text, expiry and cleanup
