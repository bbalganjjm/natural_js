// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const sources = { documents: `/@fs/${fileURLToPath(new URL("../../src/ui/documents.ts", import.meta.url)).replaceAll("\\", "/")}` };
const tablist = `<div role="tablist" aria-label="Work documents">
  <template data-document-tab-template><div role="presentation">
    <button type="button" role="tab" data-document-tab><span data-document-title></span></button>
    <button type="button" data-document-close aria-label="Close document">×</button>
  </div></template>
</div><div data-document-items></div>`;
const panels = `<div data-document-panels><template data-document-panel-template>
  <section role="tabpanel" hidden></section></template></div>
  <div data-document-empty><button type="button">Open a document</button></div>
  <p data-document-error role="alert" hidden>Original error</p>`;

test("capacity preserves duplicate keys and guard refusal before front insertion or page eviction", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async ({ documents, tablist, panels }) => {
    const { bindDocuments }: typeof import("../../src/ui/documents.js") = await import(/* @vite-ignore */ documents);
    const root = document.createElement("section");
    root.dataset.documents = ""; root.innerHTML = tablist + panels; document.body.append(root);
    const calls: string[] = [];
    let allow = false;
    const docs = bindDocuments<{ id: string }>(root, { maxTabs: 3, maxStateful: 2, addLast: false,
      beforeEvict({ document, incoming, signal }) { calls.push(`guard:${document.data?.id}:${incoming}:${signal.aborted}`); return allow; },
      onEvict({ document, caller }) { calls.push(`after:${document.key}:${caller.stateful(document.key)}`); } });
    type Descriptor = Parameters<typeof docs.open>[1];
    function descriptor(key: string): Descriptor {
      const descriptor: Descriptor = { title: key.toUpperCase(), data: { id: key },
        beforeEvict({ document }) { calls.push(`entry:${document.key}`); },
        prepare(mount) {
          calls.push(`make:${key}`);
          return mount({ view: () => {
            const view = document.createElement("div");
            view.innerHTML = `<label>${key} draft <input name="${key}"></label>`;
            return view;
          }, controller: () => ({ dispose() { calls.push(`dispose:${key}`); } }) });
        } };
      const { prepare, ...settings } = descriptor;
      return Object.assign(Object.create({ prepare }) as Descriptor, settings);
    }
    const failure = (operation: Promise<void>) => operation.then(() => "ready", (error: { code: string }) => error.code);
    await docs.open("a", descriptor("a"));
    await docs.open("b", descriptor("b"));
    const bInput = root.querySelector<HTMLInputElement>('input[name="b"]')!;
    bInput.value = "keep through veto";
    await docs.select("a");
    const refused = await failure(docs.open("c", descriptor("c")));
    const afterVeto = { keys: docs.keys(), selected: docs.selected(), draft: bInput.value, same: bInput.isConnected };
    allow = true;
    await docs.open("c", descriptor("c"));
    const tabs = [...root.querySelectorAll<HTMLButtonElement>("[data-document-tab]")];
    const order = tabs.map(button => button.textContent);
    const owns = root.querySelector('[role="tablist"]')!.getAttribute("aria-owns") === tabs.map(button => button.id).join(" ");
    const evicted = { keys: docs.keys(), selected: docs.selected(), alive: ["a", "b", "c"].map(key => docs.stateful(key)),
      detached: !bInput.isConnected, title: docs.metadata("b").title };
    const capacity = await failure(docs.open("x", descriptor("x")));
    await docs.open("b", descriptor("ignored"));
    const reopened = { value: root.querySelector<HTMLInputElement>('input[name="b"]')!.value, alive: docs.stateful("a"),
      order: docs.keys(), selected: docs.selected() };
    const witness = [...calls];
    await docs.dispose(); root.remove();
    return { refused, afterVeto, order, owns, evicted, capacity, reopened, witness };
  }, { ...sources, tablist, panels });
  expect(result).toEqual({ refused: "DOCUMENT_VETO",
    afterVeto: { keys: ["b", "a"], selected: "a", draft: "keep through veto", same: true },
    order: ["C", "B", "A"], owns: true,
    evicted: { keys: ["c", "b", "a"], selected: "c", alive: [true, false, true], detached: true, title: "B" },
    capacity: "DOCUMENT_CAPACITY", reopened: { value: "", alive: false, order: ["c", "b", "a"], selected: "b" },
    witness: ["make:a", "make:b", "guard:b:c:false", "guard:b:c:false", "entry:b", "make:c", "dispose:b", "after:b:false",
      "guard:a:b:false", "entry:a", "make:b", "dispose:a", "after:a:false"] });
});

test("a failed or superseded admission preserves the only cached page and explicit eviction keeps its tab", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async ({ documents, tablist, panels }) => {
    const { bindDocuments }: typeof import("../../src/ui/documents.js") = await import(/* @vite-ignore */ documents);
    const root = document.createElement("section");
    root.dataset.documents = ""; root.innerHTML = tablist + panels; document.body.append(root);
    const outside = document.createElement("button");
    outside.type = "button"; outside.textContent = "Outside";
    root.after(outside);
    let guarded!: () => void, release!: (allowed: boolean) => void, signal: AbortSignal | undefined;
    const entered = new Promise<void>(resolve => { guarded = resolve; });
    const suspended = new Promise<boolean>(resolve => { release = resolve; });
    let enteredExplicit!: () => void, releaseExplicit!: (allowed: boolean) => void;
    const explicitStarted = new Promise<void>(resolve => { enteredExplicit = resolve; });
    const explicitApproval = new Promise<boolean>(resolve => { releaseExplicit = resolve; });
    let explicit = false, waitExplicit = false, focusOutside = false, disposed = 0, newOwners = 0;
    const docs = bindDocuments(root, { maxStateful: 1, beforeEvict(context) {
      if (context.incoming === "slow") { signal = context.signal; guarded(); return suspended; }
      if (context.incoming === null && waitExplicit) { enteredExplicit(); return explicitApproval; }
      return context.incoming !== null || explicit;
    } });
    type Descriptor = Parameters<typeof docs.open>[1];
    const descriptor: Descriptor = { title: "Only", prepare(mount) {
      return mount({ view: () => {
        const view = document.createElement("div"); view.innerHTML = '<label>Draft <input></label>'; return view;
      }, controller: () => ({ dispose() { disposed++; if (focusOutside) outside.focus(); } }) });
    } };
    await docs.open("old", descriptor);
    const input = root.querySelector<HTMLInputElement>("input")!;
    input.value = "retained";
    const failed = await docs.open("broken", { title: "Broken", prepare(mount) {
      return mount({ view: () => document.createElement("div"), controller: () => ({ init() { throw Error("broken"); } }) });
    } }).then(() => "ready", (error: { code: string }) => error.code);
    const slow = docs.open("slow", { title: "Pending", prepare(mount) {
      newOwners++; return mount({ view: () => document.createElement("div"), controller: () => ({}) });
    } }).then(() => "ready", (error: Error) => error.name);
    await entered;
    const during = docs.keys();
    await docs.select("old");
    release(true);
    const aborted = await slow;
    const retained = { draft: input.value, same: input.isConnected, disposed, selected: docs.selected(), newOwners };
    const tab = root.querySelector<HTMLButtonElement>('[data-document-tab][aria-selected="true"]')!;
    input.focus();
    const refused = await docs.evictState("old");
    explicit = true;
    waitExplicit = true;
    outside.focus();
    const eviction = docs.evictState("old");
    await explicitStarted;
    input.focus();
    releaseExplicit(true);
    const evicted = await eviction;
    waitExplicit = false;
    const after = { sameTab: tab.isConnected, focus: document.activeElement === tab, selected: docs.selected(),
      stateful: docs.stateful("old"), disposed, inputDetached: !input.isConnected };
    await docs.select("old");
    const reopened = root.querySelector<HTMLInputElement>("input")!;
    const fresh = reopened !== input && docs.stateful("old");
    reopened.focus();
    focusOutside = true;
    await docs.evictState("old");
    const keptOutsideFocus = document.activeElement === outside;
    await docs.dispose(); root.remove(); outside.remove();
    return { failed, aborted, guardAborted: signal?.aborted, during, retained, refused, evicted, after, fresh, keptOutsideFocus };
  }, { ...sources, tablist, panels });
  expect(result).toEqual({ failed: "PAGE_INIT", aborted: "AbortError", guardAborted: true, during: ["old", "broken"],
    retained: { draft: "retained", same: true, disposed: 0, selected: "old", newOwners: 0 }, refused: false, evicted: true,
    after: { sameTab: true, focus: true, selected: null, stateful: false, disposed: 1, inputDetached: true },
    fresh: true, keptOutsideFocus: true });
});

test("Documents reveal dynamic tabs inside the authored scrollport and restore edge controls", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async ({ documents, tablist, panels }) => {
    const { bindDocuments }: typeof import("../../src/ui/documents.js") = await import(/* @vite-ignore */ documents);
    const root = document.createElement("section");
    root.dataset.documents = "";
    root.innerHTML = `<button type="button" data-tab-first aria-disabled="true">First tabs</button>
      <button type="button" data-tab-last>Last tabs</button>
      <div data-tab-scroll style="width:150px;overflow:auto">${tablist}</div>${panels}`;
    document.body.append(root);
    const track = root.querySelector<HTMLElement>("[data-document-items]")!;
    track.style.cssText = "display:flex;width:max-content";
    const template = root.querySelector<HTMLTemplateElement>("[data-document-tab-template]")!;
    template.content.querySelector<HTMLButtonElement>("[data-document-tab]")!.style.width = "100px";
    const docs = bindDocuments(root);
    for (const title of ["Alpha", "Beta", "Gamma", "Delta"]) {
      await docs.open(title, { title, prepare: mount => mount({ view: () => document.createElement("div"), controller: () => ({}) }) });
    }
    root.querySelector("[data-document-empty]")!.addEventListener("document-test-dispose", () => { void docs.dispose(); });
  }, { ...sources, tablist, panels });
  const root = page.locator("section[data-documents]");
  const port = root.locator("[data-tab-scroll]");
  const first = root.getByRole("button", { name: "First tabs" });
  const last = root.getByRole("button", { name: "Last tabs" });
  await expect.poll(() => port.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
  const delta = root.getByRole("tab", { name: "Delta" });
  await delta.focus(); await delta.press("Home");
  const alpha = root.getByRole("tab", { name: "Alpha" });
  await expect(alpha).toBeFocused();
  await expect.poll(() => port.evaluate(node => node.scrollLeft)).toBe(0);
  await expect(first).toHaveAttribute("aria-disabled", "true");
  await last.click();
  await expect(last).toHaveAttribute("aria-disabled", "true");
  await root.locator("[data-document-empty]").dispatchEvent("document-test-dispose");
  await expect(root.getByRole("tab")).toHaveCount(0);
  await expect(first).toHaveAttribute("aria-disabled", "true");
  expect(await last.getAttribute("aria-disabled")).toBeNull();
});

test("a reentrant MDI open shares the admitted Promise and keeps the original descriptor", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async ({ documents, tablist, panels }) => {
    const { bindDocuments }: typeof import("../../src/ui/documents.js") = await import(/* @vite-ignore */ documents);
    const root = document.createElement("section");
    root.dataset.documents = ""; root.innerHTML = tablist + panels; document.body.append(root);
    let started!: () => void, reentered: Promise<void> | undefined;
    const held = new Promise<void>(resolve => { started = resolve; });
    const prepared: string[] = [], guarded: (string | null)[] = [];
    const docs = bindDocuments(root, { maxStateful: 1,
      beforeClose: () => undefined as unknown as boolean,
      beforeEvict({ incoming, signal }) {
        guarded.push(incoming);
        if (incoming !== "held") return true;
        signal.addEventListener("abort", () => { reentered = docs.open("next", descriptor("Duplicate")); }, { once: true });
        started();
        return new Promise<boolean>(() => {});
      }
    });
    const descriptor = (title: string): Parameters<typeof docs.open>[1] => ({ title, prepare(mount) {
      prepared.push(title);
      return mount({ view: () => document.createElement("article"), controller: () => ({}) });
    } });
    await docs.open("first", descriptor("First"));
    const pending = docs.open("held", descriptor("Held")).then(() => "", (cause: Error) => cause.name);
    await held;
    const next = docs.open("next", descriptor("Next"));
    const duplicate = docs.open("next", descriptor("Later duplicate"));
    const statuses = (await Promise.allSettled([next, reentered, duplicate])).map(outcome => outcome.status);
    const close = await docs.close("next").then(() => "", (cause: { code: string }) => cause.code);
    const state = { shared: next === reentered && next === duplicate, statuses, held: await pending,
      prepared, guarded, selected: docs.selected(), title: docs.metadata("next").title, close };
    await docs.dispose(); root.remove();
    return state;
  }, { ...sources, tablist, panels });
  expect(result).toEqual({ shared: true, statuses: ["fulfilled", "fulfilled", "fulfilled"], held: "AbortError",
    prepared: ["First", "Next"], guarded: ["held", "next"], selected: "next", title: "Next", close: "DOCUMENT_GUARD" });
});

test("closing a staged replacement restores the original cached page or shows the authored recovery alert", async ({ page }) => {
  await page.goto("/");
  const results = await page.evaluate(async ({ documents, tablist, panels }) => {
    const { bindDocuments }: typeof import("../../src/ui/documents.js") = await import(/* @vite-ignore */ documents);
    const results = [];
    for (const fail of [false, true]) {
      const root = document.createElement("section");
      root.dataset.documents = ""; root.innerHTML = tablist + panels; document.body.append(root);
      const alert = root.querySelector<HTMLElement>("[data-document-error]")!;
      let markActivation!: () => void, markGuard!: () => void, duplicate: Promise<boolean> | undefined;
      const activatingB = new Promise<void>(resolve => { markActivation = resolve; });
      const guardingC = new Promise<void>(resolve => { markGuard = resolve; });
      const prepared: string[] = [];
      let activations = 0, closeChecks = 0;
      const docs = bindDocuments(root, {
        maxStateful: 1, errorText: "Could not restore the report.",
        beforeClose() { closeChecks++; return true; },
        beforeEvict({ incoming, signal }) {
          if (incoming !== "c") return true;
          signal.addEventListener("abort", () => { duplicate = docs.close("c"); }, { once: true });
          markGuard();
          return new Promise<boolean>(() => {});
        }
      });
      const descriptor = (key: string): Parameters<typeof docs.open>[1] => ({ title: key, prepare(mount) {
        prepared.push(key);
        return mount({ view() {
          const view = document.createElement("article");
          if (key === "a") view.append(document.createElement("input"));
          return view;
        }, controller: () => ({ activate() {
          if (key === "b") { markActivation(); return new Promise<void>(() => {}); }
          if (key === "a" && ++activations === 2 && fail) throw Error("Could not reactivate the report");
        } }) });
      } });
      const outcome = (operation: Promise<void>) => operation.then(() => "opened", (cause: Error) => cause.name);
      await docs.open("a", descriptor("a"));
      const original = root.querySelector("input")!;
      original.value = "Unsaved draft";
      const b = outcome(docs.open("b", descriptor("b")));
      await activatingB;
      const interrupted = docs.selected() === "b" && root.querySelector('[role="tabpanel"][aria-busy="true"]') !== null;
      const c = outcome(docs.open("c", descriptor("c")));
      await guardingC;
      const close = docs.close("c");
      const shared = close === duplicate && close === docs.close("c");
      const settled = await Promise.all([close, b, c]);
      const state = {
        interrupted, shared, settled, prepared, activations, closeChecks, selected: docs.selected(), keys: docs.keys(),
        cached: docs.stateful("a"), originalVisible: root.querySelector('[role="tabpanel"]:not([hidden]) input') === original,
        draft: root.querySelector("input")?.value ?? null, busy: root.querySelector("[aria-busy]") !== null,
        empty: !root.querySelector<HTMLElement>("[data-document-empty]")!.hidden,
        alert: !alert.hidden && alert.getClientRects().length > 0 ? alert.textContent : null
      };
      await docs.dispose();
      const restoredAlert = alert.hidden && alert.textContent === "Original error";
      root.remove();
      results.push({ ...state, restoredAlert });
    }
    return results;
  }, { ...sources, tablist, panels });
  const shared = {
    interrupted: true, shared: true, settled: [true, "AbortError", "AbortError"], prepared: ["a", "b"],
    activations: 2, closeChecks: 0, keys: ["a", "b"], busy: false, restoredAlert: true
  };
  expect(results).toEqual([
    { ...shared, selected: "a", cached: true, originalVisible: true, draft: "Unsaved draft", empty: false, alert: null },
    { ...shared, selected: null, cached: false, originalVisible: false, draft: null, empty: true, alert: "Could not restore the report." }
  ]);
});
