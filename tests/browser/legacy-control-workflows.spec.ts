// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { RowId } from "../../src/data/index.js";
import type { PageRequest, PaginationHandle, SelectValue } from "../../src/ui/index.js";

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const modules = {
  ui: source("../../src/ui/index.ts"), data: source("../../src/data/index.ts"),
  page: source("../../src/page/index.ts"), comm: source("../../src/comm/index.ts")
};

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
});

test("server Pagination loads the first page and confirms only the latest legacy row range", async ({ page }) => {
  const received: unknown[] = [];
  let releaseSecond!: () => void;
  const heldSecond = new Promise<void>(resolve => { releaseSecond = resolve; });
  await page.route("**/getEmployeeCount.json", route => route.fulfill({ json: { totalCount: 9 } }));
  await page.route("**/getEmployeePage.json", async route => {
    const query: { pageNo: number; startRowNum: number } = route.request().postDataJSON();
    received.push(query);
    if (query.pageNo === 2) {
      await heldSecond;
      await route.fulfill({ json: { totalCount: 9, rows: [{ name: "Superseded" }] } }).catch(() => {});
      return;
    }
    const totalCount = query.pageNo === 1 ? 9 : 5;
    const rows = [{ name: `Employee ${query.startRowNum}` }];
    if (query.pageNo === 1) rows.push({ name: "Employee 2" });
    await route.fulfill({ json: { totalCount, rows } });
  });

  const owner = await page.evaluateHandle(async ({ ui, data, page, comm }) => {
    const { bindPagination, bindGrid } = await import(ui) as typeof import("../../src/ui/index.js");
    const { createRows } = await import(data) as typeof import("../../src/data/index.js");
    const { mountPage } = await import(page) as typeof import("../../src/page/index.js");
    const { createCommunicator } = await import(comm) as typeof import("../../src/comm/index.js");
    const host = document.body.appendChild(document.createElement("section"));
    const mounted = mountPage(host, {
      view() {
        const root = document.createElement("article");
        root.innerHTML = `<nav aria-label="Employee pages">
          <button type="button" data-page-template><span data-page-number></span></button>
          <button type="button" data-page-next-set>Next group</button><output data-page-status></output></nav>
          <table><caption>Employees</caption><thead><tr><th scope="col">Name</th></tr></thead>
          <tbody><tr data-row-template><td data-field="name"></td></tr></tbody></table>
          <p role="alert"></p>`;
        return root;
      },
      controller({ root, signal, own }) {
        const comm = createCommunicator();
        const rows = createRows<{ name: string }>([]);
        const pagerRoot = root.querySelector("nav")!;
        const grid = bindGrid(root.querySelector("table")!, { rows });
        let pending: AbortController | undefined;
        const pager = bindPagination(pagerRoot, { state: { page: 1, size: 2, total: 0 }, windowSize: 2,
          onPage(request, event, navigation) {
            root.dataset.pagingAction = event.type;
            void load(request, navigation).catch(cause => { root.querySelector("[role=alert]")!.textContent = String(cause); });
          }
        });
        own(rows.dispose);
        own(grid.dispose);
        own(pager.dispose);

        async function load(request: PageRequest, navigation: ReturnType<PaginationHandle["navigation"]>) {
          pending?.abort();
          const current = pending = new AbortController();
          const requestSignal = AbortSignal.any([signal, current.signal]);
          const { startIndex, endIndex } = navigation;
          try {
            const response = await comm.request<{ totalCount: number; rows: { name: string }[] }>({
              url: "/getEmployeePage.json", method: "POST", signal: requestSignal,
              json: { pageNo: request.page, countPerPage: request.size,
                startRowIndex: startIndex, endRowIndex: endIndex - 1, startRowNum: startIndex + 1, endRowNum: endIndex }
            });
            if (requestSignal.aborted) return;
            rows.replace(response.rows);
            pager.set({ ...request, total: response.totalCount });
          } catch (cause) {
            if (!requestSignal.aborted) throw cause;
            if (!signal.aborted) root.dataset.abortedPage = String(request.page);
          }
        }

        return { async init() {
          const count = await comm.request<{ totalCount: number }>({ url: "/getEmployeeCount.json", signal });
          const first = { page: 1, size: 2 };
          pager.set({ ...first, total: count.totalCount });
          await load(first, pager.navigation());
        } };
      }
    });
    await mounted.ready;
    return mounted;
  }, modules);

  const pager = page.getByRole("navigation", { name: "Employee pages" });
  const grid = page.getByRole("table", { name: "Employees" });
  try {
    await expect(grid.locator("tbody tr")).toHaveText(["Employee 1", "Employee 2"]);
    expect(received).toEqual([{ pageNo: 1, countPerPage: 2, startRowIndex: 0, endRowIndex: 1, startRowNum: 1, endRowNum: 2 }]);
    await pager.getByRole("button", { name: "Page 2", exact: true }).click();
    await expect.poll(() => received.length).toBe(2);
    await expect(pager.locator("[aria-current=page]")).toHaveText("1");
    await pager.getByRole("button", { name: "Next group" }).click();
    await expect(grid.locator("tbody tr")).toHaveText(["Employee 5"]);
    await expect(pager.locator("[aria-current=page]")).toHaveText("3");
    await expect(pager.getByRole("button", { name: "Next group" })).toBeDisabled();
    await expect(pager.locator("[data-page-status]")).toHaveText("Page 3 of 3");
    await expect(page.locator("article[data-paging-action=click]")).toHaveAttribute("data-aborted-page", "2");
    releaseSecond();
    await expect(grid.locator("tbody tr")).toHaveText(["Employee 5"]);
    expect(received).toEqual([
      { pageNo: 1, countPerPage: 2, startRowIndex: 0, endRowIndex: 1, startRowNum: 1, endRowNum: 2 },
      { pageNo: 2, countPerPage: 2, startRowIndex: 2, endRowIndex: 3, startRowNum: 3, endRowNum: 4 },
      { pageNo: 3, countPerPage: 2, startRowIndex: 4, endRowIndex: 5, startRowNum: 5, endRowNum: 6 }
    ]);
    await expect(page.locator("article[data-paging-action] [role=alert]")).toBeEmpty();
  } finally { releaseSecond(); await owner.evaluate(handle => handle.dispose()); }
  await expect(pager).toHaveCount(0);
});

test("Select projects selected source records by occurrence and excludes retained authored choices", async ({ page }) => {
  const owner = await page.evaluateHandle(async ui => {
    const { bindSelect } = await import(ui) as typeof import("../../src/ui/index.js");
    const root = document.body.appendChild(document.createElement("section"));
    root.innerHTML = `<label>Departments <select multiple><option selected value="">All departments</option></select></label>`;
    const select = root.querySelector("select")!;
    const authored = select.options[0];
    type Department = { employeeId: string; label: string; code: SelectValue };
    let departments: Department[] = [
      { employeeId: "remove", label: "Temporary", code: "old" },
      { employeeId: "first", label: "First department", code: 1 },
      { employeeId: "second", label: "Second department", code: 1 }
    ];
    const choice = ({ label, code }: Department) => ({ label, value: code });
    const changes: { type: string; ids: string[]; value: unknown }[] = [];
    const handle = bindSelect(select, { choices: departments.map(choice), onChange(value, event) {
      changes.push({ type: event.type, ids: selected().map(row => row.employeeId), value });
    } });
    function selected() {
      return handle.indexes().flatMap(index => index === 0 ? [] : [departments[index - 1]]);
    }
    const read = () => ({ ids: selected().map(row => row.employeeId), indexes: handle.indexes(), value: handle.value(), changes });
    return { read, edit() {
      const extra = { employeeId: "unknown", label: "Unknown department", code: null };
      handle.removeChoices("old");
      departments = departments.filter(row => row.code !== "old");
      handle.appendChoices([choice(extra)]);
      departments.push(extra);
      return read();
    }, dispose() {
      handle.dispose();
      return select.options.length === 1 && select.options[0] === authored && authored.selected;
    } };
  }, modules.ui);
  const select = page.getByRole("listbox", { name: "Departments" });
  expect(await owner.evaluate(handle => handle.read())).toEqual({ ids: [], indexes: [0], value: [null], changes: [] });
  await select.selectOption([{ index: 0 }, { index: 3 }]);
  const firstChange = { type: "change", ids: ["second"], value: [null, 1] };
  expect(await owner.evaluate(handle => handle.read())).toEqual({ ids: ["second"], indexes: [0, 3], value: [null, 1], changes: [firstChange] });
  expect(await owner.evaluate(handle => handle.edit())).toEqual({ ids: ["second"], indexes: [0, 2], value: [null, 1], changes: [firstChange] });
  await select.selectOption([{ index: 1 }, { index: 2 }, { index: 3 }]);
  const lastChange = { type: "change", ids: ["first", "second", "unknown"], value: [1, 1, null] };
  expect(await owner.evaluate(handle => handle.read())).toEqual({ ids: lastChange.ids, indexes: [1, 2, 3], value: lastChange.value,
    changes: [firstChange, lastChange] });
  expect(await owner.evaluate(handle => handle.dispose())).toBe(true);
});

test("Enter preserves focused Form and editable List validation without a duplicate Rows commit", async ({ page }) => {
  const owner = await page.evaluateHandle(async ({ ui, data, page }) => {
    const { bindForm, bindList } = await import(ui) as typeof import("../../src/ui/index.js");
    const { createRows } = await import(data) as typeof import("../../src/data/index.js");
    const { mountPage } = await import(page) as typeof import("../../src/page/index.js");
    const host = document.body.appendChild(document.createElement("section"));
    const rows = createRows([{ name: "Original" }]);
    const id = rows.entries()[0].id;
    const changes: string[] = [];
    const mounted = mountPage(host, {
      view() {
        const root = document.createElement("article");
        root.innerHTML = `<section data-detail><label>Detail name <input data-field="name" required></label>
          <output data-error-for="name"></output></section><ul><li data-row-template>
            <label>List name <input data-field="name" required></label><output data-error-for="name"></output>
          </li></ul>`;
        return root;
      },
      controller({ root, own }) {
        own(rows.dispose);
        const detail = bindForm(root.querySelector<HTMLElement>("[data-detail]")!, { rows });
        detail.bind(id);
        const list = bindList(root.querySelector("ul")!, { rows, editable: true });
        own(detail.dispose);
        own(list.dispose);
        own(rows.subscribe(() => changes.push(rows.get(id)!.value.name)));
        return {};
      }
    });
    await mounted.ready;
    return { read: () => ({ raw: rows.get(id)!.value.name, changes }), dispose: mounted.dispose };
  }, modules);

  const detail = page.getByRole("textbox", { name: "Detail name" });
  const list = page.getByRole("textbox", { name: "List name" });
  await detail.fill("Alpha");
  await detail.press("Enter");
  await expect(detail).toBeFocused();
  await expect(list).toHaveValue("Alpha");
  expect(await owner.evaluate(handle => handle.read())).toEqual({ raw: "Alpha", changes: ["Alpha"] });

  await list.fill("");
  await list.press("Enter");
  await expect(list).toBeFocused();
  await expect(list).toHaveAttribute("aria-invalid", "true");
  await expect(detail).toHaveValue("Alpha");
  expect(await owner.evaluate(handle => handle.read())).toEqual({ raw: "Alpha", changes: ["Alpha"] });

  await list.fill("Beta");
  await list.press("Enter");
  await expect(list).toBeFocused();
  await expect(detail).toHaveValue("Beta");
  expect(await owner.evaluate(handle => handle.read())).toEqual({ raw: "Beta", changes: ["Alpha", "Beta"] });
  await owner.evaluate(handle => handle.dispose());
  await expect(detail).toHaveCount(0);
});

test("List save checks changed records and hidden invalid drafts while full validation also checks untouched records", async ({ page }) => {
  const sent: unknown[] = [];
  await page.route("**/save-list.json", route => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: { saved: true } });
  });
  const owner = await page.evaluateHandle(async ({ ui, data, comm: commModule }) => {
    const { bindList } = await import(ui) as typeof import("../../src/ui/index.js");
    const { createRows } = await import(data) as typeof import("../../src/data/index.js");
    const { createCommunicator } = await import(commModule) as typeof import("../../src/comm/index.js");
    const root = document.body.appendChild(document.createElement("section"));
    root.dataset.listSave = "";
    root.innerHTML = `<ul><li data-row-template>
      <label><span data-field="employeeId"></span><input data-field="name"></label><output data-error-for="name"></output>
      </li></ul><button type="button">Save changed employees</button><output data-save-status></output>`;
    const rows = createRows([
      { employeeId: "Changed", name: "Ada" }, { employeeId: "Untouched", name: "legacy invalid" },
      { employeeId: "Draft", name: "Lin" }
    ]);
    const drafts = new Set<RowId>();
    const rowFor = new WeakMap<HTMLInputElement, RowId>();
    const checked: string[] = [];
    const output = root.querySelector<HTMLOutputElement>("[data-save-status]")!;
    const listener = new AbortController();
    const list = bindList(root.querySelector("ul")!, { rows, editable: true,
      rules: { fields: { name: { validate: [["accepted"]] } },
        validate: { accepted(value, _args, { values }) {
          checked.push(String(values.employeeId));
          return !value.endsWith("invalid") || "Name must be corrected.";
        } } },
      onRowBind({ row, elements: [item], own }) {
        const input = item.querySelector("input")!;
        rowFor.set(input, row.id);
        own(() => rowFor.delete(input));
      }
    });
    const comm = createCommunicator();
    const name = (id: RowId | null) => id === null ? null : rows.get(id)?.value.employeeId;
    async function save() {
      checked.length = 0;
      const changes = rows.changes().filter(change => change.status !== "delete");
      const ids = new Set(changes.map(change => change.id));
      for (const id of drafts) {
        const row = rows.get(id);
        if (row && row.status !== "delete") ids.add(id);
      }
      const issues = [...ids].flatMap(id => list.validate(id).issues);
      output.dataset.checked = checked.join(",");
      if (issues.length) { output.textContent = "Blocked: " + issues.map(issue => name(issue.rowId)).join(","); return; }
      await comm.request({ url: "/save-list.json", method: "POST", json: changes.map(change => change.value), signal: listener.signal });
      output.textContent = "Saved";
    }
    root.addEventListener("input", ({ target }) => {
      if (!(target instanceof HTMLInputElement)) return;
      const id = rowFor.get(target);
      if (id === undefined) return;
      if (target.getAttribute("aria-invalid") === "true") drafts.add(id);
      else drafts.delete(id);
    }, { signal: listener.signal });
    root.querySelector("button")!.addEventListener("click", () => {
      void save().catch(cause => { if (!listener.signal.aborted) output.textContent = String(cause); });
    }, { signal: listener.signal });
    return { setPage: (page: number) => list.setPage({ page, size: 2 }),
      full: () => list.validate().issues.map(issue => name(issue.rowId)),
      drafts: () => [...drafts].map(name),
      dispose() { listener.abort(); list.dispose(); rows.dispose(); root.remove(); } };
  }, modules);

  const root = page.locator("[data-list-save]");
  const save = root.getByRole("button", { name: "Save changed employees" });
  const output = root.locator("[data-save-status]");
  const draft = root.getByRole("textbox", { name: "Draft" });
  await root.getByRole("textbox", { name: "Changed" }).fill("Ada Lovelace");
  await draft.fill("draft invalid");
  await expect(draft).toHaveAttribute("aria-invalid", "true");
  await owner.evaluate(handle => handle.setPage(1));
  await expect(draft).toHaveCount(0);
  await save.click();
  await expect(output).toHaveText("Blocked: Draft");
  await expect(output).toHaveAttribute("data-checked", "Changed,Draft");
  expect(sent).toEqual([]);

  await owner.evaluate(handle => handle.setPage(2));
  await expect(draft).toHaveValue("draft invalid");
  await draft.fill("Lin Chen");
  expect(await owner.evaluate(handle => handle.drafts())).toEqual([]);
  await save.click();
  await expect(output).toHaveText("Saved");
  await expect(output).toHaveAttribute("data-checked", "Changed,Draft");
  expect(sent).toEqual([[{ employeeId: "Changed", name: "Ada Lovelace" }, { employeeId: "Draft", name: "Lin Chen" }]]);
  expect(await owner.evaluate(handle => handle.full())).toEqual(["Untouched"]);
  await owner.evaluate(handle => handle.dispose());
});
