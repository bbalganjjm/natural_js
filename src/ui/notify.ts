// SPDX-License-Identifier: Apache-2.0
import { FrameworkError } from "../internal/framework-error.js";
import { focusVisible, restoreAttributes, uniqueId } from "./dom-state.js";
import { clonePassiveTemplate } from "./passive-template.js";

type RunAction = (context: { element: HTMLButtonElement; event: MouseEvent; dismiss: () => void }) => void;
type NotifyAction = { run: RunAction; href?: never } | { href: string; run?: never };

export interface NotifyHandle {
  show(message: string | HTMLTemplateElement,
    options?: { urgent?: boolean; timeout?: number; action?: NotifyAction }): () => void;
  clear(): void;
  dispose(): void;
}

interface Entry {
  readonly element: HTMLLIElement;
  readonly close?: HTMLButtonElement;
  readonly control?: HTMLButtonElement | HTMLAnchorElement;
  readonly run?: RunAction;
  readonly channel: HTMLElement;
  readonly resources?: AbortController;
  stopExpiry?: () => void;
  resumeExpiry?: () => void;
}

const boundRoots = new WeakSet<HTMLElement>();
const unavailable = '[hidden], [inert], [aria-hidden="true"]';
const blockText = "blockquote, br, dd, div, dl, dt, li, ol, p, pre, ul";

function spokenText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue ?? "";
  const text = [...node.childNodes].map(spokenText).join("");
  return node instanceof Element && node.matches(blockText) ? " " + text + " " : text;
}

function notifyError(code: string, message: string): FrameworkError {
  return new FrameworkError({ api: "bindNotify", code, message });
}

export function bindNotify(root: HTMLElement): NotifyHandle {
  if (!(root instanceof HTMLElement) || !root.matches("[data-notify]") || !root.isConnected) {
    throw notifyError("NOTIFY_ROOT", "Notifications need a connected authored data-notify region.");
  }
  const document = root.ownerDocument, owner = document.defaultView;
  if (!owner) throw notifyError("NOTIFY_ROOT", "Notifications need a region in a live window.");
  const view = owner;
  if (boundRoots.has(root)) throw notifyError("NOTIFY_OWNED", "This notification region is already bound.");
  if (root.hasAttribute("role") && root.getAttribute("role") !== "region") {
    throw notifyError("NOTIFY_ROOT", "The notification root cannot have a different role.");
  }
  function owned(selector: string): HTMLElement[] {
    return [...root.querySelectorAll<HTMLElement>(selector)]
      .filter(element => element.closest("[data-notify]") === root);
  }
  const lists = owned("[data-notify-list]");
  const templates = owned("li[data-notify-template]");
  const statuses = owned("[data-notify-status]");
  const alerts = owned("[data-notify-alert]");
  const list = lists[0];
  const template = templates[0];
  const status = statuses[0];
  const alert = alerts[0];
  if (lists.length !== 1 || !(list instanceof HTMLUListElement || list instanceof HTMLOListElement) ||
      templates.length !== 1 || !(template instanceof HTMLLIElement) || template.parentElement !== list ||
      list.children.length !== 1 || statuses.length !== 1 || alerts.length !== 1 || status === alert ||
      status.getAttribute("role") !== "status" || alert.getAttribute("role") !== "alert" ||
      list.contains(status) || list.contains(alert) || status.contains(list) || alert.contains(list) ||
      status.contains(alert) || alert.contains(status) ||
      (list.hasAttribute("role") && list.getAttribute("role") !== "list") ||
      (template.hasAttribute("role") && template.getAttribute("role") !== "listitem")) {
    throw notifyError("NOTIFY_MARKUP", "Use one ul or ol item template and separate stable status and alert elements outside the list.");
  }
  for (const live of [status, alert]) {
    if (live.closest('[hidden], [inert], [aria-hidden="true"]')) {
      throw notifyError("NOTIFY_MARKUP", "Notification announcement elements must remain available to assistive technology.");
    }
    for (let parent: HTMLElement | null = live; parent; parent = parent.parentElement) {
      const style = view.getComputedStyle(parent);
      if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse") {
        throw notifyError("NOTIFY_MARKUP", "Hide announcement elements visually with CSS, without display:none or visibility:hidden.");
      }
    }
  }
  const authored = [template, ...template.querySelectorAll<HTMLElement>("*")];
  const messages = template.querySelectorAll("[data-notify-message]");
  const closes = template.querySelectorAll("[data-notify-close]");
  const buttons = template.querySelectorAll("[data-notify-action]");
  const links = template.querySelectorAll("[data-notify-link]");
  const message = messages[0], close = closes[0], button = buttons[0], link = links[0];
  const controls = [close, button, link].filter((control): control is Element => control !== undefined);
  const slots = [message, ...controls];
  if (messages.length !== 1 || !(message instanceof HTMLElement) || message.children.length ||
      message.matches("script, style, template, textarea, input, select, iframe, object, embed, img, br") ||
      closes.length > 1 || buttons.length > 1 || links.length > 1 ||
      [close, button].some(control => control && (!(control instanceof HTMLButtonElement) || control.type !== "button" ||
        control.hasAttribute("role") && control.getAttribute("role") !== "button")) ||
      link && (!(link instanceof HTMLAnchorElement) || link.hasAttribute("role") && link.getAttribute("role") !== "link") ||
      template.querySelector("[data-notify]") || [template, ...slots].some(element => element.closest(unavailable)) ||
      slots.some((slot, index) => slots.some((other, sibling) => index !== sibling && slot.contains(other)))) {
    throw notifyError("NOTIFY_MARKUP", "Use one text message and separate optional close button, action button and link slots.");
  }
  if (template.hasAttribute("id") || template.querySelector("[id]")) {
    throw notifyError("DUPLICATE_ID", "A repeated notification template cannot contain fixed DOM ids.");
  }
  const interactive = template.querySelectorAll<HTMLElement>(
    'a[href], area[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [tabindex], [contenteditable]:not([contenteditable="false"])'
  );
  if ([...interactive].some(element => !controls.includes(element))) {
    throw notifyError("NOTIFY_MARKUP", "Only the authored close, action and link slots can be interactive.");
  }
  const extraLive = [root, list, ...authored];
  if (extraLive.some(element =>
    (element.hasAttribute("aria-live") && element.getAttribute("aria-live") !== "off") ||
    ["alert", "status"].includes(element.getAttribute("role") ?? ""))) {
    throw notifyError("NOTIFY_MARKUP", "Only the stable notification status and alert elements should announce messages.");
  }
  const ids = new Set<string>();
  for (const element of [root, ...root.querySelectorAll<HTMLElement>("[id]")]) {
    if (!element.id) continue;
    if (ids.has(element.id)) throw notifyError("DUPLICATE_ID", "Notifications repeat an authored DOM id.");
    ids.add(element.id);
  }
  const counts = new Map<string, number>();
  for (const element of document.querySelectorAll("[id]")) {
    counts.set(element.id, (counts.get(element.id) ?? 0) + 1);
    if (!root.contains(element) && ids.has(element.id)) {
      throw notifyError("DUPLICATE_ID", "A notification DOM id already exists in the document.");
    }
  }
  function labelled(element: Element, text = false): boolean {
    const names = (element.getAttribute("aria-labelledby") ?? "").trim().split(/\s+/).filter(Boolean);
    if (names.length && (new Set(names).size !== names.length || names.some(id => counts.get(id) !== 1))) {
      throw notifyError("NOTIFY_NAME", "Notification labels must reference distinct existing DOM ids.");
    }
    if (names.length || element.getAttribute("aria-label")?.trim()) return true;
    if (!text) return false;
    const visible = element.cloneNode(true) as Element;
    for (const hidden of visible.querySelectorAll('[hidden], [inert], [aria-hidden="true"]')) hidden.remove();
    return !!visible.textContent?.trim() || [...visible.querySelectorAll("img[alt]")]
      .some(image => !!image.getAttribute("alt")?.trim());
  }
  if (!labelled(root) || controls.some(control => !labelled(control, true))) {
    throw notifyError("NOTIFY_NAME", "The notification region and controls need accessible names.");
  }
  const messageIndex = authored.indexOf(message);
  const closeIndex = close ? authored.indexOf(close as HTMLElement) : -1;
  const buttonIndex = button ? authored.indexOf(button as HTMLElement) : -1;
  const linkIndex = link ? authored.indexOf(link as HTMLElement) : -1;
  const restore = [restoreAttributes(root, ["role", "tabindex"]),
    restoreAttributes(status, ["aria-live", "aria-atomic"]), restoreAttributes(alert, ["aria-live", "aria-atomic"])];
  const originalStatus = [...status.childNodes];
  const originalAlert = [...alert.childNodes];
  const anchor = document.createComment("notification items");
  const entries = new Map<HTMLLIElement, Entry>();
  const byButton = new WeakMap<HTMLButtonElement, Entry>();
  const announced = new Map<HTMLElement, Entry>();
  let disposed = false;

  function attached(entry: Entry): boolean {
    return root.isConnected && root.contains(list) && anchor.parentNode === list && entry.element.parentNode === list;
  }

  const observer = new view.MutationObserver(changes => {
    if (!root.isConnected || !root.contains(list) || anchor.parentNode !== list) clear();
    else if (changes.some(change => change.removedNodes.length && list.contains(change.target))) {
      for (const entry of entries.values()) {
        if (!attached(entry)) dismiss(entry);
        else {
          const { control } = entry;
          if (control instanceof HTMLAnchorElement && !entry.element.contains(control)) control.removeAttribute("href");
          entry.resumeExpiry?.();
        }
      }
    }
  });

  function active(): void {
    if (disposed) throw notifyError("NOTIFY_DISPOSED", "This notification region has been disposed.");
  }
  function focusRoot(): void {
    if (!root.isConnected) return;
    if (!root.hasAttribute("tabindex")) root.tabIndex = -1;
    root.focus({ preventScroll: true });
  }
  function focusLost() {
    return document.activeElement === document.body || document.activeElement === null;
  }
  function release(entry: Entry): void {
    entry.resources?.abort();
    entry.stopExpiry?.();
    if (entry.control instanceof HTMLAnchorElement) entry.control.removeAttribute("href");
    entry.element.remove();
  }
  function dismiss(entry: Entry): void {
    if (!entries.has(entry.element)) return;
    const focused = entry.element.contains(document.activeElement);
    const siblings = focused ? [...entries.values()] : [];
    const index = siblings.indexOf(entry);
    const last = announced.get(entry.channel) === entry;
    entries.delete(entry.element);
    if (!entries.size) observer.disconnect();
    if (last) announced.delete(entry.channel);
    release(entry);
    if (disposed) return;
    if (last && !announced.has(entry.channel)) entry.channel.replaceChildren();
    if (!focused || !focusLost()) return;
    const next = [...siblings.slice(index + 1), ...siblings.slice(0, index).reverse()];
    for (const item of next) {
      if (!entries.has(item.element) || !attached(item)) continue;
      for (const control of [item.close, item.control]) {
        if (control && item.element.contains(control) && !control.closest(unavailable) && focusVisible(control)) return;
        if (disposed || !focusLost()) return;
      }
    }
    focusRoot();
  }
  function clear(): boolean {
    const previous = [...entries.values()];
    const focused = previous.some(entry => entry.element.contains(document.activeElement));
    entries.clear();
    observer.disconnect();
    announced.clear();
    status.replaceChildren();
    alert.replaceChildren();
    for (const entry of previous) release(entry);
    return focused;
  }
  function onClick(event: MouseEvent): void {
    const target = event.target instanceof Element ? event.target.closest("button[data-notify-close], button[data-notify-action]") : null;
    if (event.defaultPrevented || !(target instanceof HTMLButtonElement) || target.matches(":disabled")) return;
    const entry = byButton.get(target);
    if (!entry || !entries.has(entry.element) || !attached(entry) || !entry.element.contains(target)) return;
    if (target === entry.close) dismiss(entry);
    else {
      const { run } = entry;
      run?.({ element: target, event, dismiss: () => dismiss(entry) });
    }
  }

  function startExpiry(entry: Entry, timeout: number, signal: AbortSignal): void {
    const { element } = entry;
    let hovered = element.matches(":hover"), remaining = timeout, deadline = 0, timer: number | undefined;
    function pause() {
      if (timer === undefined) return;
      view.clearTimeout(timer);
      timer = undefined;
      remaining = Math.max(0, deadline - view.performance.now());
    }
    function resume() {
      if (signal.aborted || timer !== undefined || hovered || element.contains(document.activeElement)) return;
      deadline = view.performance.now() + remaining;
      timer = view.setTimeout(() => {
        timer = undefined;
        if (signal.aborted) return;
        if (hovered || element.contains(document.activeElement)) remaining = 0;
        else dismiss(entry);
      }, remaining);
    }
    element.addEventListener("pointerenter", () => { hovered = true; pause(); }, { signal });
    element.addEventListener("pointerleave", () => { hovered = false; resume(); }, { signal });
    element.addEventListener("focusin", pause, { signal, capture: true });
    element.addEventListener("focusout", () => view.queueMicrotask(resume), { signal, capture: true });
    entry.stopExpiry = pause;
    entry.resumeExpiry = resume;
    resume();
  }

  boundRoots.add(root);
  root.setAttribute("role", "region");
  status.setAttribute("aria-live", "polite");
  alert.setAttribute("aria-live", "assertive");
  for (const live of [status, alert]) { live.setAttribute("aria-atomic", "true"); live.replaceChildren(); }
  template.replaceWith(anchor);
  root.addEventListener("click", onClick);
  return {
    show(value, options = {}) {
      active();
      if (!options || typeof options !== "object" || Array.isArray(options)) {
        throw notifyError("NOTIFY_MESSAGE", "Notification options must be an object.");
      }
      const { urgent = false, timeout = 0, action } = options;
      active();
      if (typeof urgent !== "boolean" || typeof timeout !== "number" || !Number.isFinite(timeout) ||
          timeout < 0 || timeout > 2147483647) {
        throw notifyError("NOTIFY_MESSAGE", "Use a boolean urgent option and a timeout from 0 to 2147483647 ms.");
      }
      const fragment = typeof value === "string" ? document.createTextNode(value) :
        value instanceof view.HTMLTemplateElement ? clonePassiveTemplate(document, value) : null;
      const text = typeof value === "string" ? value : fragment ? spokenText(fragment).replace(/\s+/g, " ").trim() : "";
      if (!fragment || !text.trim()) {
        throw notifyError("NOTIFY_MESSAGE", "Show nonempty text or a passive authored HTML template.");
      }

      let run: RunAction | undefined, url: URL | undefined;
      if (action !== undefined) {
        if (!action || typeof action !== "object" || Array.isArray(action)) {
          throw notifyError("NOTIFY_ACTION", "Use one authored function or navigation action.");
        }
        const { run: callback, href } = action;
        active();
        if (typeof callback === "function" && href === undefined && buttonIndex !== -1) run = callback;
        else if (callback === undefined && typeof href === "string" && href.trim() && linkIndex !== -1) {
          try { url = new URL(href, href.trimStart().startsWith("#") ? document.URL : document.baseURI); }
          catch { throw notifyError("NOTIFY_ACTION", "Use a valid relative or absolute link."); }
          if (!["http:", "https:", "mailto:", "tel:"].includes(url.protocol)) {
            throw notifyError("NOTIFY_ACTION", "Use a hash, HTTP(S), mailto or tel link.");
          }
        } else throw notifyError("NOTIFY_ACTION", "Use an action matching its authored button or link slot.");
      }
      if (!root.isConnected || !root.contains(list) || anchor.parentNode !== list) {
        throw notifyError("NOTIFY_ROOT", "Show notifications in their connected authored region.");
      }
      const element = template.cloneNode(true) as HTMLLIElement;
      element.removeAttribute("data-notify-template");
      const nodes = [element, ...element.querySelectorAll<HTMLElement>("*")];
      const message = nodes[messageIndex];
      const close = closeIndex < 0 ? undefined : nodes[closeIndex] as HTMLButtonElement;
      const button = buttonIndex < 0 ? undefined : nodes[buttonIndex] as HTMLButtonElement;
      const link = linkIndex < 0 ? undefined : nodes[linkIndex] as HTMLAnchorElement;
      if (!run) button?.remove();
      if (link && url) link.href = url.href;
      else link?.remove();
      const control = run ? button : url ? link : undefined;
      message.replaceChildren(fragment);
      if (close || control) {
        message.id = uniqueId(document, "njs-notify-message");
        for (const target of [close, control]) {
          if (!target) continue;
          const described = new Set((target.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean));
          described.add(message.id);
          target.setAttribute("aria-describedby", [...described].join(" "));
        }
      }
      active();
      const channel = urgent ? alert : status;
      const resources = timeout || url ? new view.AbortController() : undefined;
      const entry: Entry = { element, close, control, run, channel, resources };
      if (link && url && resources) {
        const guard = (event: MouseEvent) => {
          if (entries.has(element) && attached(entry) && element.contains(link)) return;
          link.removeAttribute("href");
          event.preventDefault();
        };
        link.addEventListener("click", guard, { signal: resources.signal });
        link.addEventListener("auxclick", guard, { signal: resources.signal });
      }
      if (!entries.size) observer.observe(document, { childList: true, subtree: true });
      entries.set(element, entry);
      if (close) byButton.set(close, entry);
      if (run && button) byButton.set(button, entry);
      announced.set(channel, entry);
      anchor.before(element);
      if (entries.has(element) && !attached(entry)) dismiss(entry);
      if (announced.get(channel) === entry) channel.replaceChildren(document.createTextNode(text));
      if (timeout && resources && entries.has(element)) startExpiry(entry, timeout, resources.signal);
      return () => dismiss(entry);
    },
    clear() { active(); if (clear() && !disposed && focusLost()) focusRoot(); },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeEventListener("click", onClick);
      if (clear() && focusLost()) focusRoot();
      anchor.replaceWith(template);
      status.replaceChildren(...originalStatus);
      alert.replaceChildren(...originalAlert);
      for (const original of restore.reverse()) original();
      boundRoots.delete(root);
    }
  };
}
