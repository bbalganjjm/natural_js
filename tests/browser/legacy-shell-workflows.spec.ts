// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const ui = `/@fs/${fileURLToPath(new URL("../../src/ui/index.ts", import.meta.url)).replaceAll("\\", "/")}`;
const markup = `<div role="tablist" aria-label="Work documents">
  <template data-document-tab-template><div>
    <button type="button" role="tab" data-document-tab><span data-document-title></span></button>
    <button type="button" data-document-close aria-label="Close document">Close</button>
  </div></template></div><div data-document-items></div>
  <div data-document-panels><template data-document-panel-template><section role="tabpanel"></section></template></div>
  <p data-document-empty>No open documents</p><p data-document-error role="alert" hidden>Could not open document</p>`;

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
});

test("Documents consume pending page attributes only on loading and merge them into an explicit reload", async ({ page }) => {
  const sent: string[] = [];
  await page.route(/\/m82-legacy-shell\.html\?/, route => {
    sent.push(new URL(route.request().url()).search);
    return route.fulfill({ contentType: "text/html", headers: { "Cache-Control": "no-store" }, body: "<article><output></output></article>" });
  });
  const result = await page.evaluate(async ({ ui, markup }) => {
    const { bindDocuments } = await import(ui) as typeof import("../../src/ui/index.js");
    type Fields = { department?: string; filter?: string; revision?: number; discarded?: string };
    const root = document.body.appendChild(document.createElement("section"));
    root.dataset.documents = ""; root.innerHTML = markup;
    const original = root.innerHTML;
    const phases: string[] = [];
    const initialized: { key: string; fields: Fields; query: string; caller: boolean }[] = [];
    const loaded = new Map<string, Fields>(), actions = new Map<string, () => string | null>();
    const newlyLoaded = new Set<string>();
    let pending: Fields = {}, reloading: string | undefined;
    const docs = bindDocuments(root, { onActivate({ document: { key }, caller }) {
      if (newlyLoaded.has(key)) phases.push(`shell:loaded:${key}:${caller.selected() === key}:${actions.has(key)}`);
    } });
    type Descriptor = Parameters<typeof docs.open>[1];
    function descriptor(key: string): Descriptor {
      return { title: key.toUpperCase(),
        prepare(mount, _host, { caller, document: entry }) {
          const reload = reloading === key;
          if (!reload) phases.push(`shell:before:${key}:${actions.has(key)}`, `entry:before:${key}`);
          const fields = { ...(reload ? loaded.get(key) : undefined), ...pending };
          pending = {};
          const url = new URL(`/m82-legacy-shell.html?document=${key}`, location.href);
          return mount({ view: url, controller({ root, input, signal }) {
            const output = root.querySelector("output")!;
            const action = () => signal.aborted ? null : output.textContent;
            return { init() {
              initialized.push({ key, fields: input, query: url.searchParams.get("document")!, caller: caller === docs && entry.key === key });
              output.textContent = input.department ?? "No department";
              loaded.set(key, input); actions.set(key, action);
              if (!reload) newlyLoaded.add(key);
            }, dispose() {
              if (actions.get(key) === action) actions.delete(key);
              newlyLoaded.delete(key);
            } };
          } }, fields);
        },
        onActivate({ document: { key } }) { if (newlyLoaded.delete(key)) phases.push(`entry:loaded:${key}`); }
      };
    }
    pending = { department: "D01", filter: "open", discarded: "remove" };
    delete pending.discarded;
    await docs.open("a", descriptor("a"));
    const originalAction = actions.get("a")!;
    pending = { department: "D02", revision: 2 };
    await docs.open("a", { title: "Ignored", prepare() { throw Error("A duplicate must reuse its page"); } });
    const duplicate = [actions.get("a") === originalAction, pending.revision, docs.metadata("a").title];
    reloading = "a";
    try { await docs.reload("a"); } finally { reloading = undefined; }
    const savedAction = actions.get("a")!;
    const reloaded = [originalAction(), savedAction(), savedAction !== originalAction];
    await docs.open("b", descriptor("b"));
    const bAction = actions.get("b")!;
    const evicted = await docs.evictState("a");
    const retained = [evicted, docs.keys(), docs.stateful("a"), actions.has("a"), savedAction(), bAction()];
    pending = { department: "D03" };
    await docs.select("a");
    const restored = [docs.selected(), actions.get("a")?.(), actions.get("a") !== savedAction, actions.get("b") === bAction];
    await docs.dispose();
    const cleanup = [actions.size, root.innerHTML === original];
    root.remove();
    return { duplicate, reloaded, retained, restored, initialized, phases, cleanup };
  }, { ui, markup });
  expect(sent).toEqual(["?document=a", "?document=a", "?document=b", "?document=a"]);
  expect(result).toEqual({
    duplicate: [true, 2, "A"], reloaded: [null, "D02", true], retained: [true, ["a", "b"], false, false, null, "No department"],
    restored: ["a", "D03", true, true], cleanup: [0, true],
    initialized: [
      { key: "a", fields: { department: "D01", filter: "open" }, query: "a", caller: true },
      { key: "a", fields: { department: "D02", filter: "open", revision: 2 }, query: "a", caller: true },
      { key: "b", fields: {}, query: "b", caller: true },
      { key: "a", fields: { department: "D03" }, query: "a", caller: true }
    ],
    phases: ["shell:before:a:false", "entry:before:a", "shell:loaded:a:true:true", "entry:loaded:a",
      "shell:before:b:false", "entry:before:b", "shell:loaded:b:true:true", "entry:loaded:b",
      "shell:before:a:false", "entry:before:a", "shell:loaded:a:true:true", "entry:loaded:a"]
  });
});

test("Documents remote opens keep the captured referrer and can decline HTML after an unrelated address change", async ({ page }) => {
  const owner = await page.evaluateHandle(async ({ ui, markup }) => {
    const { bindDocuments } = await import(ui) as typeof import("../../src/ui/index.js");
    const root = document.body.appendChild(document.createElement("section"));
    root.dataset.documents = ""; root.innerHTML = markup;
    const docs = bindDocuments(root), loads: string[][] = [];
    await docs.open("working", { title: "Working", prepare(mount) {
      return mount({ view: () => document.createElement("article"), controller: () => ({}) });
    } });
    let result: Promise<string>;
    return {
      begin(key: string, sync: boolean) {
        result = docs.open(key, { title: key, prepare(mount) {
          const referrer = location.href;
          const url = new URL(`/m82-document-referrer/${key}.html`, referrer);
          return mount({ view: url,
            async loadHtml(address, signal) {
              const response = await fetch(address, { signal });
              const html = await response.text();
              if (sync && referrer.replaceAll("!", "") !== location.href.replaceAll("!", "")) {
                throw new DOMException("Navigation changed", "AbortError");
              }
              return html;
            },
            controller({ root }) {
              return { init() {
                loads.push([key, new URL(referrer).hash, location.hash, url.pathname]);
                root.textContent = key;
              } };
            }
          });
        } }).then(() => "opened", (error: Error) => error.name);
      },
      async finish() { return { status: await result, current: docs.selected(), loads: [...loads] }; },
      async dispose() { await docs.dispose(); root.remove(); }
    };
  }, { ui, markup });
  async function load(key: string, sync: boolean, nextHash: string) {
    let arrived!: () => void, release!: () => void;
    const request = new Promise<void>(resolve => { arrived = resolve; });
    const respond = new Promise<void>(resolve => { release = resolve; });
    await page.route(`**/m82-document-referrer/${key}.html`, async route => {
      arrived(); await respond;
      await route.fulfill({ contentType: "text/html", body: "<article></article>" });
    });
    await owner.evaluate((fixture, { key, sync }) => { fixture.begin(key, sync); }, { key, sync });
    try {
      await request;
      await page.evaluate(hash => history.pushState(null, "", hash), nextHash);
    } finally { release(); }
    return owner.evaluate(fixture => fixture.finish());
  }
  expect(await load("guarded", true, "#!details")).toEqual({ status: "AbortError", current: "working", loads: [] });
  const equivalent = ["equivalent", "#!details", "#details", "/m82-document-referrer/equivalent.html"];
  expect(await load("equivalent", true, "#details")).toEqual({ status: "opened", current: "equivalent", loads: [equivalent] });
  const unguarded = ["unguarded", "#details", "#another", "/m82-document-referrer/unguarded.html"];
  expect(await load("unguarded", false, "#another")).toEqual({ status: "opened", current: "unguarded", loads: [equivalent, unguarded] });
  await owner.evaluate(fixture => fixture.dispose());
});

test("Documents confirm close-only notifications from native and app actions in an authored localized Notify region", async ({ page }) => {
  const instant = new Date("2026-01-01T00:00:00Z");
  await page.clock.install({ time: instant });
  await page.clock.pauseAt(new Date(instant.getTime() + 1000));
  const owner = await page.evaluateHandle(async ({ ui, markup }) => {
    const { bindDocuments, bindNotify } = await import(ui) as typeof import("../../src/ui/index.js");
    const shell = document.body.appendChild(document.createElement("main"));
    shell.setAttribute("aria-label", "Document close workflow");
    shell.innerHTML = `<section data-documents aria-label="Documents under test">${markup}
      <button type="button" popovertarget="m82-document-close-menu">Document menu</button>
      <div id="m82-document-close-menu" popover data-document-menu><ul data-document-menu-items>
        <template data-document-menu-template><li><button type="button" data-document-menu-select><span data-document-menu-title></span></button>
          <button type="button" data-document-menu-close aria-label="Close from menu">Close</button></li></template>
      </ul></div>
    </section><aside data-notify aria-label="문서 알림"><ul data-notify-list><li data-notify-template>
      <div data-notify-message></div><button type="button" data-notify-action>닫힌 문서 보기</button>
      <button type="button" data-notify-close>알림 닫기</button></li></ul>
      <p data-notify-status role="status"></p><p data-notify-alert role="alert"></p></aside>
      <button type="button">Outside workflow</button>`;
    const docsRoot = shell.querySelector<HTMLElement>("[data-documents]")!;
    const notices = bindNotify(shell.querySelector<HTMLElement>("[data-notify]")!);
    const calls: string[] = [];
    const dirty = new Map<string, HTMLInputElement>();
    function announce(this: HTMLButtonElement) {
      shell.dataset.callbackMessage = this.closest("li")?.querySelector("[data-notify-message]")?.textContent ?? "";
    }
    const docs = bindDocuments(docsRoot, { beforeClose(key): boolean {
      calls.push(`shell:before:${key}`, `entry:before:${key}`);
      const onRemoval = () => {
        if (docs.keys().includes(key)) return;
        calls.push(`shell:closed:${key}`, `entry:closed:${key}`);
        notices.show(`${key} 닫힘`, { timeout: 7000, action: { run({ element }) { announce.call(element); } } });
      };
      // MDI close registers its promise before invoking the guard. Observe that operation without awaiting it here.
      void docs.close(key).then(onRemoval, onRemoval);
      const input = dirty.get(key);
      if (input?.value) { input.focus(); return false; }
      return true;
    } });
    for (const key of ["API", "Keyboard", "Menu", "Bulk", "Button"]) {
      await docs.open(key, { title: key, prepare(mount) {
        return mount({ view() {
          const view = document.createElement("article");
          view.innerHTML = `<label>Draft <input></label>`;
          return view;
        }, controller({ root }) {
          return { init() { dirty.set(key, root.querySelector("input")!); }, dispose() { dirty.delete(key); } };
        } });
      } });
    }
    return { docs, dirty, calls, async dispose() { await docs.dispose(); notices.dispose(); shell.remove(); } };
  }, { ui, markup });
  const root = page.getByRole("region", { name: "Documents under test" });
  const notices = page.getByRole("region", { name: "문서 알림" });
  const messages = notices.locator("[data-notify-message]");
  await owner.evaluate(async ({ docs }) => { await docs.evictState("API"); await docs.reload("Button"); });
  await expect(messages).toHaveCount(0);
  const draft = root.getByRole("textbox", { name: "Draft" });
  const closeButton = root.getByRole("button", { name: "Close document", description: "Button" });
  await draft.fill("Uncommitted");
  await closeButton.press("Enter");
  await expect(draft).toBeFocused();
  await expect(messages).toHaveCount(0);
  await draft.clear();
  await closeButton.press("Enter");
  await expect(messages).toHaveText(["Button 닫힘"]);
  expect(await owner.evaluate(fixture => fixture.docs.close("API"))).toBe(true);
  await root.getByRole("tab", { name: "Keyboard" }).press("Delete");
  await expect(messages).toHaveText(["Button 닫힘", "API 닫힘", "Keyboard 닫힘"]);
  await root.getByRole("button", { name: "Document menu" }).press("Enter");
  await root.getByRole("button", { name: "Close from menu", description: "Menu" }).press("Enter");
  await expect(messages).toHaveText(["Button 닫힘", "API 닫힘", "Keyboard 닫힘", "Menu 닫힘"]);
  expect(await owner.evaluate(fixture => fixture.docs.closeAll())).toEqual({ closed: ["Bulk"], refused: [] });
  const closed = ["Button", "API", "Keyboard", "Menu", "Bulk"];
  await expect(messages).toHaveText(closed.map(key => `${key} 닫힘`));
  expect(await owner.evaluate(fixture => fixture.calls)).toEqual(["shell:before:Button", "entry:before:Button",
    ...closed.flatMap(key => [`shell:before:${key}`, `entry:before:${key}`, `shell:closed:${key}`, `entry:closed:${key}`])]);
  await expect(notices.getByRole("button", { name: "알림 닫기" })).toHaveCount(5);
  await notices.getByRole("button", { name: "닫힌 문서 보기" }).first().press("Enter");
  await expect(page.getByRole("main", { name: "Document close workflow" })).toHaveAttribute("data-callback-message", "Button 닫힘");
  await page.getByRole("button", { name: "Outside workflow" }).focus();
  await page.clock.runFor(6999);
  await expect(messages).toHaveCount(5);
  await page.clock.runFor(1);
  await expect(messages).toHaveCount(0);
  await owner.evaluate(fixture => fixture.dispose());
});
