// SPDX-License-Identifier: Apache-2.0
import { FrameworkError } from "../internal/framework-error.js";
import { bindButton } from "./button.js";
import { focusVisible, restoreAttributes } from "./dom-state.js";

type Content = string | readonly string[] | HTMLTemplateElement;
type Value = string | number | boolean | null;
type Presentation = { values?: readonly Value[]; timeout?: number };

export interface MessageHandle {
  show(content: Content, options?: Presentation): () => void;
  clear(): void;
  dispose(): void;
}

const owners = new WeakSet<HTMLElement>();
const blocks = new WeakSet<HTMLElement>();
const textTags = new Set("b blockquote br code dd div dl dt em i kbd li mark ol p pre s samp small span strong sub sup u ul".split(" "));
const textAttributes = new Set(["class", "dir", "lang", "title"]);

function error(code: string, message: string): FrameworkError {
  return new FrameworkError({ api: "bindMessage", code, message });
}

function render(document: Document, view: Window & typeof globalThis, value: Content, values: readonly Value[]): DocumentFragment {
  const substitute = (text: string) => text.replace(/\{(0|[1-9]\d*)\}/g, (token, index: string) => {
    const replacement = values[Number(index)];
    return replacement === undefined ? token : String(replacement);
  });
  if (value instanceof view.HTMLTemplateElement) {
    for (const element of value.content.querySelectorAll("*")) {
      if (element.namespaceURI !== "http://www.w3.org/1999/xhtml" || !textTags.has(element.localName) ||
          [...element.attributes].some(attribute => !textAttributes.has(attribute.name))) {
        throw error("MESSAGE_CONTENT", "Message templates accept passive HTML text, classes and language attributes.");
      }
    }
    const fragment = document.importNode(value.content, true);
    const walker = document.createTreeWalker(fragment, view.NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) node.nodeValue = substitute(node.nodeValue ?? "");
    return fragment;
  }
  const lines = typeof value === "string" ? [value] : value;
  if (!Array.isArray(lines)) throw error("MESSAGE_CONTENT", "Show text, an array of text or an authored template.");
  const fragment = document.createDocumentFragment();
  for (const [index, line] of lines.entries()) {
    if (typeof line !== "string") throw error("MESSAGE_CONTENT", "Every message line must be text.");
    if (index > 0) fragment.append(document.createElement("br"));
    fragment.append(document.createTextNode(substitute(line)));
  }
  return fragment;
}

interface Display {
  remaining?: number;
  deadline?: number;
  timer?: number;
}

export function bindMessage(root: HTMLElement, options: { block?: HTMLElement } = {}): MessageHandle {
  const owner = root?.ownerDocument?.defaultView;
  if (!owner || !(root instanceof owner.HTMLElement)) throw error("MESSAGE_ROOT", "Bind an authored HTML message region.");
  const document = root.ownerDocument, view = owner;
  if (owners.has(root)) throw error("MESSAGE_OWNED", "This Message is already bound.");
  if (!options || typeof options !== "object" || Array.isArray(options)) throw error("MESSAGE_OPTIONS", "Message options must be an object.");
  const { block } = options;
  const overlaps = () => block?.contains(root) || block !== undefined && root.contains(block);
  if (block !== undefined && (!(block instanceof view.HTMLElement) || block.ownerDocument !== document || overlaps())) {
    throw error("MESSAGE_BLOCK", "Choose an authored blocking scope separate from the message region.");
  }
  const slots = root.querySelectorAll("[data-message-content]"), dismissals = root.querySelectorAll("[data-message-dismiss]");
  const content = slots[0] ?? root;
  const action = dismissals[0];
  if (slots.length > 1 || dismissals.length > 1 || !(content instanceof view.HTMLElement) ||
      content.matches("script, style, template, textarea, input, select, iframe, object, embed, img, br") ||
      action && (!(action instanceof view.HTMLButtonElement || action instanceof view.HTMLAnchorElement ||
        action instanceof view.HTMLInputElement && action.type === "button") ||
        content.contains(action) || action.contains(content))) {
    throw error("MESSAGE_MARKUP", "Use one HTML text region and at most one separate dismiss control.");
  }
  const dismiss = action;

  const restoreRoot = restoreAttributes(root, ["data-message-active"]);
  const restoreContent = restoreAttributes(content, ["aria-live"]);
  const restoreDismiss = dismiss && restoreAttributes(dismiss, ["hidden"]);
  const authored = [...content.childNodes];
  const listeners = new view.AbortController();
  let current: Display | undefined, releaseBlock: (() => void) | undefined;
  let returnFocus: HTMLElement | undefined;
  let disposed = false, hovered = root.matches(":hover"), ownsTabIndex = false, handedOff = false;

  function active(): void {
    if (disposed) throw error("MESSAGE_DISPOSED", "This Message has been disposed.");
  }

  function cancelTimer(display: Display): void {
    if (display.timer === undefined) return;
    view.clearTimeout(display.timer);
    display.timer = undefined;
    display.remaining = Math.max(0, display.deadline! - view.performance.now());
  }

  const observer = new view.MutationObserver(() => {
    if (!root.isConnected) hovered = false;
    if (current && (!root.isConnected || !root.contains(content) || dismiss && !root.contains(dismiss) ||
        block !== undefined && (!block.isConnected || overlaps()))) clear();
  });

  function schedule(): void {
    const display = current;
    if (!display || display.timer !== undefined || display.remaining === undefined || hovered ||
        root.contains(document.activeElement)) return;
    display.deadline = view.performance.now() + display.remaining;
    display.timer = view.setTimeout(() => {
      display.timer = undefined;
      if (current === display) clear();
    }, display.remaining);
  }

  function pause(): void {
    if (current) cancelTimer(current);
  }

  function end(): HTMLElement | undefined {
    if (!current) return;
    cancelTimer(current);
    current = undefined;
    observer.disconnect();
    const focused = document.activeElement;
    const previous = returnFocus;
    const ownedFocus = root.contains(focused) || handedOff && focused === document.body;
    returnFocus = undefined;
    handedOff = false;
    releaseBlock?.();
    releaseBlock = undefined;
    root.removeAttribute("data-message-active");
    if (dismiss) {
      if (root.contains(dismiss)) dismiss.hidden = true;
      else restoreDismiss?.();
    }
    if (ownsTabIndex && root.getAttribute("tabindex") === "-1") root.removeAttribute("tabindex");
    ownsTabIndex = false;
    content.replaceChildren();
    if (ownedFocus) return previous;
  }

  function clear(): void {
    active();
    const previous = end();
    if (previous) focusVisible(previous);
  }

  function onDismiss(event: Event): void {
    if (event.defaultPrevented || !current || !root.contains(dismiss) || dismissButton?.disabled()) return;
    event.preventDefault();
    clear();
  }

  let dismissButton: ReturnType<typeof bindButton> | undefined;
  if (owners.has(root)) throw error("MESSAGE_OWNED", "This Message is already bound.");
  owners.add(root);
  try {
    if (dismiss) {
      dismissButton = bindButton(dismiss);
      dismiss.addEventListener("click", onDismiss, { signal: listeners.signal });
      dismiss.hidden = true;
    }
    if (!content.hasAttribute("aria-live")) content.setAttribute("aria-live", "polite");
    content.replaceChildren();
    root.removeAttribute("data-message-active");
    root.addEventListener("pointerenter", () => { hovered = true; pause(); }, { signal: listeners.signal });
    root.addEventListener("pointerleave", () => { hovered = false; schedule(); }, { signal: listeners.signal });
    root.addEventListener("focusin", pause, { signal: listeners.signal });
    root.addEventListener("focusout", () => queueMicrotask(schedule), { signal: listeners.signal });
  } catch (cause) {
    owners.delete(root);
    listeners.abort();
    dismissButton?.dispose();
    restoreDismiss?.();
    restoreContent();
    restoreRoot();
    content.replaceChildren(...authored);
    throw cause;
  }

  return {
    show(value, settings = {}) {
      active();
      if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
        throw error("MESSAGE_OPTIONS", "Message presentation options must be an object.");
      }
      const { values = [], timeout = 0 } = settings;
      if (!Array.isArray(values) || values.some(item => item !== null && !["string", "number", "boolean"].includes(typeof item)) ||
          !Number.isSafeInteger(timeout) || timeout < 0 || timeout > 2147483647) {
        throw error("MESSAGE_OPTIONS", "Use indexed primitive values and a timeout from 0 to 2147483647 milliseconds.");
      }
      const fragment = render(document, view, value, values);
      active();
      if (value === "" || Array.isArray(value) && value.length === 0) { clear(); return () => {}; }
      if (timeout > 0 && !root.isConnected) {
        throw error("MESSAGE_ROOT", "A timed message needs a connected region.");
      }
      if (!root.contains(content) || dismiss && !root.contains(dismiss)) {
        throw error("MESSAGE_MARKUP", "The message content and dismiss control must remain in the authored region.");
      }
      if (block && (!root.isConnected || !block.isConnected || overlaps() || !releaseBlock && blocks.has(block))) {
        throw error("MESSAGE_BLOCK", "The blocking region must be connected, separate and available.");
      }
      const focused = document.activeElement;
      const moveFocus = block && !releaseBlock && block.contains(focused);
      if (!current) {
        returnFocus = focused instanceof view.HTMLElement && !root.contains(focused) ? focused : undefined;
        handedOff = Boolean(moveFocus);
      }
      pause();
      const display: Display = { remaining: timeout || undefined };
      current = display;
      if (block && !releaseBlock) {
        const restore = restoreAttributes(block, ["inert"]);
        blocks.add(block);
        releaseBlock = () => { restore(); blocks.delete(block); };
        block.inert = true;
      }
      root.setAttribute("data-message-active", "");
      content.replaceChildren(fragment);
      if (dismiss) dismiss.hidden = false;
      observer.disconnect();
      if (root.isConnected && (block || timeout > 0)) observer.observe(document.documentElement, { childList: true, subtree: true });
      if (moveFocus && (!dismiss || dismissButton?.disabled() || !focusVisible(dismiss)) && current === display) {
        const now = document.activeElement;
        if (now === focused || now === document.body || root.contains(now)) {
          if (!root.hasAttribute("tabindex")) { root.tabIndex = -1; ownsTabIndex = true; }
          focusVisible(root);
        }
      }
      schedule();
      return () => { if (current === display) clear(); };
    },
    clear,
    dispose() {
      if (disposed) return;
      disposed = true;
      const previous = end();
      listeners.abort();
      dismissButton?.dispose();
      content.replaceChildren(...authored);
      restoreContent();
      restoreDismiss?.();
      restoreRoot();
      owners.delete(root);
      if (previous) focusVisible(previous);
    }
  };
}
