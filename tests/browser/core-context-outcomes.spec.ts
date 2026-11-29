// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const modules = { ui: source("../../src/ui/index.ts"), page: source("../../src/page/index.ts") };
const singleMarkup = `<div data-document-panels><template data-document-panel-template><section></section></template></div>
  <p data-document-empty>Choose an employee.</p><p data-document-error role="alert" hidden>Could not open.</p>`;
const multiMarkup = `<div role="tablist" aria-label="Employees"><template data-document-tab-template><div>
    <button type="button" role="tab" data-document-tab><span data-document-title></span></button>
    <button type="button" data-document-close aria-label="Close employee">Close</button></div></template></div>
  <div data-document-items></div>${singleMarkup.replace("<section>", '<section role="tabpanel">')}`;

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
});

test("application request metadata removal distinguishes absent and empty values across remote document reloads", async ({ page }) => {
  let loads = 0;
  const path = "/m81/request-metadata.html";
  await page.route(`**${path}`, route => {
    loads++;
    return route.fulfill({ contentType: "text/html", headers: { "Cache-Control": "no-store" },
      body: "<article><output></output></article>" });
  });
  const result = await page.evaluate(async ({ ui, html, path }) => {
    const { bindDocuments } = await import(ui) as typeof import("../../src/ui/index.js");
    type Input = { employeeId: number; deptCd?: string };
    const host = document.body.appendChild(document.createElement("main"));
    host.dataset.documents = "";
    host.innerHTML = html;
    const authored = host.innerHTML;
    const documents = bindDocuments<Input>(host, { mode: "sdi" });
    let pending: Pick<Input, "deptCd"> = { deptCd: "D01" };
    function takeInput(): Input {
      const input = { employeeId: 7, ...pending };
      pending = {};
      return input;
    }
    function reload() {
      documents.update("employee", { data: takeInput() });
      return documents.reload("employee");
    }
    const snapshots: [number, boolean, string | null][] = [];
    const signals: AbortSignal[] = [];
    let displayed: (string | null)[];
    let retired: boolean;
    try {
      await documents.open("employee", { title: "Employee", data: takeInput(), prepare(mount, _host, context) {
        return mount<Input, never>({ view: new URL(path, location.href), controller({ root, input, signal }) {
          const present = Object.hasOwn(input, "deptCd");
          snapshots.push([input.employeeId, present, input.deptCd ?? null]);
          signals.push(signal);
          root.querySelector("output")!.textContent = present ? `[${input.deptCd}]` : "No department";
          return {};
        } }, context.document.data!);
      } });
      const first = host.querySelector("output")!;
      pending.deptCd = "Discarded";
      delete pending.deptCd;
      displayed = [first.textContent];
      await reload();
      retired = signals[0].aborted && !first.isConnected;
      displayed.push(host.querySelector("output")!.textContent);
      pending.deptCd = "";
      await reload();
      displayed.push(host.querySelector("output")!.textContent);
      await reload();
      displayed.push(host.querySelector("output")!.textContent);
    } finally {
      await documents.dispose();
      host.remove();
    }
    return { snapshots, displayed, retired, released: signals.every(signal => signal.aborted), restored: host.innerHTML === authored };
  }, { ui: modules.ui, html: singleMarkup, path });
  expect(loads).toBe(4);
  expect(result).toEqual({ snapshots: [[7, true, "D01"], [7, false, null], [7, true, ""], [7, false, null]],
    displayed: ["[D01]", "No department", "[]", "No department"], retired: true, released: true, restored: true });
});

test("an authored nonmodal layer reads its scoped computed maximum and moves ahead of its peers", async ({ page }) => {
  const fixture = await page.evaluateHandle(async ({ ui, page }) => {
    const { bindDialog } = await import(ui) as typeof import("../../src/ui/index.js");
    const { mountPage } = await import(page) as typeof import("../../src/page/index.js");
    const host = document.body.appendChild(document.createElement("main"));
    const outside = document.body.appendChild(document.createElement("div"));
    outside.dataset.layer = "outside";
    outside.style.cssText = "position:fixed;left:240px;top:8px;z-index:99";
    const root = document.createElement("section");
    root.style.cssText = "position:fixed;left:8px;top:8px;isolation:isolate;z-index:1000";
    root.innerHTML = `<div data-arena style="position:relative;width:140px;height:50px">
        <dialog aria-label="Custom layer" data-layer="custom" style="position:absolute;inset:0;width:auto;height:auto;margin:0;z-index:2">Custom</dialog>
        <div data-layer="peer" style="position:absolute;inset:0;background:white;z-index:9">Peer</div>
        <div data-layer="auto" style="position:absolute;inset:0">Auto</div>
      </div><button type="button">Bring custom forward</button>`;
    const dialog = root.querySelector("dialog")!, button = root.querySelector("button")!;
    const arena = root.querySelector<HTMLElement>("[data-arena]")!;
    let seen: number[] = [], calls = 0;
    const owner = mountPage(host, { view: () => root, controller({ own, signal }) {
      const layer = bindDialog(dialog, { modal: false });
      const original = dialog.style.zIndex;
      own(() => layer.dispose());
      own(() => { dialog.style.zIndex = original; });
      layer.show();
      button.addEventListener("click", () => {
        seen = [...arena.querySelectorAll<HTMLElement>("[data-layer]")].map(peer => Number.parseInt(getComputedStyle(peer).zIndex, 10) || 0);
        dialog.style.zIndex = String(Math.max(0, ...seen) + 1);
        calls++;
      }, { signal });
      return {};
    } });
    await owner.ready;
    return {
      inspect() {
        const { left, top } = arena.getBoundingClientRect();
        const front = document.elementFromPoint(left + 20, top + 20)?.closest<HTMLElement>("[data-layer]");
        return { front: front?.dataset.layer, z: getComputedStyle(dialog).zIndex, outside: getComputedStyle(outside).zIndex,
          focus: document.activeElement === button, seen };
      },
      async release() {
        await owner.dispose();
        button.click();
        const result = { calls, z: dialog.style.zIndex, outside: outside.style.zIndex, released: !dialog.open && !host.hasChildNodes() };
        host.remove(); outside.remove();
        return result;
      }
    };
  }, modules);
  let released;
  try {
    expect(await fixture.evaluate(context => context.inspect())).toMatchObject({ front: "peer", z: "2", outside: "99", seen: [] });
    await page.getByRole("button", { name: "Bring custom forward" }).press("Enter");
    expect(await fixture.evaluate(context => context.inspect())).toEqual({ front: "custom", z: "10", outside: "99", focus: true, seen: [2, 9, 0] });
  } finally {
    released = await fixture.evaluate(context => context.release());
    await fixture.dispose();
  }
  expect(released).toEqual({ calls: 1, z: "2", outside: "99", released: true });
});

test("the selected Document supplies the local Alert and Popup destination and application defaults", async ({ page }) => {
  const path = "/m81/document-popup.html";
  await page.route(`**${path}`, route => route.fulfill({ contentType: "text/html", body: "<article><p></p></article>" }));
  const result = await page.evaluate(async ({ ui, html, path }) => {
    const { bindDocuments, bindPopup, openAlert } = await import(ui) as typeof import("../../src/ui/index.js");
    const host = document.body.appendChild(document.createElement("main"));
    host.dataset.documents = "";
    host.innerHTML = html;
    const authored = host.innerHTML;
    const documents = bindDocuments(host);
    const defaults = { alertMessage: "Shared notice", popupData: "Shared details" };
    function add(key: string) {
      return documents.open(key, { title: key, prepare: mount => mount<string, never>({ view() {
        const root = document.createElement("article");
        root.innerHTML = `<dialog aria-label="Notice" data-notice><p data-alert-message></p>
            <button type="button" data-alert-ok>OK</button></dialog>
          <dialog aria-label="Details" data-details><div data-page-host></div></dialog>`;
        return root;
      }, controller({ root, input }) { root.dataset.documentView = input; return {}; } }, key) });
    }
    async function visit(overrides: { message?: string; popupData?: string } = {}) {
      const key = documents.selected()!;
      const destination = [...host.querySelectorAll<HTMLElement>("[data-document-view]")]
        .find(view => view.dataset.documentView === key)!;
      const notice = destination.querySelector<HTMLDialogElement>("[data-notice]")!;
      const details = destination.querySelector<HTMLDialogElement>("[data-details]")!;
      const alert = openAlert(notice, { message: overrides.message ?? defaults.alertMessage });
      const local = (dialog: HTMLDialogElement) => dialog.open && host.querySelectorAll("dialog[open]").length === 1 &&
        dialog.closest("[data-document-view]") === destination;
      await alert.ready;
      const alertText = notice.querySelector("p")!.textContent;
      const alertLocal = local(notice);
      notice.querySelector("button")!.click();
      const alertAction = (await alert.result).action;
      const popup = bindPopup<string, never, string>(details, { view: new URL(path, location.href),
        controller({ root, input }) { root.dataset.owner = input; return {}; }
      }, { openData: defaults.popupData, input: key, onOpen({ root, data }) { root.querySelector("p")!.textContent = data!; } });
      try {
        const opening = popup.open(overrides.popupData === undefined ? {} : { data: overrides.popupData });
        await opening.ready;
        const popupText = details.querySelector("p")!.textContent;
        const popupOwner = details.querySelector("article")!.dataset.owner;
        const popupLocal = local(details);
        const closed = await opening.close();
        return { key, alertText, alertAction, popupText, popupOwner, local: alertLocal && popupLocal, closed };
      } finally { await popup.dispose(); }
    }
    let first, second;
    try {
      await add("first"); await add("second");
      await documents.select("first");
      first = await visit();
      await documents.select("second");
      second = await visit({ message: "Archive notice", popupData: "Archive details" });
    } finally { await documents.dispose(); host.remove(); }
    return { first, second, restored: host.innerHTML === authored };
  }, { ui: modules.ui, html: multiMarkup, path });
  expect(result).toEqual({
    first: { key: "first", alertText: "Shared notice", alertAction: "ok", popupText: "Shared details", popupOwner: "first", local: true, closed: true },
    second: { key: "second", alertText: "Archive notice", alertAction: "ok", popupText: "Archive details", popupOwner: "second", local: true, closed: true },
    restored: true
  });
});

test("authored Tab entry options apply only when the app has no explicit entry list", async ({ page }) => {
  const result = await page.evaluate(async ({ ui }) => {
    const { bindTabs } = await import(ui) as typeof import("../../src/ui/index.js");
    type TabOptions = { active?: boolean; disable?: boolean; stateless?: boolean };
    async function visit(tabOpts: readonly TabOptions[]) {
      const root = document.body.appendChild(document.createElement("section"));
      root.dataset.tabs = "";
      root.innerHTML = `<div role="tablist" aria-label="Employee options">
          <button type="button" role="tab" data-tab="summary" data-opts='{"active":true,"stateless":true}'>Summary</button>
          <button type="button" role="tab" data-tab="details" data-opts='{"disable":true}'>Details</button></div>
        <section role="tabpanel" data-panel="summary"></section><section role="tabpanel" data-panel="details"></section>
        <p role="alert" data-tab-error hidden></p>`;
      const authored = root.innerHTML;
      const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-tab]")];
      const mounts: string[] = [];
      type Entry = Extract<Parameters<typeof bindTabs>[1]["pages"][string], { prepare: unknown }>;
      const entries: Record<string, Entry> = {};
      buttons.forEach((button, index) => {
        const key = button.dataset.tab!;
        const flags: TabOptions = tabOpts.length ? tabOpts[index] : JSON.parse(button.dataset.opts!);
        entries[key] = { active: flags.active === true, disabled: flags.disable === true,
          lifetime: flags.stateless === true ? "recreate" : "retain",
          prepare: mount => mount({ view: () => document.createElement("article"), controller() {
            return { init() { mounts.push(key); } };
          } }) };
      });
      const tabs = bindTabs(root, { pages: entries });
      let observed;
      try {
        await tabs.ready;
        const active = tabs.selected()!;
        const other = buttons.find(button => button.dataset.tab !== active)!;
        const refused = await tabs.select(other.dataset.tab!).then(() => "selected", (error: { code: string }) => error.code);
        await tabs.setDisabled(other.dataset.tab!, false);
        await tabs.select(other.dataset.tab!);
        await tabs.select(active);
        observed = { active, refused, mounts };
      } finally { await tabs.dispose(); root.remove(); }
      return { ...observed, restored: root.innerHTML === authored };
    }
    return { authored: await visit([]), explicit: await visit([{ disable: true }, { active: true }]) };
  }, modules);
  expect(result).toEqual({
    authored: { active: "summary", refused: "TAB_DISABLED", mounts: ["summary", "details", "summary"], restored: true },
    explicit: { active: "details", refused: "TAB_DISABLED", mounts: ["details", "summary"], restored: true }
  });
});

test("a remote single-root view keeps its authored passive CSS in the owned mount", async ({ page }) => {
  const path = "/m81/passive-view.html";
  await page.route(`**${path}`, route => route.fulfill({ contentType: "text/html", body: `<article data-passive-view>
    <style>[data-passive-view] [data-view-tone] { color: rgb(12, 34, 56); }</style>
    <p data-view-tone style="margin-left: 7px">Remote part</p></article>` }));
  const result = await page.evaluate(async ({ page, path }) => {
    const { mountPage } = await import(page) as typeof import("../../src/page/index.js");
    const region = document.body.appendChild(document.createElement("section"));
    region.style.color = "rgb(1, 2, 3)";
    region.innerHTML = `<p data-authored>Authored content</p><div data-host></div><p data-view-tone>Sibling part</p>`;
    const host = region.querySelector<HTMLElement>("[data-host]")!, sibling = region.querySelector<HTMLElement>("[data-view-tone]")!;
    const authored = region.firstElementChild;
    const owner = mountPage(host, { view: new URL(path, location.href), controller({ root }) {
      return { init() {
        const part = root.querySelector<HTMLElement>("[data-view-tone]")!;
        root.dataset.styledBeforeInit = String(part.isConnected && getComputedStyle(part).color === "rgb(12, 34, 56)");
      } };
    } });
    try {
      let observed, sheet: HTMLStyleElement;
      try {
        await owner.ready;
        const root = owner.root!, part = root.querySelector<HTMLElement>("[data-view-tone]")!;
        sheet = root.querySelector("style")!;
        observed = { scoped: getComputedStyle(part).color, inline: getComputedStyle(part).marginLeft,
          sibling: getComputedStyle(sibling).color, initialized: root.dataset.styledBeforeInit, added: host.firstElementChild === root && host.childElementCount === 1 };
      } finally { await owner.dispose(); }
      const released = !sheet.isConnected && region.firstElementChild === authored && host.childElementCount === 0 && sibling.isConnected;
      return { ...observed, released };
    } finally { region.remove(); }
  }, { page: modules.page, path });
  expect(result).toEqual({ scoped: "rgb(12, 34, 56)", inline: "7px", sibling: "rgb(1, 2, 3)", initialized: "true", added: true, released: true });
});
