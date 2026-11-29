// SPDX-License-Identifier: Apache-2.0
import { FrameworkError } from "../internal/framework-error.js";
import type { PageDefinition, PageHandle } from "../page/index.js";
import { mountInactivePage } from "../page/runtime.js";
import { restoreAttributes, uniqueId } from "./dom-state.js";
import { createTabPages, isTabPage, nextTab, panelHasFocusTarget, tabAbort } from "./tab-pages.js";
import type { TabPage } from "./tab-pages.js";
import { bindTabScroll } from "./tab-scroll.js";
import { createDocumentRequests } from "./document-requests.js";
import type { DocumentRequest, DocumentRequestOptions, DocumentRequestProgress } from "./document-requests.js";

type PrepareDocument = <Input, Output>(definition: PageDefinition<Input, Output>, input?: Input) => PageHandle<Output>;
type DocumentMetadata<Metadata> = Readonly<{ key: string; title: string; data: Readonly<Metadata> | undefined }>;
type DocumentContext<Metadata> = Readonly<{ caller: DocumentHandle<Metadata>; document: DocumentMetadata<Metadata> }>;
type DocumentPageContext<Metadata> = DocumentContext<Metadata> & Readonly<{ request: DocumentRequest }>;
type Navigation = { source?: string };
type Reason = "open" | "select" | "reload" | "close";
type Phase<Metadata> = DocumentContext<Metadata> & Readonly<{
  related: DocumentMetadata<Metadata> | null; reason: Reason; source: string | undefined;
}>;
type Guard<Metadata> = (context: Phase<Metadata> & { readonly signal: AbortSignal }) => boolean | void | Promise<boolean | void>;
type Observe<Metadata> = (context: Phase<Metadata>) => void;
type Eviction<Metadata> = DocumentContext<Metadata> & Readonly<{ incoming: string | null }>;
type Policy<Metadata> = {
  beforeActivate?: Guard<Metadata>;
  beforeDeactivate?: Guard<Metadata>;
  onActivate?: Observe<Metadata>;
  onDeactivate?: Observe<Metadata>;
  beforeEvict?: (context: Eviction<Metadata> & { readonly signal: AbortSignal }) => boolean | void | Promise<boolean | void>;
  onEvict?: (context: Eviction<Metadata>) => void;
};
type DocumentUpdate<Metadata> = { title?: string; data?: Metadata };
type ProposedEntry<Metadata> = { metadata: DocumentMetadata<Metadata>; policy: Policy<Metadata>; recreate: boolean };
type DocumentDescriptor<Metadata> = { title: string; data?: Metadata; lifetime?: "retain" | "recreate" } & Policy<Metadata> & (
  { page(host: HTMLElement, context: DocumentPageContext<Metadata>): TabPage; prepare?: never } |
  { prepare(mount: PrepareDocument, host: HTMLElement, context: DocumentPageContext<Metadata>): TabPage; page?: never }
);

export interface DocumentHandle<Metadata = unknown> {
  open(key: string, document: DocumentDescriptor<Metadata>, navigation?: Navigation): Promise<void>;
  metadata(key: string): DocumentMetadata<Metadata>;
  update(key: string, patch: DocumentUpdate<Metadata>): DocumentMetadata<Metadata>;
  select(key: string, navigation?: Navigation): Promise<void>;
  selected(): string | null;
  keys(): readonly string[];
  close(key: string): Promise<boolean>;
  closeAll(options?: { keepActive?: boolean }): Promise<Readonly<{ closed: readonly string[]; refused: readonly string[] }>>;
  stateful(key: string): boolean;
  evictState(key: string): Promise<boolean>;
  reload(key: string, navigation?: Navigation): Promise<void>;
  request: DocumentRequest;
  requestState(): DocumentRequestProgress;
  resetRequestProgress(): void;
  dispose(): Promise<void>;
}

interface DocumentTab {
  readonly key: string;
  readonly wrapper: HTMLElement;
  readonly button: HTMLButtonElement;
  readonly title: HTMLElement;
  readonly close: HTMLButtonElement;
}

interface DocumentMenuItem {
  readonly wrapper: HTMLElement;
  readonly select: HTMLButtonElement;
  readonly title: HTMLElement;
  readonly close: HTMLButtonElement;
}

interface DocumentEntry<Metadata> {
  readonly key: string;
  readonly tab?: DocumentTab;
  readonly menu?: DocumentMenuItem;
  readonly panel: HTMLElement;
  readonly panelTabIndex: string | null;
  readonly page: (host: HTMLElement, context: DocumentPageContext<Metadata>) => TabPage;
  readonly prepared: boolean;
  readonly titleNamesPanel: boolean;
  readonly policy: Policy<Metadata>;
  readonly recreate: boolean;
  metadata: DocumentMetadata<Metadata>;
  closing: boolean;
}

type SingleOpening<Metadata> = { key: string; abort: AbortController; entry?: DocumentEntry<Metadata>; done?: Promise<void> };

const boundRoots = new WeakSet<HTMLElement>();
const interactive = 'a[href], area[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [tabindex], [contenteditable]:not([contenteditable="false"])';

function documentError(code: string, message: string, detail?: Record<string, unknown>): FrameworkError {
  return new FrameworkError({ api: "bindDocuments", code, message, detail });
}

function capturePolicy<Metadata>(source: Policy<Metadata>): Policy<Metadata> {
  const { beforeActivate, beforeDeactivate, onActivate, onDeactivate, beforeEvict, onEvict } = source;
  for (const callback of [beforeActivate, beforeDeactivate, onActivate, onDeactivate, beforeEvict, onEvict]) {
    if (callback !== undefined && typeof callback !== "function") {
      throw documentError("DOCUMENT_OPTIONS", "Document transition hooks must be callable.");
    }
  }
  return { beforeActivate, beforeDeactivate, onActivate, onDeactivate, beforeEvict, onEvict };
}

function navigationSource(navigation?: Navigation): string | undefined {
  const source = navigation?.source;
  if (source !== undefined && typeof source !== "string") throw documentError("DOCUMENT_OPTIONS", "A navigation source is a string.");
  return source;
}

export function bindDocuments<Metadata = unknown>(root: HTMLElement, options: Policy<Metadata> & {
  mode?: "mdi" | "sdi";
  maxTabs?: number;
  maxStateful?: number;
  addLast?: boolean;
  beforeClose?: (key: string) => boolean | Promise<boolean>;
  errorText?: string;
  requestProgress?: DocumentRequestOptions;
} = {}): DocumentHandle<Metadata> {
  if (!(root instanceof HTMLElement) || !root.matches("[data-documents]") || !root.isConnected) {
    throw documentError("DOCUMENT_ROOT", "Documents need a connected authored [data-documents] root.");
  }
  if (boundRoots.has(root)) throw documentError("DOCUMENT_OWNED", "This Documents root is already bound.");
  if (!options || typeof options !== "object" ||
      (Object.getPrototypeOf(options) !== Object.prototype && Object.getPrototypeOf(options) !== null) ||
      (options.mode !== undefined && options.mode !== "mdi" && options.mode !== "sdi") ||
      (options.beforeClose !== undefined && typeof options.beforeClose !== "function") ||
      (options.errorText !== undefined && (typeof options.errorText !== "string" || !options.errorText.trim()))) {
    throw documentError("DOCUMENT_OPTIONS", "Documents need a close guard function and nonempty error text when supplied.");
  }
  const single = options.mode === "sdi";
  const { maxTabs = 0, maxStateful = 0, addLast = true } = options;
  if (!Number.isSafeInteger(maxTabs) || maxTabs < 0 || !Number.isSafeInteger(maxStateful) || maxStateful < 0 ||
      typeof addLast !== "boolean") {
    throw documentError("DOCUMENT_OPTIONS", "Use nonnegative integer document limits and a boolean addLast.");
  }
  const shell = capturePolicy(options);
  const document = root.ownerDocument;
  function owned(selector: string): HTMLElement[] {
    return [...root.querySelectorAll<HTMLElement>(selector)]
      .filter(element => element.closest("[data-documents]") === root);
  }
  function one(selector: string): HTMLElement {
    const matches = owned(selector);
    if (matches.length !== 1) throw documentError("DOCUMENT_MARKUP", `Documents need one authored ${selector}.`);
    return matches[0];
  }
  const list = single ? undefined : one('[role="tablist"]');
  const orientation = list?.getAttribute("aria-orientation") ?? null;
  const items = single ? undefined : one("[data-document-items]");
  const panels = one("[data-document-panels]");
  const empty = one("[data-document-empty]");
  const alert = one("[data-document-error]");
  const tabTemplate = single ? undefined : one("template[data-document-tab-template]");
  const panelTemplate = one("template[data-document-panel-template]");
  const menus = single ? [] : owned("[data-document-menu]");
  const menu = menus[0];
  const menuItems = menu && one("[data-document-menu-items]");
  const menuTemplate = menu && one("template[data-document-menu-template]");
  if (menus.length > 1 || menu && (menu.popover !== "auto" || !menuItems || !menu.contains(menuItems) ||
      !(menuTemplate instanceof HTMLTemplateElement) || menuItems.children.length !== 1 ||
      menuItems.firstElementChild !== menuTemplate)) {
    throw documentError("DOCUMENT_MARKUP", "Use one authored auto popover with a document menu items host and menu item template.");
  }
  const regions = [list, items, panels, empty, alert, menu].filter(region => region !== undefined);
  const overlapping = regions.some((region, index) => regions.slice(index + 1)
    .some(other => region.contains(other) || other.contains(region)));
  if (!(panelTemplate instanceof HTMLTemplateElement) || !panels.contains(panelTemplate) || overlapping ||
      alert.getAttribute("role") !== "alert" || panels.children.length !== 1 || panels.firstElementChild !== panelTemplate ||
      (list && (!(tabTemplate instanceof HTMLTemplateElement) || !list.contains(tabTemplate) ||
        items!.childElementCount || items!.textContent?.trim() || list.hasAttribute("aria-owns") ||
        (orientation !== null && orientation !== "horizontal" && orientation !== "vertical") || list.querySelector(interactive) ||
        !(list.getAttribute("aria-label")?.trim() || list.getAttribute("aria-labelledby")?.trim())))) {
    throw documentError("DOCUMENT_MARKUP", "Documents need distinct panel, empty and error regions, and a named tablist in MDI mode.");
  }
  const ids = new Set<string>();
  for (const element of [root, ...root.querySelectorAll<HTMLElement>("[id]")]) {
    if (!element.id) continue;
    if (ids.has(element.id)) throw documentError("DUPLICATE_ID", "Documents repeat an authored DOM id.", { id: element.id });
    ids.add(element.id);
  }
  const labelIds = !list || list.getAttribute("aria-label")?.trim() ? [] : list.getAttribute("aria-labelledby")!.trim().split(/\s+/);
  const counts = new Map(labelIds.map(id => [id, 0]));
  for (const element of document.querySelectorAll<HTMLElement>("[id]")) {
    if (!root.contains(element) && ids.has(element.id)) {
      throw documentError("DUPLICATE_ID", "A Documents DOM id already exists in the document.", { id: element.id });
    }
    if (counts.has(element.id)) counts.set(element.id, counts.get(element.id)! + 1);
  }
  if (new Set(labelIds).size !== labelIds.length || labelIds.some(id => counts.get(id) !== 1)) {
    throw documentError("DOCUMENT_MARKUP", "Tab list labels must reference distinct existing DOM ids.");
  }
  function templateRoot(template: HTMLTemplateElement): HTMLElement {
    const element = template.content.firstElementChild;
    if (template.content.children.length !== 1 || !(element instanceof HTMLElement) ||
        element.hasAttribute("id") || element.querySelector("[id]") ||
        element.matches("script, iframe, object, embed, template, [data-documents]") ||
        element.querySelector("script, iframe, object, embed, template, [data-documents]")) {
      throw documentError("DOCUMENT_MARKUP", "Each document template needs one HTML root without fixed IDs or executable content.");
    }
    for (const node of [element, ...element.querySelectorAll<HTMLElement>("*")]) {
      if ([...node.attributes].some(attribute => attribute.name.toLowerCase().startsWith("on"))) {
        throw documentError("DOCUMENT_MARKUP", "Document templates cannot contain inline event handlers.");
      }
    }
    return element;
  }
  const tabSource = tabTemplate instanceof HTMLTemplateElement ? templateRoot(tabTemplate) : undefined;
  const panelSource = templateRoot(panelTemplate);
  const menuSource = menuTemplate instanceof HTMLTemplateElement ? templateRoot(menuTemplate) : undefined;
  if (tabSource) {
    const sourceTabs = tabSource.querySelectorAll("[data-document-tab]");
    const sourceCloses = tabSource.querySelectorAll("[data-document-close]");
    const sourceTitles = tabSource.querySelectorAll("[data-document-title]");
    const sourceTab = sourceTabs[0], sourceClose = sourceCloses[0], sourceTitle = sourceTitles[0];
    const closeLabelIds = sourceClose?.getAttribute("aria-labelledby")?.trim().split(/\s+/);
    const closeNameValid = closeLabelIds
      ? new Set(closeLabelIds).size === closeLabelIds.length && closeLabelIds.every(id => id &&
        [...document.querySelectorAll<HTMLElement>("[id]")].filter(element => element.id === id).length === 1)
      : Boolean(sourceClose?.getAttribute("aria-label")?.trim() || sourceClose?.textContent?.trim());
    if (tabSource.matches(interactive) || sourceTabs.length !== 1 || sourceCloses.length !== 1 || sourceTitles.length !== 1 ||
        !(sourceTab instanceof HTMLButtonElement) || !(sourceClose instanceof HTMLButtonElement) ||
        !(sourceTitle instanceof HTMLElement) || sourceTab.type !== "button" || sourceClose.type !== "button" ||
        sourceTab.disabled || sourceClose.disabled || sourceTab.getAttribute("role") !== "tab" ||
        sourceTab.parentElement !== sourceClose.parentElement || !sourceTab.contains(sourceTitle) ||
        sourceTitle.matches(interactive) || sourceTitle.childElementCount ||
        tabSource.querySelectorAll(interactive).length !== 2 || !closeNameValid) {
      throw documentError("DOCUMENT_MARKUP", "The tab template needs sibling tab and close buttons with a title marker.");
    }
  }
  if (menuSource) {
    const select = menuSource.querySelector("[data-document-menu-select]");
    const close = menuSource.querySelector("[data-document-menu-close]");
    const title = menuSource.querySelector("[data-document-menu-title]");
    if (menuSource.matches(interactive) || !(select instanceof HTMLButtonElement) ||
        !(close instanceof HTMLButtonElement) || !(title instanceof HTMLElement) || select === close ||
        select.type !== "button" || close.type !== "button" || select.disabled || close.disabled ||
        select.hasAttribute("role") || close.hasAttribute("role") || !select.contains(title) ||
        title.matches(interactive) || title.childElementCount ||
        menuSource.querySelectorAll("[data-document-menu-select], [data-document-menu-close], [data-document-menu-title]").length !== 3 ||
        menuSource.querySelectorAll(interactive).length !== 2 ||
        !(close.getAttribute("aria-label")?.trim() || close.textContent?.trim())) {
      throw documentError("DOCUMENT_MARKUP", "The document menu template needs a native select button with a title and a named close button.");
    }
  }
  const panelRole = panelSource.getAttribute("role");
  const panelKind = single ? panelRole === "region" || panelRole === null && panelSource.localName === "section" : panelRole === "tabpanel";
  if (panelSource.matches(interactive) || panelSource.childElementCount || panelSource.textContent?.trim() ||
      !panelKind) {
    throw documentError("DOCUMENT_MARKUP", "Use an empty tabpanel in MDI or an empty section or region in SDI.");
  }

  const requests = createDocumentRequests(root, options.requestProgress);
  const restore = [restoreAttributes(root, ["tabindex"])];
  const scroll = list && items ? bindTabScroll(root, list, [], items) : undefined;
  if (scroll) restore.push(scroll.dispose);
  if (list) restore.push(restoreAttributes(list, ["role", "aria-owns", "aria-orientation"]));
  const emptyHidden = empty.hidden;
  const alertHidden = alert.hidden;
  const alertNodes = [...alert.childNodes];
  restore.push(() => { empty.hidden = emptyHidden; alert.hidden = alertHidden; alert.replaceChildren(...alertNodes); });
  const entries = new Map<string, DocumentEntry<Metadata>>();
  const pendingOpens = new Map<string, Promise<void>>();
  const closing = new Map<string, Promise<boolean>>();
  const controller = new AbortController();
  let selected: string | null = null;
  let focused: string | null = null;
  let busy = false;
  let disposed = false;
  let disposal: Promise<void> | undefined;
  let singleOpening: SingleOpening<Metadata> | undefined;
  let singleCommitted: DocumentEntry<Metadata> | undefined;
  let singleRevision = 0;
  let candidateCleanup = Promise.resolve();

  function showError(show: boolean): void {
    if (disposed) return;
    alert.hidden = !show;
    alert.textContent = show ? options.errorText ?? "Document could not be opened or closed." : "";
  }
  function ordered(): DocumentEntry<Metadata>[] {
    const values = [...entries.values()];
    return addLast ? values : values.reverse();
  }
  function tabs(): DocumentTab[] {
    return ordered().flatMap(entry => entry.tab ? [entry.tab] : []);
  }
  function dismissMenu(): void {
    if (menu?.matches(":popover-open")) menu.hidePopover();
  }
  function render(): void {
    if (disposed) return;
    if (list) {
      const available = ordered().filter(entry => !entry.closing);
      if (!focused || !entries.has(focused) || entries.get(focused)!.closing) focused = selected ?? available[0]?.key ?? null;
      list.setAttribute("role", entries.size ? "tablist" : "group");
      if (entries.size) list.setAttribute("aria-owns", tabs().map(tab => tab.button.id).join(" "));
      else list.removeAttribute("aria-owns");
      if (entries.size && orientation !== null) list.setAttribute("aria-orientation", orientation);
      else list.removeAttribute("aria-orientation");
    }
    const shown = selected ?? singleCommitted?.key ?? null;
    empty.hidden = shown !== null;
    for (const entry of entries.values()) {
      const visible = entry.key === shown;
      if (entry.tab) {
        entry.tab.button.setAttribute("aria-selected", String(visible));
        entry.tab.button.tabIndex = entry.key === focused && !entry.closing ? 0 : -1;
      }
      if (entry.menu) {
        if (visible) entry.menu.select.setAttribute("aria-current", "true");
        else entry.menu.select.removeAttribute("aria-current");
      }
      entry.panel.hidden = !visible;
      if (visible && busy) entry.panel.setAttribute("aria-busy", "true");
      else entry.panel.removeAttribute("aria-busy");
      if (visible && !panelHasFocusTarget(entry.panel)) entry.panel.tabIndex = 0;
      else if (entry.panelTabIndex === null) entry.panel.removeAttribute("tabindex");
      else entry.panel.setAttribute("tabindex", entry.panelTabIndex);
    }
  }
  function focusEmpty(): void {
    const target = [...empty.querySelectorAll<HTMLElement>(interactive)].find(element =>
      element.tabIndex >= 0 && !element.matches(":disabled") &&
      !element.closest('[hidden], [inert], [aria-hidden="true"]') &&
      element.getClientRects().length > 0 && getComputedStyle(element).visibility === "visible");
    if (target) target.focus({ preventScroll: true });
    else {
      if (!root.hasAttribute("tabindex")) root.tabIndex = -1;
      root.focus({ preventScroll: true });
    }
  }
  const pages = createTabPages({
    create(key) {
      const entry = entries.get(key)!;
      const lifetime = new AbortController();
      try {
        const page = entry.page(entry.panel, Object.freeze({ caller: handle, document: entry.metadata, request: requests.bind(key, lifetime.signal) }));
        if (!isTabPage(page)) { lifetime.abort(); return page; }
        return {
          ready: page.ready,
          activate: () => page.activate(),
          deactivate: () => page.deactivate(),
          dispose() { lifetime.abort(); return page.dispose(); }
        };
      } catch (cause) {
        lifetime.abort();
        throw cause;
      }
    },
    initializeOnly: key => entries.get(key)?.prepared === true,
    recreate: key => entries.get(key)?.recreate === true && !single,
    eligible: key => entries.get(key)?.closing === false || pendingOpens.has(key),
    retention: single ? undefined : {
      maximum: maxStateful,
      async permit(key, incoming, signal) {
        const entry = entries.get(key);
        if (!entry) return true;
        const context = Object.freeze({ caller: handle, document: entry.metadata, incoming, signal });
        for (const guard of [shell.beforeEvict, entry.policy.beforeEvict]) {
          if (signal.aborted) throw tabAbort();
          if (!guard) continue;
          const allowed = await guard(context);
          if (signal.aborted) throw tabAbort();
          if (allowed === false) return false;
          if (allowed !== undefined && allowed !== true) {
            throw documentError("DOCUMENT_GUARD", "An eviction guard must return a boolean or undefined.", { key });
          }
        }
        return true;
      },
      refused: key => documentError("DOCUMENT_VETO", "The document refused state eviction.", { key }),
      released(key, incoming) {
        const entry = entries.get(key);
        if (!entry) return;
        const context = Object.freeze({ caller: handle, document: entry.metadata, incoming });
        for (const observe of [shell.onEvict, entry.policy.onEvict]) {
          if (!observe || disposed) continue;
          const result: unknown = observe(context);
          if (result && (typeof result === "object" || typeof result === "function") &&
              "then" in result && typeof result.then === "function") {
            void Promise.resolve(result).catch(() => {});
            throw documentError("DOCUMENT_OPTIONS", "Eviction notifications must finish synchronously.", { key });
          }
        }
      }
    },
    invalidPage: () => documentError("DOCUMENT_PAGE", "A document factory must return a PageHandle-compatible page."),
    change(key, loading, focus) {
      selected = key;
      busy = loading;
      if (focus) focused = key;
      render();
      const button = key === null ? undefined : entries.get(key)?.tab?.button;
      if (!loading && button) scroll?.reveal(button);
    },
    moveFocus(previous, next) {
      const oldPanel = previous === null ? undefined : entries.get(previous)?.panel;
      if (oldPanel?.contains(document.activeElement)) entries.get(next)?.tab?.button.focus({ preventScroll: true });
    },
    error: showError,
    recovered(failed, restored) {
      if (document.activeElement === entries.get(failed)?.tab?.button && restored !== null) {
        entries.get(restored)?.tab?.button.focus({ preventScroll: true });
      }
    }
  });
  function requireEntry(key: string): DocumentEntry<Metadata> {
    if (disposed) throw documentError("DOCUMENT_DISPOSED", "This Documents binding has been disposed.");
    const entry = entries.get(key);
    if (!entry) throw documentError("DOCUMENT_KEY", "Unknown document key.", { key });
    if (entry.closing) throw documentError("DOCUMENT_CLOSING", "This document is closing.", { key });
    return entry;
  }

  function committedEntry(key: string): DocumentEntry<Metadata> {
    const entry = requireEntry(key);
    if (single && singleCommitted !== entry) {
      throw documentError("DOCUMENT_KEY", "Unknown committed document key.", { key });
    }
    return entry;
  }
  async function checkTransition(previous: DocumentEntry<Metadata> | undefined,
    next: { metadata: DocumentMetadata<Metadata>; policy: Policy<Metadata> }, reason: Reason,
    source: string | undefined, signal: AbortSignal): Promise<void> {
    const leaving = previous && (previous.metadata.key !== next.metadata.key || reason === "reload");
    const admit = async (guard: Guard<Metadata> | undefined, document: DocumentMetadata<Metadata>,
      related: DocumentMetadata<Metadata> | null) => {
      if (signal.aborted) throw tabAbort();
      if (!guard) return;
      const allowed = await guard(Object.freeze({ caller: handle, document, related, reason, source, signal }));
      if (signal.aborted) throw tabAbort();
      if (allowed === false) throw documentError("DOCUMENT_VETO", "A document transition was refused.", { key: document.key, reason });
      if (allowed !== undefined && allowed !== true) {
        throw documentError("DOCUMENT_GUARD", "A transition guard must return a boolean or undefined.", { key: document.key, reason });
      }
    };
    if (leaving) {
      await admit(shell.beforeDeactivate, previous.metadata, next.metadata);
      await admit(previous.policy.beforeDeactivate, previous.metadata, next.metadata);
    }
    await admit(shell.beforeActivate, next.metadata, previous?.metadata ?? null);
    await admit(next.policy.beforeActivate, next.metadata, previous?.metadata ?? null);
  }

  function announce(previous: DocumentEntry<Metadata> | undefined, next: DocumentEntry<Metadata>,
    reason: Reason, source: string | undefined): void {
    const notify = (observe: Observe<Metadata> | undefined, document: DocumentMetadata<Metadata>,
      related: DocumentMetadata<Metadata> | null) => {
      if (disposed || !observe) return;
      const output: unknown = observe(Object.freeze({ caller: handle, document, related, reason, source }));
      if (output && (typeof output === "object" || typeof output === "function") &&
          "then" in output && typeof output.then === "function") {
        void Promise.resolve(output).catch(() => {});
        throw documentError("DOCUMENT_OPTIONS", "Committed document notifications must finish synchronously.", { key: document.key });
      }
    };
    if (previous && (previous !== next || reason === "reload")) {
      notify(shell.onDeactivate, previous.metadata, next.metadata);
      notify(previous.policy.onDeactivate, previous.metadata, next.metadata);
    }
    notify(shell.onActivate, next.metadata, previous?.metadata ?? null);
    notify(next.policy.onActivate, next.metadata, previous?.metadata ?? null);
  }

  function transition(entry: DocumentEntry<Metadata>, reason: Reason, source: string | undefined) {
    return {
      before(previous: string | null, signal: AbortSignal) {
        return checkTransition(previous === null ? undefined : entries.get(previous), entry, reason, source, signal);
      },
      committed(previous: string | null) {
        announce(previous === null ? undefined : entries.get(previous), entry, reason, source);
      }
    };
  }

  function select(key: string, navigation?: Navigation, reason: Reason = "select"): Promise<void> {
    let entry: DocumentEntry<Metadata>, source: string | undefined;
    try { entry = requireEntry(key); source = navigationSource(navigation); } catch (cause) { return Promise.reject(cause); }
    if (single && singleCommitted?.key !== key) {
      return Promise.reject(documentError("DOCUMENT_KEY", "Unknown committed document key.", { key }));
    }
    if (singleOpening) return afterCancel(() => pages.select(key));
    if (entry.tab && pages.selected() === key && pages.requested() === key) scroll?.reveal(entry.tab.button);
    return pages.select(key, undefined, transition(entry, reason, source));
  }
  function moveMenuSelectionFirst(entry: DocumentEntry<Metadata>): void {
    if (disposed || scroll || selected !== entry.key || entries.get(entry.key) !== entry || !entry.tab || !entry.menu ||
        items!.firstElementChild === entry.tab.wrapper) return;
    entries.delete(entry.key);
    if (addLast) {
      const remaining = [...entries];
      entries.clear();
      entries.set(entry.key, entry);
      for (const [key, candidate] of remaining) entries.set(key, candidate);
    } else entries.set(entry.key, entry);
    items!.prepend(entry.tab.wrapper);
    menuItems!.insertBefore(entry.menu.wrapper, menuTemplate!.nextSibling);
    render();
  }
  async function abortable<Value>(signal: AbortSignal, action: () => Value | Promise<Value>): Promise<Value> {
    if (signal.aborted) throw tabAbort();
    let onAbort: () => void = () => {};
    const cancelled = new Promise<never>((_, reject) => {
      onAbort = () => reject(tabAbort());
      signal.addEventListener("abort", onAbort, { once: true });
    });
    try {
      const result = await Promise.race([Promise.resolve().then(() => { if (signal.aborted) throw tabAbort(); return action(); }), cancelled]);
      if (signal.aborted) throw tabAbort();
      return result;
    } finally { signal.removeEventListener("abort", onAbort); }
  }

  async function permitted(key: string, signal = controller.signal): Promise<boolean> {
    const allow = await abortable(signal, () => options.beforeClose ? options.beforeClose(key) : true);
    if (typeof allow !== "boolean") throw documentError("DOCUMENT_GUARD", "beforeClose must return a boolean.", { key });
    return allow;
  }

  async function retire(entry: DocumentEntry<Metadata>): Promise<void> {
    try { if (entries.get(entry.key) === entry) await pages.remove(entry.key); }
    finally {
      if (entries.get(entry.key) === entry) entries.delete(entry.key);
      entry.tab?.wrapper.remove();
      if (entry.tab) scroll?.unobserve(entry.tab.button);
      entry.menu?.wrapper.remove();
      entry.panel.remove();
      render();
    }
  }
  function close(key: string): Promise<boolean> {
    if (disposed) return Promise.reject(documentError("DOCUMENT_DISPOSED", "This Documents binding has been disposed."));
    const pending = closing.get(key);
    if (pending) return pending;
    const cancelOpening = singleOpening && (key === singleOpening.key || key === singleCommitted?.key);
    const entry = single ? (singleCommitted?.key === key ? singleCommitted : undefined) : entries.get(key);
    const cancelAdmission = !entry && pendingOpens.has(key);
    if (!entry && !cancelOpening && !cancelAdmission) return Promise.resolve(true);
    let cancellation: Promise<void> | undefined;
    const result = Promise.resolve().then(async () => {
      if (cancellation) await cancellation;
      if (!entry || single && singleCommitted !== entry) return true;
      try {
        if (!await permitted(key)) return false;
        if (disposed) throw tabAbort();
        const order = ordered();
        const index = order.indexOf(entry);
        const adjacent = () => order.slice(index + 1).find(candidate => entries.get(candidate.key) === candidate && !candidate.closing) ??
          order.slice(0, index).reverse().find(candidate => entries.get(candidate.key) === candidate && !candidate.closing);
        const neighbor = adjacent();
        const hadFocus = entry.tab?.wrapper.contains(document.activeElement) || entry.panel.contains(document.activeElement);
        const wasSelected = pages.selected() === key || pages.requested() === key;
        if (entry.menu?.wrapper.contains(document.activeElement)) dismissMenu();
        entry.closing = true;
        if (entry.tab) { entry.tab.button.disabled = true; entry.tab.close.disabled = true; }
        if (entry.menu) { entry.menu.select.disabled = true; entry.menu.close.disabled = true; }
        if (hadFocus && neighbor) neighbor.tab?.button.focus({ preventScroll: true });
        let failed = false;
        let failure: unknown;
        if (singleCommitted === entry) singleCommitted = undefined;
        try { await retire(entry); } catch (cause) { failed = true; failure = cause; }
        if (disposed) throw tabAbort();
        const next = adjacent();
        if (hadFocus && !next && document.activeElement === document.body) focusEmpty();
        if (wasSelected && pages.requested() === null && next) {
          try { await select(next.key, undefined, "close"); } catch (cause) {
            if (!failed) { failed = true; failure = cause; }
          }
        }
        if (failed) throw failure;
        return true;
      } catch (cause) { showError(true); throw cause; }
    });
    closing.set(key, result);
    if (cancelAdmission) {
      pendingOpens.delete(key);
      cancellation = pages.remove(key, true);
    } else if (cancelOpening) {
      cancellation = afterCancel(async () => {
        if (singleCommitted) await pages.select(singleCommitted.key);
      });
    }
    void result.then(() => { closing.delete(key); }, () => { closing.delete(key); });
    return result;
  }
  async function closeAll({ keepActive = false }: { keepActive?: boolean } = {}) {
    if (disposed) throw documentError("DOCUMENT_DISPOSED", "This Documents binding has been disposed.");
    if (typeof keepActive !== "boolean") throw documentError("DOCUMENT_OPTIONS", "keepActive must be a boolean.");
    const active = single ? singleCommitted : selected === null ? undefined : entries.get(selected);
    const targets = single ? [] : ordered().filter(entry => entry !== active);
    if (active && !keepActive) targets.push(active);
    const closed: string[] = [], refused: string[] = [];
    for (const entry of targets) {
      if (disposed) throw tabAbort();
      if (entries.get(entry.key) !== entry) continue;
      (await close(entry.key) ? closed : refused).push(entry.key);
    }
    return Object.freeze({ closed: Object.freeze(closed), refused: Object.freeze(refused) });
  }

  function createEntry(key: string, descriptor: DocumentDescriptor<Metadata>, proposal: ProposedEntry<Metadata>,
    opening?: SingleOpening<Metadata>): DocumentEntry<Metadata> {
    const panel = panelSource.cloneNode(true) as HTMLElement;
    let tab: DocumentTab | undefined;
    let menu: DocumentMenuItem | undefined;
    if (tabSource) {
      const wrapper = tabSource.cloneNode(true) as HTMLElement;
      const button = wrapper.querySelector<HTMLButtonElement>("[data-document-tab]")!;
      const title = wrapper.querySelector<HTMLElement>("[data-document-title]")!;
      const close = wrapper.querySelector<HTMLButtonElement>("[data-document-close]")!;
      button.id = uniqueId(document, "njs-document-tab");
      panel.id = uniqueId(document, "njs-document-panel");
      title.id = uniqueId(document, "njs-document-title");
      title.textContent = descriptor.title;
      button.setAttribute("aria-labelledby", title.id);
      button.setAttribute("aria-controls", panel.id);
      panel.setAttribute("aria-labelledby", button.id);
      close.setAttribute("aria-describedby", title.id);
      tab = { key, wrapper, button, title, close };
    }
    if (menuSource) {
      const wrapper = menuSource.cloneNode(true) as HTMLElement;
      const select = wrapper.querySelector<HTMLButtonElement>("[data-document-menu-select]")!;
      const title = wrapper.querySelector<HTMLElement>("[data-document-menu-title]")!;
      const close = wrapper.querySelector<HTMLButtonElement>("[data-document-menu-close]")!;
      title.id = uniqueId(document, "njs-document-menu-title");
      title.textContent = descriptor.title;
      select.setAttribute("aria-labelledby", title.id);
      close.setAttribute("aria-describedby", title.id);
      menu = { wrapper, select, title, close };
    }
    const titleNamesPanel = !tab && !(panel.getAttribute("aria-label")?.trim() || panel.getAttribute("aria-labelledby")?.trim());
    if (titleNamesPanel) panel.setAttribute("aria-label", descriptor.title);
    const prepare = descriptor.prepare;
    const page = prepare ? (host: HTMLElement, context: DocumentPageContext<Metadata>) => {
      let prepared: TabPage | undefined;
      try {
        const returned = prepare((definition, input) => {
          if (prepared) throw documentError("DOCUMENT_PAGE", "Prepare one CVC page per document.", { key });
          return prepared = mountInactivePage(host, definition, input);
        }, host, context);
        if (!prepared || returned !== prepared) {
          throw documentError("DOCUMENT_PAGE", "Return the document page created by its prepare function.", { key });
        }
        return prepared;
      } catch (cause) {
        void prepared?.dispose().catch(() => {});
        throw cause;
      }
    } : descriptor.page!;
    const entry = { key, tab, menu, panel, page, prepared: Boolean(prepare), panelTabIndex: panel.getAttribute("tabindex"),
      titleNamesPanel, ...proposal, closing: false };
    if (opening) opening.entry = entry;
    entries.set(key, entry);
    if (tab) {
      if (addLast) items!.append(tab.wrapper);
      else items!.prepend(tab.wrapper);
      scroll?.observe(tab.button);
    }
    if (menu) {
      if (addLast) menuItems!.append(menu.wrapper);
      else menuItems!.insertBefore(menu.wrapper, menuTemplate!.nextSibling);
    }
    panel.hidden = true;
    panels.append(panel);
    render();
    return entry;
  }

  function scheduleRetirement(entry: DocumentEntry<Metadata>): Promise<void> {
    const removed = candidateCleanup.then(() => retire(entry));
    candidateCleanup = removed.catch(() => {});
    return removed;
  }

  async function discardLostSingle(entry = singleCommitted): Promise<void> {
    if (!entry || singleCommitted !== entry || pages.committed() === entry.key) return;
    singleCommitted = undefined;
    render();
    try { await scheduleRetirement(entry); } catch { /* Preserve the transition failure. */ }
  }

  function abandon(opening: SingleOpening<Metadata> | undefined): Promise<void> {
    opening?.abort.abort();
    return opening?.entry ? scheduleRetirement(opening.entry) : candidateCleanup;
  }

  async function recoverAbandonedSingle(current: () => boolean): Promise<void> {
    const entry = singleCommitted;
    if (!entry || !current()) return;
    if (pages.committed() === entry.key && pages.requested() !== entry.key) {
      try { await pages.select(entry.key); } catch { /* Preserve the abandoned page's cleanup error. */ }
    }
    if (current() && pages.requested() === null) await discardLostSingle(entry);
  }

  async function afterCancel<T>(action: () => T | Promise<T>): Promise<T> {
    const previous = singleOpening;
    const committed = singleCommitted;
    singleOpening = undefined;
    const expected = ++singleRevision;
    const current = () => !disposed && singleRevision === expected;
    try { await abandon(previous); }
    catch (cause) { await recoverAbandonedSingle(current); throw cause; }
    if (!current()) throw tabAbort();
    try { return await action(); } catch (cause) {
      if (committed && current() && pages.requested() === null) await discardLostSingle(committed);
      throw cause;
    }
  }

  function openSingle(key: string, descriptor: DocumentDescriptor<Metadata>, proposal: ProposedEntry<Metadata>,
    source: string | undefined): Promise<void> {
    if (singleOpening?.key === key) return singleOpening.done!;
    const previous = singleOpening;
    const opening: SingleOpening<Metadata> = { key, abort: new AbortController() };
    singleRevision++;
    singleOpening = opening;
    let removed: Promise<void>;
    let restoreFocus: HTMLElement | undefined;
    const current = () => !disposed && !opening.abort.signal.aborted && singleOpening === opening;
    function live(): void {
      if (!current()) throw tabAbort();
    }
    opening.done = Promise.resolve().then(async () => {
      try { await removed; }
      catch (cause) { await recoverAbandonedSingle(current); throw cause; }
      live();
      await discardLostSingle();
      live();
      const old = singleCommitted;
      if (old) {
        if (closing.has(old.key)) throw documentError("DOCUMENT_CLOSING", "This document is closing.", { key: old.key });
        if (pages.requested() !== old.key || key === old.key) { await pages.select(old.key); live(); }
        if (key === old.key) return;
        const allowed = await permitted(old.key, opening.abort.signal);
        live();
        if (!allowed) throw documentError("DOCUMENT_VETO", "The current document refused replacement.", { key: old.key });
      }
      const { signal } = opening.abort;
      await abortable(signal, () => checkTransition(old, proposal, "open", source, signal));
      live();
      const entry = createEntry(key, descriptor, proposal, opening);
      live();
      await pages.preload(key);
      live();
      const previousFocus = document.activeElement;
      if (previousFocus instanceof HTMLElement && old?.panel.contains(previousFocus)) restoreFocus = previousFocus;
      let retired: Promise<void> | undefined;
      try {
        await pages.select(key, undefined, { committed() {
          live();
          opening.entry = undefined;
          singleCommitted = entry;
          retired = old && scheduleRetirement(old);
          announce(old, entry, "open", source);
        } });
        await retired;
      } catch (cause) {
        try { await retired; } catch { /* Preserve the transition failure. */ }
        throw cause;
      } finally {
        if (current() && singleCommitted === entry && restoreFocus &&
            (document.activeElement === document.body || old?.panel.contains(document.activeElement))) {
          if (!entry.panel.hasAttribute("tabindex")) entry.panel.tabIndex = -1;
          entry.panel.focus({ preventScroll: true });
        }
      }
    }).catch(async cause => {
      if (singleOpening === opening) await discardLostSingle();
      if (singleOpening === opening && opening.entry) {
        try { await scheduleRetirement(opening.entry); } catch { /* Keep the replacement failure. */ }
      }
      if (singleOpening === opening && restoreFocus && document.activeElement === document.body) {
        if (restoreFocus.isConnected) restoreFocus.focus({ preventScroll: true });
        else if (!singleCommitted) focusEmpty();
      }
      if (singleOpening === opening && !(cause instanceof DOMException && cause.name === "AbortError") &&
          !(cause instanceof FrameworkError && cause.code === "DOCUMENT_VETO")) showError(true);
      throw cause;
    }).finally(() => { if (singleOpening === opening) singleOpening = undefined; });
    removed = abandon(previous);
    return opening.done;
  }

  items?.addEventListener("click", event => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>("[data-document-tab], [data-document-close]");
    const entry = tabs().find(candidate => candidate.button === button || candidate.close === button);
    if (!entry || button?.disabled) return;
    if (button === entry.close) void close(entry.key).catch(() => {});
    else { focused = entry.key; render(); void select(entry.key, { source: "tab" }).catch(() => {}); }
  }, { signal: controller.signal });
  items?.addEventListener("keydown", event => {
    const available = tabs();
    const entry = available.find(candidate => candidate.button === event.target);
    if (!entry || entry.button.disabled) return;
    const next = nextTab(available, entry.button, event.key, orientation === "vertical",
      document.defaultView!.getComputedStyle(items).direction === "rtl");
    if (next) {
      event.preventDefault(); focused = next.key; render(); next.button.focus({ preventScroll: true });
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault(); void select(entry.key, { source: "tab" }).catch(() => {});
    } else if (event.key === "Delete") {
      event.preventDefault(); void close(entry.key).catch(() => {});
    }
  }, { signal: controller.signal });
  items?.addEventListener("focusin", event => {
    const entry = tabs().find(candidate => candidate.button === event.target);
    if (!entry || entry.button.disabled) return;
    focused = entry.key; render();
    scroll?.reveal(entry.button);
  }, { signal: controller.signal });
  items?.addEventListener("focusout", event => {
    if (event.relatedTarget instanceof Node && items.contains(event.relatedTarget)) return;
    focused = selected ?? ordered()[0]?.key ?? null; render();
  }, { signal: controller.signal });
  menuItems?.addEventListener("click", event => {
    if (event.defaultPrevented || !(event.target instanceof Element) || !menu?.matches(":popover-open")) return;
    const button = event.target.closest("button[data-document-menu-select], button[data-document-menu-close]");
    const entry = [...entries.values()].find(candidate => candidate.menu?.select === button || candidate.menu?.close === button);
    if (!entry?.menu || entry.closing || button?.matches(":disabled")) return;
    dismissMenu();
    if (button === entry.menu.close) void close(entry.key).catch(() => {});
    else void select(entry.key, { source: "menu" }).then(() => moveMenuSelectionFirst(entry)).catch(() => {});
  }, { signal: controller.signal });
  boundRoots.add(root);
  showError(false);
  render();
  const handle: DocumentHandle<Metadata> = {
    open(key, descriptor, navigation) {
      if (disposed) return Promise.reject(documentError("DOCUMENT_DISPOSED", "This Documents binding has been disposed."));
      if (typeof key !== "string" || !key.trim()) return Promise.reject(documentError("DOCUMENT_KEY", "Document keys must be nonempty strings."));
      if (!single && entries.has(key) || single && singleCommitted?.key === key) return select(key, navigation);
      if (!single && closing.has(key)) {
        return Promise.reject(documentError("DOCUMENT_CLOSING", "This document is closing.", { key }));
      }
      const pending = pendingOpens.get(key);
      if (pending) return pending;
      const prepare = descriptor?.prepare;
      const page = descriptor?.page;
      const prepared = typeof prepare === "function";
      const mounted = typeof page === "function";
      if (!descriptor || typeof descriptor.title !== "string" || !descriptor.title.trim() || prepared === mounted || single && !prepared ||
          descriptor.lifetime !== undefined && descriptor.lifetime !== "retain" && descriptor.lifetime !== "recreate") {
        return Promise.reject(documentError("DOCUMENT_OPTIONS", "A document needs a title and one factory. Use prepare for SDI."));
      }
      let source: string | undefined, proposal: ProposedEntry<Metadata>;
      try {
        source = navigationSource(navigation);
        proposal = { metadata: Object.freeze({ key, title: descriptor.title, data: descriptor.data }),
          policy: capturePolicy(descriptor), recreate: descriptor.lifetime === "recreate" };
      } catch (cause) { return Promise.reject(cause); }
      if (single) return openSingle(key, descriptor, proposal, source);
      if (maxTabs && entries.size + pendingOpens.size >= maxTabs) {
        showError(true);
        return Promise.reject(documentError("DOCUMENT_CAPACITY", "Close a document before opening a new one.", { key, maxTabs }));
      }
      if (maxStateful && entries.size >= maxStateful) {
        const { title } = proposal.metadata;
        const captured: DocumentDescriptor<Metadata> = prepared ? { title, prepare } : { title, page: page! };
        let entry: DocumentEntry<Metadata>;
        let adopt!: (operation: Promise<void>) => void;
        const result = new Promise<void>(resolve => { adopt = resolve; })
          .finally(() => { if (pendingOpens.get(key) === result) pendingOpens.delete(key); });
        // Aborting a previous guard can synchronously reenter open.
        pendingOpens.set(key, result);
        adopt(pages.select(key, undefined, {
          before(previous, signal) {
            return checkTransition(previous === null ? undefined : entries.get(previous), proposal, "open", source, signal);
          },
          admitted() {
            pendingOpens.delete(key);
            entry = createEntry(key, captured, proposal);
          },
          committed(previous) {
            announce(previous === null ? undefined : entries.get(previous), entry, "open", source);
          }
        }));
        return result;
      }
      createEntry(key, descriptor, proposal);
      return select(key, { source }, "open");
    },
    metadata(key) { return committedEntry(key).metadata; },
    update(key, patch) {
      const entry = committedEntry(key);
      if (!patch || (Object.getPrototypeOf(patch) !== Object.prototype && Object.getPrototypeOf(patch) !== null)) {
        throw documentError("DOCUMENT_OPTIONS", "Pass a document title or metadata patch.", { key });
      }
      const { title = entry.metadata.title, data } = patch;
      if (typeof title !== "string" || !title.trim()) {
        throw documentError("DOCUMENT_OPTIONS", "A document title must be a nonempty string.", { key });
      }
      const next = Object.freeze({ key, title, data: Object.hasOwn(patch, "data") ? data : entry.metadata.data });
      const titleChanged = title !== entry.metadata.title;
      entry.metadata = next;
      if (titleChanged && entry.tab) { entry.tab.title.textContent = title; scroll?.update(); }
      else if (titleChanged && entry.titleNamesPanel) entry.panel.setAttribute("aria-label", title);
      if (titleChanged && entry.menu) entry.menu.title.textContent = title;
      return next;
    },
    select,
    selected: () => single ? singleCommitted?.key ?? null : selected,
    keys: () => single ? (singleCommitted ? [singleCommitted.key] : []) : ordered().map(entry => entry.key),
    close,
    closeAll,
    stateful(key) { return pages.cached(committedEntry(key).key); },
    evictState(key) {
      let entry: DocumentEntry<Metadata>;
      try { entry = committedEntry(key); } catch (cause) { return Promise.reject(cause); }
      let hadFocus = false;
      return pages.evictState(key, () => { hadFocus = entry.panel.contains(document.activeElement); }).finally(() => {
        const current = document.activeElement;
        if (hadFocus && !pages.cached(key) && entry.tab?.button.isConnected &&
            (current === document.body || entry.panel.contains(current))) entry.tab.button.focus({ preventScroll: true });
      });
    },
    reload(key, navigation) {
      let entry: DocumentEntry<Metadata>, source: string | undefined;
      try { entry = committedEntry(key); source = navigationSource(navigation); } catch (cause) { return Promise.reject(cause); }
      const resume = () => {
        const loading = pages.reload(key, transition(entry, "reload", source));
        if (!single) return loading;
        return loading.catch(async cause => {
          if (!singleOpening && pages.requested() === null) await discardLostSingle(entry);
          throw cause;
        });
      };
      return singleOpening ? afterCancel(resume) : resume();
    },
    request: requests.request,
    requestState: requests.state,
    resetRequestProgress: requests.reset,
    dispose() {
      if (disposal) return disposal;
      let adopt!: (operation: Promise<void>) => void;
      disposal = new Promise<void>(resolve => { adopt = resolve; });
      disposed = true;
      requests.dispose();
      controller.abort();
      singleOpening?.abort.abort();
      singleOpening = singleCommitted = undefined;
      adopt(pages.dispose().finally(() => {
        dismissMenu();
        for (const entry of entries.values()) { entry.tab?.wrapper.remove(); entry.menu?.wrapper.remove(); entry.panel.remove(); }
        entries.clear(); closing.clear(); pendingOpens.clear(); selected = focused = null;
        for (const undo of restore.reverse()) undo();
        boundRoots.delete(root);
      }));
      return disposal;
    }
  };
  return handle;
}
