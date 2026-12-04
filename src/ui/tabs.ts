// SPDX-License-Identifier: Apache-2.0
import { FrameworkError } from "../internal/framework-error.js";
import type { PageDefinition } from "../page/index.js";
import { mountInactivePage } from "../page/runtime.js";
import { restoreAttributes, uniqueId } from "./dom-state.js";

import { createTabPages, isTabPage, nextTab, panelHasFocusTarget, tabAbort } from "./tab-pages.js";
import type { TabPage } from "./tab-pages.js";
import { bindTabScroll } from "./tab-scroll.js";

export interface TabHandle<Data = unknown> {
  readonly ready: Promise<void>;
  selected(): string | null;
  select(key: string, data?: Data): Promise<void>;
  setDisabled(key: string, disabled: boolean): Promise<void>;
  reveal(key: string): void;
  dispose(): Promise<void>;
}

type TabFactory = (host: HTMLElement) => TabPage;

type TabContext = {
  readonly key: string;
  readonly button: HTMLButtonElement;
  readonly panel: HTMLElement;
};
type Activation<Data> = TabContext & { readonly data: Data | undefined };
type PreparePage = <Input, Output>(definition: PageDefinition<Input, Output>, input?: Input) => TabPage;

interface PreparedTab<Data> {
  prepare(mount: PreparePage, host: HTMLElement): TabPage;
  preload?: boolean;
  lifetime?: "retain" | "recreate";
  active?: boolean;
  disabled?: boolean;
  onOpen?: (context: Activation<Data>) => void;
}

const boundRoots = new WeakSet<HTMLElement>();

function tabError(code: string, message: string, detail?: Record<string, unknown>): FrameworkError {
  return new FrameworkError({ api: "bindTabs", code, message, detail });
}

function owned(root: HTMLElement, selector: string): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(selector)].filter(element => element.closest("[data-tabs]") === root);
}

export function bindTabs<Data = unknown>(root: HTMLElement, options: {
  initial?: string;
  pages: Record<string, TabFactory | PreparedTab<Data>>;
  errorText?: string;
  suppressInitialActivate?: boolean;
  onLoad?: (context: TabContext) => void;
  onActivate?: (context: Activation<Data>) => void;
}): TabHandle<Data> {
  if (!(root instanceof HTMLElement) || !root.matches("[data-tabs]")) {
    throw tabError("TAB_ROOT", "Tabs need an authored [data-tabs] HTML element.");
  }
  if (boundRoots.has(root)) throw tabError("TAB_OWNED", "This Tabs root is already bound.");
  if (!root.isConnected) throw tabError("TAB_ROOT", "The Tabs root must be connected before binding.");
  const lists = owned(root, '[role="tablist"]');
  if (lists.length !== 1 ||
      !(lists[0].getAttribute("aria-label")?.trim() || lists[0].getAttribute("aria-labelledby")?.trim())) {
    throw tabError("TAB_MARKUP", "Tabs need one named [role=tablist].");
  }
  const list = lists[0];
  const buttons = owned(root, "[data-tab]");
  const panels = owned(root, "[data-panel]");
  const alerts = owned(root, "[data-tab-error]");
  if (!buttons.length || buttons.length !== panels.length || alerts.length !== 1 ||
      alerts[0].getAttribute("role") !== "alert") {
    throw tabError("TAB_MARKUP", "Tabs need paired buttons, panels, and one [data-tab-error][role=alert].");
  }
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw tabError("TAB_OPTIONS", "Tabs options must be an object.");
  }
  const { pages: pageEntries, initial: requestedInitial, errorText, suppressInitialActivate = false, onLoad, onActivate } = options;
  if (!pageEntries || typeof pageEntries !== "object" || Array.isArray(pageEntries) ||
      requestedInitial !== undefined && typeof requestedInitial !== "string" ||
      errorText !== undefined && (typeof errorText !== "string" || !errorText.trim()) ||
      typeof suppressInitialActivate !== "boolean" ||
      [onLoad, onActivate].some(hook => hook !== undefined && typeof hook !== "function")) {
    throw tabError("TAB_OPTIONS", "Tabs need page entries and valid initial and callback options.");
  }
  const panelByKey = new Map<string, HTMLElement>();
  for (const panel of panels) {
    const key = panel.getAttribute("data-panel");
    if (!key?.trim() || panelByKey.has(key) || panel.getAttribute("role") !== "tabpanel" || list.contains(panel)) {
      throw tabError("TAB_MARKUP", "Each [data-panel] needs a unique key and role=tabpanel.");
    }
    panelByKey.set(key, panel);
  }
  const tabs: TabContext[] = [];
  const tabByKey = new Map<string, TabContext>();
  const entries = new Map<string, TabFactory | PreparedTab<Data>>();
  for (const element of buttons) {
    const key = element.getAttribute("data-tab");
    if (!(element instanceof HTMLButtonElement) || element.type !== "button" ||
        element.getAttribute("role") !== "tab" || !list.contains(element) ||
        !key?.trim() || tabByKey.has(key) || !panelByKey.has(key) || !Object.hasOwn(pageEntries, key)) {
      throw tabError("TAB_MARKUP", "Each [data-tab] needs a unique keyed button, panel, and page entry.");
    }
    const entry = pageEntries[key];
    if (typeof entry !== "function" && (!entry || typeof entry !== "object" || typeof entry.prepare !== "function" ||
        [entry.preload, entry.active, entry.disabled].some(value => value !== undefined && typeof value !== "boolean") ||
        entry.lifetime !== undefined && entry.lifetime !== "retain" && entry.lifetime !== "recreate" ||
        entry.onOpen !== undefined && typeof entry.onOpen !== "function")) {
      throw tabError("TAB_OPTIONS", "Use a page factory or a valid prepared page entry.", { key });
    }
    const tab = { key, button: element, panel: panelByKey.get(key)! };
    tabs.push(tab);
    tabByKey.set(key, tab);
    entries.set(key, entry);
  }
  const policy = (key: string) => {
    const entry = entries.get(key);
    return typeof entry === "object" ? entry : undefined;
  };
  const enabledAtStart = tabs.filter(tab => !tab.button.matches(":disabled") && !policy(tab.key)?.disabled);
  const declarations = enabledAtStart.filter(tab => policy(tab.key)?.active);
  if (Object.keys(pageEntries).length !== tabs.length || declarations.length > 1 ||
      requestedInitial !== undefined && !enabledAtStart.some(tab => tab.key === requestedInitial)) {
    throw tabError("TAB_OPTIONS", "Initial and active declarations must name an enabled authored tab.");
  }
  const initial = requestedInitial ?? declarations[0]?.key ?? enabledAtStart[0]?.key ?? null;
  const eligible = (key: string): boolean => {
    const button = tabByKey.get(key)?.button;
    return !!button && button.isConnected && !button.matches(":disabled");
  };
  function nextEnabled(after?: string): string | null {
    const index = tabs.findIndex(tab => tab.key === after);
    for (let offset = 1; offset <= tabs.length; offset++) {
      const candidate = tabs[(index + offset) % tabs.length].key;
      if (eligible(candidate)) return candidate;
    }
    return null;
  }

  const document = root.ownerDocument;
  const authoredIds = new Set<string>();
  for (const element of [root, ...root.querySelectorAll<HTMLElement>("[id]")]) {
    if (!element.id) continue;
    if (authoredIds.has(element.id)) throw tabError("DUPLICATE_ID", "Tabs repeat an authored DOM id.", { id: element.id });
    authoredIds.add(element.id);
  }
  const labelIds = list.getAttribute("aria-label")?.trim() ? [] :
    list.getAttribute("aria-labelledby")!.trim().split(/\s+/);
  const labelCounts = new Map(labelIds.map(id => [id, 0]));
  for (const element of document.querySelectorAll<Element>("[id]")) {
    if (!root.contains(element) && authoredIds.has(element.id)) {
      throw tabError("DUPLICATE_ID", "A Tabs DOM id already exists in the document.", { id: element.id });
    }
    if (labelCounts.has(element.id)) labelCounts.set(element.id, labelCounts.get(element.id)! + 1);
  }
  if (new Set(labelIds).size !== labelIds.length || labelIds.some(id => labelCounts.get(id) !== 1)) {
    throw tabError("TAB_MARKUP", "Tab list aria-labelledby must reference distinct existing DOM ids.");
  }
  if (boundRoots.has(root)) throw tabError("TAB_OWNED", "This Tabs root is already bound.");
  const scroll = bindTabScroll(root, list, tabs.map(tab => tab.button));
  const restore: Array<() => void> = [];
  const ownedDisabled = new Map<TabContext, { value: boolean; restore(): void }>();
  function writeDisabled(tab: TabContext, disabled: boolean): void {
    if (tab.button.disabled === disabled) return;
    let owned = ownedDisabled.get(tab);
    if (!owned) {
      const original = restoreAttributes(tab.button, ["disabled"]);
      const capture = { value: disabled, restore: original };
      owned = capture;
      ownedDisabled.set(tab, owned);
      restore.push(() => { if (tab.button.disabled === capture.value) capture.restore(); });
    }
    owned.value = disabled;
    tab.button.disabled = disabled;
  }
  for (const tab of tabs) if (policy(tab.key)?.disabled) writeDisabled(tab, true);
  for (const tab of tabs) {
    for (const element of [tab.button, tab.panel]) {
      if (!element.id) {
        restore.push(restoreAttributes(element, ["id"]));
        element.id = uniqueId(document, "njs-tab");
      }
    }
    restore.push(restoreAttributes(tab.button, ["aria-controls", "aria-selected", "tabindex"]),
      restoreAttributes(tab.panel, ["aria-labelledby", "aria-busy", "tabindex"]));
    const hidden = tab.panel.hidden;
    restore.push(() => { tab.panel.hidden = hidden; });
    tab.button.setAttribute("aria-controls", tab.panel.id);
    tab.panel.setAttribute("aria-labelledby", tab.button.id);
  }
  const alert = alerts[0];
  const alertNodes = [...alert.childNodes];
  const alertHidden = alert.hidden;
  restore.push(() => { alert.replaceChildren(...alertNodes); alert.hidden = alertHidden; });
  restore.push(restoreAttributes(root, ["tabindex"]));
  const panelTabIndex = new Map(tabs.map(tab => [tab.panel, tab.panel.getAttribute("tabindex")] as const));

  const controller = new AbortController();
  let selectedKey: string | null = null;
  let focusedKey: string | null = initial;
  let disabledFocus: string | null = null;
  let busy = false;
  let disposed = false;
  let disposal: Promise<void> | null = null;
  boundRoots.add(root);

  function render(): void {
    const roving = focusedKey !== null && eligible(focusedKey) ? focusedKey : nextEnabled();
    for (const tab of tabs) {
      const selected = tab.key === selectedKey;
      tab.button.setAttribute("aria-selected", String(selected));
      tab.button.tabIndex = tab.key === roving ? 0 : -1;
      tab.panel.hidden = !selected;
      if (selected && busy) tab.panel.setAttribute("aria-busy", "true");
      else tab.panel.removeAttribute("aria-busy");
      if (selected && !panelHasFocusTarget(tab.panel)) tab.panel.tabIndex = 0;
      else {
        const authored = panelTabIndex.get(tab.panel);
        if (authored === null) tab.panel.removeAttribute("tabindex");
        else if (authored !== undefined) tab.panel.setAttribute("tabindex", authored);
      }
    }
  }

  function focusRoot(): void {
    if (!root.hasAttribute("tabindex")) root.tabIndex = -1;
    root.focus({ preventScroll: true });
  }

  function moveFocus(oldKey: string | null, nextKey: string): void {
    const oldPanel = oldKey === null ? null : tabByKey.get(oldKey)?.panel;
    const focused = document.activeElement;
    if (!focused || (!oldPanel?.contains(focused) && !tabs.some(tab => tab.button === focused))) return;
    const button = tabByKey.get(nextKey)?.button;
    const fallback = button && eligible(nextKey) ? button :
      tabs.find(tab => eligible(tab.key))?.button;
    if (!fallback) focusRoot();
    else if (fallback !== focused) fallback.focus({ preventScroll: true });
  }

  const pages = createTabPages({
    create(key) {
      const tab = tabByKey.get(key)!;
      const entry = entries.get(key)!;
      let instance: TabPage;
      if (typeof entry === "function") instance = entry(tab.panel);
      else {
        let prepared: TabPage | undefined;
        try {
          instance = entry.prepare((definition, input) => {
            if (prepared) throw tabError("TAB_PAGE", "Prepare one CVC page per tab.", { key });
            return prepared = mountInactivePage(tab.panel, definition, input);
          }, tab.panel);
          if (!prepared || instance !== prepared) {
            throw tabError("TAB_PAGE", "Return the tab page created by its prepare function.", { key });
          }
        } catch (cause) {
          void prepared?.dispose().catch(() => {});
          throw cause;
        }
      }
      if (!onLoad || !isTabPage(instance)) return instance;
      return {
        ready: instance.ready.then(() => invoke("onLoad", key, () => onLoad(tab))),
        activate: () => instance.activate(),
        deactivate: () => instance.deactivate(),
        dispose: () => instance.dispose()
      };
    },
    initializeOnly: key => policy(key) !== undefined,
    recreate: key => policy(key)?.lifetime === "recreate",
    eligible,
    invalidPage: () => tabError("TAB_PAGE", "A Tab page factory must return a PageHandle-compatible page."),
    change(key, loading, focus) {
      selectedKey = key;
      busy = loading;
      if (focus && key !== null) focusedKey = key;
      render();
      if (key !== null && focus) scroll?.reveal(tabByKey.get(key)!.button);
    },
    moveFocus,
    error(show) {
      alert.textContent = show ? errorText ?? "Tab could not be opened." : "";
      alert.hidden = !show;
    },
    recovered(failed, restored) {
      if (document.activeElement === tabByKey.get(failed)?.button && restored !== null) {
        tabByKey.get(restored)?.button.focus({ preventScroll: true });
      }
    }
  });

  function invoke(phase: string, key: string, action: () => unknown): void {
    try {
      const returned = action();
      if (returned && (typeof returned === "object" || typeof returned === "function") &&
          "then" in returned && typeof returned.then === "function") {
        void Promise.resolve(returned).catch(() => {});
        throw new TypeError("Tab callbacks must finish synchronously.");
      }
    } catch (cause) {
      throw new FrameworkError({ api: "bindTabs", code: "TAB_HOOK", message: `Tab ${phase} failed.`, cause, detail: { key } });
    }
  }

  let pending: { key: string | null; data: Data | undefined; result: Promise<void> } | undefined;
  function track(key: string | null, result: Promise<void>, data?: Data): Promise<void> {
    const request = { key, data, result };
    pending = request;
    const clear = () => { if (pending === request) pending = undefined; };
    void result.then(clear, clear);
    return result;
  }

  function select(key: string, data?: Data, startup = false): Promise<void> {
    if (disposed) return Promise.reject(tabError("TAB_DISPOSED", "This Tabs binding has been disposed."));
    const tab = tabByKey.get(key);
    if (!tab) return Promise.reject(tabError("TAB_KEY", "Unknown Tab key.", { key }));
    if (!eligible(key)) return Promise.reject(tabError("TAB_DISABLED", "A disabled Tab cannot be selected.", { key }));
    if (selectedKey === key && !busy && pages.requested() === key) {
      const previous = pending;
      moveFocus(null, key);
      if (disposed || pending !== previous || !eligible(key)) return Promise.reject(tabAbort());
    }
    scroll?.reveal(tab.button);
    if (pending?.key === key && Object.is(pending.data, data) && pages.requested() === key) return pending.result;
    const activate = startup && suppressInitialActivate ? undefined : onActivate;
    const open = policy(key)?.onOpen;
    const notify = activate || open ? () => {
      const context = { ...tab, data };
      if (activate) invoke("onActivate", key, () => activate(context));
      if (open && !disposed && pages.requested() === key && eligible(key)) invoke("onOpen", key, () => open(context));
    } : undefined;
    return track(key, pages.select(key, notify), data);
  }

  function reconcile(formerFocus?: string): Promise<void> {
    const focused = document.activeElement;
    const focusKey = focused === document.body ? formerFocus ?? disabledFocus :
      tabs.find(tab => tab.button === focused)?.key;
    disabledFocus = null;
    if (focusKey && !eligible(focusKey)) {
      focusedKey = nextEnabled(focusKey);
      const button = focusedKey === null ? undefined : tabByKey.get(focusedKey)?.button;
      if (button) button.focus({ preventScroll: true });
      else focusRoot();
    }
    render();
    const relevant = pages.requested() ?? selectedKey;
    if (pending?.key !== null && relevant !== null && eligible(relevant)) return Promise.resolve();
    const replacement = nextEnabled(relevant ?? undefined);
    if (replacement !== null) return select(replacement);
    if (pending?.key === null) return pending.result;
    if (relevant === null) return Promise.resolve();
    if (selectedKey !== null && tabByKey.get(selectedKey)?.panel.contains(document.activeElement)) focusRoot();
    return track(null, pages.clear());
  }

  function onClick(event: MouseEvent): void {
    if (event.defaultPrevented || !(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>("[data-tab]");
    if (!button || !list.contains(button) || button.matches(":disabled") ||
        tabByKey.get(button.getAttribute("data-tab") ?? "")?.button !== button) return;
    const key = button.getAttribute("data-tab")!;
    focusedKey = key;
    render();
    void select(key).catch(() => {});
  }

  function onKeydown(event: KeyboardEvent): void {
    const button = event.target;
    if (event.defaultPrevented || !(button instanceof HTMLButtonElement) ||
        tabByKey.get(button.getAttribute("data-tab") ?? "")?.button !== button ||
        button.matches(":disabled")) return;
    const next = nextTab(tabs, button, event.key, list.getAttribute("aria-orientation") === "vertical",
      getComputedStyle(list).direction === "rtl");
    if (next) {
      event.preventDefault();
      focusedKey = next.key;
      render();
      next.button.focus({ preventScroll: true });
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      void select(button.getAttribute("data-tab")!).catch(() => {});
    }
  }

  list.addEventListener("click", onClick, { signal: controller.signal });
  list.addEventListener("keydown", onKeydown, { signal: controller.signal });
  list.addEventListener("focusin", event => {
    const button = event.target;
    if (!(button instanceof HTMLButtonElement) || button.matches(":disabled")) return;
    const key = button.getAttribute("data-tab") ?? "";
    if (tabByKey.get(key)?.button !== button) return;
    focusedKey = key;
    render();
    scroll?.reveal(button);
  }, { signal: controller.signal });
  list.addEventListener("focusout", event => {
    if (event.relatedTarget instanceof Node && list.contains(event.relatedTarget)) return;
    if (!event.relatedTarget && event.target instanceof HTMLButtonElement && event.target.matches(":disabled")) {
      disabledFocus = event.target.getAttribute("data-tab");
    }
    focusedKey = selectedKey ?? initial;
    render();
  }, { signal: controller.signal });
  const disabledObserver = new MutationObserver(records => {
    if (records.some(({ target }) => target instanceof HTMLFieldSetElement ||
        tabs.some(tab => tab.button === target))) void reconcile().catch(() => {});
  });
  disabledObserver.observe(root, { attributes: true, attributeFilter: ["disabled"], subtree: true });
  for (let ancestor = root.parentElement; ancestor; ancestor = ancestor.parentElement) {
    if (ancestor instanceof HTMLFieldSetElement) disabledObserver.observe(ancestor, { attributes: true, attributeFilter: ["disabled"] });
  }
  controller.signal.addEventListener("abort", () => disabledObserver.disconnect(), { once: true });
  render();
  const ready = initial === null ? Promise.resolve() : select(initial, undefined, true);
  void ready.catch(() => {});
  for (const tab of tabs) if (policy(tab.key)?.preload) void pages.preload(tab.key).catch(() => {});
  return {
    ready,
    selected: () => selectedKey,
    select: (key, data) => select(key, data),
    setDisabled(key, disabled) {
      if (disposed) return Promise.reject(tabError("TAB_DISPOSED", "This Tabs binding has been disposed."));
      const tab = tabByKey.get(key);
      if (!tab) return Promise.reject(tabError("TAB_KEY", "Unknown Tab key.", { key }));
      if (typeof disabled !== "boolean") return Promise.reject(tabError("TAB_OPTIONS", "Tab disabled state must be boolean.", { key }));
      const formerFocus = document.activeElement === tab.button ? key : undefined;
      writeDisabled(tab, disabled);
      return reconcile(formerFocus);
    },
    reveal(key) {
      if (disposed) throw tabError("TAB_DISPOSED", "This Tabs binding has been disposed.");
      const tab = tabByKey.get(key);
      if (!tab) throw tabError("TAB_KEY", "Unknown Tab key.", { key });
      scroll?.reveal(tab.button);
    },
    dispose() {
      if (disposal) return disposal;
      let adopt!: (operation: Promise<void>) => void;
      disposal = new Promise<void>(resolve => { adopt = resolve; });
      disposed = true;
      controller.abort();
      scroll?.dispose();
      adopt(pages.dispose().finally(() => {
        selectedKey = null;
        for (const undo of restore.reverse()) undo();
        boundRoots.delete(root);
      }));
      return disposal;
    }
  };
}
