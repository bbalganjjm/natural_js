// SPDX-License-Identifier: Apache-2.0
import { FrameworkError } from "../internal/framework-error.js";
import { restoreAttributes, uniqueId } from "./dom-state.js";
import { bindDateGestures } from "./date-gestures.js";

export interface DatePickerHandle {
  value(): string | null;
  setValue(value: string | null): void;
  focus(): void;
  dispose(): void;
}

const DAY = 86_400_000;
const FIRST = Date.parse("0001-01-01T00:00:00Z") / DAY;
const LAST = Date.parse("9999-12-31T00:00:00Z") / DAY;
const boundRoots = new WeakSet<HTMLElement>();

function dateError(code: string, message: string): FrameworkError {
  return new FrameworkError({ api: "bindDatePicker", code, message });
}

function iso(day: number): string {
  return new Date(day * DAY).toISOString().slice(0, 10);
}

function readDay(value: unknown): number | null {
  const day = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? Date.parse(`${value}T00:00:00Z`) / DAY : NaN;
  return Number.isInteger(day) && day >= FIRST && day <= LAST && iso(day) === value ? day : null;
}

type DateMode = "day" | "month";

function firstOfMonth(day: number): number {
  return day - new Date(day * DAY).getUTCDate() + 1;
}

function readValue(value: unknown, mode: DateMode): number | null {
  if (mode === "day") return readDay(value);
  return typeof value === "string" && /^\d{4}-\d{2}$/.test(value) ? readDay(`${value}-01`) : null;
}

function parse(value: unknown, mode: DateMode = "day"): number {
  const day = readValue(value, mode);
  if (day === null) {
    throw dateError("DATE_VALUE", mode === "day" ? "Use a real ISO date from 0001-01-01 to 9999-12-31." :
      "Use a real ISO month from 0001-01 to 9999-12.");
  }
  return day;
}

function range(mode: DateMode, minimum?: string, maximum?: string): [number, number] {
  const min = minimum === undefined ? FIRST : parse(minimum, mode);
  const max = maximum === undefined ? mode === "day" ? LAST : firstOfMonth(LAST) : parse(maximum, mode);
  if (min > max) throw dateError("DATE_RANGE", mode === "day" ? "The minimum date must not follow the maximum date." :
    "The minimum month must not follow the maximum month.");
  return [min, max];
}

function today(): number {
  const now = new Date();
  return parse(`${String(now.getFullYear()).padStart(4, "0")}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`);
}

function moveMonth(day: number, months: number, preferredDay?: number): number {
  const date = new Date(day * DAY);
  const number = preferredDay ?? date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const end = new Date(date);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(number, end.getUTCDate()));
  return date.getTime() / DAY;
}

type HolidayNames = string | readonly string[];
type Holidays = {
  once?: Readonly<Record<string, HolidayNames>>;
  recurring?: Readonly<Record<string, HolidayNames>>;
};

function holidayMap(values: Holidays["once"], recurring: boolean): Map<string, readonly string[]> {
  const names = new Map<string, readonly string[]>();
  if (values === undefined) return names;
  if (!values || typeof values !== "object" || Array.isArray(values)) {
    throw dateError("DATE_HOLIDAY", "Use a record of named holidays.");
  }
  for (const [key, value] of Object.entries(values)) {
    const date = recurring ? `2000-${key}` : key;
    const labels = typeof value === "string" ? [value] : Array.isArray(value) ? Array.from(value) : [];
    if (readDay(date) === null || !labels.length || labels.some(label => typeof label !== "string" || !label.trim())) {
      throw dateError("DATE_HOLIDAY", "Use real holiday dates and names. Recurring dates use MM-DD and one-off dates use YYYY-MM-DD.");
    }
    names.set(key, labels.map(label => label.trim()));
  }
  return names;
}

export type DatePeriodChange = { readonly previous: string; readonly current: string; readonly event: Event };
type Confirmation = false | void | (() => void);

export type DatePickerOptions = {
  mode?: DateMode;
  value?: string | null;
  min?: string;
  max?: string;
  locale?: string;
  weekStartsOn?: 0 | 1;
  holidays?: Holidays;
  wheel?: boolean;
  swipe?: boolean;
  onPeriodChange?: (context: DatePeriodChange) => void;
  onChange?: (value: string, event: Event) => void;
};

export function bindDatePicker(root: HTMLElement, options: DatePickerOptions = {}): DatePickerHandle {
  return mountDatePicker(root, options).handle;
}

// The field owner may veto before selection or return work to run after the calendar commits.
export function mountDatePicker(root: HTMLElement, options: DatePickerOptions,
  onChoose?: (value: string, event: Event, current: () => boolean) => Confirmation,
  onBrowse?: (change: DatePeriodChange, current: () => boolean) => Confirmation) {
  if (!(root instanceof HTMLElement) || !root.matches("[data-datepicker]") || !root.isConnected) {
    throw dateError("DATE_ROOT", "DatePicker needs a connected authored [data-datepicker] element.");
  }
  if (boundRoots.has(root)) throw dateError("DATE_OWNED", "This DatePicker root is already bound.");
  if (!options || (options.onChange !== undefined && typeof options.onChange !== "function") ||
      (options.onPeriodChange !== undefined && typeof options.onPeriodChange !== "function") ||
      [options.wheel, options.swipe].some(value => value !== undefined && typeof value !== "boolean") ||
      (options.weekStartsOn !== undefined && options.weekStartsOn !== 0 && options.weekStartsOn !== 1) ||
      (options.locale !== undefined && typeof options.locale !== "string")) {
    throw dateError("DATE_OPTIONS", "Use a locale, weekStartsOn 0 or 1, and an optional onChange function.");
  }
  const { holidays, onPeriodChange } = options;
  if (holidays !== undefined && (!holidays || typeof holidays !== "object" || Array.isArray(holidays))) {
    throw dateError("DATE_HOLIDAY", "Use once or recurring named holiday records.");
  }
  const once = holidayMap(holidays?.once, false), recurring = holidayMap(holidays?.recurring, true);
  function requireMode(value: DateMode): DateMode {
    if (value !== "day" && value !== "month") throw dateError("DATE_OPTIONS", "Use day or month mode.");
    return value;
  }
  let mode = requireMode(options.mode === undefined ? "day" : options.mode);
  let [min, max] = range(mode, options.min, options.max);
  function checked(value: string | null): number | null {
    if (value === null) return null;
    const day = parse(value, mode);
    if (day < min || day > max) throw dateError("DATE_RANGE", mode === "day" ? "The selected date must be inside min and max." :
      "The selected month must be inside min and max.");
    return day;
  }
  let selected = checked(options.value === undefined ? null : options.value);
  const weekStartsOn = options.weekStartsOn ?? 0;
  let monthText: Intl.DateTimeFormat;
  let yearText: Intl.DateTimeFormat;
  let dayText: Intl.DateTimeFormat;
  let holidayText: Intl.ListFormat | undefined;
  try {
    monthText = new Intl.DateTimeFormat(options.locale, { year: "numeric", month: "long", calendar: "gregory", timeZone: "UTC" });
    dayText = new Intl.DateTimeFormat(options.locale, { dateStyle: "full", calendar: "gregory", timeZone: "UTC" });
    yearText = new Intl.DateTimeFormat(options.locale, { year: "numeric", calendar: "gregory", timeZone: "UTC" });
    if (once.size || recurring.size) holidayText = new Intl.ListFormat(options.locale, { style: "long", type: "conjunction" });
  } catch (cause) {
    throw new FrameworkError({ api: "bindDatePicker", code: "DATE_LOCALE", message: "Use a valid Intl locale.", cause });
  }
  function one(marker: string, required = true): HTMLElement | null {
    const elements = [...root.querySelectorAll<HTMLElement>(`[${marker}]`)]
      .filter(element => element.closest("[data-datepicker]") === root);
    if (elements.length > 1 || (required && elements.length !== 1)) {
      throw dateError("DATE_MARKUP", `Use ${required ? "one" : "at most one"} ${marker} element.`);
    }
    return elements[0] ?? null;
  }
  const title = one("data-date-title")!;
  const document = root.ownerDocument;
  const interactive = 'a[href], area[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [tabindex], [contenteditable]:not([contenteditable="false"])';
  function overlaps(element: HTMLElement, other: HTMLElement | null): boolean {
    return !!other && (element.contains(other) || other.contains(element));
  }
  function readGrid() {
    const grid = one("data-date-grid", false), week = one("data-date-week-template", false);
    if (!grid && !week) return null;
    if (!(grid instanceof HTMLTableElement) || !(week instanceof HTMLTableRowElement) ||
        grid.tBodies.length !== 1 || week.parentElement !== grid.tBodies[0] ||
        grid.tBodies[0].rows.length !== 1 || week.cells.length !== 7 || overlaps(title, grid)) {
      throw dateError("DATE_MARKUP", "Use one table, one tbody with a seven-cell week row template, and a separate title.");
    }
    const headers = grid.tHead?.rows;
    if (!headers || headers.length !== 1 || headers[0].cells.length !== 7 ||
        [...headers[0].cells].some(cell => cell.localName !== "th" || cell.scope !== "col" ||
          cell.colSpan !== 1 || cell.rowSpan !== 1 || !cell.textContent?.trim())) {
      throw dateError("DATE_MARKUP", "The calendar needs seven named weekday th elements with scope=col.");
    }
    for (const cell of week.cells) {
      const buttons = cell.querySelectorAll("[data-date-day]");
      const button = buttons[0];
      if (cell.localName !== "td" || cell.colSpan !== 1 || cell.rowSpan !== 1 || buttons.length !== 1 ||
          cell.querySelectorAll("button").length !== 1 || !(button instanceof HTMLButtonElement) ||
          button.type !== "button" || button.querySelectorAll("[data-date-number]").length > 1) {
        throw dateError("DATE_MARKUP", "Each week cell needs one type=button data-date-day control.");
      }
    }
    if ([...week.querySelectorAll(interactive)].some(element => !element.matches("button[data-date-day]"))) {
      throw dateError("DATE_MARKUP", "A calendar week accepts only its seven day buttons as interactive controls.");
    }
    if (week.hasAttribute("id") || week.querySelector("[id]")) {
      throw dateError("DUPLICATE_ID", "A repeated calendar week cannot contain fixed DOM ids.");
    }
    return { grid, week };
  }
  const dayView = readGrid();
  const grid = dayView?.grid ?? null, authoredWeek = dayView?.week ?? null;
  const panel = one("data-date-months", false);
  if (panel && (overlaps(panel, grid) || overlaps(panel, title))) {
    throw dateError("DATE_MARKUP", "Use separate day, month and title regions.");
  }
  function checkMarkup(mode: DateMode): void {
    if (mode === "day" ? !grid : !panel) {
      throw dateError("DATE_MARKUP", mode === "day" ? "Provide the authored day grid." : "Provide the authored month panel.");
    }
  }
  checkMarkup(mode);
  function named(control: HTMLButtonElement | HTMLInputElement | HTMLSelectElement): boolean {
    const ids = control.getAttribute("aria-labelledby")?.trim().split(/\s+/);
    if (ids?.[0]) return ids.every(id => document.getElementById(id));
    return Boolean(control.getAttribute("aria-label")?.trim() || control.textContent?.trim() && control instanceof HTMLButtonElement ||
      [...control.labels ?? []].some(label => label.textContent?.trim()));
  }
  function monthNumber(value: string | null): number {
    return value !== null && /^(?:0?[1-9]|1[0-2])$/.test(value) ? Number(value) : 0;
  }
  const months = new Map<HTMLButtonElement, number>();
  if (panel) {
    const found = [...panel.querySelectorAll(interactive)];
    for (const member of found) {
      const month = monthNumber(member.getAttribute("data-date-month-value"));
      if (!(member instanceof HTMLButtonElement) || member.type !== "button" || !month || !named(member) ||
          [...months.values()].includes(month)) {
        throw dateError("DATE_MARKUP", "Month panels need twelve named buttons with distinct month numbers.");
      }
      months.set(member, month);
    }
    if (months.size !== 12 || panel.querySelectorAll("[data-date-month-value]").length !== 12) {
      throw dateError("DATE_MARKUP", "Month panels need twelve named buttons with distinct month numbers.");
    }
  }
  const outsidePanels = (element: HTMLElement) => !overlaps(element, title) && !overlaps(element, grid) && !overlaps(element, panel);
  const controls = new Map<string, HTMLButtonElement>();
  for (const name of ["prev", "next", "today"]) {
    const element = one(`data-date-${name}`, false);
    if (element === null) continue;
    if (!(element instanceof HTMLButtonElement) || element.type !== "button" || !outsidePanels(element) ||
        [...controls.values()].includes(element)) {
      throw dateError("DATE_MARKUP", "Calendar actions need distinct type=button controls outside the calendar panels.");
    }
    controls.set(name, element);
  }
  const yearMarker = one("data-date-year", false), monthMarker = one("data-date-month", false);
  const yearInput = yearMarker instanceof HTMLInputElement ? yearMarker : null;
  const yearSelect = yearMarker instanceof HTMLSelectElement ? yearMarker : null;
  const yearControl = yearInput ?? yearSelect;
  const monthInput = monthMarker instanceof HTMLSelectElement ? monthMarker : null;
  if (yearMarker && (!yearControl || yearInput?.type !== "number" && (!yearSelect || yearSelect.multiple) ||
      !outsidePanels(yearControl) || !named(yearControl))) {
    throw dateError("DATE_MARKUP", "Use a named numeric year input or single year select outside the calendar panels.");
  }
  if (monthMarker && (!monthInput || monthInput.multiple || monthInput === yearSelect ||
      !outsidePanels(monthInput) || !named(monthInput))) {
    throw dateError("DATE_MARKUP", "Use a separate named single month select outside the calendar panels.");
  }
  const yearOptions = new Map<number, { option: HTMLOptionElement; disabled: boolean }>();
  if (yearSelect) {
    for (const option of yearSelect.options) {
      const year = Number(option.value);
      if (!/^\d{1,4}$/.test(option.value) || !year || yearOptions.has(year) || !option.label.trim()) {
        throw dateError("DATE_MARKUP", "The year select needs named options with distinct years from 1 to 9999.");
      }
      yearOptions.set(year, { option, disabled: option.disabled });
    }
    if (!yearOptions.size) throw dateError("DATE_MARKUP", "The year select needs at least one named year.");
  }
  const monthOptions = new Map<number, HTMLOptionElement>();
  if (monthInput) {
    for (const option of monthInput.options) {
      const month = monthNumber(option.value);
      if (!month || monthOptions.has(month) || !option.label.trim()) {
        throw dateError("DATE_MARKUP", "The month select needs twelve named options with distinct month numbers.");
      }
      monthOptions.set(month, option);
    }
    if (monthOptions.size !== 12) throw dateError("DATE_MARKUP", "The month select needs twelve named options.");
  }
  const ids = new Set<string>();
  for (const element of [root, ...root.querySelectorAll<HTMLElement>("[id]")]) {
    if (!element.id) continue;
    if (ids.has(element.id)) throw dateError("DUPLICATE_ID", "DatePicker repeats an authored DOM id.");
    ids.add(element.id);
  }
  for (const element of document.querySelectorAll("[id]")) {
    if (!root.contains(element) && ids.has(element.id)) {
      throw dateError("DUPLICATE_ID", "A DatePicker DOM id already exists in the document.");
    }
  }

  const restore = [restoreAttributes(title, ["id", "aria-live", "aria-atomic"]),
    ...[...controls.values()].map(button => restoreAttributes(button, ["disabled"]))];
  if (grid) restore.push(restoreAttributes(grid, panel ? ["role", "aria-labelledby", "hidden"] : ["role", "aria-labelledby"]));
  if (panel) restore.push(restoreAttributes(panel, grid ? ["role", "aria-labelledby", "hidden"] : ["role", "aria-labelledby"]));
  for (const button of months.keys()) {
    restore.push(restoreAttributes(button, ["aria-pressed", "aria-current", "data-date-value", "disabled", "tabindex"]));
  }
  if (yearInput) {
    const original = yearInput.value;
    restore.push(() => { yearInput.value = original; }, restoreAttributes(yearInput, ["min", "max", "step"]));
  }
  if (yearSelect) {
    const original = yearSelect.selectedIndex;
    restore.push(() => { yearSelect.selectedIndex = original; });
    for (const { option } of yearOptions.values()) restore.push(restoreAttributes(option, ["disabled"]));
  }
  if (monthInput) {
    const original = monthInput.selectedIndex;
    restore.push(() => { monthInput.selectedIndex = original; });
    for (const option of monthOptions.values()) restore.push(restoreAttributes(option, ["disabled"]));
  }
  const titleNodes = [...title.childNodes];
  const anchor = document.createComment("datepicker weeks");
  const weeks: HTMLTableRowElement[] = [];
  const cells: { cell: HTMLTableCellElement; button: HTMLButtonElement; number: Element; title: string | null }[] = [];
  const values = new Map<HTMLButtonElement, number>();
  const todayInMode = (mode: DateMode) => mode === "day" ? today() : firstOfMonth(today());
  let focused = selected ?? Math.max(min, Math.min(max, todayInMode(mode)));
  let preferredMonthDay: number | undefined;
  let preferredYearDay: number | undefined;
  let disposed = false;
  let revision = 0;
  let releaseGestures: (() => void) | undefined;
  let gestureGeneration = 0;

  function active(): void {
    if (disposed) throw dateError("DATE_DISPOSED", "This DatePicker has been disposed.");
  }
  function focus(): void {
    active();
    focusDate(focused);
  }
  function focusDate(target: number): void {
    for (const [button, value] of values) if (value === target && !button.matches(":disabled")) { button.focus(); return; }
  }
  function renderDays(monthStart: number, currentMonth: number, currentToday: number): void {
    const start = monthStart - (new Date(monthStart * DAY).getUTCDay() - weekStartsOn + 7) % 7;
    for (const [index, { cell, button, number, title }] of cells.entries()) {
      const day = start + index;
      button.tabIndex = day === focused ? 0 : -1;
      button.disabled = day < min || day > max;
      cell.removeAttribute("aria-selected");
      button.removeAttribute("aria-current");
      button.removeAttribute("data-date-outside");
      const key = day < FIRST || day > LAST ? null : iso(day);
      const named = key && holidayText ? once.get(key) : undefined;
      const annual = key && holidayText && recurring.size ? recurring.get(key.slice(5)) : undefined;
      const holiday = holidayText && (named || annual) ? holidayText.format([...(annual ?? []), ...(named ?? [])]) : null;
      if (holidayText) {
        button.toggleAttribute("data-date-holiday", holiday !== null);
        const tooltip = holiday ?? title;
        if (tooltip === null) button.removeAttribute("title");
        else if (button.getAttribute("title") !== tooltip) button.setAttribute("title", tooltip);
      }
      if (key === null) {
        number.textContent = "";
        button.removeAttribute("data-date-value");
        button.removeAttribute("aria-label");
        button.hidden = true;
        continue;
      }
      const value = new Date(day * DAY);
      number.textContent = String(value.getUTCDate());
      button.hidden = false;
      button.setAttribute("data-date-value", key);
      const label = dayText.format(value);
      button.setAttribute("aria-label", holiday === null ? label : `${label}, ${holiday}`);
      if (day === selected) cell.setAttribute("aria-selected", "true");
      if (day === currentToday) button.setAttribute("aria-current", "date");
      if (value.getUTCMonth() !== currentMonth) button.setAttribute("data-date-outside", "");
      values.set(button, day);
    }
  }
  function renderMonths(yearStart: number, currentToday: number): void {
    for (const [button, month] of months) {
      const value = moveMonth(yearStart, month - 1);
      button.tabIndex = value === focused ? 0 : -1;
      button.disabled = value < min || value > max;
      button.setAttribute("data-date-value", iso(value).slice(0, 7));
      button.setAttribute("aria-pressed", String(value === selected));
      if (value === currentToday) button.setAttribute("aria-current", "date");
      else button.removeAttribute("aria-current");
      values.set(button, value);
    }
  }
  function syncPeriodControls(date: Date, yearStart: number): void {
    const year = date.getUTCFullYear();
    if (yearInput) yearInput.value = String(year);
    if (yearSelect) yearSelect.value = yearOptions.get(year)?.option.value ?? "";
    if (monthInput) {
      for (const [month, option] of monthOptions) {
        option.disabled = moveMonth(yearStart, month) <= min || moveMonth(yearStart, month - 1) > max;
      }
      monthInput.value = monthOptions.get(date.getUTCMonth() + 1)!.value;
    }
  }
  function render(moveFocus = false): void {
    const expected = revision;
    const date = new Date(focused * DAY), month = date.getUTCMonth(), monthStart = firstOfMonth(focused);
    const yearStart = mode === "month" || monthInput ? moveMonth(monthStart, -month) : monthStart;
    const currentToday = todayInMode(mode);
    values.clear();
    if (grid && panel) {
      grid.hidden = mode !== "day";
      panel.hidden = mode !== "month";
    }
    if (mode === "day") renderDays(monthStart, month, currentToday);
    else renderMonths(yearStart, currentToday);
    title.textContent = (mode === "day" ? monthText : yearText).format(date);
    const first = mode === "day" ? monthStart : yearStart;
    for (const [name, button] of controls) {
      button.disabled = name === "today" ? currentToday < min || currentToday > max :
        name === "prev" ? first <= min : moveMonth(first, mode === "day" ? 1 : 12) > max;
    }
    syncPeriodControls(date, yearStart);
    if (moveFocus && !disposed && expected === revision) focus();
  }
  function move(day: number, moveFocus = true, period = false): void {
    const next = Math.max(min, Math.min(max, day));
    if (!period) preferredMonthDay = preferredYearDay = undefined;
    if (next !== focused) { focused = next; revision++; }
    render(moveFocus);
  }
  function browse(months: number, event: Event, moveFocus = true, from = focused): void {
    if (months === 0) return;
    const previous = focused;
    const year = months % 12 === 0;
    const preferred = year ? preferredYearDay : preferredMonthDay;
    const currentDay = new Date(from * DAY).getUTCDate();
    const day = from === previous ? preferred ?? currentDay : currentDay;
    const target = moveMonth(from, months, day);
    const next = Math.max(min, Math.min(max, target));
    if (next !== previous) {
      if (year) preferredYearDay = day;
      else { preferredMonthDay = day; preferredYearDay = undefined; }
    }
    const expected = next === previous ? revision : revision + 1;
    move(next, moveFocus, true);
    if ((!onPeriodChange && !onBrowse) || disposed || revision !== expected || firstOfMonth(previous) === firstOfMonth(next)) return;
    const change = { previous: selectedText(previous), current: selectedText(next), event };
    onPeriodChange?.(change);
    if (onBrowse && !disposed && revision === expected) choose(next, event, change);
  }
  function canGesture(direction: -1 | 1): boolean {
    if (disposed || mode !== "day") return false;
    const first = firstOfMonth(focused);
    return direction < 0 ? first > min : moveMonth(first, 1) <= max;
  }
  function selectedText(day: number): string {
    const value = iso(day);
    return mode === "day" ? value : value.slice(0, 7);
  }
  function choose(day: number, event: Event, period?: DatePeriodChange): void {
    if (day < min || day > max) return;
    const value = selectedText(day);
    const entry = revision;
    const current = () => !disposed && entry === revision;
    const after = period ? onBrowse?.(period, current) : onChoose?.(value, event, current);
    if (after === false || !current()) return;
    const committed = ++revision;
    const changed = selected !== day;
    selected = focused = day;
    if (!period) preferredMonthDay = preferredYearDay = undefined;
    render(period === undefined);
    if (disposed || committed !== revision) return;
    if (changed) options.onChange?.(value, event);
    if (!disposed && committed === revision) after?.();
  }
  function onClick(event: MouseEvent): void {
    const button = event.target instanceof Element ? event.target.closest("button") : null;
    if (event.defaultPrevented || !(button instanceof HTMLButtonElement) || button.matches(":disabled")) return;
    const value = values.get(button);
    if (value !== undefined) return choose(value, event);
    for (const [name, control] of controls) {
      if (button !== control) continue;
      if (name === "today") choose(todayInMode(mode), event);
      else browse((name === "prev" ? -1 : 1) * (mode === "day" ? 1 : 12), event, false);
      return;
    }
  }
  function changePeriod(input: HTMLElement, event: Event): void {
    if (input.matches(":disabled")) return;
    const date = new Date(focused * DAY);
    if (input === yearInput && yearInput) {
      const year = yearInput.valueAsNumber;
      if (Number.isInteger(year) && year >= Number(yearInput.min) && year <= Number(yearInput.max)) {
        browse((year - date.getUTCFullYear()) * 12, event, false);
      } else yearInput.value = String(date.getUTCFullYear());
    } else if (input === yearSelect && yearSelect) {
      const year = Number(yearSelect.value), choice = yearOptions.get(year);
      if (choice && !choice.option.matches(":disabled")) browse((year - date.getUTCFullYear()) * 12, event, false);
      else yearSelect.value = yearOptions.get(date.getUTCFullYear())?.option.value ?? "";
    } else if (input === monthInput && monthInput) {
      const month = monthNumber(monthInput.value);
      const option = monthOptions.get(month);
      if (option && !option.matches(":disabled")) browse(month - date.getUTCMonth() - 1, event, false);
      else monthInput.value = monthOptions.get(date.getUTCMonth() + 1)!.value;
    }
  }
  function onChange(event: Event): void {
    if (!event.defaultPrevented && event.target instanceof HTMLElement) changePeriod(event.target, event);
  }
  function onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target === yearInput && yearInput && event.key === "Enter") {
      event.preventDefault();
      changePeriod(yearInput, event);
      return;
    }
    if (!(event.target instanceof HTMLButtonElement)) return;
    const value = values.get(event.target);
    if (value === undefined || event.target.matches(":disabled")) return;
    const { key } = event;
    if (key === "PageUp" || key === "PageDown") {
      event.preventDefault();
      browse((key === "PageUp" ? -1 : 1) * (mode === "month" || event.shiftKey ? 12 : 1), event, true, value);
      return;
    }
    const column = mode === "day" ? (new Date(value * DAY).getUTCDay() - weekStartsOn + 7) % 7 :
      new Date(value * DAY).getUTCMonth();
    const step = key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 :
      key === "ArrowUp" ? mode === "day" ? -7 : -1 : key === "ArrowDown" ? mode === "day" ? 7 : 1 :
      key === "Home" ? -column : key === "End" ? (mode === "day" ? 6 : 11) - column : null;
    if (step === null) return;
    event.preventDefault();
    if (mode === "day") move(value + step);
    else browse(step, event, true, value);
  }
  function onFocusIn(event: FocusEvent): void {
    if (!(event.target instanceof HTMLButtonElement)) return;
    const value = values.get(event.target);
    if (value === undefined || value === focused || event.target.matches(":disabled")) return;
    focused = value;
    preferredMonthDay = preferredYearDay = undefined;
    for (const [button, value] of values) button.tabIndex = value === focused ? 0 : -1;
  }
  function dispose(): void {
    if (disposed) return;
    disposed = true;
    releaseGestures?.();
    root.removeEventListener("click", onClick);
    root.removeEventListener("change", onChange);
    root.removeEventListener("keydown", onKeydown);
    root.removeEventListener("focusin", onFocusIn);
    for (const week of weeks) week.remove();
    weeks.length = 0;
    cells.length = 0;
    values.clear();
    if (authoredWeek) anchor.replaceWith(authoredWeek);
    title.replaceChildren(...titleNodes);
    for (const restoreOriginal of restore.reverse()) restoreOriginal();
    boundRoots.delete(root);
  }
  function syncYearRange(): void {
    if (!yearInput && !yearSelect) return;
    const first = new Date(min * DAY).getUTCFullYear(), last = new Date(max * DAY).getUTCFullYear();
    if (yearInput) {
      yearInput.min = String(first);
      yearInput.max = String(last);
      yearInput.step = "1";
    }
    for (const [year, { option, disabled }] of yearOptions) option.disabled = disabled || year < first || year > last;
  }
  boundRoots.add(root);
  try {
    if (!title.id) title.id = uniqueId(document, "njs-date-title");
    title.setAttribute("aria-live", "polite");
    title.setAttribute("aria-atomic", "true");
    if (grid && authoredWeek) {
      grid.setAttribute("role", "grid");
      grid.setAttribute("aria-labelledby", title.id);
      const fragment = document.createDocumentFragment();
      for (let index = 0; index < 6; index++) {
        const week = authoredWeek.cloneNode(true) as HTMLTableRowElement;
        week.removeAttribute("data-date-week-template");
        for (const cell of week.cells) {
          const button = cell.querySelector<HTMLButtonElement>("[data-date-day]")!;
          cells.push({ cell, button, number: button.querySelector("[data-date-number]") ?? button,
            title: holidayText ? button.getAttribute("title") : null });
        }
        weeks.push(week);
        fragment.append(week);
      }
      authoredWeek.replaceWith(anchor, fragment);
    }
    if (panel) {
      panel.setAttribute("role", "group");
      panel.setAttribute("aria-labelledby", title.id);
    }
    syncYearRange();
    render();
    root.addEventListener("click", onClick);
    root.addEventListener("change", onChange);
    root.addEventListener("keydown", onKeydown);
    root.addEventListener("focusin", onFocusIn);
    if (grid && (options.wheel || options.swipe)) {
      releaseGestures = bindDateGestures(grid, {
        wheel: options.wheel, swipe: options.swipe, canBrowse: canGesture, generation: () => gestureGeneration,
        browse: (direction, event) => { browse(direction, event, grid.contains(document.activeElement)); }
      });
    }
  } catch (cause) {
    dispose();
    throw cause;
  }
  const update = (nextMode: DateMode, next: number | null, nextMin: number, nextMax: number): void => {
    const previousPanel = mode === "day" ? grid : panel;
    const wasFocused = previousPanel?.contains(document.activeElement) ?? false;
    revision++;
    gestureGeneration++;
    mode = nextMode;
    min = nextMin;
    max = nextMax;
    selected = next;
    focused = next ?? Math.max(min, Math.min(max, todayInMode(mode)));
    preferredMonthDay = preferredYearDay = undefined;
    syncYearRange();
    render(wasFocused);
  };
  const handle: DatePickerHandle = {
    value() { active(); return selected === null ? null : selectedText(selected); },
    setValue(value) {
      active();
      update(mode, checked(value), min, max);
    },
    focus,
    dispose
  };
  return {
    handle,
    configure(options: { mode?: DateMode; min?: string; max?: string; value?: unknown }): () => void {
      active();
      const nextMode = requireMode(options.mode === undefined ? mode : options.mode);
      checkMarkup(nextMode);
      const [nextMin, nextMax] = range(nextMode, options.min, options.max);
      const day = readValue(options.value, nextMode);
      update(nextMode, day !== null && day >= nextMin && day <= nextMax ? day : null, nextMin, nextMax);
      const target = focused, configured = revision;
      return () => { if (!disposed && configured === revision) focusDate(target); };
    }
  };
}
