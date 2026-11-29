// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { bindDocuments } from "../../src/ui/documents.js";
import type { bindTabs } from "../../src/ui/tabs.js";
import type { mountPage } from "../../src/page/index.js";

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const moduleUrl = source("../../src/ui/documents.ts");
const singleMarkup = `<div data-document-panels><template data-document-panel-template><section></section></template></div>
  <p data-document-empty>Choose an employee.</p><p data-document-error role="alert" hidden>Author message</p>`;
const multiMarkup = `<div role="tablist" aria-label="Employees"><template data-document-tab-template><div>
    <button type="button" role="tab" data-document-tab><span data-document-title></span></button>
    <button type="button" data-document-close aria-label="Close employee">Close</button></div></template></div>
  <div data-document-items></div>${singleMarkup.replace("<section>", '<section role="tabpanel">')}`;

test.beforeEach(async ({ page }) => { await page.goto("/"); });

test("Documents SDI preserves one authored view, typed requests, metadata and an isolated shell", async ({ page }) => {
  const result = await page.evaluate(async ({ url, html }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(url);
    type Data = { employeeId: number };
    type Open = Parameters<ReturnType<typeof bindDocuments<Data>>["open"]>[1];
    const roots = [document.createElement("main"), document.createElement("aside")];
    roots.forEach(root => { root.dataset.documents = ""; root.innerHTML = html; document.body.append(root); });
    const authored = roots.map(root => root.innerHTML);
    const shells = roots.map(root => bind<Data>(root, { mode: "sdi" }));
    const mounts: number[] = [], outputs: string[] = [], disposals: number[] = [];
    const descriptor: Open = { title: "Employee 7", data: { employeeId: 7 },
      prepare(mount, _host, { caller, document: name }) {
        if (!shells.includes(caller) || name.key !== "employee") throw Error("Wrong owning document");
        const employeeId = name.data!.employeeId;
        const page = mount<number, string>({
          view: new URL("https://example.test/employee"),
          async loadHtml(_url, signal) {
            if (signal.aborted) throw Error("Canceled prematurely");
            return `<article><label>Draft <input value="${employeeId}"></label><button type="button">Send</button></article>`;
          },
          controller({ input, root, signal, output }) {
            mounts.push(input);
            root.querySelector("button")!.addEventListener("click", () => output(String(input)), { signal });
            return { dispose() { disposals.push(input); } };
          }
        }, employeeId);
        page.onOutput(value => outputs.push(value));
        return page;
      }
    };
    await Promise.all(shells.map(shell => shell.open("employee", descriptor)));
    const [one, two] = shells;
    const input = roots[0].querySelector("input")!;
    input.value = "Local edit";
    const metadata = one.update("employee", { title: "Employee 9", data: { employeeId: 9 } });
    await one.open("employee", { ...descriptor, title: "Ignore duplicate" });
    roots[0].querySelector("button")!.click();
    const retained = roots[0].querySelector("input") === input && input.value === "Local edit" && one.keys().join() === "employee" &&
      Object.isFrozen(metadata) && roots[0].querySelector("section")?.getAttribute("aria-label") === "Employee 9" &&
      two.metadata("employee").data?.employeeId === 7 && roots.every(root => !root.querySelector('[role="tablist"], [role="tab"], [role="tabpanel"]'));
    await one.reload("employee");
    roots[0].querySelector("button")!.click();
    const refreshed = roots[0].querySelector("input")?.value === "9" && roots[0].querySelector("input") !== input;
    await Promise.all(shells.map(shell => shell.dispose()));
    return { retained, refreshed, mounts, outputs, disposals: disposals.sort(), restored: roots.every((root, index) => root.innerHTML === authored[index]) };
  }, { url: moduleUrl, html: singleMarkup });
  expect(result).toEqual({ retained: true, refreshed: true, mounts: [7, 7, 9], outputs: ["7", "9"], disposals: [7, 7, 9], restored: true });
});

test("Documents keeps stable SDI state through a superseded load and a failed activation", async ({ page }) => {
  const result = await page.evaluate(async ({ url, html }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(url);
    const root = document.createElement("main");
    root.dataset.documents = ""; root.innerHTML = html; document.body.append(root);
    const lifecycle: string[] = [], committed: string[] = [];
    const docs = bind(root, { mode: "sdi", onActivate({ document, caller }) {
      if (caller.selected() !== document.key) throw Error("Observer saw the pending key");
      committed.push(document.key);
    } });
    let started!: () => void, release!: (html: string) => void;
    const pendingStarted = new Promise<void>(resolve => { started = resolve; });
    let pendingSignal: AbortSignal | undefined;
    type Open = Parameters<typeof docs.open>[1];
    const open = (key: string, waiting = false, fail = false): Open => ({ title: key, prepare(mount) {
      return mount({ view: new URL("https://example.test/view/" + key),
        loadHtml(_url, signal) {
          if (!waiting) return Promise.resolve(`<article>${key}</article>`);
          return new Promise(resolve => { pendingSignal = signal; release = resolve; started(); });
        },
        controller() { return {
          activate() { lifecycle.push("activate:" + key); if (fail) throw Error("Activation failed"); },
          deactivate() { lifecycle.push("deactivate:" + key); }, dispose() { lifecycle.push("dispose:" + key); }
        }; }
      });
    } });
    await docs.open("first", open("first"));
    const original = root.querySelector("article");
    const pending = docs.open("stale", open("stale", true)).then(() => "mounted", error => error.name as string);
    await pendingStarted;
    const held = docs.selected() === "first" && docs.keys().join() === "first" &&
      root.querySelector("section:not([hidden]) article") === original && lifecycle.join() === "activate:first";
    const rejected = await docs.open("bad", open("bad", false, true)).then(() => false, () => true);
    release("<article>Late stale view</article>");
    const after = { selected: docs.selected(), same: root.querySelector("section:not([hidden]) article") === original,
      noStale: !root.textContent?.includes("Late stale view"), pending: await pending, aborted: Boolean(pendingSignal?.aborted) };
    await docs.open("next", open("next"));
    const one = docs.keys().join() === "next" && root.querySelectorAll("section").length === 1;
    await docs.dispose();
    return { held, rejected, after, one, committed, lifecycle };
  }, { url: moduleUrl, html: singleMarkup });
  expect(result).toEqual({ held: true, rejected: true,
    after: { selected: "first", same: true, noStale: true, pending: "AbortError", aborted: true }, one: true,
    committed: ["first", "next"], lifecycle: ["activate:first", "deactivate:first", "activate:bad", "deactivate:bad",
      "dispose:bad", "activate:first", "deactivate:first", "activate:next", "dispose:first", "deactivate:next", "dispose:next"] });
});

test("Documents entry and shell guards report only committed selections and recreate inactive page state", async ({ page }) => {
  const result = await page.evaluate(async ({ url, html }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(url);
    const root = document.createElement("section"); root.dataset.documents = ""; root.innerHTML = html; document.body.append(root);
    const phases: string[] = [], generations: string[] = [], disposals: string[] = [];
    const docs = bind(root, { beforeActivate({ document }) { phases.push("shell enter " + document.key); },
      beforeDeactivate({ document }) { phases.push("shell leave " + document.key); },
      onActivate({ caller, document, source }) { phases.push(`committed ${caller.selected()}:${document.key}:${source}`); } });
    type Open = Parameters<typeof docs.open>[1];
    const descriptor = (key: string): Open => ({ title: key, lifetime: key === "a" ? "recreate" : "retain",
      beforeActivate({ source }) { phases.push("entry enter " + key); if (source === "refuse") return false; },
      beforeDeactivate() { phases.push("entry leave " + key); },
      prepare(mount) { return mount({ view: () => document.createElement("article"), controller() {
        generations.push(key); return { dispose() { disposals.push(key); } };
      } }); }
    });
    await docs.open("a", descriptor("a"), { source: "menu" });
    const refused = await docs.open("b", descriptor("b"), { source: "refuse" }).then(() => "none", error => error.code as string);
    const stable = docs.selected() === "a" && generations.join() === "a" && !disposals.length;
    await docs.select("b", { source: "menu" });
    await docs.select("a", { source: "history" });
    const beforeSame = phases.join();
    await docs.select("a", { source: "menu" });
    const quiet = phases.join() === beforeSame && docs.keys().join() === "a,b";
    await docs.dispose();
    return { refused, stable, quiet, generations, disposals: disposals.sort(), phases };
  }, { url: moduleUrl, html: multiMarkup });
  expect(result).toEqual({ refused: "DOCUMENT_VETO", stable: true, quiet: true, generations: ["a", "b", "a"], disposals: ["a", "a", "b"],
    phases: ["shell enter a", "entry enter a", "committed a:a:menu", "shell leave a", "entry leave a", "shell enter b", "entry enter b",
      "shell leave a", "entry leave a", "shell enter b", "entry enter b", "committed b:b:menu", "shell leave b", "entry leave b",
      "shell enter a", "entry enter a", "committed a:a:history"] });
});

test("Documents history restores the committed document and nested tab without echoing Back or Forward", async ({ page }) => {
  const result = await page.evaluate(async ({ url, html, tabsUrl, pageUrl }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(url);
    const { bindTabs: bindInner }: { bindTabs: typeof bindTabs } = await import(tabsUrl);
    const { mountPage: mountChild }: { mountPage: typeof mountPage } = await import(pageUrl);
    type Tab = "summary" | "activity";
    const nested = new Map<string, ReturnType<typeof bindTabs>>();
    const root = document.createElement("section"); root.dataset.documents = ""; root.innerHTML = html; document.body.append(root);
    const base = new URL(location.href);
    base.searchParams.set("page", "one"); base.searchParams.set("tab", "activity"); base.searchParams.set("theme", "dark");
    history.replaceState({ key: "one", tab: "activity" }, "", base);
    const changes: string[] = [];
    const docs = bind<{ tab: Tab }>(root, { onActivate({ document, source }) {
      changes.push(`${document.key}:${source}`);
      if (source === "history" || source === "initial") return;
      const address = new URL(location.href), tab = document.data!.tab;
      address.searchParams.set("page", document.key); address.searchParams.set("tab", tab);
      if (address.href !== location.href) history.pushState({ key: document.key, tab }, "", address);
    } });
    const open = async (key: string, source: string, tab: Tab, refuse = false) => {
      await docs.open(key, { title: key, data: { tab }, beforeActivate: () => !refuse,
        prepare: mount => mount({
          view() {
            const view = document.createElement("article"); view.dataset.tabs = "";
            view.innerHTML = `<div role="tablist" aria-label="Employee details">
              <button type="button" role="tab" data-tab="summary">Summary</button>
              <button type="button" role="tab" data-tab="activity">Activity</button></div>
              <section role="tabpanel" data-panel="summary"></section><section role="tabpanel" data-panel="activity"></section>
              <p role="alert" data-tab-error hidden></p>`;
            return view;
          },
          controller({ root, own }) {
            const child = (host: HTMLElement) => mountChild(host, { view: () => document.createElement("p"), controller: () => ({}) });
            const tabs = bindInner(root, { initial: tab, pages: { summary: child, activity: child } });
            nested.set(key, tabs);
            own(() => { nested.delete(key); return tabs.dispose(); });
            return { init: () => tabs.ready };
          }
        }) }, { source });
      await nested.get(key)!.select(tab);
      docs.update(key, { data: { tab } });
    };
    const allow = new Set(["one", "two"]);
    const urlKey = () => new URL(location.href).searchParams.get("page") ?? "";
    const urlTab = (): Tab => new URL(location.href).searchParams.get("tab") === "activity" ? "activity" : "summary";
    const traverse = (move: () => void) => new Promise<string>((resolve, reject) => {
      window.addEventListener("popstate", () => {
        const key = urlKey();
        if (!allow.has(key)) { reject(Error("Unexpected route")); return; }
        void open(key, "history", urlTab()).then(() => resolve(`${docs.selected()}:${nested.get(key)!.selected()}`), reject);
      }, { once: true });
      move();
    });
    await open(urlKey(), "initial", urlTab());
    const firstTabs = nested.get("one");
    await open("two", "menu", "summary");
    const length = history.length;
    const refused = await open("refused", "menu", "summary", true).then(() => false, () => urlKey() === "two");
    const back = await traverse(() => history.back());
    const forward = await traverse(() => history.forward());
    const quiet = history.length === length && new URL(location.href).searchParams.get("theme") === "dark" &&
      nested.get("one") === firstTabs && docs.metadata("one").data?.tab === "activity";
    await docs.dispose();
    return { refused, back, forward, quiet, changes };
  }, { url: moduleUrl, html: multiMarkup, tabsUrl: source("../../src/ui/tabs.ts"), pageUrl: source("../../src/page/index.ts") });
  expect(result).toEqual({ refused: true, back: "one:activity", forward: "two:summary", quiet: true,
    changes: ["one:initial", "two:menu", "one:history", "two:history"] });
});

test("Documents SDI drops the committed page when a lifecycle failure destroys it", async ({ page }) => {
  const outcomes = await page.evaluate(async ({ url, html }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(url);
    const results = [];
    for (const failure of ["deactivate", "restore", "reload", "reload-dispose"] as const) {
      const root = document.createElement("main");
      root.dataset.documents = ""; root.innerHTML = html; document.body.append(root);
      const docs = bind(root, { mode: "sdi" });
      let views = 0, activations = 0, retired = 0, discarded = 0, blocked = true;
      await docs.open("first", { title: "First", prepare(mount) {
        return mount({ view() {
          if (++views === 2 && failure === "reload") throw Error("Could not reload");
          return document.createElement("article");
        }, controller() {
          return {
            activate() { if (++activations === 2 && failure === "restore") throw Error("Rollback failed"); },
            deactivate() { if (blocked && failure === "deactivate") throw Error("Could not deactivate"); },
            dispose() {
              retired++;
              if (blocked && failure === "reload-dispose") throw Error("Could not dispose before reload");
            }
          };
        } });
      } });
      const reloading = failure === "reload" || failure === "reload-dispose";
      const failing = reloading ? docs.reload("first") : docs.open("next", { title: "Next", prepare(mount) {
        return mount({ view: () => document.createElement("article"), controller() {
          return {
            activate() { throw Error("Could not activate"); },
            dispose() { discarded++; }
          };
        } });
      } });
      const error = await failing.then(() => "", cause => (cause as { code: string }).code);
      blocked = false;
      let stale = "";
      try { docs.metadata("first"); } catch (cause) { stale = (cause as { code: string }).code; }
      const cleared = docs.selected() === null && docs.keys().length === 0 && root.querySelector("section") === null &&
        !root.querySelector<HTMLElement>("[data-document-empty]")!.hidden;
      const shown = !root.querySelector<HTMLElement>("[data-document-error]")!.hidden;
      let reopened: string | null = null;
      if (cleared) {
        await docs.open("first", { title: "Fresh", prepare: mount => mount({
          view: () => document.createElement("article"), controller: () => ({})
        }) });
        reopened = docs.metadata("first").title;
      }
      results.push({ failure, error, retired, discarded, stale, cleared, shown, reopened });
      await docs.dispose();
      root.remove();
    }
    return results;
  }, { url: moduleUrl, html: singleMarkup });
  expect(outcomes).toEqual([
    { failure: "deactivate", error: "PAGE_DEACTIVATE", retired: 1, discarded: 1, stale: "DOCUMENT_KEY", cleared: true, shown: true, reopened: "Fresh" },
    { failure: "restore", error: "PAGE_ACTIVATE", retired: 1, discarded: 1, stale: "DOCUMENT_KEY", cleared: true, shown: true, reopened: "Fresh" },
    { failure: "reload", error: "PAGE_INIT", retired: 1, discarded: 0, stale: "DOCUMENT_KEY", cleared: true, shown: true, reopened: "Fresh" },
    { failure: "reload-dispose", error: "PAGE_DISPOSE", retired: 1, discarded: 0, stale: "DOCUMENT_KEY", cleared: true, shown: true, reopened: "Fresh" }
  ]);
});

test("Documents SDI coalesces pending closes without guarding an uncommitted page", async ({ page }) => {
  const result = await page.evaluate(async ({ url, html }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(url);
    const root = document.createElement("main");
    root.dataset.documents = ""; root.innerHTML = html; document.body.append(root);
    const guards: string[] = [];
    const docs = bind(root, { mode: "sdi", beforeClose(key) { guards.push(key); return key === "first"; } });
    await docs.open("first", { title: "First", prepare: mount => mount({
      view: () => document.createElement("article"), controller: () => ({})
    }) });
    const original = root.querySelector("article");
    let start!: () => void, signal: AbortSignal | undefined;
    const started = new Promise<void>(resolve => { start = resolve; });
    const opening = docs.open("pending", { title: "Pending", prepare: mount => mount({
      view: new URL("https://example.test/pending"),
      loadHtml(_, lifetime) {
        signal = lifetime;
        start();
        return new Promise<string>(() => {});
      },
      controller: () => ({})
    }) }).then(() => "", cause => (cause as DOMException).name);
    await started;
    const first = docs.close("pending"), second = docs.close("pending");
    const same = first === second;
    const closed = await Promise.all([first, second]);
    const aborted = await opening;
    const preserved = docs.selected() === "first" && root.querySelector("article") === original && signal?.aborted === true;
    await docs.dispose();
    return { same, closed, aborted, preserved, guards };
  }, { url: moduleUrl, html: singleMarkup });
  expect(result).toEqual({ same: true, closed: [true, true], aborted: "AbortError", preserved: true, guards: ["first"] });
});

test("Documents SDI recovers the committed page after cancellation during activation", async ({ page }) => {
  const result = await page.evaluate(async ({ url, html }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(url);
    const results = [];
    for (const failure of ["restore", "candidate-dispose", "supersede-dispose"] as const) {
      const root = document.createElement("main");
      root.dataset.documents = ""; root.innerHTML = html; document.body.append(root);
      const docs = bind(root, { mode: "sdi" });
      let activations = 0;
      await docs.open("first", { title: "First", prepare: mount => mount({
        view: () => document.createElement("article"),
        controller() {
          return { activate() { if (++activations === 2 && failure === "restore") throw Error("Restore failed"); } };
        }
      }) });
      const original = root.querySelector("article");
      let start!: () => void;
      const started = new Promise<void>(resolve => { start = resolve; });
      const opening = docs.open("pending", { title: "Pending", prepare: mount => mount({
        view: () => document.createElement("article"),
        controller() {
          return {
            activate() { start(); return new Promise<void>(() => {}); },
            dispose() { if (failure !== "restore") throw Error("Canceled page cleanup failed"); }
          };
        }
      }) }).catch(() => {});
      await started;
      const operation = failure === "supersede-dispose" ? docs.open("final", { title: "Final", prepare: mount => mount({
        view: () => document.createElement("article"), controller: () => ({})
      }) }) : docs.close("pending");
      const error = await operation.then(() => "", cause => (cause as { code: string }).code);
      await opening;
      const selected = docs.selected(), keys = docs.keys();
      const originalRetained = original !== null && root.querySelector("article") === original;
      const empty = !root.querySelector<HTMLElement>("[data-document-empty]")!.hidden;
      await docs.dispose();
      root.remove();
      results.push({ failure, error, selected, keys, originalRetained, empty, activations });
    }
    return results;
  }, { url: moduleUrl, html: singleMarkup });
  expect(result).toEqual([
    { failure: "restore", error: "PAGE_ACTIVATE", selected: null, keys: [], originalRetained: false, empty: true, activations: 2 },
    { failure: "candidate-dispose", error: "PAGE_DISPOSE", selected: "first", keys: ["first"], originalRetained: true, empty: false, activations: 2 },
    { failure: "supersede-dispose", error: "PAGE_DISPOSE", selected: "first", keys: ["first"], originalRetained: true, empty: false, activations: 2 }
  ]);
});

test("Documents SDI moves owned focus after a committed observer throws", async ({ page }) => {
  const result = await page.evaluate(async ({ url, html }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(url);
    const outside = document.createElement("button"), root = document.createElement("main");
    root.dataset.documents = ""; root.innerHTML = html; document.body.append(outside, root);
    const failure = Error("Observer refused notification");
    const docs = bind(root, { mode: "sdi", onActivate({ document }) {
      if (document.key === "first") return;
      if (document.key === "third") outside.focus();
      throw failure;
    } });
    const open = (key: string) => docs.open(key, { title: key, prepare: mount => mount({
      view() {
        const article = document.createElement("article");
        const action = document.createElement("button");
        action.textContent = key;
        article.append(action);
        return article;
      },
      controller: () => ({})
    }) });
    await open("first");
    const old = root.querySelector("article")!;
    old.querySelector("button")!.focus();
    const rejected = await open("second").then(() => false, cause => cause === failure);
    const moved = document.activeElement === root.querySelector("section") && docs.selected() === "second" && !old.isConnected;
    root.querySelector<HTMLButtonElement>("article button")!.focus();
    const again = await open("third").then(() => false, cause => cause === failure);
    const preserved = document.activeElement === outside && docs.selected() === "third";
    await docs.dispose();
    return { rejected, moved, again, preserved };
  }, { url: moduleUrl, html: singleMarkup });
  expect(result).toEqual({ rejected: true, moved: true, again: true, preserved: true });
});

test("Documents SDI reentrant same-key open during abort shares the admitted Promise", async ({ page }) => {
  const result = await page.evaluate(async ({ url, html }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(url);
    const root = document.createElement("main");
    root.dataset.documents = ""; root.innerHTML = html; document.body.append(root);
    let started!: () => void, reentered: Promise<void> | undefined;
    const guarded = new Promise<void>(resolve => { started = resolve; });
    type Open = Parameters<ReturnType<typeof bind>["open"]>[1];
    const descriptor = (title: string): Open => ({ title, prepare: mount => mount({
      view: () => document.createElement("article"), controller: () => ({})
    }) });
    const docs = bind(root, { mode: "sdi", beforeActivate({ document: current, signal }) {
      if (current.key !== "held") return;
      signal.addEventListener("abort", () => { reentered = docs.open("next", descriptor("Replacement ignored")); }, { once: true });
      started();
      return new Promise<void>(() => {});
    } });
    await docs.open("first", descriptor("First"));
    const held = docs.open("held", descriptor("Held")).then(() => "", cause => (cause as Error).name);
    await guarded;
    const next = docs.open("next", descriptor("Next"));
    const same = next === reentered && next === docs.open("next", descriptor("Duplicate ignored"));
    await next;
    const state = { same, held: await held, selected: docs.selected(), title: docs.metadata("next").title };
    await docs.dispose();
    return state;
  }, { url: moduleUrl, html: singleMarkup });
  expect(result).toEqual({ same: true, held: "AbortError", selected: "next", title: "Next" });
});
