// SPDX-License-Identifier: Apache-2.0
import type { PageHandle } from "../page/index.js";

export type TabPage = Pick<PageHandle, "ready" | "activate" | "deactivate" | "dispose">;

export function isTabPage(value: TabPage | null | undefined): boolean {
  return !!value && typeof value.activate === "function" && typeof value.deactivate === "function" &&
    typeof value.dispose === "function" && typeof value.ready?.then === "function";
}

export function tabAbort(): DOMException {
  return new DOMException("Tab operation aborted", "AbortError");
}

/** Shared page ownership for the two concrete tab binders; mountPage owns CVC. */
export function createTabPages(options: {
  create(key: string): TabPage;
  initializeOnly?(key: string): boolean;
  recreate?(key: string): boolean;
  eligible?(key: string): boolean;
  invalidPage(): Error;
  change(key: string | null, busy: boolean, focus: boolean): void;
  moveFocus(previous: string | null, next: string): void;
  error(show: boolean): void;
  recovered(failed: string, restored: string | null): void;
}) {
  const cache = new Map<string, TabPage>();
  const discarded = new WeakSet<TabPage>();
  const disposing = new WeakMap<TabPage, Promise<void>>();
  const pendingDisposals = new Set<Promise<void>>();
  const pendingByKey = new Map<string, Set<Promise<void>>>();
  let selected: string | null = null;
  let requested: string | null = null;
  let stable: string | null = null;
  let active: string | null = null;
  let inFlight: TabPage | null = null;
  let deactivating: TabPage | null = null;
  let disposed = false;
  let revision = 0;
  let tail = Promise.resolve();
  let disposal: Promise<void> | undefined;

  function change(key: string | null, busy: boolean, focus = false): void {
    selected = key;
    options.change(key, busy, focus);
  }
  function stale(expected: number): boolean { return disposed || expected !== revision; }
  function disposePage(page: TabPage): Promise<void> {
    const existing = disposing.get(page);
    if (existing) return existing;
    let result: Promise<void>;
    try { result = Promise.resolve(page.dispose()); } catch (cause) { result = Promise.reject(cause); }
    disposing.set(page, result);
    pendingDisposals.add(result);
    void result.then(() => { pendingDisposals.delete(result); }, () => { pendingDisposals.delete(result); });
    return result;
  }
  function evict(key: string, page: TabPage): Promise<void> {
    if (cache.get(key) === page) {
      cache.delete(key);
      if (active === key) active = null;
      if (stable === key) stable = null;
    }
    if (inFlight === page) inFlight = null;
    const result = disposePage(page);
    let pending = pendingByKey.get(key);
    if (!pending) { pending = new Set(); pendingByKey.set(key, pending); }
    pending.add(result);
    const settled = () => {
      pending!.delete(result);
      if (!pending!.size && pendingByKey.get(key) === pending) pendingByKey.delete(key);
    };
    void result.then(settled, settled);
    return result;
  }
  function forget(key: string): Promise<void> {
    const page = cache.get(key);
    if (page) discarded.add(page);
    if (page) void evict(key, page);
    const result = Promise.all([...(pendingByKey.get(key) ?? [])]).then(() => {});
    if (selected === key) change(null, false);
    return result;
  }
  function enqueue(action: () => Promise<void>): Promise<void> {
    const result = tail.then(action);
    tail = result.then(() => {}, () => {});
    return result;
  }
  function eligible(key: string): boolean { return options.eligible?.(key) ?? true; }
  function live(expected: number, key?: string): void {
    if (stale(expected) || key !== undefined && !eligible(key)) throw tabAbort();
  }
  function pending(key: string): Promise<PromiseSettledResult<void>[]> | undefined {
    const pages = pendingByKey.get(key);
    if (pages) return Promise.allSettled(pages);
  }
  function getPage(key: string): TabPage {
    const cached = cache.get(key);
    if (cached) return cached;
    const page = options.create(key);
    if (!isTabPage(page)) {
      if (typeof page?.dispose === "function") void evict(key, page);
      throw options.invalidPage();
    }
    cache.set(key, page);
    return page;
  }
  async function releaseRecreated(key: string | null): Promise<void> {
    if (key === null || !options.recreate?.(key)) return;
    const page = cache.get(key);
    if (page) await evict(key, page);
  }
  async function leave(expected: number): Promise<void> {
    if (active === null) return;
    const oldKey = active;
    const oldPage = cache.get(oldKey)!;
    deactivating = oldPage;
    try {
      await oldPage.deactivate();
    } catch (cause) {
      if (!discarded.has(oldPage)) {
        try { await evict(oldKey, oldPage); } catch { /* Preserve the lifecycle error. */ }
        live(expected);
        change(null, false);
        options.error(true);
        throw cause;
      }
    } finally {
      if (deactivating === oldPage) deactivating = null;
    }
    active = null;
  }
  async function transition(key: string, expected: number, afterActivate?: () => void): Promise<void> {
    live(expected, key);
    const previous = stable;
    if (active === key && selected === key) return;
    if (active !== null && active !== key) {
      options.moveFocus(selected, key);
      live(expected, key);
      await leave(expected);
    }
    live(expected);
    let target: TabPage | undefined;
    try {
      live(expected, key);
      options.moveFocus(selected, key);
      live(expected, key);
      change(key, true, true);
      options.error(false);
      const removing = pending(key);
      if (removing) await removing;
      live(expected, key);
      const cached = cache.has(key);
      target = getPage(key);
      inFlight = target;
      live(expected, key);
      await target.ready;
      live(expected, key);
      if (cached || options.initializeOnly?.(key)) {
        await target.activate();
        live(expected, key);
      }
      afterActivate?.();
      live(expected, key);
      inFlight = null;
      active = stable = key;
      change(key, false);
    } catch (cause) {
      if (target) {
        try { await evict(key, target); } catch { /* Preserve the failed page's error. */ }
      } else {
        const removing = pending(key);
        if (removing) await removing;
      }
      live(expected);
      const cancelled = !eligible(key);
      const previousPage = previous === null || previous === key || !eligible(previous)
        ? undefined : cache.get(previous);
      if (previousPage) {
        const restoreKey = previous!;
        change(restoreKey, true, true);
        live(expected);
        inFlight = previousPage;
        try {
          live(expected, restoreKey);
          await previousPage.activate();
          live(expected, restoreKey);
          active = stable = restoreKey;
        } catch {
          try { await evict(restoreKey, previousPage); } catch { /* Preserve the failed target's error. */ }
          live(expected);
          stable = null;
          change(null, false);
        } finally {
          if (inFlight === previousPage) inFlight = null;
        }
      } else {
        stable = null;
        change(null, false);
        if (previous !== key) {
          try { await releaseRecreated(previous); } catch { /* Preserve the failed target's error. */ }
          live(expected);
        }
      }
      requested = stable;
      change(selected, false);
      options.error(!cancelled);
      options.recovered(key, stable);
      throw cancelled ? tabAbort() : cause;
    }
    if (previous !== key) await releaseRecreated(previous);
  }

  return {
    selected: () => selected,
    requested: () => requested,
    select(key: string, afterActivate?: () => void): Promise<void> {
      if (disposed) return Promise.reject(tabAbort());
      const expected = ++revision;
      requested = key;
      if (inFlight) void disposePage(inFlight);
      return enqueue(() => transition(key, expected, afterActivate));
    },
    async preload(key: string): Promise<void> {
      if (disposed) throw tabAbort();
      if (!options.initializeOnly?.(key)) throw options.invalidPage();
      let page: TabPage | undefined;
      try {
        const removing = pending(key);
        if (removing) await removing;
        if (disposed) throw tabAbort();
        page = getPage(key);
        await page.ready;
        if (disposed || cache.get(key) !== page) throw tabAbort();
      } catch (cause) {
        if (page && cache.get(key) === page && inFlight !== page) {
          try { await evict(key, page); } catch { /* Preserve the failed preload's error. */ }
        }
        if (disposed) throw tabAbort();
        throw cause;
      }
    },
    clear(): Promise<void> {
      if (disposed) return Promise.reject(tabAbort());
      const expected = ++revision;
      requested = null;
      if (inFlight) void disposePage(inFlight);
      return enqueue(async () => {
        live(expected);
        await leave(expected);
        live(expected);
        const previous = stable;
        stable = null;
        change(null, false);
        options.error(false);
        await releaseRecreated(previous);
      });
    },
    remove(key: string): Promise<void> {
      if (disposed) return Promise.reject(tabAbort());
      if (requested === key) { revision++; requested = null; }
      return forget(key);
    },
    reload(key: string): Promise<void> {
      if (disposed) return Promise.reject(tabAbort());
      const expected = ++revision;
      requested = key;
      if (inFlight) void disposePage(inFlight);
      const removed = forget(key);
      return enqueue(async () => {
        await removed;
        if (stale(expected)) throw tabAbort();
        await transition(key, expected);
      });
    },
    dispose(): Promise<void> {
      if (disposal) return disposal;
      disposed = true;
      revision++;
      requested = null;
      if (inFlight) void disposePage(inFlight);
      if (deactivating) void disposePage(deactivating);
      disposal = tail.then(async () => {
        let failed = false;
        let failure: unknown;
        for (const page of cache.values()) {
          try { await disposePage(page); } catch (cause) {
            if (!failed) { failed = true; failure = cause; }
          }
        }
        // Also wait for close/reload removals that no longer belong to the cache.
        for (const pending of pendingDisposals) {
          try { await pending; } catch (cause) {
            if (!failed) { failed = true; failure = cause; }
          }
        }
        cache.clear();
        selected = stable = active = null;
        if (failed) throw failure;
      });
      return disposal;
    }
  };
}

export function panelHasFocusTarget(panel: HTMLElement): boolean {
  return [...panel.querySelectorAll<HTMLElement>(
    'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex], [contenteditable]:not([contenteditable="false"])'
  )].some(element => element.tabIndex >= 0 && !element.closest("[hidden]") && !element.closest("[inert]"));
}

export function nextTab<T extends { button: HTMLButtonElement }>(
  tabs: readonly T[], current: HTMLButtonElement, key: string, vertical: boolean, rtl = false
): T | undefined {
  const enabled = tabs.filter(tab => tab.button.isConnected && !tab.button.matches(":disabled"));
  if (key === "Home") return enabled[0];
  if (key === "End") return enabled.at(-1);
  const forward = vertical ? "ArrowDown" : rtl ? "ArrowLeft" : "ArrowRight";
  const backward = vertical ? "ArrowUp" : rtl ? "ArrowRight" : "ArrowLeft";
  if (key !== forward && key !== backward) return undefined;
  const index = enabled.findIndex(tab => tab.button === current);
  if (index < 0 || !enabled.length) return undefined;
  return enabled[(index + (key === forward ? 1 : -1) + enabled.length) % enabled.length];
}
