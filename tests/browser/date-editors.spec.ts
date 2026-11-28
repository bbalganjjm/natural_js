// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { createRows, Rows } from "../../src/data/index.js";
import type { mountPage } from "../../src/page/index.js";
import type { bindForm, bindGrid, bindList, FormHandle, GridHandle, ListHandle, RuleSet } from "../../src/ui/index.js";

type Entry = { name: string; profile: { compact: string; date: string } };
type EditorOptions = Omit<NonNullable<NonNullable<Parameters<typeof bindForm<Entry>>[1]>["dateEditor"]>, "dialog">;
type FormFixture = { host: HTMLElement; rows: Rows<Entry>; form: FormHandle<Entry>; original: string };
type Hooks = { events: string[]; allowShow: boolean; allowSelect: boolean; allowHide: boolean };

declare global {
  interface Window {
    dateEditors: {
      mountForm(options?: EditorOptions): FormFixture;
      rows(): Rows<Entry>;
      fields(compact?: boolean): string;
      dialog: string;
      hooks?: Hooks;
      form?: FormFixture;
      grid?: { handle: GridHandle<Entry>; rows: Rows<Entry>; stale?: HTMLButtonElement };
      list?: { handle: ListHandle<Entry>; rows: Rows<Entry>; shown: string[] };
      pages?: (() => Promise<unknown>)[];
    };
  }
}

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const modules = { ui: source("../../src/ui/index.ts"), page: source("../../src/page/index.ts"), data: source("../../src/data/index.ts") };
const dialog = `<dialog aria-label="Choose an appointment date">
  <section data-datepicker>
    <h2 data-date-title><span>Calendar</span></h2>
    <button type="button" data-date-prev>Previous month</button>
    <button type="button" data-date-next>Next month</button>
    <table data-date-grid><thead><tr>${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => `<th scope="col">${day}</th>`).join("")}</tr></thead>
      <tbody><tr data-date-week-template>${Array.from({ length: 7 }, () =>
        '<td><button type="button" data-date-day><span data-date-number>Day</span></button></td>').join("")}</tr></tbody>
    </table>
  </section>
  <button type="button" data-date-cancel>Cancel date</button>
</dialog>`;
const nativeField = 'input[data-field="profile.date"]';
const compactField = 'input[data-field="profile.compact"]';
const openNative = '[data-date-open="profile.date"]';
const openCompact = '[data-date-open="profile.compact"]';
const day = (value: string) => `dialog [data-date-value="${value}"]`;

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
  await page.evaluate(async ({ modules, dialog }) => {
    const { bindForm: bind }: { bindForm: typeof bindForm } = await import(modules.ui);
    const { createRows: create }: { createRows: typeof createRows } = await import(modules.data);
    document.body.replaceChildren();
    const rows = () => create<Entry>([
      { name: "First", profile: { compact: "20261005", date: "2026-10-05" } },
      { name: "Second", profile: { compact: "20261012", date: "2026-10-12" } }
    ]);
    const fields = (compact = false) => {
      const field = compact ? "profile.compact" : "profile.date";
      return `<label>${compact ? "Compact appointment" : "Appointment"}
        <input type="${compact ? "text" : "date"}" data-field="${field}" data-date-input data-date-min="2026-10-03"
          data-date-max="2026-10-26" ${compact ? 'data-date-raw="compact" required' : ""}>
      </label><button type="button" data-date-open="${field}">Open ${compact ? "compact " : ""}calendar</button>`;
    };
    window.dateEditors = { dialog, fields, rows, mountForm(options = {}) {
      const host = document.createElement("article");
      host.innerHTML = `<button type="button" data-outside>Outside</button><form aria-label="Appointments">
        ${fields(true)}<output data-error-for="profile.compact"></output>${fields()}</form>${dialog}`;
      const original = host.innerHTML;
      document.body.append(host);
      const source = rows();
      const rules: RuleSet = {
        fields: { "profile.compact": { format: [["isoDisplay"]], validate: [["allowed"]] } },
        format: { isoDisplay: value => value.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3") },
        validate: { allowed: value => value.replaceAll("-", "") !== "20261019" || "Appointment unavailable" }
      };
      const form = bind(host.querySelector("form")!, { rows: source, rules,
        parse: { "profile.compact": value => value.replaceAll("-", "") },
        dateEditor: { dialog: host.querySelector("dialog")!, ...options } });
      form.bind(source.entries()[0].id);
      return { host, rows: source, form, original };
    } };
  }, { modules, dialog });
});

test("date attachment uses Form raw values, formatter, manual parser and validation", async ({ page }) => {
  await page.evaluate(() => { window.dateEditors.form = window.dateEditors.mountForm(); });
  await expect(page.locator(compactField)).toHaveValue("2026-10-05");
  await page.locator(openCompact).click();
  await expect(page.locator(day("2026-10-02"))).toBeDisabled();
  await expect(page.locator(day("2026-10-05"))).toBeFocused();
  await page.locator(day("2026-10-08")).click();
  await expect(page.locator("dialog")).not.toBeVisible();
  await expect(page.locator(compactField)).toHaveValue("2026-10-08");
  await page.locator(compactField).fill("2026-10-10");
  await page.locator(nativeField).fill("2026-10-14");
  const value = () => page.evaluate(() => window.dateEditors.form!.rows.entries()[0].value.profile);
  await expect.poll(value).toEqual({ compact: "20261010", date: "2026-10-14" });
  await page.locator(openCompact).click();
  await expect(page.locator(day("2026-10-10"))).toBeFocused();
  await page.locator(day("2026-10-19")).click();
  const validation = await page.evaluate(() => {
    const { form, rows } = window.dateEditors.form!;
    return { valid: form.validate().valid, raw: rows.entries()[0].value.profile.compact };
  });
  expect(validation).toEqual({ valid: false, raw: "20261010" });
  await expect(page.locator('[data-error-for="profile.compact"]')).toHaveText("Appointment unavailable");
  await page.locator("dialog[open] [data-date-cancel]").evaluateAll(buttons => buttons.forEach(button => (button as HTMLButtonElement).click()));
  await page.locator(nativeField).focus();
  await expect(page.locator("dialog")).not.toBeVisible();
  await page.keyboard.press("Alt+ArrowDown");
  await expect(page.locator(day("2026-10-14"))).toBeFocused();
  await page.locator(day("2026-10-16")).click();
  await expect.poll(value).toEqual({ compact: "20261010", date: "2026-10-16" });
});

test("date hooks veto show, selection and hide, then report same-date keyboard selection", async ({ page }) => {
  await page.evaluate(() => {
    const state = window.dateEditors;
    const hook: Hooks = { events: [], allowShow: false, allowSelect: false, allowHide: false };
    state.hooks = hook;
    state.form = state.mountForm({
      beforeShow({ field, input, rowId, event }) {
        hook.events.push(`show:${field}:${input.dataset.field === field}:${rowId !== null}:${event?.type}`);
        return hook.allowShow;
      },
      onShow() { hook.events.push("shown"); },
      beforeSelect({ value }) { hook.events.push(`select:${value}`); return hook.allowSelect; },
      onSelect({ value }) { hook.events.push(`selected:${value}`); },
      beforeHide({ reason }) { hook.events.push(`hide:${Boolean(reason)}`); return hook.allowHide; },
      onHide({ reason }) { hook.events.push(`hidden:${Boolean(reason)}`); }
    });
  });
  const opener = page.locator(openNative);
  const modal = page.locator("dialog");
  await opener.click();
  await expect(modal).not.toBeVisible();
  await page.evaluate(() => { window.dateEditors.hooks!.allowShow = true; });
  await opener.click();
  await page.locator(day("2026-10-06")).click();
  await expect(modal).toBeVisible();
  await expect(page.locator(nativeField)).toHaveValue("2026-10-05");
  await page.keyboard.press("Escape");
  await expect(modal).toBeVisible();
  await page.evaluate(() => {
    const hooks = window.dateEditors.hooks!;
    hooks.allowHide = hooks.allowSelect = true;
  });
  await page.keyboard.press("Escape");
  await expect(modal).not.toBeVisible();
  await expect(opener).toBeFocused();
  await opener.click();
  await expect(page.locator(day("2026-10-05"))).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(modal).not.toBeVisible();
  await expect(opener).toBeFocused();
  const events = await page.evaluate(() => window.dateEditors.hooks!.events);
  expect(events.slice(0, 8)).toEqual([
    "show:profile.date:true:true:click", "show:profile.date:true:true:click", "shown",
    "select:2026-10-06", "hide:true", "hide:true", "hidden:true", "show:profile.date:true:true:click"
  ]);
  expect(events.slice(8).filter(event => event !== "hide:true")).toEqual([
    "shown", "select:2026-10-05", "selected:2026-10-05", "hidden:true"
  ]);
});

test("opt-in focus opening suppresses restorative focus and rescans a replacement field before clean rebind", async ({ page }) => {
  await page.evaluate(() => { window.dateEditors.form = window.dateEditors.mountForm({ openOnFocus: true }); });
  const input = page.locator(nativeField);
  const modal = page.locator("dialog");
  await input.focus();
  await expect(modal).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(input).toBeFocused();
  await expect(modal).not.toBeVisible();
  await page.evaluate(() => {
    const { form, host, original } = window.dateEditors.form!;
    const authored = document.createElement("template");
    authored.innerHTML = original;
    host.querySelector('input[type="date"]')!.replaceWith(authored.content.querySelector('input[type="date"]')!);
    form.rescan();
  });
  await page.locator("[data-outside]").focus();
  await input.focus();
  await expect(modal).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(input).toBeFocused();
  const restored = await page.evaluate(async modules => {
    const { bindForm: bind }: { bindForm: typeof bindForm } = await import(modules.ui);
    const fixture = window.dateEditors.form!;
    const calendar = fixture.host.querySelector("dialog")!;
    fixture.form.dispose();
    const clean = fixture.host.innerHTML === fixture.original;
    fixture.form = bind(fixture.host.querySelector("form")!, { rows: fixture.rows, dateEditor: { dialog: calendar } });
    fixture.form.bind(fixture.rows.entries()[0].id);
    return clean;
  }, modules);
  expect(restored).toBe(true);
  await page.locator(openNative).click();
  await expect(modal).toBeVisible();
  await page.locator("[data-date-cancel]").click();
  await expect(page.locator(openNative)).toBeFocused();

  await page.evaluate(async modules => {
    const { bindForm: bind }: { bindForm: typeof bindForm } = await import(modules.ui);
    const fixture = window.dateEditors.form!;
    fixture.form.dispose();
    fixture.rows.dispose();
    fixture.host.remove();
    const host = document.createElement("article");
    host.innerHTML = '<form aria-label="Local appointment"><label>Appointment ' +
      '<input type="date" value="2026-10-05" data-field="profile.date" data-date-input></label>' +
      '<button type="button" data-date-open="profile.date">Open local calendar</button></form>' +
      window.dateEditors.dialog;
    document.body.append(host);
    const owner = host.querySelector("form")!;
    bind(owner, { dateEditor: {
      dialog: host.querySelector("dialog")!,
      beforeSelect({ input }) { if (owner.hasAttribute("data-reset-on-selection")) input.form!.reset(); },
      onSelect({ value }) { owner.dataset.lastSelection = value; }
    } });
  }, modules);
  const local = page.getByRole("form", { name: "Local appointment" }), opener = local.locator(openNative);
  await opener.click();
  await page.locator(day("2026-10-11")).click();
  await expect(input).toHaveValue("2026-10-11");
  await opener.click();
  await expect(page.locator(day("2026-10-11"))).toBeFocused();
  await local.evaluate(async form => {
    form.addEventListener("reset", event => event.preventDefault(), { once: true });
    (form as HTMLFormElement).reset();
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  await expect(modal).toBeVisible();
  await expect(input).toHaveValue("2026-10-11");
  await local.evaluate(form => (form as HTMLFormElement).reset());
  await expect(modal).not.toBeVisible();
  await expect(input).toHaveValue("2026-10-05");
  await opener.click();
  await expect(page.locator(day("2026-10-05"))).toBeFocused();
  await local.evaluate(form => form.setAttribute("data-reset-on-selection", ""));
  await page.locator(day("2026-10-08")).click();
  await expect(modal).not.toBeVisible();
  await expect(local).toHaveAttribute("data-last-selection", "2026-10-11");
  await expect(input).toHaveValue("2026-10-05");
});

test("Grid hides an open date editor when its projected row leaves and keeps manual edits on the next row", async ({ page }) => {
  await page.evaluate(async modules => {
    const { bindGrid: bind }: { bindGrid: typeof bindGrid } = await import(modules.ui);
    const fixture = window.dateEditors;
    const host = document.createElement("section");
    host.innerHTML = `<table><caption>Appointments</caption><thead><tr><th>Name</th><th>Date</th></tr></thead>
      <tbody><tr data-row-template><td data-field="name"></td><td>${fixture.fields()}</td></tr></tbody></table>${fixture.dialog}`;
    document.body.append(host);
    const rows = fixture.rows();
    fixture.grid = { rows, handle: bind(host.querySelector("table")!, {
      rows, validateOn: "manual", dateEditor: { dialog: host.querySelector("dialog")! }
    }) };
  }, modules);
  const first = page.locator("tbody tr").filter({ hasText: "First" });
  const second = page.locator("tbody tr").filter({ hasText: "Second" });
  await first.locator(openNative).click();
  await expect(page.locator(day("2026-10-05"))).toBeFocused();
  await page.evaluate(() => {
    const grid = window.dateEditors.grid!;
    grid.stale = document.querySelector<HTMLButtonElement>('[data-date-value="2026-10-07"]')!;
    grid.handle.setFilter(row => row.name !== "First");
  });
  await expect(first).toHaveCount(0);
  await expect(page.locator("dialog")).not.toBeVisible();
  await expect(page.locator("table:focus, table :focus")).toHaveCount(1);
  await page.evaluate(() => window.dateEditors.grid!.stale!.click());
  await second.locator(nativeField).fill("2026-10-15");
  await second.locator(openNative).click();
  await expect(page.locator(day("2026-10-15"))).toBeFocused();
  await page.locator(day("2026-10-17")).click();
  await expect(page.locator("dialog")).not.toBeVisible();
  await expect(second.locator(nativeField)).toHaveValue("2026-10-17");
  const validated = await page.evaluate(() => {
    const { rows, handle } = window.dateEditors.grid!;
    const row = rows.entries()[1];
    return { before: row.value.profile.date, valid: handle.validate(row.id).valid };
  });
  expect(validated).toEqual({ before: "2026-10-12", valid: true });
  expect(await page.evaluate(() => window.dateEditors.grid!.rows.entries().map(row => row.value.profile.date)))
    .toEqual(["2026-10-05", "2026-10-17"]);

  await page.evaluate(async modules => {
    const { bindGrid: bind }: { bindGrid: typeof bindGrid } = await import(modules.ui);
    const grid = window.dateEditors.grid!;
    grid.handle.dispose();
    grid.handle = bind(document.querySelector("table:not([data-date-grid])")!, { rows: grid.rows,
      dateEditor: { dialog: document.querySelector("dialog")!, openOnFocus: true } });
  }, modules);
  await first.locator(nativeField).focus();
  await expect(page.locator(day("2026-10-05"))).toBeFocused();
  await page.evaluate(() => {
    const { rows } = window.dateEditors.grid!;
    rows.remove(rows.entries()[0].id);
  });
  await expect(page.locator("dialog")).not.toBeVisible();
  await expect(page.locator("table:focus, table :focus")).toHaveCount(1);
  await second.locator(openNative).click();
  await expect(page.locator(day("2026-10-17"))).toBeFocused();
  await page.evaluate(() => {
    const { rows } = window.dateEditors.grid!;
    rows.replace([{ ...rows.entries()[0].value, name: "Replacement" }]);
  });
  await expect(page.locator("dialog")).not.toBeVisible();
  await expect(page.locator("table:focus, table :focus")).toHaveCount(1);
});

test("editable List attaches the current page RowId without opening an offscreen validation editor", async ({ page }) => {
  const initial = await page.evaluate(async modules => {
    const { bindList: bind }: { bindList: typeof bindList } = await import(modules.ui);
    const fixture = window.dateEditors;
    const host = document.createElement("section");
    host.innerHTML = `<ol aria-label="Appointments"><li data-row-template><span data-field="name"></span>
      ${fixture.fields()}</li></ol>${fixture.dialog}`;
    document.body.append(host);
    const rows = fixture.rows(), shown: string[] = [];
    const list = bind(host.querySelector("ol")!, { rows, editable: true,
      dateEditor: { dialog: host.querySelector("dialog")!, onShow({ rowId }) { shown.push(String(rowId)); } } });
    list.setPage({ page: 1, size: 1 });
    fixture.list = { handle: list, rows, shown };
    return { valid: list.validate().valid, inputs: host.querySelectorAll("input[data-date-input]").length, shown };
  }, modules);
  expect(initial).toEqual({ valid: true, inputs: 1, shown: [] });
  await page.locator(openNative).click();
  await expect(page.locator(day("2026-10-05"))).toBeFocused();
  await page.evaluate(() => window.dateEditors.list!.handle.setPage({ page: 2, size: 1 }));
  await expect(page.locator("dialog")).not.toBeVisible();
  await expect(page.locator("ol:focus, ol :focus")).toHaveCount(1);
  await expect(page.locator(nativeField)).toHaveValue("2026-10-12");
  await page.locator(openNative).click();
  await page.locator(day("2026-10-13")).click();
  const state = await page.evaluate(() => {
    const { rows, shown } = window.dateEditors.list!;
    return { dates: rows.entries().map(row => row.value.profile.date), scoped: shown.join() === rows.entries().map(row => row.id).join() };
  });
  expect(state).toEqual({ dates: ["2026-10-05", "2026-10-13"], scoped: true });
});

test("two CVC date attachments isolate authored layouts, ARIA references and disposal", async ({ page }) => {
  await page.evaluate(async modules => {
    const { bindForm: bind }: { bindForm: typeof bindForm } = await import(modules.ui);
    const { mountPage: mount }: { mountPage: typeof mountPage } = await import(modules.page);
    const fixture = window.dateEditors;
    const pages = [false, true].map((alternate, index) => {
      const host = document.createElement("main");
      host.dataset.slot = String(index + 1);
      document.body.append(host);
      return mount(host, {
        view() {
          const root = document.createElement(alternate ? "article" : "section");
          const form = `<form aria-label="Appointment details">${fixture.fields()}</form>`;
          root.innerHTML = alternate ? fixture.dialog + form : `<div>${form}</div>${fixture.dialog}`;
          return root;
        },
        controller({ root, own }) { return { init() {
          const rows = fixture.rows();
          own(() => rows.dispose());
          const form = bind(root.querySelector("form")!, { rows, dateEditor: { dialog: root.querySelector("dialog")! } });
          own(() => form.dispose());
          form.bind(rows.entries()[0].id);
        } }; }
      });
    });
    await Promise.all(pages.map(page => page.ready));
    fixture.pages = pages.map(page => () => page.dispose());
  }, modules);
  const first = page.locator('[data-slot="1"]'), second = page.locator('[data-slot="2"]');
  await first.locator(openNative).click();
  await first.locator(day("2026-10-09")).click();
  await expect(first.locator(nativeField)).toHaveValue("2026-10-09");
  await expect(second.locator(nativeField)).toHaveValue("2026-10-05");
  await second.locator(openNative).click();
  const valid = await page.evaluate(() => {
    const all = [...document.querySelectorAll<HTMLElement>("[id]")].map(element => element.id);
    const within = [...document.querySelectorAll<HTMLElement>('[data-slot] [aria-controls], [data-slot] [aria-labelledby], [data-slot] [aria-describedby]')];
    return all.length === new Set(all).size && within.length > 0 && within.every(element =>
      ["aria-controls", "aria-labelledby", "aria-describedby"].flatMap(attribute =>
        (element.getAttribute(attribute) ?? "").split(/\s+/).filter(Boolean)).every(id =>
        document.getElementById(id)?.closest("[data-slot]") === element.closest("[data-slot]")));
  });
  expect(valid).toBe(true);
  await page.evaluate(() => window.dateEditors.pages![1]());
  await expect(second.locator("dialog")).toHaveCount(0);
  await first.locator(openNative).click();
  await expect(first.locator(day("2026-10-09"))).toBeFocused();
});

