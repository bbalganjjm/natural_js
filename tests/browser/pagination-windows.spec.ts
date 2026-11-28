// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { createRows } from "../../src/data/index.js";
import type { bindGrid, bindList, bindPagination, PageRequest, PaginationHandle } from "../../src/ui/index.js";

declare global {
  interface Window {
    paginationWindows?: { handle: PaginationHandle; requests: number[] };
  }
}

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const modules = { ui: source("../../src/ui/index.ts"), data: source("../../src/data/index.ts") };

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
});

test("Pagination reports destination ranges while native page and set jumps wait for confirmation", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui }) => {
    const { bindPagination: bind }: { bindPagination: typeof bindPagination } = await import(ui);
    const root = document.createElement("nav");
    root.innerHTML = `
      <button data-page-first type="button">First</button>
      <button data-page-prev type="button">Previous</button>
      <button data-page-prev-set type="button">Previous group</button>
      <button data-page-template type="button"><strong data-page-number></strong></button>
      <button data-page-next type="button">Next</button>
      <button data-page-next-set type="button">Next group</button>
      <button data-page-last type="button">Last</button>`;
    document.body.append(root);
    const requests: Array<[number, number, number, number, number, number, boolean, string]> = [];
    const handle = bind(root, { state: { page: 5, size: 10, total: 94 }, windowSize: 3,
      onPage({ page, size }, event, nav) {
        requests.push([page, size, nav.firstPage, nav.lastPage, nav.startIndex, nav.endIndex, Object.isFrozen(nav), event.type]);
      } });
    const numbers = () => [...root.querySelectorAll("[data-page-number]")].map(node => node.textContent);
    const initial = { numbers: numbers(), navigation: handle.navigation(), frozen: Object.isFrozen(handle.navigation()) };
    const actions = ["first", "prev", "prev-set", "next", "next-set", "last"].map(action => `[data-page-${action}]`);
    for (const selector of [...actions, 'button[aria-label="Page 6"]', "[aria-current=page]"]) {
      root.querySelector<HTMLButtonElement>(selector)!.click();
    }
    const waiting = handle.state();
    handle.set({ page: 10, size: 10, total: 94 }, { windowSize: 4 });
    const partial = { numbers: numbers(), navigation: handle.navigation() };
    handle.set({ page: Number.MAX_SAFE_INTEGER, size: 2, total: Number.MAX_SAFE_INTEGER }, { windowSize: 2 });
    const huge = { count: numbers().length, navigation: handle.navigation(), page: handle.state().page };
    return { initial, requests, waiting, partial, huge };
  }, modules);
  expect(actual.initial).toEqual({ numbers: ["4", "5", "6"], frozen: true,
    navigation: { windowSize: 3, set: 2, sets: 4, firstPage: 4, lastPage: 6, startIndex: 40, endIndex: 50 } });
  expect(actual.requests).toEqual([
    [1, 10, 1, 3, 0, 10, true, "click"], [4, 10, 4, 6, 30, 40, true, "click"],
    [1, 10, 1, 3, 0, 10, true, "click"], [6, 10, 4, 6, 50, 60, true, "click"],
    [7, 10, 7, 9, 60, 70, true, "click"], [10, 10, 10, 10, 90, 94, true, "click"],
    [6, 10, 4, 6, 50, 60, true, "click"]
  ]);
  expect(actual.waiting).toEqual({ page: 5, size: 10, total: 94, pages: 10 });
  expect(actual.partial).toEqual({ numbers: ["9", "10"],
    navigation: { windowSize: 4, set: 3, sets: 3, firstPage: 9, lastPage: 10, startIndex: 90, endIndex: 94 } });
  expect(actual.huge).toMatchObject({ count: 2, page: Math.ceil(Number.MAX_SAFE_INTEGER / 2),
    navigation: { startIndex: Number.MAX_SAFE_INTEGER - 1, endIndex: Number.MAX_SAFE_INTEGER } });
});

test("Pagination uses native keyboard controls and recovers focus across shrinking and empty windows", async ({ page }) => {
  await page.evaluate(async ({ ui }) => {
    const { bindPagination: bind }: { bindPagination: typeof bindPagination } = await import(ui);
    const root = document.createElement("nav");
    root.setAttribute("aria-label", "Keyboard pager");
    root.innerHTML = `
      <button type="button" data-page-template></button>
      <button type="button" data-page-next-set disabled>Next group</button>
      <output data-page-status>Original</output>`;
    const outside = document.createElement("button");
    outside.textContent = "Outside pager";
    document.body.append(root, outside);
    const requests: number[] = [];
    const handle = bind(root, { state: { page: 1, size: 3, total: 11 }, windowSize: 2,
      onPage(request) { requests.push(request.page); handle.set({ ...request, total: 11 }); } });
    window.paginationWindows = { handle, requests };
  }, modules);
  const root = page.getByRole("navigation", { name: "Keyboard pager" });
  const next = root.getByRole("button", { name: "Next group" });
  await next.focus();
  await page.keyboard.press("Enter");
  await expect(next).toBeDisabled();
  await expect(root.getByRole("button", { name: "Page 3" })).toBeFocused();
  const fourth = root.getByRole("button", { name: "Page 4" });
  const before = await fourth.elementHandle();
  await fourth.focus();
  await page.keyboard.press("Space");
  await expect(fourth).toBeFocused();
  await expect(fourth).toHaveAttribute("aria-current", "page");
  expect(await fourth.evaluate((element, original) => element === original, before)).toBe(true);
  await before?.dispose();
  await fourth.evaluate(button => {
    const style = document.createElement("style");
    style.textContent = '.hide-inactive-page:not([aria-current="page"]) { display: none; }';
    document.head.append(style);
    button.classList.add("hide-inactive-page");
    window.paginationWindows!.handle.set({ page: 3, size: 3, total: 11 });
  });
  await expect(root.getByRole("button", { name: "Page 3" })).toBeFocused();
  await page.evaluate(() => window.paginationWindows!.handle.set({ page: 4, size: 3, total: 2 }));
  await expect(root.getByRole("button", { name: "Page 1" })).toBeFocused();
  const empty = await page.evaluate(() => {
    const { handle, requests } = window.paginationWindows!;
    handle.set({ page: 4, size: 3, total: 0 });
    return { state: handle.state(), navigation: handle.navigation(), requests };
  });
  expect(empty).toEqual({ state: { page: 1, size: 3, total: 0, pages: 0 }, requests: [3, 4],
    navigation: { windowSize: 2, set: 0, sets: 0, firstPage: 0, lastPage: 0, startIndex: 0, endIndex: 0 } });
  await expect(root).toBeFocused();
  await expect(root.getByText("No pages")).toBeVisible();
  const outside = page.getByRole("button", { name: "Outside pager" });
  await outside.focus();
  await page.evaluate(() => window.paginationWindows!.handle.set({ page: 2, size: 3, total: 8 }));
  await expect(outside).toBeFocused();
  await root.evaluate(element => {
    const { handle } = window.paginationWindows!;
    const first = element.querySelector<HTMLButtonElement>('[aria-label="Page 1"]')!;
    const second = element.querySelector<HTMLButtonElement>('[aria-label="Page 2"]')!;
    second.classList.add("hide-inactive-page");
    second.focus();
    first.addEventListener("focus", () => handle.dispose(), { once: true });
    handle.set({ page: 1, size: 3, total: 8 });
  });
  await expect(root).not.toHaveAttribute("tabindex", /.+/);
  await expect(root.locator("button[data-page-template]")).toHaveCount(1);
  await expect(next).toBeDisabled();
  await expect(root.getByText("Original")).toBeVisible();
});

test("Pagination localizes digits and live labels and retries after an invalid update", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui }) => {
    const { bindPagination: bind }: { bindPagination: typeof bindPagination } = await import(ui);
    const root = document.createElement("nav");
    root.innerHTML = `
      <button data-page-template type="button"><span data-page-number></span></button>
      <output data-page-status aria-live="assertive"><strong>Authored status</strong></output>`;
    document.body.append(root);
    const status = root.querySelector("output")!;
    const authored = status.firstChild;
    const state = { page: 10, size: 10, total: 103 };
    let locale = "ar-EG", empty = "لا صفحات", prefix = "صفحة";
    const handle = bind(root, { state, windowSize: 3, locale: () => locale,
      messages: () => ({ page: number => `${prefix} ${number}`, status: (number, pages) => `<${number} / ${pages}>`, empty }),
      onPage() {} });
    const number = new Intl.NumberFormat(locale, { useGrouping: false });
    const snapshot = handle.state();
    const current = root.querySelector("[aria-current=page]")!;
    const localized = [current.textContent, current.getAttribute("aria-label"), status.textContent, status.getAttribute("aria-live")];
    locale = "bad_locale";
    let failure = "";
    try { handle.set({ ...state, page: 1 }, { windowSize: 2 }); } catch (cause) { failure = (cause as { code: string }).code; }
    const intact = handle.state() === snapshot && handle.navigation().windowSize === 3 && root.querySelector("[aria-current=page]") === current;
    locale = "en"; prefix = "Record page"; empty = "No records here";
    handle.set(state);
    const retried = [current.textContent, current.getAttribute("aria-label"), status.textContent, status.childElementCount];
    handle.set({ ...state, total: 0 });
    const emptyStatus = status.textContent;
    handle.dispose();
    return { localized, expected: [number.format(10), `صفحة ${number.format(10)}`, `<${number.format(10)} / ${number.format(11)}>`, "assertive"],
      failure, intact, retried, emptyStatus, restored: status.firstChild === authored && status.getAttribute("aria-live") === "assertive" };
  }, modules);
  expect(actual.localized).toEqual(actual.expected);
  expect(actual).toMatchObject({ failure: "PAGINATION_LABELS", intact: true, retried: ["10", "Record page 10", "<10 / 11>", 0],
    emptyStatus: "No records here", restored: true });
});

test("Pagination validates window, labels and distinct action markup before taking ownership", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui }) => {
    const { bindPagination: bind }: { bindPagination: typeof bindPagination } = await import(ui);
    const root = document.createElement("nav");
    root.innerHTML = '<button type="button" data-page-next-set disabled>Next set</button><output data-page-status>Original</output>';
    document.body.append(root);
    const button = root.querySelector("button")!;
    const options = { state: { page: 1, size: 1, total: 8 }, onPage() {} };
    const failures: string[] = [];
    const attempt = (extra: Partial<Parameters<typeof bindPagination>[1]>) => {
      const html = root.outerHTML;
      try { bind(root, { ...options, ...extra }).dispose(); failures.push("bound"); }
      catch (cause) { failures.push((cause as { code: string }).code); }
      return root.outerHTML === html;
    };
    const intact = [attempt({ windowSize: 0 }), attempt({ windowSize: 2.5 }), attempt({ messages: { status: () => 5 as never } })];
    button.setAttribute("data-page-next", "");
    intact.push(attempt({}));
    button.removeAttribute("data-page-next");
    const valid = bind(root, options);
    const activated = !button.disabled;
    valid.dispose();
    return { failures, intact, activated, restored: button.disabled && root.querySelector("output")?.textContent === "Original" };
  }, modules);
  expect(actual).toEqual({ failures: ["PAGINATION_WINDOW", "PAGINATION_WINDOW", "PAGINATION_LABELS", "PAGINATION_MARKUP"],
    intact: [true, true, true, true], activated: true, restored: true });
});

test("Pagination accepts set-only markup without submitting its authored form", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui }) => {
    const { bindPagination: bind }: { bindPagination: typeof bindPagination } = await import(ui);
    const form = document.createElement("form");
    form.innerHTML = '<nav aria-label="Set pager"><button data-page-next-set>Next group</button></nav>';
    document.body.append(form);
    const root = form.querySelector("nav")!, button = form.querySelector("button")!;
    const state = { page: 8, size: 1, total: 12 };
    const requests: number[] = [];
    let submit = 0, callbackReads = 0, replacementCalls = 0;
    let onPage = (request: PageRequest): void => { requests.push(request.page); };
    form.addEventListener("submit", event => { event.preventDefault(); submit++; });
    button.addEventListener("click", event => event.preventDefault(), { once: true });
    const handle = bind(root, { state, get onPage() { callbackReads++; return onPage; } });
    onPage = () => { replacementCalls++; };
    const navigation = handle.navigation();
    button.click();
    const cancelled = requests.length;
    button.click();
    handle.set({ ...state, page: 12 });
    button.click();
    return { navigation, cancelled, requests, submit, callbackReads, replacementCalls, disabled: button.disabled };
  }, modules);
  expect(actual).toEqual({ navigation: { windowSize: 5, set: 2, sets: 3, firstPage: 6, lastPage: 10, startIndex: 7, endIndex: 8 },
    cancelled: 0, requests: [11], submit: 0, callbackReads: 1, replacementCalls: 0, disabled: true });
});

test("Pagination keeps Grid and List synchronized in two independent authored layouts", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui, data }) => {
    const { bindPagination: bind, bindGrid: gridFor, bindList: listFor }: {
      bindPagination: typeof bindPagination; bindGrid: typeof bindGrid; bindList: typeof bindList;
    } = await import(ui);
    const { createRows: create }: { createRows: typeof createRows } = await import(data);
    function mount(prefix: string, alternate: boolean) {
      const host = document.createElement(alternate ? "article" : "section");
      const template = '<button type="button" data-page-template><span data-page-number></span></button>';
      const pager = `<nav aria-label="${prefix} pages">${alternate ? `<div>${template}</div>` : template}
        <button type="button" data-page-next-set>More pages</button><output data-page-status></output></nav>`;
      const views = '<table><caption>Records</caption><thead><tr><th scope="col">Record</th></tr></thead>'
        + '<tbody><tr data-row-template><td data-field="name"></td></tr></tbody></table>'
        + '<ol><li data-row-template><span data-field="name"></span></li></ol>';
      host.innerHTML = alternate ? pager + views : views + pager;
      document.body.append(host);
      const rows = create(Array.from({ length: 13 }, (_, index) => ({ index: index + 1, name: `${prefix}${index + 1}` })));
      const table = host.querySelector("table")!, listRoot = host.querySelector("ol")!;
      const grid = gridFor(table, { rows }), list = listFor(listRoot, { rows });
      let application = 0, native = 0;
      const root = host.querySelector("nav")!;
      const handle = bind(root, { state: { page: 1, size: 2, total: 0 }, windowSize: 2,
        onPage(request) { native++; apply(request); } });
      function apply(request: PageRequest) {
        application++;
        grid.setPage(request);
        list.setPage(request);
        handle.set(grid.page()!);
      }
      apply({ page: 1, size: 2 });
      const names = (element: Element) => [...element.querySelectorAll('[data-field="name"]')].map(node => node.textContent);
      return { root, grid, list, apply, summary: () => ({
        application, native, grid: names(table), list: names(listRoot), state: handle.state(),
        sameIds: grid.rowIds("visible").every((id, index) => id === list.rowIds("visible")[index])
          && grid.rowIds("visible").length === list.rowIds("visible").length
      }) };
    }
    const first = mount("A", false), second = mount("B", true);
    const startup = first.summary();
    first.root.querySelector<HTMLButtonElement>("[data-page-next-set]")!.click();
    const jumped = first.summary(), untouched = second.summary();
    first.grid.setFilter(row => row.index <= 3);
    first.list.setFilter(row => row.index <= 3);
    first.apply(first.grid.page()!);
    return { startup, jumped, untouched, filtered: first.summary() };
  }, modules);
  expect(actual).toEqual({
    startup: { application: 1, native: 0, grid: ["A1", "A2"], list: ["A1", "A2"], sameIds: true,
      state: { page: 1, size: 2, total: 13, pages: 7 } },
    jumped: { application: 2, native: 1, grid: ["A5", "A6"], list: ["A5", "A6"], sameIds: true,
      state: { page: 3, size: 2, total: 13, pages: 7 } },
    untouched: { application: 1, native: 0, grid: ["B1", "B2"], list: ["B1", "B2"], sameIds: true,
      state: { page: 1, size: 2, total: 13, pages: 7 } },
    filtered: { application: 3, native: 1, grid: ["A3"], list: ["A3"], sameIds: true,
      state: { page: 2, size: 2, total: 3, pages: 2 } }
  });
});
