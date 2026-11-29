// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { RowId } from "../../src/data/index.js";
import type { PageDefinition } from "../../src/page/index.js";

const codes = [
  { group: "page-size", label: "Two", value: 2 },
  { group: "page-size", label: "Five", value: 5 },
  { group: "page-size", label: "Ten", value: 10 },
  { group: "unrelated", label: "Unrelated", value: 1 }
];
const initial = { query: "", selectedEmployee: "E-102", maxPageSize: 5 };
const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const modules = { comm: source("../../src/comm/index.ts"), data: source("../../src/data/index.ts"),
  page: source("../../src/page/index.ts"), ui: source("../../src/ui/index.ts") };

for (const layout of ["side", "stack"] as const) {
  test(layout + " assembles actual async declarations from one code batch and separate initial data", async ({ page }) => {
    let batches = 0, starts = 0;
    page.on("request", request => { if (new URL(request.url()).pathname.endsWith("/employee-start.json")) starts++; });
    await page.route("**/m4/employee-codes.json?*", route => {
      batches++;
      expect(new URL(route.request().url()).searchParams.get("groups")).toBe("page-size");
      return route.fulfill({ json: codes });
    });
    await page.goto("/m4/" + layout + ".html?declarations=async");
    const screen = page.locator('[data-page="employees"]');
    await expect(screen.locator('[data-role="status"]')).toHaveText("Employee declarations ready");
    await expect(screen.locator("tbody tr")).toHaveCount(3);
    await expect(screen.locator('[data-role="page-size"] option')).toHaveText(["Choose a size", "Two", "Five"]);
    await expect(screen.locator('[data-role="page-size"]')).toHaveValue("5");
    await expect(screen.locator('[data-role="search"] [data-field="query"]')).toHaveValue("");
    await expect(screen.locator('[data-role="selected"]')).toHaveText("Selected: Grace");
    await expect(screen.locator('[data-role="detail"] [data-field="name"]')).toHaveValue("Grace");
    expect({ batches, starts }).toEqual({ batches: 1, starts: 1 });
  });
}

test("ordinary Employee setup still accepts its original overrides without declaration code requests", async ({ page }) => {
  let extras = 0;
  page.on("request", request => { if (/\/employee-(codes|start)\.json$/.test(new URL(request.url()).pathname)) extras++; });
  await page.route("**/m4/employee-setup.json", route => route.fulfill({ json: {
    pageSizes: [{ label: "Three", value: 3 }, { label: "Seven", value: 7 }], pageSize: 7
  } }));
  await page.goto("/m4/side.html");
  const screen = page.locator('[data-page="employees"]');
  await expect(screen.locator('[data-role="status"]')).toHaveText("3 employees");
  await expect(screen.locator('[data-role="page-size"]')).toHaveValue("7");
  await expect(screen.locator('[data-role="page-size"] option')).toHaveText(["Choose a size", "Three", "Seven"]);
  await expect(screen.locator('[data-role="selected"]')).toHaveText("No employee selected");
  expect(extras).toBe(0);
});

test("pending declaration sources block native submit and abort without late construction while a sibling completes", async ({ page }) => {
  let release!: () => void, enter!: () => void, complete!: () => void, seen = 0, settled = 0, searches = 0;
  const waiting = new Promise<void>(resolve => { release = resolve; }), requested = new Promise<void>(resolve => { enter = resolve; });
  const completed = new Promise<void>(resolve => { complete = resolve; });
  const calls = { codes: 0, start: 0 };
  page.on("request", request => { if (request.url().includes("/api/employees/search")) searches++; });
  await page.route(url => /\/m4\/employee-(codes|start)\.json$/.test(url.pathname), async route => {
    const name = new URL(route.request().url()).pathname.endsWith("codes.json") ? "codes" : "start";
    const first = ++calls[name] === 1;
    try {
      if (first) { if (++seen === 2) enter(); await waiting; }
      await route.fulfill({ json: name === "codes" ? codes : initial });
    } finally { if (first && ++settled === 2) complete(); }
  });
  await page.goto("/m4/side.html?declarations=async"); await requested;
  const screens = page.locator('[data-page="employees"]');
  await expect(screens.first().locator('[data-role="status"]')).toHaveText("Preparing…");
  await screens.first().locator('[data-role="search"]').evaluate(form => form.addEventListener("submit", event => {
    form.setAttribute("data-submit-prevented", String(event.defaultPrevented));
  }, { once: true }));
  await screens.first().locator('[data-role="search"] button[type="submit"]').click();
  await expect(screens.first().locator('[data-role="search"]')).toHaveAttribute("data-submit-prevented", "true");
  expect(searches).toBe(0);
  await page.locator('[data-action="open"]').click();
  await expect(screens.nth(1).locator('[data-role="status"]')).toHaveText("Employee declarations ready");
  const aborted = new Set<string>();
  const bothAborted = new Promise<void>(resolve => page.on("requestfailed", request => {
    const path = new URL(request.url()).pathname;
    if (/\/employee-(codes|start)\.json$/.test(path)) { aborted.add(path); if (aborted.size === 2) resolve(); }
  }));
  await screens.first().locator('[data-action="close"]').click(); await bothAborted;
  release(); await completed;
  await expect(screens).toHaveCount(1);
  await expect(screens.locator('[data-role="selected"]')).toHaveText("Selected: Grace");
  await expect(screens.locator('[data-role="status"]')).toHaveText("Employee declarations ready");
  expect(searches).toBe(1);
});

for (const failure of ["codes", "data", "action"] as const) {
  test("failed async declaration " + failure + " stops later phases and a fresh page can retry", async ({ page }) => {
    let codesCalls = 0, startCalls = 0, searches = 0;
    page.on("request", request => { if (request.url().includes("/api/employees/search")) searches++; });
    await page.route("**/m4/employee-codes.json?*", route => {
      if (++codesCalls === 1 && failure === "codes") return route.fulfill({ status: 503, body: "Unavailable" });
      return route.fulfill({ json: codes });
    });
    await page.route("**/m4/employee-start.json", route => {
      const first = ++startCalls === 1;
      return route.fulfill({ json: first && failure === "data" ? { ...initial, maxPageSize: "5" } :
        first && failure === "action" ? { ...initial, selectedEmployee: "E-missing" } : initial });
    });
    await page.goto("/m4/side.html?declarations=async");
    await expect(page.locator(".screen-host > p")).not.toBeEmpty();
    await expect(page.locator('[data-page="employees"]')).toHaveCount(0);
    expect(searches).toBe(failure === "action" ? 1 : 0);
    await page.locator('[data-action="open"]').click();
    await expect(page.locator('[data-page="employees"] [data-role="status"]')).toHaveText("Employee declarations ready");
    await expect(page.locator('[data-page="employees"] [data-role="selected"]')).toHaveText("Selected: Grace");
    expect(searches).toBe(failure === "action" ? 2 : 1);
  });
}

test("declared native search actions use current values exactly once and declared save reads current changes", async ({ page }) => {
  await page.goto("/m4/side.html?declarations=async");
  const screen = page.locator('[data-page="employees"]'), query = screen.locator('[data-role="search"] [data-field="query"]');
  await expect(screen.locator('[data-role="status"]')).toHaveText("Employee declarations ready");
  let searches = 0;
  page.on("request", request => { if (request.url().includes("/api/employees/search")) searches++; });
  await query.fill("Ada");
  const first = page.waitForRequest(request => request.url().includes("/api/employees/search"));
  const firstEntered = await query.inputValue(); await query.press("Enter");
  expect((await first).postDataJSON().query).toBe(firstEntered);
  await expect(screen.locator('[data-role="status"]')).toHaveText("1 employees");
  await query.fill("Grace");
  const second = page.waitForRequest(request => request.url().includes("/api/employees/search"));
  const secondEntered = await query.inputValue();
  await screen.locator('[data-role="search"]').evaluate(form => (form as HTMLFormElement).requestSubmit());
  expect((await second).postDataJSON().query).toBe(secondEntered);
  await expect(screen.locator('[data-role="status"]')).toHaveText("1 employees");
  expect(searches).toBe(2);
  await screen.locator("tbody tr [data-select-row]").click();
  const salary = screen.locator('[data-role="detail"] [data-field="salary"]');
  await salary.fill("111000"); await salary.blur();
  const saved = page.waitForRequest(request => request.url().includes("/api/employees/save"));
  await screen.locator('[data-action="save"]').click();
  const changes = (await saved).postDataJSON();
  expect(changes).toHaveLength(1);
  expect(changes[0]).toMatchObject({ status: "update", value: { id: "E-102", salary: 111000 } });
  await expect(screen.locator('[data-role="status"]')).toHaveText("Saved");
});

test("List repeated and custom row actions retain RowId through view changes and Grid native change observes the committed raw value", async ({ page }) => {
  await page.goto("/m4/side.html?declarations=async");
  const screen = page.locator('[data-page="employees"]'), status = screen.locator('[data-role="status"]');
  await expect(status).toHaveText("Employee declarations ready");
  const grace = screen.locator('[data-role="list"] li').filter({ hasText: "Grace" });
  await expect(grace.locator("select")).toBeDisabled();
  await grace.locator("[data-select-row]").click();
  await expect(status).toHaveText("Inspection 1: Grace (choice 44)");
  await grace.locator("[data-select-row]").click();
  await expect(status).toHaveText("Inspection 2: Grace (choice 44)");
  await grace.evaluate(element => element.dispatchEvent(new CustomEvent("employee-inspect", { bubbles: true, detail: "audit" })));
  await expect(status).toHaveText("Inspection 3: Grace (choice 44) [audit]");
  await screen.locator('[data-role="detail"] [data-field="name"]').fill("Grace Current");
  await screen.locator('[data-action="sort-name"]').click();
  await screen.locator('[data-role="page-size"]').selectOption("2");
  const current = screen.locator('[data-role="list"] li').filter({ hasText: "Grace Current" });
  await current.locator("[data-select-row]").click();
  await expect(status).toHaveText("Inspection 4: Grace Current (choice 44)");
  const retained = await current.elementHandle();
  if (!retained) throw new Error("The current List row is missing.");
  await screen.locator('[data-role="filter"]').fill("Ada");
  await retained.evaluate(element => element.dispatchEvent(new CustomEvent("employee-inspect", { bubbles: true, detail: "retired" })));
  await expect(status).toHaveText("Inspection 4: Grace Current (choice 44)");
  await screen.locator('[data-role="filter"]').fill("");
  const tableGrace = screen.locator("tbody tr").filter({ hasText: "Grace Current" });
  await tableGrace.locator("select").selectOption("66");
  await expect(status).toHaveText("Inspection 5: Grace Current (choice 66)");
  await current.evaluate(element => element.dispatchEvent(new CustomEvent("employee-inspect", { bubbles: true, detail: "reentered" })));
  await expect(status).toHaveText("Inspection 6: Grace Current (choice 66) [reentered]");
});

test("independent declaration pages isolate row actions and silence retained rows after page release", async ({ page }) => {
  await page.goto("/m4/stack.html?declarations=async");
  const screens = page.locator('[data-page="employees"]');
  await expect(screens.first().locator('[data-role="status"]')).toHaveText("Employee declarations ready");
  await page.locator('[data-action="open"]').click();
  await expect(screens.nth(1).locator('[data-role="status"]')).toHaveText("Employee declarations ready");
  const first = screens.first(), sibling = screens.nth(1);
  const row = first.locator('[data-role="list"] li').filter({ hasText: "Grace" });
  await row.locator("[data-select-row]").click(); await row.locator("[data-select-row]").click();
  await expect(first.locator('[data-role="status"]')).toHaveText("Inspection 2: Grace (choice 44)");
  await expect(sibling.locator('[data-role="status"]')).toHaveText("Employee declarations ready");
  const retained = await row.elementHandle();
  if (!retained) throw new Error("The first page's List row is missing.");
  await first.locator('[data-action="close"]').click(); await expect(screens).toHaveCount(1);
  await retained.evaluate(element => element.dispatchEvent(new CustomEvent("employee-inspect", { bubbles: true, detail: "released" })));
  await expect(screens.locator('[data-role="status"]')).toHaveText("Employee declarations ready");
  await screens.locator('[data-role="list"] li').filter({ hasText: "Grace" }).locator("[data-select-row]").click();
  await expect(screens.locator('[data-role="status"]')).toHaveText("Inspection 1: Grace (choice 44)");
});

test("explicit null initial selection and an empty result complete declaration actions without fabricating a row", async ({ page }) => {
  await page.route("**/m4/employee-start.json", route => route.fulfill({ json: { ...initial, query: "empty", selectedEmployee: null } }));
  await page.goto("/m4/side.html?declarations=async");
  const screen = page.locator('[data-page="employees"]');
  await expect(screen.locator('[data-role="status"]')).toHaveText("Employee declarations ready");
  await expect(screen.locator("tbody tr")).toHaveCount(0);
  await expect(screen.locator('[data-role="selected"]')).toHaveText("No employee selected");
  await expect(screen.locator('[data-role="list"] [data-empty]')).toBeVisible();
});

test("an authored remote file Popup keeps native event arguments, current RowId and dismissal policy in its CVC scope", async ({ page }) => {
  const requests: string[] = [];
  await page.route("**/file/manager.view", route => {
    requests.push(new URL(route.request().url()).pathname);
    return route.fulfill({ contentType: "text/html", body: `<section aria-label="File manager content">
      <p data-file-context></p><button type="button" data-file-choice="report.txt">Choose report.txt</button></section>` });
  });
  await page.goto("/");
  const state = await page.evaluateHandle(async paths => {
    const { createRows } = await import(paths.data) as typeof import("../../src/data/index.js");
    const { mountPage } = await import(paths.page) as typeof import("../../src/page/index.js");
    const { bindButton, bindGrid, bindPopup } = await import(paths.ui) as typeof import("../../src/ui/index.js");
    type Record = { name: string; locked: boolean; file: string | null };
    type FileTarget = { id: RowId; folder: string; limit: number };
    const notices: unknown[][] = [];
    const definition: PageDefinition<string> = {
      view() {
        const root = document.createElement("article");
        root.innerHTML = `<table><caption>Documents</caption><thead><tr><th scope="col">Name</th><th scope="col">Files</th><th scope="col">Attachment</th></tr></thead>
          <tbody><tr data-row-template><th scope="row" data-field="name"></th><td><button type="button" data-row-action="files"
            data-opts='{"disable":true}'><span>Manage files</span></button></td><td data-field="file"></td></tr></tbody></table>
          <dialog aria-label="File manager" style="position:fixed; inset:20px 0 auto; margin:0 auto"><div data-page-host></div></dialog>`;
        return root;
      },
      controller({ root, input: folder, own, signal }) {
        root.dataset.fileScope = folder;
        const rows = createRows<Record>([{ name: "Locked", locked: true, file: null }, { name: "Report", locked: false, file: null }]);
        own(rows.dispose);
        const fileView = new URL("/file/manager.view", document.baseURI);
        const manager = bindPopup<undefined, string, FileTarget>(root.querySelector("dialog")!, {
          view: fileView,
          controller({ root, signal, output }) {
            const choice = root.querySelector<HTMLButtonElement>("[data-file-choice]")!;
            choice.addEventListener("click", () => output(choice.dataset.fileChoice!), { signal });
            return { init() { notices.push(["init", folder]); }, dispose() { notices.push(["dispose", folder]); } };
          }
        }, { escape: false,
          onLoad() { notices.push(["load", folder]); },
          onOpen({ root, data }) {
            if (!data) throw Error("Missing file manager input.");
            root.querySelector("[data-file-context]")!.textContent = `${data.folder}: row ${data.id}, limit ${data.limit}`;
            notices.push(["open", data.folder, data.id, data.limit]);
          }
        });
        own(manager.dispose);
        const appArgs = [folder, 2] as const;
        function fileOptions(this: HTMLButtonElement, event: Event, folder: string, limit: number, renderedIndex: number) {
          notices.push(["action", folder, limit, renderedIndex, root.contains(this), event.type,
            event.isTrusted, event.target instanceof Element ? event.target.tagName : null]);
          return { folder, limit };
        }
        const grid = bindGrid(root.querySelector("table")!, { rows,
          onRowBind({ row, elements, own }) {
            const action = elements[0].querySelector<HTMLButtonElement>("[data-row-action=files]")!;
            const authored: { disable?: unknown } = JSON.parse(action.dataset.opts!);
            if (typeof authored.disable !== "boolean") throw Error("Expected a boolean disable option.");
            const button = bindButton(action, { disabled: row.value.locked ? authored.disable : false });
            own(button.dispose);
          },
          onRowAction({ element, event, id }) {
            const renderedIndex = element.closest("tr")!.sectionRowIndex;
            const options = fileOptions.call(element, event, ...appArgs, renderedIndex);
            // A pointer click may leave the opener unfocused. Set the focus to restore before opening.
            element.focus({ preventScroll: true });
            const opening = manager.open({ data: { ...options, id }, opener: element });
            void opening.result.then(file => {
              if (!signal.aborted && file !== undefined) rows.set(id, "file", file);
            }, cause => { if (!signal.aborted) reportError(cause); });
          }
        });
        own(grid.dispose);
        grid.setSort((left, right) => right.name.localeCompare(left.name));
        return {};
      }
    };
    const owners = ["Project", "Archive"].map(folder => mountPage(document.body.appendChild(document.createElement("section")), definition, folder));
    await Promise.all(owners.map(owner => owner.ready));
    return { notices: () => notices, async retire() {
      const button = owners[0].root!.querySelector<HTMLButtonElement>("[data-row-action=files]:enabled")!;
      await owners[0].dispose();
      button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      return !button.isConnected;
    }, async dispose() { await owners[1].dispose(); } };
  }, modules);

  const project = page.locator('[data-file-scope="Project"]'), archive = page.locator('[data-file-scope="Archive"]');
  const row = (owner: typeof project, name: string) => owner.getByRole("row").filter({ hasText: name });
  const choose = page.getByRole("button", { name: "Choose report.txt" });
  await expect(project.locator("tbody tr").first()).toContainText("Report");
  await expect(row(project, "Locked").getByRole("button")).toBeDisabled();
  expect(requests).toEqual([]);
  const opener = row(project, "Report").getByRole("button");
  await row(project, "Report").getByText("Manage files").click();
  const dialog = project.getByRole("dialog", { name: "File manager" });
  await expect(dialog.locator("[data-file-context]")).toHaveText("Project: row 2, limit 2");
  await choose.focus();
  await page.keyboard.press("Escape");
  await page.mouse.click(4, 4);
  await expect(dialog).toBeVisible();
  expect(Math.round((await dialog.boundingBox())!.y)).toBe(20);
  await choose.press("Enter");
  await expect(row(project, "Report")).toContainText("report.txt");
  await expect(opener).toBeFocused();
  await expect(row(archive, "Report")).not.toContainText("report.txt");
  expect(await state.evaluate(owner => owner.retire())).toBe(true);
  await row(archive, "Report").getByText("Manage files").click();
  await expect(archive.locator("[data-file-context]")).toHaveText("Archive: row 2, limit 2");
  await choose.click();
  await expect(row(archive, "Report")).toContainText("report.txt");
  await state.evaluate(owner => owner.dispose());
  expect(requests).toEqual(["/file/manager.view", "/file/manager.view"]);
  expect(await state.evaluate(owner => owner.notices())).toEqual(["Project", "Archive"].flatMap(folder => [
    ["action", folder, 2, 0, true, "click", true, "SPAN"], ["init", folder], ["open", folder, 2, 2],
    ["load", folder], ["dispose", folder]
  ]));
});

test("the sample age declaration keeps the first row per age and binds ordered raw Select values", async ({ page }) => {
  let requests = 0;
  await page.route("**/sample/getSampleList.json", route => {
    requests++;
    return route.fulfill({ json: [
      { id: "E-30", age: "30" }, { id: "E-22-first", age: 22 }, { id: "E-22-later", age: 22 },
      { id: "E-08", age: "8" }, { id: "E-100", age: "100" }
    ] });
  });
  await page.goto("/");
  const state = await page.evaluateHandle(async paths => {
    const { createCommunicator } = await import(paths.comm) as typeof import("../../src/comm/index.js");
    const { mountPage } = await import(paths.page) as typeof import("../../src/page/index.js");
    const { bindSelect } = await import(paths.ui) as typeof import("../../src/ui/index.js");
    type Layout = "horizontal" | "vertical";
    type Age = number | string;
    type AgeRow = { id: string; age: Age };
    const selections = new Map<Layout, () => unknown>();
    const retained = new Map<Layout, string[]>();
    const edits: unknown[][] = [];
    const comm = createCommunicator({ baseURL: new URL("/", document.baseURI) });
    const definition: PageDefinition<Layout> = {
      view() {
        const root = document.createElement("section");
        root.innerHTML = `<label>Age <select><option value="">Choose an age</option></select></label>`;
        return root;
      },
      controller({ root, input, signal, own }) {
        root.dataset.ageLayout = input;
        return { async init() {
          // The original sample uses age as both the choice label and raw value.
          const records = await comm.request<AgeRow[]>({ url: "sample/getSampleList.json", signal });
          const byAge = new Map<Age, AgeRow>();
          for (const row of records) if (!byAge.has(row.age)) byAge.set(row.age, row);
          const ordered = [...byAge.values()].sort((a, b) => Number(a.age) - Number(b.age));
          retained.set(input, ordered.map(row => row.id));
          const select = root.querySelector("select")!;
          const selection = bindSelect(select, { choices: ordered.map(({ age }) => ({ label: String(age), value: age })),
            value: input === "vertical" ? 22 : null,
            onChange(value, event) { edits.push([input, value, event.type, event.target === select]); }
          });
          selections.set(input, selection.value);
          own(selection.dispose);
        } };
      }
    };
    const layouts = ["horizontal", "vertical"] as const;
    const owners = layouts.map(input => mountPage(document.body.appendChild(document.createElement("section")), definition, input));
    await Promise.all(owners.map(owner => owner.ready));
    return { snapshot: () => ({ retained: layouts.map(input => retained.get(input)),
      selected: layouts.map(input => selections.get(input)?.()), edits }),
      async dispose() { await Promise.all(owners.map(owner => owner.dispose())); }
    };
  }, modules);
  const horizontal = page.locator('[data-age-layout="horizontal"]').getByLabel("Age");
  const vertical = page.locator('[data-age-layout="vertical"]').getByLabel("Age");
  for (const select of [horizontal, vertical]) {
    await expect(select.getByRole("option")).toHaveText(["Choose an age", "8", "22", "30", "100"]);
  }
  const retained = Array.from({ length: 2 }, () => ["E-08", "E-22-first", "E-30", "E-100"]);
  expect(await state.evaluate(owner => owner.snapshot())).toEqual({ retained, selected: [null, 22], edits: [] });
  await horizontal.selectOption({ label: "22" });
  await vertical.selectOption({ label: "8" });
  expect(await state.evaluate(owner => owner.snapshot())).toEqual({ retained, selected: [22, "8"],
    edits: [["horizontal", 22, "change", true], ["vertical", "8", "change", true]] });
  await state.evaluate(owner => owner.dispose());
  await expect(page.locator("[data-age-layout]")).toHaveCount(0);
  expect(requests).toBe(2);
});
