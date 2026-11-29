// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { RowId } from "../../src/data/index.js";
import type { GridHandle, PopupOpening } from "../../src/ui/index.js";

type Choice = { code: 0 | "0"; label: string };
type Detail = { id: RowId; name: string };

declare global {
  interface Window {
    gridDeclarationJoin: {
      resolveCodes(): void; ready(): Promise<void>; selectSecond(): void; allowShared(): void; appendThird(): void;
      snapshot(): { requests: number; selected: RowId | null; events: unknown[][]; notices: unknown[][] }; dispose(): Promise<boolean>;
    };
    gridPopupJoin: {
      removeFirstOpener(): void; stale(): Promise<boolean>; result(): Promise<Detail | undefined>;
      transportStarted(): boolean;
      releaseLateResponse(): Promise<{ outcome: string; aborted: boolean; decoded: number; names: readonly string[] }>;
      snapshot(): { init: number; closes: unknown[][]; owners: number; firstAborted: boolean; secondAborted: boolean; same: boolean };
      dispose(): Promise<{ released: number; restored: boolean }>;
    };
  }
}

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const modules = { ui: source("../../src/ui/index.ts"), data: source("../../src/data/index.ts"),
  page: source("../../src/page/index.ts"), comm: source("../../src/comm/index.ts") };

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
});

test("a scoped asynchronous CVC catalog binds Grid choices before native editing and explicit selection vetoes", async ({ page }) => {
  await page.evaluate(async paths => {
    const { bindGrid, bindSelect } = await import(paths.ui) as typeof import("../../src/ui/index.js");
    const { createRows } = await import(paths.data) as typeof import("../../src/data/index.js");
    const { mountPage } = await import(paths.page) as typeof import("../../src/page/index.js");
    const { createCommunicator } = await import(paths.comm) as typeof import("../../src/comm/index.js");
    const host = document.createElement("section");
    document.body.append(host);
    type Entry = { name: string; chosen: Choice["code"]; nested: { codes: Choice[] } };
    const values: Entry[] = [{ name: "First", chosen: 0, nested: { codes: [{ code: "0", label: "Row text zero" }] } },
      { name: "Second", chosen: 0, nested: { codes: [{ code: "0", label: "Second text zero" }] } }];
    const rows = createRows<Entry>(values), [first, second] = rows.entries().map(row => row.id);
    const events: unknown[][] = [], notices: unknown[][] = [];
    let resolve!: (response: Response) => void, requests = 0, sharedAllows = false, current: RowId | null = null;
    let selectSecond = () => {};
    let authored: HTMLTableRowElement | undefined, restored = false;
    const comm = createCommunicator({ async send(request) {
      if (new URL(request.url).pathname !== "/grid-choice-catalog") throw Error("Unexpected code request");
      requests++; host.dataset.catalogPending = "";
      return new Promise<Response>(finish => { resolve = finish; });
    } });
    const mounted = mountPage(host, {
      view: () => {
        const view = document.createElement("article");
        view.innerHTML = `<table><caption>Scoped choices</caption><thead><tr><th scope="col">Record</th><th scope="col">Choice</th></tr></thead>
          <tbody><tr data-row-template><td><button type="button" data-select-row><span data-field="name"></span></button></td>
            <td><select aria-label="Row choice" data-field="chosen" data-options="nested.codes"
              data-option-label="label" data-option-value="code"><option value="">Choose</option></select></td></tr></tbody></table>`;
        return view;
      },
      controller({ root, signal, own }) {
        own(rows.dispose);
        return { async init() {
          const choices = await comm.request({ url: new URL("/grid-choice-catalog", document.baseURI), signal,
            decode: (response): Promise<Choice[]> => response.json() });
          signal.throwIfAborted();
          const table = root.querySelector("table")!;
          authored = table.querySelector("tr[data-row-template]")!;
          const common = bindSelect(authored.querySelector("select")!, { choices: choices.map(({ code, label }) => ({ value: code, label })) });
          own(() => {
            common.dispose();
            restored = table.querySelector("tr[data-row-template]") === authored && authored?.querySelector("select")?.options.length === 1;
          });
          const ids = new WeakMap<HTMLTableRowElement, RowId>();
          const receiver = { table };
          type Options = Parameters<typeof bindGrid<Entry>>[1];
          function compose<Notice>(local: (this: typeof receiver, notice: Notice) => boolean | void,
            shared: (this: typeof receiver, notice: Notice) => void) {
            return (notice: Notice): void => {
              if (local.call(receiver, notice) !== false) shared.call(receiver, notice);
            };
          }
          type SelectNotice = Parameters<NonNullable<Options["onSelect"]>>[0];
          type BindNotice = Parameters<NonNullable<Options["onBind"]>>[0];
          let lastSelect: SelectNotice, lastBind: BindNotice;
          const grid = bindGrid(table, { rows, onRowBind({ row, elements, own }) {
            for (const tr of elements) ids.set(tr, row.id);
            own(() => { for (const tr of elements) ids.delete(tr); });
          }, beforeSelect({ id, event }) {
            events.push(["local", id, event?.type ?? null]);
            const local = id === first && !sharedAllows ? false : event === null ? true : undefined;
            if (local === false) return false;
            events.push(["shared", id]);
            return sharedAllows;
          }, onSelect: compose<SelectNotice>(function (notice) {
            lastSelect = notice;
            const { id, row, event } = notice;
            current = id; events.push(["selected", id]);
            notices.push(["select", "local", this === receiver, Object.isFrozen(notice), id, row?.id, row?.value.chosen, event?.type]);
            if (id === second) return false;
          }, function (notice) {
            notices.push(["select", "shared", this === receiver, notice === lastSelect, notice.id]);
          }), onBind: compose<BindNotice>(function (notice) {
            lastBind = notice;
            const mounted = [...this.table.querySelectorAll<HTMLTableRowElement>("tbody tr:not([data-row-template])")].map(tr => ids.get(tr));
            notices.push(["bind", "local", this === receiver, Object.isFrozen(notice), notice.event?.type ?? null, notice.mounted, mounted]);
            if (notice.event?.type === "append") return false;
          }, function (notice) {
            notices.push(["bind", "shared", this === receiver, notice === lastBind, notice.event?.type ?? null]);
          }) });
          own(grid.dispose);
          table.addEventListener("change", event => {
            const target = event.target;
            if (!(target instanceof HTMLSelectElement) || target.closest("table") !== table) return;
            const tr = target.closest("tr"), id = tr && ids.get(tr);
            if (id) events.push(["edit", id, rows.get(id)?.value.chosen, target.selectedOptions[0]?.label]);
          }, { signal });
          selectSecond = () => { grid.select(second); };
        } };
      }
    });
    window.gridDeclarationJoin = {
      resolveCodes: () => resolve(Response.json([{ code: 0, label: "Common numeric zero" }])),
      ready: () => mounted.ready, selectSecond: () => selectSecond(), allowShared: () => { sharedAllows = true; },
      appendThird: () => { rows.append([{ name: "Third", chosen: 0, nested: { codes: [] } }]); },
      snapshot: () => ({ requests, selected: current, events, notices }), async dispose() { await mounted.dispose(); return restored; }
    };
  }, modules);
  const table = page.getByRole("table", { name: "Scoped choices" });
  await expect(page.locator("[data-catalog-pending]")).toHaveCount(1);
  await expect(table.locator("tbody tr:not([data-row-template])")).toHaveCount(0);
  await page.evaluate(async () => { window.gridDeclarationJoin.resolveCodes(); await window.gridDeclarationJoin.ready(); });
  const first = table.getByRole("row").filter({ hasText: "First" });
  const second = table.getByRole("row").filter({ hasText: "Second" });
  await expect(first.getByRole("combobox").locator("option")).toHaveText(["Choose", "Common numeric zero", "Row text zero"]);
  await first.getByRole("combobox").selectOption({ label: "Row text zero" });
  await first.getByRole("button", { name: "First" }).click();
  await page.evaluate(() => window.gridDeclarationJoin.selectSecond());
  expect(await page.evaluate(() => window.gridDeclarationJoin.snapshot().selected)).toBeNull();
  await page.evaluate(() => window.gridDeclarationJoin.allowShared());
  await second.getByRole("button", { name: "Second" }).click();
  expect(await page.evaluate(() => window.gridDeclarationJoin.snapshot())).toMatchObject({ requests: 1, selected: 2,
    events: [["edit", 1, "0", "Row text zero"], ["local", 1, "click"], ["local", 2, null], ["shared", 2],
      ["local", 2, "click"], ["shared", 2], ["selected", 2]] });
  await expect(second.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  await first.getByRole("button").click();
  await expect(first.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => window.gridDeclarationJoin.appendThird());
  await expect(table.getByRole("row").filter({ hasText: "Third" }).getByRole("combobox").locator("option"))
    .toHaveText(["Choose", "Common numeric zero"]);
  expect(await page.evaluate(() => window.gridDeclarationJoin.snapshot().notices)).toEqual([
    ["bind", "local", true, true, null, 2, [1, 2]], ["bind", "shared", true, true, null],
    ["select", "local", true, true, 2, 2, 0, "click"],
    ["select", "local", true, true, 1, 1, "0", "click"], ["select", "shared", true, true, 1],
    ["bind", "local", true, true, "append", 3, [1, 2, 3]]
  ]);
  expect(await page.evaluate(() => window.gridDeclarationJoin.dispose())).toBe(true);
});

test("retained Popup details bind the next Grid RowId after the old opener leaves its view", async ({ page }) => {
  await page.evaluate(async paths => {
    const { bindForm, bindGrid, bindPopup } = await import(paths.ui) as typeof import("../../src/ui/index.js");
    const { createRows } = await import(paths.data) as typeof import("../../src/data/index.js");
    const { createCommunicator } = await import(paths.comm) as typeof import("../../src/comm/index.js");
    type Entry = { key: string; name: string };
    const rows = createRows<Entry>([{ key: "alpha", name: "Alpha" }, { key: "beta", name: "Beta" }]);
    const host = document.createElement("section");
    host.innerHTML = `<div data-grid-scroll tabindex="0" role="region" aria-label="Grid focus fallback">
      <table><caption>Records</caption><thead><tr><th scope="col">Name</th><th scope="col">Detail</th></tr></thead><tbody>
        <tr data-row-template><td data-field="name"></td><td><button type="button" data-row-action="detail">Details</button></td></tr>
      </tbody></table></div><dialog aria-label="Retained details"><div data-page-host></div></dialog>`;
    document.body.append(host);
    const table = host.querySelector("table")!, original = table.outerHTML, dialog = host.querySelector("dialog")!;
    const fallback = host.querySelector<HTMLElement>("[data-grid-scroll]")!;
    let held: { request: Request; respond(response: Response): void } | undefined;
    let pending: Promise<string> | undefined, decoded = 0;
    const comm = createCommunicator({
      send: request => new Promise<Response>(respond => { held = { request, respond }; })
    });
    const opened: { id: RowId; signal: AbortSignal; output(value: Detail): void; close(): Promise<boolean>; field: HTMLInputElement }[] = [];
    const closes: unknown[][] = [];
    let init = 0, released = 0, currentId: RowId | undefined;
    let current: PopupOpening<Detail, unknown> | undefined;
    let form: ReturnType<typeof bindForm<Entry>> | undefined;
    const popup = bindPopup<undefined, Detail, RowId>(dialog, {
      view: () => {
        const page = document.createElement("article");
        page.innerHTML = `<form aria-label="Edit record"><label>Detail name <input data-field="name" required></label>
          <output data-error-for="name"></output><button type="button" data-close>Close details</button>
          <button type="button" data-confirm>Confirm details</button></form>`;
        return page;
      },
      controller({ root, signal, own, output }) {
        const detail = bindForm(root.querySelector("form")!, { rows });
        form = detail; own(detail.dispose);
        root.querySelector("[data-close]")!.addEventListener("click", () => { void current?.close(); }, { signal });
        root.querySelector("[data-confirm]")!.addEventListener("click", () => {
          if (currentId !== undefined) output({ id: currentId, name: rows.get(currentId)!.value.name });
        }, { signal });
        return { init() { init++; }, dispose() { released++; } };
      }
    }, { preload: true, lifetime: "retain",
      onOpen({ root, data, signal, output, close }) {
        if (data === undefined || !form || !rows.get(data)) throw Error("Missing live Grid row");
        currentId = data; form.bind(data);
        opened.push({ id: data, signal, output, close, field: root.querySelector("input")! });
        if (rows.get(data)!.value.key === "alpha") pending = comm.request({
          url: new URL("/detail/alpha", location.href), signal,
          decode(response): Promise<{ name: string }> { decoded++; return response.json(); }
        }).then(detail => { rows.set(data, "name", detail.name); return "delivered"; },
          cause => cause instanceof Error ? cause.name : String(cause));
      },
      beforeClose() { return form?.validate().valid; },
      onClose({ reason, openData, opener }) {
        closes.push([reason, openData, opener?.isConnected]);
        if (!opener?.isConnected) fallback.focus({ preventScroll: true });
      }
    });
    const grid = bindGrid(table, { rows, onRowAction({ id, element }) { current = popup.open({ data: id, opener: element }); } });
    await popup.ready;
    window.gridPopupJoin = {
      removeFirstOpener: () => grid.setFilter(row => row.key === "beta"),
      async stale() { opened[0].output({ id: opened[0].id, name: "Stale" }); return opened[0].close(); },
      result: () => current!.result,
      transportStarted: () => held !== undefined,
      async releaseLateResponse() {
        if (!held || !pending) throw Error("The first opening did not reach its transport.");
        held.respond(Response.json({ name: "Late Alpha" }));
        const outcome = await pending;
        await new Promise(resolve => setTimeout(resolve, 0));
        return { outcome, aborted: held.request.signal.aborted, decoded, names: rows.entries().map(row => row.value.name) };
      },
      snapshot: () => ({ init, closes, owners: opened.length, firstAborted: opened[0]?.signal.aborted ?? false,
        secondAborted: opened[1]?.signal.aborted ?? false, same: opened.length === 2 && opened[0].field === opened[1].field }),
      async dispose() { await popup.dispose(); grid.dispose(); rows.dispose(); return { released, restored: table.outerHTML === original }; }
    };
  }, modules);
  const dialog = page.getByRole("dialog", { name: "Retained details" });
  const row = (name: string) => page.getByRole("table", { name: "Records", exact: true }).getByRole("row").filter({ hasText: name });
  const alpha = row("Alpha").getByRole("button", { name: "Details" });
  await alpha.press("Enter");
  const field = dialog.getByRole("textbox", { name: "Detail name" });
  await expect(field).toHaveValue("Alpha");
  await expect.poll(() => page.evaluate(() => window.gridPopupJoin.transportStarted())).toBe(true);
  await field.clear();
  await dialog.getByRole("button", { name: "Close details" }).click();
  await expect(dialog).toBeVisible();
  await field.fill("Alpha edited");
  await page.evaluate(() => window.gridPopupJoin.removeFirstOpener());
  await expect(row("Alpha edited")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close details" }).click();
  await expect(page.getByRole("region", { name: "Grid focus fallback" })).toBeFocused();
  const beta = row("Beta").getByRole("button", { name: "Details" });
  await beta.press("Enter");
  await expect(field).toHaveValue("Beta");
  expect(await page.evaluate(() => window.gridPopupJoin.releaseLateResponse())).toEqual({
    outcome: "AbortError", aborted: true, decoded: 0, names: ["Alpha edited", "Beta"]
  });
  expect(await page.evaluate(() => window.gridPopupJoin.stale())).toBe(false);
  await expect(dialog).toBeVisible();
  await field.fill("Beta edited");
  await dialog.getByRole("button", { name: "Confirm details" }).click();
  expect(await page.evaluate(() => window.gridPopupJoin.result())).toEqual({ id: 2, name: "Beta edited" });
  await expect(beta).toBeFocused();
  expect(await page.evaluate(() => window.gridPopupJoin.snapshot())).toEqual({ init: 1,
    closes: [["request", 1, false], ["output", 2, true]], owners: 2, firstAborted: true, secondAborted: true, same: true });
  expect(await page.evaluate(() => window.gridPopupJoin.dispose())).toEqual({ released: 1, restored: true });
});

test("authored Grid lookup follows native query order and CVC cleanup preserves a newer handle", async ({ page }) => {
  const result = await page.evaluate(async paths => {
    const { bindGrid } = await import(paths.ui) as typeof import("../../src/ui/index.js");
    const { createRows } = await import(paths.data) as typeof import("../../src/data/index.js");
    const { mountPage } = await import(paths.page) as typeof import("../../src/page/index.js");
    type Entry = { position: number };
    type Scope = { root: HTMLElement; primary: HTMLTableElement; missing: HTMLTableElement;
      handles: Map<HTMLTableElement, GridHandle<Entry>>; replace(): boolean };
    const selector = "table[data-grid-lookup]", scopes: Scope[] = [];
    const definition = {
      view() {
        const root = document.createElement("article");
        root.innerHTML = ["primary", "missing", "secondary"].map(name =>
          `<table data-grid-lookup="${name}"><caption>${name}</caption><tbody>
            <tr data-row-template><th scope="row" data-field="position"></th></tr>
          </tbody></table>`).join("");
        return root;
      },
      controller({ root, input, own }: import("../../src/page/index.js").PageContext<number, never>) {
        const handles = new Map<HTMLTableElement, GridHandle<Entry>>();
        const [primary, missing, secondary] = root.querySelectorAll<HTMLTableElement>(selector);
        const rows = createRows<Entry>(Array.from({ length: input + 3 }, (_, index) => ({ position: index + 1 })));
        own(rows.dispose);
        function register(table: HTMLTableElement, limit: number) {
          const handle = bindGrid(table, { rows });
          handles.set(table, handle);
          const release = () => {
            if (handles.get(table) === handle) handles.delete(table);
            handle.dispose();
          };
          own(release);
          handle.setFilter(row => row.position <= limit);
          return { handle, release };
        }
        register(secondary, input + 3);
        const initial = register(primary, input + 1);
        scopes[input] = { root, primary, missing, handles, replace() {
          initial.handle.dispose();
          const next = register(primary, input + 2).handle;
          initial.release();
          return next !== initial.handle && handles.get(primary) === next;
        } };
        return {};
      }
    };
    const hosts = [0, 1].map(() => document.body.appendChild(document.createElement("section")));
    const pages = hosts.map((host, input) => mountPage(host, definition, input));
    const visibleCounts = ({ root, handles }: Scope) => [...root.querySelectorAll<HTMLTableElement>(selector)]
      .flatMap(table => handles.get(table)?.rowIds("visible").length ?? []);
    try {
      await Promise.all(pages.map(owner => owner.ready));
      const [a, b] = scopes, outgoing = a.handles.get(a.primary)!, sibling = b.handles.get(b.primary)!;
      const ordered = [visibleCounts(a), visibleCounts(b)], registration = [...a.handles.keys()].map(table => table.dataset.gridLookup);
      const scoped = !a.handles.has(a.missing) && !a.handles.has(b.primary) && !b.handles.has(a.primary);
      outgoing.select(1);
      const selection = [outgoing.selected(), sibling.selected()];
      const replacement = a.replace(), afterReplacement = visibleCounts(a);
      let retired: unknown;
      try { outgoing.rowIds("visible"); } catch (cause) { retired = (cause as { code?: string }).code; }
      await pages[0].dispose();
      sibling.select(1);
      const afterClose = { empty: a.handles.size === 0 && !a.root.isConnected,
        sibling: b.root.isConnected && b.handles.get(b.primary) === sibling && sibling.selected() === 1,
        counts: visibleCounts(b) };
      await pages[1].dispose();
      return { ordered, registration, scoped, selection, replacement, afterReplacement, retired, afterClose,
        closed: b.handles.size === 0 && hosts.every(host => !host.childElementCount) };
    } finally {
      await Promise.all(pages.map(owner => owner.dispose()));
      hosts.forEach(host => host.remove());
    }
  }, modules);
  expect(result).toEqual({ ordered: [[1, 3], [2, 4]], registration: ["secondary", "primary"], scoped: true,
    selection: [1, null], replacement: true, afterReplacement: [2, 3], retired: "GRID_DISPOSED",
    afterClose: { empty: true, sibling: true, counts: [2, 4] }, closed: true });
});

test("an authored local file Form saves filename metadata only to the selected Grid RowId", async ({ page }) => {
  const state = await page.evaluateHandle(async paths => {
    const { createRows } = await import(paths.data) as typeof import("../../src/data/index.js");
    const { bindGrid, bindForm } = await import(paths.ui) as typeof import("../../src/ui/index.js");
    const { mountPage } = await import(paths.page) as typeof import("../../src/page/index.js");
    const rows = createRows<{ name: string; fileName: string | null }>([{ name: "Alpha", fileName: null }, { name: "Beta", fileName: null }]);
    const host = document.createElement("section");
    document.body.append(host);
    const writes: RowId[] = [];
    const stop = rows.subscribe(event => { if (event.type === "set") writes.push(event.id); });
    const mounted = mountPage(host, {
      view() {
        const root = document.createElement("article");
        root.innerHTML = `<table><caption>Document records</caption><thead><tr><th scope="col">Record</th><th scope="col">File name</th></tr></thead>
          <tbody><tr data-row-template><th scope="row"><button type="button" data-select-row><span data-field="name"></span></button></th>
          <td data-field="fileName"></td></tr></tbody></table>
          <form novalidate aria-label="Record attachment"><label>Attachment <input type="file" data-field="file" required></label>
          <button type="submit">Save file name</button><output role="status"></output></form>`;
        return root;
      },
      controller({ root, signal, own }) {
        const controls = root.querySelector("form")!;
        const status = controls.querySelector("output")!;
        const form = bindForm(controls);
        own(form.dispose);
        const grid = bindGrid(root.querySelector("table")!, { rows, onSelect() { controls.reset(); status.value = ""; } });
        own(grid.dispose);
        controls.addEventListener("submit", event => {
          event.preventDefault();
          const id = grid.selected();
          if (id === null) return;
          const prepared = form.prepare(), name = prepared.values?.file;
          if (!prepared.valid || typeof name !== "string") { status.value = "Select a file for this record."; return; }
          rows.set(id, "fileName", name);
          controls.reset();
          status.value = `Saved ${name}.`;
        }, { signal });
        return {};
      }
    });
    await mounted.ready;
    const snapshot = () => ({ rows: rows.entries().map(row => ({ id: row.id, ...row.value })), writes });
    return { snapshot, async dispose() {
      const form = host.querySelector("form")!;
      await mounted.dispose();
      const lateSubmitCanceled = !form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      const result = { ...snapshot(), detached: !form.isConnected && host.childElementCount === 0, lateSubmitCanceled };
      stop(); rows.dispose(); host.remove();
      return result;
    } };
  }, modules);

  const table = page.getByRole("table", { name: "Document records" });
  const action = page.getByRole("form", { name: "Record attachment" });
  const file = action.getByLabel("Attachment"), save = action.getByRole("button", { name: "Save file name" });
  const select = (name: string) => table.getByRole("button", { name, exact: true }).click();
  const choose = (name: string) => file.setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from("content") });
  await select("Alpha");
  await choose("old-alpha.txt");
  await select("Beta");
  await expect(file).toHaveValue("");
  await save.click();
  await expect(action.getByRole("status")).toHaveText("Select a file for this record.");
  expect((await state.evaluate(h => h.snapshot())).writes).toEqual([]);
  await choose("beta.txt"); await save.click();
  await expect(table.getByRole("row").filter({ hasText: "Beta" }).getByRole("cell")).toHaveText("beta.txt");
  await select("Alpha");
  await choose("alpha.txt"); await save.click();
  await expect(table.getByRole("row").filter({ hasText: "Alpha" }).getByRole("cell")).toHaveText("alpha.txt");
  expect(await state.evaluate(h => h.dispose())).toEqual({ rows: [
    { id: 1, name: "Alpha", fileName: "alpha.txt" }, { id: 2, name: "Beta", fileName: "beta.txt" }
  ], writes: [2, 1], detached: true, lateSubmitCanceled: false });
});
