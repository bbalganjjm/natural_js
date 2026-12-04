// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { bindForm, bindGrid, bindList, FormHandle, GridHandle, ListHandle } from "../../src/ui/index.js";
import type { createRows, Rows } from "../../src/data/index.js";

type Entry = { name: string; profile: { day: string; month: string; compact: string } };
declare global {
  interface Window {
    monthEditors: {
      bindForm: typeof bindForm;
      bindGrid: typeof bindGrid;
      bindList: typeof bindList;
      rows(): Rows<Entry>;
      calendar: string;
      monthOnly: string;
      form?: { rows: Rows<Entry>; form: FormHandle<Entry>; events: string[]; dispose(): boolean };
      shared?: { rows: Rows<Entry>; grid: GridHandle<Entry>; list: ListHandle<Entry>; stale?: HTMLButtonElement };
    };
  }
}

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const modules = { ui: source("../../src/ui/index.ts"), data: source("../../src/data/index.ts") };
const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const months = `<div data-date-months>${names.map((name, index) =>
  `<button type="button" data-date-month-value="${index + 1}">${name}</button>`).join("")}</div>`;
const days = `<table data-date-grid><thead><tr>${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
  .map(day => `<th scope="col">${day}</th>`).join("")}</tr></thead><tbody><tr data-date-week-template>
  ${'<td><button type="button" data-date-day></button></td>'.repeat(7)}</tr></tbody></table>`;
const shell = (content: string) => `<dialog aria-label="Appointment calendar"><section data-datepicker>
  <h2 data-date-title>Author calendar</h2><button type="button" data-date-prev>Earlier period</button>
  <button type="button" data-date-next>Later period</button>
  <label>Calendar year <input type="number" data-date-year></label>${content}
  </section><button type="button" data-date-cancel>Cancel date</button></dialog>`;
const monthButton = (value: string) => `[data-date-months] [data-date-value="${value}"]`;
const dayButton = (value: string) => `[data-date-grid] [data-date-value="${value}"]`;
const field = (name: string) => `input[data-field="profile.${name}"]`;

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
  await page.evaluate(async ({ modules, calendar, monthOnly }) => {
    const binders: { bindForm: typeof bindForm; bindGrid: typeof bindGrid; bindList: typeof bindList } = await import(modules.ui);
    const { createRows: create }: { createRows: typeof createRows } = await import(modules.data);
    document.body.replaceChildren();
    window.monthEditors = { ...binders, calendar, monthOnly, rows: () => create<Entry>([
      { name: "First", profile: { day: "2024-01-31", month: "2024-11", compact: "202411" } },
      { name: "Second", profile: { day: "2024-02-15", month: "2025-05", compact: "202505" } }
    ]) };
  }, { modules, calendar: shell(days + months), monthOnly: shell(months) });
});

test("one Form dialog switches between day and month with native and compact raw values, validation and veto", async ({ page }) => {
  await page.evaluate(() => {
    const scope = window.monthEditors, host = document.createElement("article");
    const calendar = scope.calendar.replace('<input type="number" data-date-year>',
      '<select data-date-year><option disabled>2023</option><option>2024</option><option>2025</option></select>');
    host.innerHTML = `<form aria-label="Appointments">
      <label>Day <input type="date" data-field="profile.day" data-date-input></label>
      <button type="button" data-date-open="profile.day">Open day</button>
      <label>Native month <input type="month" min="2024-10" max="2024-12" data-field="profile.month" data-date-input></label>
      <button type="button" data-date-open="profile.month">Open native month</button>
      <label>Compact month <input data-field="profile.compact" data-date-input="month" data-date-raw="compact"
        data-date-min="2024-10" data-date-max="2025-03"></label>
      <output data-error-for="profile.compact"></output>
      <button type="button" data-date-open="profile.compact">Open compact month</button>
    </form>${calendar}`;
    const original = host.innerHTML, month = host.querySelector("[data-date-month-value]"), week = host.querySelector("[data-date-week-template]");
    document.body.append(host);
    const rows = scope.rows(), events: string[] = [];
    const form = scope.bindForm(host.querySelector("form")!, {
      rows, rules: { fields: { "profile.compact": { format: [["businessMonth"]], validate: [["availableMonth"]] } },
        format: { businessMonth: value => value.replace(/^(\d{4})(\d{2})$/, "$1/$2") },
        validate: { availableMonth: value => value.replaceAll("/", "") !== "202502" || "Month is unavailable" } },
      parse: { "profile.compact": value => value.replaceAll("/", "") },
      dateEditor: { dialog: host.querySelector("dialog")!,
        beforeSelect({ field, value }) { return field !== "profile.compact" || value !== "2024-12"; },
        onSelect({ field, value }) { events.push(field + "=" + value); } }
    });
    form.bind(rows.entries()[0].id);
    scope.form = { rows, form, events, dispose: () => {
      form.dispose();
      return host.innerHTML === original && host.querySelector("[data-date-month-value]") === month &&
        host.querySelector("[data-date-week-template]") === week;
    } };
  });
  const modal = page.locator("dialog"), compact = page.getByRole("button", { name: "Open compact month" });
  const years = modal.getByRole("combobox", { name: "Calendar year" });
  const optionalYear = years.locator("option").filter({ hasText: "2025" });
  await page.getByRole("button", { name: "Open day" }).click();
  await expect(modal.locator("[data-date-months]")).toBeHidden();
  await expect(modal.locator(dayButton("2024-01-31"))).toBeFocused();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Open native month" }).click();
  await expect(modal.locator("[data-date-grid]")).toBeHidden();
  await expect(optionalYear).toHaveJSProperty("disabled", true);
  await expect(modal.locator(monthButton("2024-11"))).toBeFocused();
  await expect(modal.locator(monthButton("2024-09"))).toBeDisabled();
  await modal.locator(monthButton("2024-12")).click();
  await expect(page.locator(field("month"))).toHaveValue("2024-12");
  await expect(page.getByRole("button", { name: "Open native month" })).toBeFocused();
  await expect(page.locator(field("compact"))).toHaveValue("2024/11");
  await compact.click();
  await expect(optionalYear).toHaveJSProperty("disabled", false);
  await expect(years.locator("option").filter({ hasText: "2023" })).toHaveJSProperty("disabled", true);
  await modal.locator(monthButton("2024-12")).click();
  await expect(modal).toBeVisible();
  await expect(modal.locator('[data-date-months] [aria-pressed="true"]')).toHaveAttribute("data-date-value", "2024-11");
  await modal.getByRole("button", { name: "Later period" }).click();
  await modal.locator(monthButton("2025-01")).click();
  await expect(modal).toBeHidden();
  await expect(compact).toBeFocused();
  await expect(page.locator(field("compact"))).toHaveValue("2025/01");
  await compact.click();
  await modal.locator(monthButton("2025-02")).click();
  const state = await page.evaluate(() => {
    const { rows, form, events } = window.monthEditors.form!;
    return { profile: rows.entries()[0].value.profile, valid: form.validate().valid, events: events.slice(0, 2) };
  });
  expect(state).toEqual({ profile: { day: "2024-01-31", month: "2024-12", compact: "202501" }, valid: false,
    events: ["profile.month=2024-12", "profile.compact=2025-01"] });
  await expect(page.locator('[data-error-for="profile.compact"]')).toHaveText("Month is unavailable");
  expect(await page.evaluate(() => window.monthEditors.form!.dispose())).toBe(true);
});

test("month-only Grid and editable List share raw RowIds and retire a paged-out editor", async ({ page }) => {
  await page.evaluate(() => {
    const scope = window.monthEditors, gridHost = document.createElement("section"), listHost = document.createElement("article");
    gridHost.dataset.gridHost = "";
    listHost.dataset.listHost = "";
    const cells = `<label>Month <input data-field="profile.month" data-date-input="month" data-date-min="2024-01" data-date-max="2025-12"></label>
      <button type="button" data-date-open="profile.month">Edit month</button>`;
    gridHost.innerHTML = `<table><caption>Appointments</caption><thead><tr><th scope="col">Name</th><th scope="col">Month</th></tr></thead>
      <tbody><tr data-row-template><td data-field="name"></td><td>${cells}</td></tr></tbody></table>${scope.monthOnly}`;
    listHost.innerHTML = `<ol aria-label="Appointment list"><li data-row-template><span data-field="name"></span>${cells}</li></ol>${scope.monthOnly}`;
    document.body.append(gridHost, listHost);
    const rows = scope.rows(), grid = scope.bindGrid(gridHost.querySelector("table")!, {
      rows, dateEditor: { dialog: gridHost.querySelector("dialog")! }
    });
    const list = scope.bindList(listHost.querySelector("ol")!, {
      rows, editable: true, dateEditor: { dialog: listHost.querySelector("dialog")! }
    });
    list.setPage({ page: 1, size: 1 });
    scope.shared = { rows, grid, list };
  });
  const grid = page.locator("[data-grid-host]"), list = page.locator("[data-list-host]");
  const first = grid.locator("tbody tr").filter({ hasText: "First" }), second = grid.locator("tbody tr").filter({ hasText: "Second" });
  await first.getByRole("button", { name: "Edit month" }).click();
  await expect(grid.locator(monthButton("2024-11"))).toBeFocused();
  await grid.locator(monthButton("2024-12")).click();
  await expect(list.locator(field("month"))).toHaveValue("2024-12");
  await list.getByRole("button", { name: "Edit month" }).click();
  await page.evaluate(() => {
    const scope = window.monthEditors.shared!;
    scope.stale = document.querySelector<HTMLButtonElement>('[data-list-host] [data-date-value="2024-10"]')!;
    scope.list.setPage({ page: 2, size: 1 });
  });
  await expect(list.locator("dialog")).toBeHidden();
  await page.evaluate(() => window.monthEditors.shared!.stale!.click());
  await list.getByRole("button", { name: "Edit month" }).click();
  await expect(list.locator(monthButton("2025-05"))).toBeFocused();
  await list.locator(monthButton("2025-07")).click();
  await expect(second.locator(field("month"))).toHaveValue("2025-07");
  await expect(first.locator(field("month"))).toHaveValue("2024-12");
  expect(await page.evaluate(() => window.monthEditors.shared!.rows.entries().map(row => row.value.profile.month)))
    .toEqual(["2024-12", "2025-07"]);
});

test("period updates use selection veto and preferred dates without closing the attached calendar", async ({ page }) => {
  await page.evaluate(() => {
    const scope = window.monthEditors, host = document.createElement("article"), rows = scope.rows(), events: string[] = [];
    host.innerHTML = `<form aria-label="Appointments"><label>Day
      <input type="date" data-field="profile.day" data-date-input></label>
      <button type="button" data-date-open="profile.day">Open date</button></form>${scope.calendar}`;
    document.body.append(host);
    const id = rows.entries()[0].id;
    const form = scope.bindForm(host.querySelector("form")!, { rows, dateEditor: {
      dialog: host.querySelector("dialog")!, updateOnPeriod: "month",
      onPeriodChange({ input, rowId, field, event, previous, current }) {
        if (rowId === id && input.dataset.field === field) events.push(`period:${previous}>${current}:${event.type}`);
      },
      beforeSelect({ value }) { events.push("before:" + value); return value !== "2024-02-29"; },
      onSelect({ value }) { events.push("selected:" + value); },
      beforeHide({ reason }) { events.push("beforeHide:" + reason); },
      onHide({ reason }) { events.push("hide:" + reason); }
    } });
    form.bind(id);
    scope.form = { rows, form, events, dispose: () => { form.dispose(); return !host.querySelector("dialog")!.open; } };
  });
  const opener = page.getByRole("button", { name: "Open date" }), modal = page.locator("dialog");
  const later = modal.getByRole("button", { name: "Later period" });
  const value = () => page.evaluate(() => window.monthEditors.form!.rows.entries()[0].value.profile.day);
  await opener.click();
  await later.click();
  await expect(modal.locator('[data-date-day][tabindex="0"]')).toHaveAttribute("data-date-value", "2024-02-29");
  expect(await value()).toBe("2024-01-31");
  await later.click();
  await expect(modal.locator('td[aria-selected="true"] [data-date-day]')).toHaveAttribute("data-date-value", "2024-03-31");
  expect(await value()).toBe("2024-03-31");
  const year = modal.getByRole("spinbutton", { name: "Calendar year" });
  await year.fill("2025");
  await year.press("Enter");
  await expect(modal.locator('[data-date-day][tabindex="0"]')).toHaveAttribute("data-date-value", "2025-03-31");
  expect(await value()).toBe("2024-03-31");
  await expect(modal).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
  const events = await page.evaluate(() => window.monthEditors.form!.events);
  expect(events.slice(0, 5)).toEqual(["period:2024-01-31>2024-02-29:click", "before:2024-02-29",
    "period:2024-02-29>2024-03-31:click", "before:2024-03-31", "selected:2024-03-31"]);
  expect(events.slice(5)).toEqual([expect.stringMatching(/^period:2024-03-31>2025-03-31:(keydown|change)$/),
    "beforeHide:request", "hide:request"]);
});
