// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { bindDatePicker, DatePickerHandle } from "../../src/ui/index.js";

const ui = `/@fs/${fileURLToPath(new URL("../../src/ui/index.ts", import.meta.url)).replaceAll("\\", "/")}`;
const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const weeks = `<table data-date-grid style="border: 1px solid; touch-action: auto">
  <thead><tr>${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => `<th scope="col">${day}</th>`).join("")}</tr></thead>
  <tbody><tr data-date-week-template>${'<td><button type="button" data-date-day title="Authored day"></button></td>'.repeat(7)}</tr></tbody>
</table>`;
const months = `<section data-date-months>${names.map((name, index) =>
  `<button type="button" data-date-month-value="${index + 1}">${name}</button>`).join("")}</section>`;
const picker = (view: string, direct = false) => `<section data-datepicker>
  <h2 data-date-title><span>Authored title</span></h2>
  <button type="button" data-date-prev>Earlier period</button>
  <button type="button" data-date-next>Later period</button>
  ${direct ? `<label>Year <input type="number" data-date-year value="2001" min="1900" max="2200" step="2"></label>
    <label>Month <select data-date-month>${names.map((name, index) =>
      `<option value="${index + 1}"${index === 2 ? " selected" : ""}>${name}</option>`).join("")}</select></label>` : ""}
  ${view}
</section>`;
type Options = NonNullable<Parameters<typeof bindDatePicker>[1]>;
declare global {
  interface Window {
    datePeriod: { handle: DatePickerHandle; changes: string[]; periods: string[]; restored(): boolean };
    mountDatePeriod(markup: string, options: Options): void;
  }
}

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
  await page.evaluate(async ui => {
    const { bindDatePicker: bind }: { bindDatePicker: typeof bindDatePicker } = await import(ui);
    window.mountDatePeriod = (markup, options) => {
      document.body.innerHTML = '<main><button type="button" data-outside>Outside</button>' + markup + '</main>';
      const root = document.querySelector<HTMLElement>("[data-datepicker]")!;
      const original = root.outerHTML, title = root.querySelector("[data-date-title]")!.firstChild;
      const week = root.querySelector("[data-date-week-template]"), month = root.querySelector("[data-date-month-value]");
      const controls = () => [root.querySelector<HTMLInputElement>("[data-date-year]")?.value,
        root.querySelector<HTMLSelectElement>("[data-date-month]")?.selectedIndex].join("/");
      const values = controls();
      const changes: string[] = [], periods: string[] = [];
      const handle = bind(root, { ...options, onChange(value) { changes.push(value); },
        onPeriodChange({ previous, current, event }) { periods.push(`${previous}>${current}:${event.type}`); } });
      window.datePeriod = { handle, changes, periods, restored() {
        return root.outerHTML === original && root.querySelector("[data-date-title]")!.firstChild === title &&
          root.querySelector("[data-date-week-template]") === week && root.querySelector("[data-date-month-value]") === month && controls() === values;
      } };
    };
  }, ui);
});

test("month precision bounds, authored direct controls and native confirmation preserve separate selection and focus", async ({ page }) => {
  await page.evaluate(markup => {
    window.mountDatePeriod(markup, { mode: "month", value: "2025-11", min: "2025-10", max: "2026-02", locale: "en-US" });
    window.datePeriod.handle.focus();
  }, picker(months, true));
  const panel = page.locator("[data-date-months]"), year = page.getByRole("spinbutton", { name: "Year" });
  const month = page.getByRole("combobox", { name: "Month" });
  await expect(panel.locator('[data-date-value="2025-11"]')).toBeFocused();
  await expect(panel.locator('[data-date-value="2025-09"]')).toBeDisabled();
  await expect(page.getByRole("button", { name: "Earlier period" })).toBeDisabled();
  await page.keyboard.press("ArrowRight");
  await expect(panel.locator('[data-date-value="2025-12"]')).toBeFocused();
  await expect(panel.locator('[aria-pressed="true"]')).toHaveAttribute("data-date-value", "2025-11");
  await page.keyboard.press("PageDown");
  await expect(panel.locator('[data-date-value="2026-02"]')).toBeFocused();
  await expect(page.getByRole("button", { name: "Later period" })).toBeDisabled();
  await page.keyboard.press("Space");
  await expect(panel.locator('[aria-pressed="true"]')).toHaveAttribute("data-date-value", "2026-02");
  await month.selectOption("1");
  await expect(panel.locator('[tabindex="0"]')).toHaveAttribute("data-date-value", "2026-01");
  await year.fill("2024");
  await year.press("Enter");
  await expect(year).toHaveValue("2026");
  await year.fill("2025");
  await year.press("Enter");
  await expect(year).toBeFocused();
  await expect(month).toHaveValue("10");
  await expect(panel.locator('[tabindex="0"]')).toHaveAttribute("data-date-value", "2025-10");
  const state = await page.evaluate(() => {
    const { handle, changes, periods, restored } = window.datePeriod;
    const failures = ["2026-02-01", "2026-03"].map(value => {
      try { handle.setValue(value); return ""; } catch (cause) { return (cause as { code: string }).code; }
    });
    const value = handle.value();
    handle.dispose();
    return { value, failures, changes, periods: periods.map(event => event.split(":")[0]), restored: restored() };
  });
  expect(state).toEqual({ value: "2026-02", changes: ["2026-02"], failures: ["DATE_VALUE", "DATE_RANGE"],
    periods: ["2025-11>2025-12", "2025-12>2026-02", "2026-02>2026-01", "2026-01>2025-10"], restored: true });
});

test("an authored year select browses within the calendar range and restores its original choice", async ({ page }) => {
  const markup = picker(weeks).replace(weeks, `<label>Year <select data-date-year>
    <option value="2023" selected>2023</option><option value="2024">2024</option>
    <option value="2025" disabled>2025</option><option value="2026">2026</option>
  </select></label>${weeks}`);
  await page.evaluate(markup => {
    window.mountDatePeriod(markup, { value: "2024-02-29", min: "2024-02-01", max: "2026-05-31", locale: "en-US" });
  }, markup);
  const year = page.getByRole("combobox", { name: "Year" });
  await expect(year).toHaveValue("2024");
  await expect(year.locator('option[value="2023"]')).toHaveJSProperty("disabled", true);
  await expect(year.locator('option[value="2025"]')).toHaveJSProperty("disabled", true);
  await year.selectOption("2026");
  await expect(page.locator("[data-date-title]")).toHaveText("February 2026");
  await expect(year).toHaveValue("2026");
  await page.getByRole("button", { name: "Later period" }).click();
  await expect(page.locator("[data-date-title]")).toHaveText("March 2026");
  await year.selectOption("2024");
  await expect(page.locator("[data-date-title]")).toHaveText("March 2024");
  const result = await page.evaluate(() => {
    const { handle, periods, changes, restored } = window.datePeriod;
    const current = handle.value();
    handle.dispose();
    return { current, periods, changes, restored: restored() };
  });
  expect(result).toEqual({ current: "2024-02-29", changes: [], restored: true,
    periods: ["2024-02-29>2026-02-28:change", "2026-02-28>2026-03-28:click", "2026-03-28>2024-03-28:change"] });
  await expect(year).toHaveValue("2023");
  await expect(year.locator('option[value="2023"]')).toHaveJSProperty("disabled", false);
  await expect(year.locator('option[value="2025"]')).toHaveJSProperty("disabled", true);
});

test("invalid year select markup leaves the authored calendar untouched", async ({ page }) => {
  const duplicate = `<select data-date-year><option value="0012">12</option><option value="12">Duplicate year</option></select>`;
  const both = `<select data-date-year data-date-month>${names.map((name, i) => `<option value="${i + 1}">${name}</option>`).join("")}</select>`;
  for (const [control, message, initial] of [[duplicate, "distinct years", "0012"], [both, "separate named", "1"]]) {
    const markup = picker(weeks).replace(weeks, `<label>Year ${control}</label>${weeks}`);
    await expect(page.evaluate(markup => { window.mountDatePeriod(markup, { value: "0012-02-01" }); }, markup)).rejects.toThrow(message);
    await expect(page.locator("[data-date-title]")).toHaveText("Authored title");
    await expect(page.locator("[data-date-week-template]")).toHaveCount(1);
    await expect(page.getByRole("combobox", { name: "Year" })).toHaveValue(initial);
  }
});

test("day period navigation restores a preferred day across short months and leap years", async ({ page }) => {
  await page.evaluate(markup => { window.mountDatePeriod(markup, { value: "2024-01-31" }); window.datePeriod.handle.focus(); }, picker(weeks + months));
  await expect(page.locator("[data-date-months]")).toBeHidden();
  for (const [key, target] of [["PageDown", "2024-02-29"], ["Shift+PageUp", "2023-02-28"],
    ["Shift+PageDown", "2024-02-29"], ["PageDown", "2024-03-31"]]) {
    await page.keyboard.press(key);
    await expect(page.locator(`[data-date-day][data-date-value="${target}"]`)).toBeFocused();
  }
  expect(await page.evaluate(() => [window.datePeriod.handle.value(), window.datePeriod.changes])).toEqual(["2024-01-31", []]);
  await page.keyboard.press("Enter");
  await expect(page.locator('td[aria-selected="true"] [data-date-day]')).toHaveAttribute("data-date-value", "2024-03-31");
  expect(await page.evaluate(() => window.datePeriod.changes)).toEqual(["2024-03-31"]);
});

test("localized recurring and one-off holiday names annotate selectable leap days and cleanly restore", async ({ page }) => {
  const valid = await page.evaluate(markup => {
    const once = { "2024-02-29": "Special observance" };
    window.mountDatePeriod(markup, { locale: "ko-KR", value: "2024-02-29", holidays: {
      once, recurring: { "02-29": ["Leap observance", "Annual note"] }
    } });
    once["2024-02-29"] = "Changed caller object";
    return new Intl.DateTimeFormat("ko-KR", { dateStyle: "full", calendar: "gregory", timeZone: "UTC" })
      .format(new Date("2024-02-29T00:00:00Z"));
  }, picker(weeks));
  const named = page.locator('[data-date-value="2024-02-29"]');
  await expect(named).toHaveAttribute("data-date-holiday", "");
  await expect(named).toBeEnabled();
  const label = await named.getAttribute("aria-label");
  expect(label).toContain(valid);
  expect(label).toContain("Leap observance");
  expect(label).toContain("Annual note");
  expect(label).toContain("Special observance");
  await expect(named).toHaveAttribute("title", /Special observance/);
  const audit = await new AxeBuilder({ page }).include("[data-datepicker]")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"]).analyze();
  expect(audit.violations.map(item => item.id)).toEqual([]);
  await page.evaluate(() => window.datePeriod.handle.setValue("2028-02-29"));
  const recurring = page.locator('[data-date-value="2028-02-29"]');
  await expect(recurring).toHaveAttribute("aria-label", /Leap observance/);
  await expect(recurring).not.toHaveAttribute("aria-label", /Special observance/);
  await page.evaluate(() => window.datePeriod.handle.setValue("2025-02-28"));
  await expect(page.locator("[data-date-holiday]")).toHaveCount(0);
  expect(await page.evaluate(() => { window.datePeriod.handle.dispose(); return window.datePeriod.restored(); })).toBe(true);
  const invalid = await page.evaluate(async ui => {
    const { bindDatePicker: bind }: { bindDatePicker: typeof bindDatePicker } = await import(ui);
    const root = document.querySelector<HTMLElement>("[data-datepicker]")!;
    const before = root.outerHTML;
    return [{ recurring: { "02-30": "Invalid" } }, { once: { "2024-02-29": Array<string>(1) } }].map(holidays => {
      try { bind(root, { value: "2024-02-29", holidays }).dispose(); return false; }
      catch (cause) { return (cause as { code: string }).code === "DATE_HOLIDAY" && root.outerHTML === before; }
    });
  }, ui);
  expect(invalid).toEqual([true, true]);
});

test("wheel and horizontal touch gestures browse without selecting, while bounds and keyboard keep working", async ({ page }) => {
  await page.evaluate(markup => window.mountDatePeriod(markup, {
    value: "2024-01-31", min: "2024-01-01", max: "2024-05-31", wheel: true, swipe: true
  }), picker(weeks));
  const grid = page.locator("[data-date-grid]"), outside = page.getByRole("button", { name: "Outside" });
  const focused = grid.locator('[tabindex="0"]');
  await outside.focus();
  const box = (await grid.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 120);
  await expect(focused).toHaveAttribute("data-date-value", "2024-02-29");
  await expect(outside).toBeFocused();
  await grid.evaluate(grid => {
    const touch = (target: EventTarget, type: string, id: number, clientX: number, clientY: number) =>
      target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: "touch", pointerId: id, isPrimary: true, clientX, clientY }));
    touch(grid, "pointerdown", 1, 100, 100);
    touch(document, "pointermove", 1, 98, 135);
    touch(document, "pointerup", 1, 45, 100);
    touch(grid, "pointerdown", 2, 100, 100);
    touch(document, "pointerup", 2, 40, 100);
  });
  await expect(focused).toHaveAttribute("data-date-value", "2024-03-31");
  await focused.focus();
  await page.keyboard.press("PageDown");
  await expect(focused).toHaveAttribute("data-date-value", "2024-04-30");
  await page.keyboard.press("PageDown");
  await expect(focused).toHaveAttribute("data-date-value", "2024-05-31");
  const unhandled = await grid.evaluate(grid => grid.dispatchEvent(new WheelEvent("wheel", {
    bubbles: true, cancelable: true, deltaY: 120
  })));
  expect(unhandled).toBe(true);
  const state = await page.evaluate(() => {
    const { handle, changes, periods, restored } = window.datePeriod, selected = handle.value();
    handle.dispose();
    return { selected, changes, periods, restored: restored() };
  });
  expect(state).toEqual({ selected: "2024-01-31", changes: [], restored: true,
    periods: ["2024-01-31>2024-02-29:wheel", "2024-02-29>2024-03-31:pointerup",
      "2024-03-31>2024-04-30:keydown", "2024-04-30>2024-05-31:keydown"] });
});
