// SPDX-License-Identifier: Apache-2.0
import { FrameworkError } from "../internal/framework-error.js";
import { focusVisible } from "./dom-state.js";
import type { PageInput, PageRequest, PageState, PaginationHandle } from "./index.js";

const boundRoots = new WeakSet<HTMLElement>();
const actionNames = ["first", "prev", "next", "last", "prev-set", "next-set"] as const;
type Action = (typeof actionNames)[number];
type Navigation = ReturnType<PaginationHandle["navigation"]>;

interface PaginationMessages {
  page?: (page: string) => string;
  status?: (page: string, pages: string) => string;
  empty?: string;
}

function pageError(code: string, message: string, cause?: unknown): FrameworkError {
  return new FrameworkError({ api: "bindPagination", code, message, cause });
}

function normalize(input: PageInput): PageState {
  if (!input || !Number.isSafeInteger(input.page) || input.page < 1 ||
      !Number.isSafeInteger(input.size) || input.size < 1 ||
      !Number.isSafeInteger(input.total) || input.total < 0) {
    throw pageError("PAGINATION_STATE", "Page and size must be positive integers, and total must be a nonnegative integer.");
  }
  const pages = Math.ceil(input.total / input.size);
  return Object.freeze({ page: Math.min(input.page, Math.max(1, pages)), size: input.size, total: input.total, pages });
}

function windowOption(windowSize: number | undefined): number | undefined {
  if (windowSize !== undefined && (!Number.isSafeInteger(windowSize) || windowSize < 1)) {
    throw pageError("PAGINATION_WINDOW", "The window size must be a positive safe integer.");
  }
  return windowSize;
}

function navigation({ page, size, total, pages }: PageState, configuredSize: number | undefined): Navigation {
  const windowSize = configuredSize ?? 5;
  const set = pages === 0 ? 0 : Math.floor((page - 1) / windowSize) + 1;
  const firstPage = pages === 0 ? 0 : configuredSize === undefined ?
    Math.max(1, Math.min(page - 2, pages - 4)) : (set - 1) * windowSize + 1;
  const lastPage = Math.min(pages, firstPage + (windowSize - 1));
  const startIndex = (page - 1) * size;
  const endIndex = startIndex + Math.min(size, total - startIndex);
  return Object.freeze({ windowSize, set, sets: Math.ceil(pages / windowSize), firstPage, lastPage, startIndex, endIndex });
}

function targets({ page, pages }: PageState, { set, sets, windowSize }: Navigation): Record<Action, number> {
  return { first: 1, prev: page - 1, next: page + 1, last: pages,
    "prev-set": set > 1 ? (set - 2) * windowSize + 1 : 0,
    "next-set": set < sets ? set * windowSize + 1 : 0 };
}

function one(root: HTMLElement, marker: string): HTMLElement | null {
  const found = root.querySelectorAll<HTMLElement>(`[${marker}]`);
  if (found.length > 1) throw pageError("PAGINATION_MARKUP", `Use at most one ${marker} element.`);
  return found[0] ?? null;
}

function synchronous<T>(value: T): T {
  if (value && (typeof value === "object" || typeof value === "function") && "then" in value && typeof value.then === "function") {
    void Promise.resolve(value).catch(() => {});
    throw new TypeError("Pagination label providers must return synchronously.");
  }
  return value;
}

function messageOptions(input: PaginationMessages): PaginationMessages {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("Pagination messages must be an object.");
  }
  const { page, status, empty } = input;
  if ((page !== undefined && typeof page !== "function") || (status !== undefined && typeof status !== "function") ||
      (empty !== undefined && (typeof empty !== "string" || !empty.trim()))) {
    throw new TypeError("Pagination messages need page/status functions and nonempty empty text.");
  }
  return { page, status, empty };
}

function textLabel(value: string): string {
  if (typeof value !== "string" || !value.trim()) throw new TypeError("A Pagination label must be nonempty text.");
  return value;
}

export function bindPagination(root: HTMLElement, options: {
  state: PageInput;
  windowSize?: number;
  locale?: string | (() => string);
  messages?: PaginationMessages | (() => PaginationMessages);
  onPage: (request: PageRequest, event: Event, navigation: Navigation) => void;
}): PaginationHandle {
  if (!(root instanceof HTMLElement)) {
    throw pageError("PAGINATION_ROOT", "The Pagination root must be an HTML element.");
  }
  if (boundRoots.has(root)) throw pageError("PAGINATION_OWNED", "This Pagination root is already bound.");
  const onPage = options?.onPage;
  if (typeof onPage !== "function") throw pageError("PAGINATION_CALLBACK", "Pagination needs an onPage callback.");
  const { locale, messages } = options;
  let current = normalize(options.state);
  let configuredSize = windowOption(options.windowSize);
  const actions = new Map<Action, HTMLButtonElement>();
  for (const name of actionNames) {
    const element = one(root, `data-page-${name}`);
    if (element !== null) {
      if (!(element instanceof HTMLButtonElement)) throw pageError("PAGINATION_MARKUP", `data-page-${name} needs a button.`);
      actions.set(name, element);
    }
  }
  const template = one(root, "data-page-template");
  if (template !== null && !(template instanceof HTMLButtonElement)) {
    throw pageError("PAGINATION_MARKUP", "data-page-template needs a button.");
  }
  if (template?.hasAttribute("id") || template?.querySelector("[id]")) {
    throw pageError("DUPLICATE_ID", "A repeated page button cannot contain a fixed DOM id.");
  }
  if (actions.size === 0 && template === null) {
    throw pageError("PAGINATION_MARKUP", "Pagination needs an authored page control or button template.");
  }
  const status = one(root, "data-page-status");
  const controls: HTMLElement[] = [...actions.values(), ...(template ? [template] : []), ...(status ? [status] : [])];
  if (controls.some((control, index) => controls.slice(index + 1).some(other => control.contains(other) || other.contains(control)))) {
    throw pageError("PAGINATION_MARKUP", "Each page marker needs its own separate element.");
  }

  if (configuredSize === undefined && (actions.has("prev-set") || actions.has("next-set"))) configuredSize = 5;
  let info = navigation(current, configuredSize);
  let destinations = targets(current, info);
  let fixedMessages: PaginationMessages = {};
  const originalStatus = status && { nodes: [...status.childNodes], live: status.getAttribute("aria-live") };
  const originalDisabled = new Map([...actions.values()].map(button => [button, button.disabled] as const));
  const anchor = root.ownerDocument.createComment("pagination pages");
  let clones = new Map<HTMLButtonElement, number>();
  let disposed = false, preparing = false, ownsTabIndex = false;

  function active(): void {
    if (disposed) throw pageError("PAGINATION_DISPOSED", "This Pagination has been disposed.");
  }

  function writable(): void {
    active();
    if (preparing) throw pageError("PAGINATION_LABELS", "Finish the label callback before changing Pagination.");
  }

  function prepare(state: PageState, view: Navigation) {
    preparing = true;
    try {
      const language = typeof locale === "function" ? synchronous(locale()) : locale;
      if (locale !== undefined && typeof language !== "string") throw new TypeError("Pagination locale must be a language tag.");
      const format = language === undefined ? String : new Intl.NumberFormat(language, { useGrouping: false }).format;
      const { page: pageLabel, status: statusLabel, empty = "No pages" } =
        typeof messages === "function" ? messageOptions(synchronous(messages())) : fixedMessages;
      const label = (text: string) => pageLabel ? textLabel(synchronous(pageLabel(text))) : `Page ${text}`;
      const numbers: { number: number; text: string; label: string }[] = [];
      if (template && state.pages > 0) {
        for (let number = view.firstPage; number <= view.lastPage; number++) {
          const text = format(number);
          numbers.push({ number, text, label: label(text) });
        }
      }
      let statusText = empty;
      if (status && state.pages > 0) {
        const page = format(state.page), pages = format(state.pages);
        statusText = statusLabel ? textLabel(synchronous(statusLabel(page, pages))) : `Page ${page} of ${pages}`;
      }
      return { numbers, statusText };
    } catch (cause) {
      if (cause instanceof FrameworkError && cause.api === "bindPagination") throw cause;
      throw pageError("PAGINATION_LABELS", "Pagination could not resolve its locale or labels.", cause);
    } finally {
      preparing = false;
    }
  }

  function available(button: HTMLButtonElement): boolean {
    return !button.matches(":disabled") && !button.closest('[hidden], [inert], [aria-disabled="true"]');
  }

  function render({ numbers, statusText }: ReturnType<typeof prepare>): void {
    const document = root.ownerDocument, focused = document.activeElement;
    const ownedFocus = focused instanceof HTMLButtonElement && (clones.has(focused) || originalDisabled.has(focused));
    const state = current;
    const { page, pages } = state;
    for (const [name, button] of actions) {
      const target = destinations[name];
      button.disabled = target < 1 || target === page || target > pages;
    }
    let currentButton: HTMLButtonElement | undefined;
    if (template) {
      const retained = new Map([...clones].map(([button, number]) => [number, button] as const));
      const next = new Map<HTMLButtonElement, number>();
      for (const { number, text, label } of numbers) {
        const button = retained.get(number) ?? template.cloneNode(true) as HTMLButtonElement;
        retained.delete(number);
        button.removeAttribute("data-page-template");
        button.removeAttribute("aria-labelledby");
        const numberNode = button.querySelector("[data-page-number]") ?? button;
        if (numberNode.textContent !== text) numberNode.textContent = text;
        if (button.getAttribute("aria-label") !== label) button.setAttribute("aria-label", label);
        if (number === page) { button.setAttribute("aria-current", "page"); currentButton = button; }
        else button.removeAttribute("aria-current");
        button.disabled = false;
        next.set(button, number);
      }
      for (const button of retained.values()) button.remove();
      let cursor: ChildNode = anchor;
      for (const button of next.keys()) {
        if (cursor.nextSibling !== button) cursor.after(button);
        cursor = button;
      }
      clones = next;
    }
    if (status && status.textContent !== statusText) status.textContent = statusText;
    function interrupted(): boolean {
      const active = document.activeElement;
      return disposed || current !== state ||
        Boolean(active && active !== document.body && active !== document.documentElement && !root.contains(active));
    }
    if (!ownedFocus || interrupted()) return;
    const focusOrStop = (button: HTMLButtonElement) =>
      (available(button) && focusVisible(button)) || interrupted();
    if (focusOrStop(focused) || (currentButton && focusOrStop(currentButton))) return;
    for (const button of actions.values()) if (focusOrStop(button)) return;
    if (!root.hasAttribute("tabindex")) { root.tabIndex = -1; ownsTabIndex = true; }
    focusVisible(root);
  }

  function onClick(event: MouseEvent): void {
    if (event.defaultPrevented || !(event.target instanceof Element)) return;
    const button = event.target.closest("button");
    if (!(button instanceof HTMLButtonElement) || !root.contains(button)) return;
    let page = clones.get(button);
    for (const [name, control] of actions) if (control === button) { page = destinations[name]; break; }
    if (page === undefined) return;
    event.preventDefault();
    if (preparing || !available(button) || page === current.page || page < 1 || page > current.pages) return;
    onPage({ page, size: current.size }, event, navigation({ ...current, page }, configuredSize));
  }

  function dispose(): void {
    if (disposed) return;
    writable();
    disposed = true;
    root.removeEventListener("click", onClick);
    for (const button of clones.keys()) button.remove();
    clones.clear();
    if (template) anchor.replaceWith(template);
    for (const [button, disabled] of originalDisabled) button.disabled = disabled;
    if (status && originalStatus) {
      status.replaceChildren(...originalStatus.nodes);
      if (originalStatus.live === null) status.removeAttribute("aria-live");
      else status.setAttribute("aria-live", originalStatus.live);
    }
    if (ownsTabIndex && root.getAttribute("tabindex") === "-1") root.removeAttribute("tabindex");
    boundRoots.delete(root);
  }

  if (boundRoots.has(root)) throw pageError("PAGINATION_OWNED", "This Pagination root is already bound.");
  boundRoots.add(root);
  let installed = false;
  try {
    if (messages !== undefined && typeof messages !== "function") {
      try { fixedMessages = messageOptions(synchronous(messages)); }
      catch (cause) { throw pageError("PAGINATION_LABELS", "Pagination could not resolve its messages.", cause); }
    }
    const initial = prepare(current, info);
    installed = true;
    if (template) template.replaceWith(anchor);
    if (status && !status.hasAttribute("aria-live")) status.setAttribute("aria-live", "polite");
    render(initial);
    root.addEventListener("click", onClick);
  } catch (cause) {
    if (installed) dispose();
    else boundRoots.delete(root);
    throw cause;
  }

  return {
    state() { active(); return current; },
    navigation() { active(); return info; },
    set(input, next) {
      writable();
      const state = normalize(input);
      const size = windowOption(next?.windowSize) ?? configuredSize;
      const nextInfo = navigation(state, size);
      const view = prepare(state, nextInfo);
      current = state;
      configuredSize = size;
      info = nextInfo;
      destinations = targets(state, info);
      render(view);
    },
    dispose
  };
}
