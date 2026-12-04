// SPDX-License-Identifier: Apache-2.0
import type { PageHandle } from "../page/index.js";

export type TabPage = Pick<PageHandle, "ready" | "activate" | "deactivate" | "dispose">;

type Transition = {
  before?(previous: string | null, signal: AbortSignal): void | Promise<void>;
  admitted?(): void;
  committed?(previous: string | null): void;
};

type Retention = {
  maximum: number;
  permit(key: string, incoming: string | null, signal: AbortSignal): Promise<boolean>;
  refused(key: string): Error;
  released(key: string, incoming: string | null): void;
};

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
  retention?: Retention;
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
  let admission: AbortController | undefined;
  let disposed = false;
  let revision = 0;
  let tail = Promise.resolve();
  let disposal: Promise<void> | undefined;

  function change(key: string | null, busy: boolean, focus = false): void {
    selected = key;
    options.change(key, busy, focus);
  }
  function stale(expected: number): boolean { return disposed || expected !== revision; }
  function start(key: string | null): number {
    const expected = ++revision;
    requested = key;
    admission?.abort();
    if (!stale(expected) && inFlight) void disposePage(inFlight);
    return expected;
  }
  function disposePage(page: TabPage): Promise<void> {
    const existing = disposing.get(page);
    if (existing) return existing;
    let finish!: (operation: Promise<void>) => void;
    let fail!: (cause: unknown) => void;
    const result = new Promise<void>((resolve, reject) => { finish = resolve; fail = reject; });
    disposing.set(page, result);
    pendingDisposals.add(result);
    const settled = () => { if (!disposed) pendingDisposals.delete(result); };
    void result.then(settled, settled);
    try { finish(page.dispose()); } catch (cause) { fail(cause); }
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
  function enqueue<Value>(action: () => Promise<Value>): Promise<Value> {
    const result = tail.then(action);
    tail = result.then(() => {}, () => {});
    return result;
  }
  function eligible(key: string): boolean { return options.eligible?.(key) ?? true; }
  function live(expected: number, key?: string): void {
    if (stale(expected) || key !== undefined && !eligible(key)) throw tabAbort();
  }
  async function admit(key: string, expected: number, before: NonNullable<Transition["before"]>): Promise<void> {
    live(expected, key);
    const owner = new AbortController(), { signal } = owner;
    admission = owner;
    let cancel: () => void = () => {};
    const cancelled = new Promise<never>((_, reject) => {
      cancel = () => reject(tabAbort());
      signal.addEventListener("abort", cancel, { once: true });
    });
    try {
      await Promise.race([Promise.resolve().then(() => { live(expected, key); return before(stable, signal); }), cancelled]);
      live(expected, key);
    } catch (cause) {
      live(expected);
      if (active !== stable || selected !== stable) {
        await restore(stable, expected);
        live(expected);
        options.recovered(key, stable);
      } else requested = stable;
      throw cause;
    } finally {
      signal.removeEventListener("abort", cancel);
      if (admission === owner) admission = undefined;
    }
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
  async function restore(previous: string | null, expected: number): Promise<void> {
    const previousPage = previous === null || !eligible(previous)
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
      try { await releaseRecreated(previous); } catch { /* Preserve the failed target's error. */ }
      live(expected);
    }
    requested = stable;
    change(selected, false);
  }
  async function transition(key: string, expected: number, afterActivate?: () => void,
    policy?: Transition, admittedReload?: { previous: string | null; victim?: [string, TabPage] }): Promise<void> {
    live(expected, key);
    const previous = stable;
    if (active === key && selected === key) return;
    const retention = options.retention;
    const victim = admittedReload ? admittedReload.victim : policy?.before || retention?.maximum
      ? await authorize(key, expected, policy?.before) : undefined;
    try { policy?.admitted?.(); }
    catch (cause) { live(expected); requested = stable; throw cause; }
    live(expected, key);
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
      await restore(previous === key ? null : previous, expected);
      live(expected);
      options.error(!cancelled);
      options.recovered(key, stable);
      throw cancelled ? tabAbort() : cause;
    }
    if (retention?.maximum && cache.get(key) === target && target) {
      cache.delete(key);
      cache.set(key, target);
    }
    let failure: { cause: unknown } | undefined;
    try {
      if (policy?.committed) {
        live(expected, key);
        policy.committed(admittedReload ? admittedReload.previous : previous);
      }
    } catch (cause) { failure = { cause }; }
    try {
      if (victim && retention) await release(victim[0], victim[1], key, retention);
    } catch (cause) { failure ??= { cause }; }
    try {
      if (previous !== key) await releaseRecreated(previous);
    } catch (cause) { failure ??= { cause }; }
    if (failure) throw failure.cause;
  }

  async function authorize(key: string, expected: number, before?: Transition["before"]) {
    let reserved: [string, TabPage] | undefined;
    const retention = options.retention;
    await admit(key, expected, async (previous, signal) => {
      if (before) await before(previous, signal);
      if (signal.aborted) throw tabAbort();
      if (!retention?.maximum || cache.has(key) || cache.size < retention.maximum ||
          previous !== null && options.recreate?.(previous)) return;
      const first = cache.entries().next().value;
      if (!first) return;
      const [victim, page] = first;
      const allowed = await retention.permit(victim, key, signal);
      if (signal.aborted) throw tabAbort();
      if (cache.get(victim) !== page) return;
      if (!allowed) throw retention.refused(victim);
      reserved = first;
    });
    return reserved;
  }

  async function release(key: string, page: TabPage, incoming: string | null, retention: Retention): Promise<void> {
    if (cache.get(key) !== page) return;
    discarded.add(page);
    await evict(key, page);
    if (!disposed) retention.released(key, incoming);
  }

  return {
    selected: () => selected,
    committed: () => stable,
    requested: () => requested,
    cached: (key: string) => cache.has(key),
    select(key: string, afterActivate?: () => void, policy?: Transition): Promise<void> {
      if (disposed) return Promise.reject(tabAbort());
      const expected = start(key);
      return enqueue(() => transition(key, expected, afterActivate, policy));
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
      const expected = start(null);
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
    remove(key: string, recoverInterrupted = false): Promise<void> {
      if (disposed) return Promise.reject(tabAbort());
      if (requested !== key) return forget(key);
      const expected = ++revision;
      const previous = recoverInterrupted ? stable : null;
      const retained = previous === null ? undefined : cache.get(previous);
      requested = null;
      admission?.abort();
      const removed = forget(key);
      if (!recoverInterrupted) return removed;
      return removed.finally(async () => {
        if (stale(expected)) return;
        try {
          await enqueue(async () => {
            if (stale(expected)) return;
            if (active === stable && selected === stable) { requested = stable; return; }
            const restoreKey = previous !== null && previous === stable && retained && cache.get(previous) === retained
              ? previous : null;
            await restore(restoreKey, expected);
            if (!stale(expected) && restoreKey !== null && stable === null && eligible(restoreKey)) options.error(true);
          });
        } catch { /* Keep the staged removal's result or rejection. */ }
      });
    },
    evictState(key: string, beforeRelease?: () => void): Promise<boolean> {
      const retention = options.retention;
      if (!retention) return Promise.resolve(false);
      const expected = revision;
      return enqueue(async () => {
        live(expected, key);
        const page = cache.get(key);
        if (!page) return true;
        let allowed = false;
        await admit(key, expected, async (_previous, signal) => { allowed = await retention.permit(key, null, signal); });
        if (!allowed) return false;
        if (cache.get(key) !== page) return true;
        beforeRelease?.();
        if (active === key) await leave(expected);
        live(expected, key);
        if (requested === key) requested = null;
        if (selected === key) change(null, false);
        await release(key, page, null, retention);
        return true;
      });
    },
    reload(key: string, policy: Transition): Promise<void> {
      if (disposed) return Promise.reject(tabAbort());
      const expected = start(key);
      return enqueue(async () => {
        live(expected, key);
        const previous = stable;
        const victim = policy.before || options.retention?.maximum ? await authorize(key, expected, policy.before) : undefined;
        try { await forget(key); } catch (cause) {
          if (!stale(expected)) {
            requested = stable;
            options.error(true);
          }
          throw cause;
        }
        await transition(key, expected, undefined, policy, { previous, victim });
      });
    },
    dispose(): Promise<void> {
      if (disposal) return disposal;
      disposed = true;
      revision++;
      requested = null;
      disposal = tail.then(async () => {
        let failed = false;
        let failure: unknown;
        for (const page of cache.values()) {
          const pending = disposePage(page);
          try { await pending; } catch (cause) {
            if (!failed) { failed = true; failure = cause; }
          }
          pendingDisposals.delete(pending);
        }
        // Also wait for close/reload removals that no longer belong to the cache.
        for (const pending of pendingDisposals) {
          try { await pending; } catch (cause) {
            if (!failed) { failed = true; failure = cause; }
          }
        }
        pendingDisposals.clear();
        cache.clear();
        selected = stable = active = null;
        if (failed) throw failure;
      });
      admission?.abort();
      if (inFlight) void disposePage(inFlight);
      if (deactivating) void disposePage(deactivating);
      return disposal;
    }
  };
}

export function panelHasFocusTarget(panel: HTMLElement): boolean {
  const view = panel.ownerDocument.defaultView;
  return [...panel.querySelectorAll<HTMLElement>(
    'a[href], button, input, select, textarea, [tabindex], [contenteditable]:not([contenteditable="false"])'
  )].some(element => element.tabIndex >= 0 && !element.matches(":disabled") && !element.closest("[hidden], [inert]") &&
    element.getClientRects().length > 0 && view?.getComputedStyle(element).visibility === "visible");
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
