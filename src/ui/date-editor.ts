// SPDX-License-Identifier: Apache-2.0
import type { RowId } from "../data/index.js";
import { FrameworkError } from "../internal/framework-error.js";
import { mountDatePicker } from "./datepicker.js";
import type { DatePeriodChange, DatePickerOptions } from "./datepicker.js";
import { bindDialog } from "./dialog.js";

type DateEditorEvent = { readonly input: HTMLInputElement; readonly field: string; readonly rowId: RowId | null; readonly event: Event };
type DateSelectEvent = DateEditorEvent & { readonly value: string };
type DateHideEvent = DateEditorEvent & { readonly reason: "select" | "cancel" | "request" | "external" };

export interface DateEditorOptions extends Pick<DatePickerOptions, "locale" | "weekStartsOn" | "holidays" | "wheel" | "swipe"> {
  dialog: HTMLDialogElement;
  openOnFocus?: boolean;
  updateOnPeriod?: "year" | "month" | "both";
  onPeriodChange?: (context: DateEditorEvent & DatePeriodChange) => void;
  beforeShow?: (context: DateEditorEvent) => boolean | void;
  onShow?: (context: DateEditorEvent) => void;
  beforeSelect?: (context: DateSelectEvent) => boolean | void;
  onSelect?: (context: DateSelectEvent) => void;
  beforeHide?: (context: DateHideEvent) => boolean | void;
  onHide?: (context: DateHideEvent) => void;
}

export interface DateEditorTarget {
  readonly input: HTMLInputElement;
  readonly field: string;
  readonly rowId: RowId | null;
  read(): unknown;
  current(): boolean;
  enter(value: string): void;
}

type DateMode = "day" | "month";
type Opening = { target: DateEditorTarget; opener: HTMLElement; mode: DateMode; compact: boolean };

function error(code: string, message: string): FrameworkError {
  return new FrameworkError({ api: "dateEditor", code, message });
}

function allows(result: boolean | void): boolean {
  if (result !== undefined && typeof result !== "boolean") {
    throw error("DATE_EDITOR_HOOK", "Return a boolean or undefined from a date editor veto hook.");
  }
  return result !== false;
}

function nativeMonth(input: HTMLInputElement): boolean {
  return input.getAttribute("type")?.toLowerCase() === "month";
}

function modeOf(input: HTMLInputElement): DateMode | undefined {
  const marker = input.getAttribute("data-date-input");
  if (marker === null) return;
  if (nativeMonth(input)) return "month";
  if (input.type === "text") return marker === "month" ? "month" : "day";
  if (input.type === "date" && marker !== "month") return "day";
}

function fieldOptions(input: HTMLInputElement, mode: DateMode, raw: unknown) {
  const rawMode = input.getAttribute("data-date-raw");
  const native = input.type === "date" || nativeMonth(input);
  if (rawMode !== null && rawMode !== "iso" && !(rawMode === "compact" && !native && input.type === "text")) {
    throw error("DATE_EDITOR_FIELD", "Use an ISO period or data-date-raw=compact on a text input.");
  }
  const compact = rawMode === "compact";
  let value = raw;
  if (compact) {
    const pattern = mode === "month" ? /^\d{6}$/ : /^\d{8}$/;
    value = null;
    if (typeof raw === "string" && pattern.test(raw)) {
      const month = `${raw.slice(0, 4)}-${raw.slice(4, 6)}`;
      value = mode === "month" ? month : `${month}-${raw.slice(6, 8)}`;
    }
  }
  return { mode, compact, value,
    min: input.getAttribute("data-date-min") ?? (native ? input.min || undefined : undefined),
    max: input.getAttribute("data-date-max") ?? (native ? input.max || undefined : undefined) };
}

export function bindDateEditor(root: HTMLElement, options: DateEditorOptions,
  resolve: (source: HTMLElement, field?: string) => DateEditorTarget | undefined) {
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw error("DATE_EDITOR_OPTIONS", "Use an authored dialog and optional date editor settings.");
  }
  const { dialog, locale, weekStartsOn, holidays, wheel, swipe, updateOnPeriod, onPeriodChange,
    openOnFocus = false, beforeShow, onShow, beforeSelect, onSelect, beforeHide, onHide } = options;
  if (typeof openOnFocus !== "boolean" || [onPeriodChange, beforeShow, onShow, beforeSelect, onSelect, beforeHide, onHide]
    .some(hook => hook !== undefined && typeof hook !== "function")) {
    throw error("DATE_EDITOR_OPTIONS", "Use a boolean openOnFocus and optional date editor hooks.");
  }
  if (updateOnPeriod !== undefined && updateOnPeriod !== "year" && updateOnPeriod !== "month" && updateOnPeriod !== "both") {
    throw error("DATE_EDITOR_OPTIONS", "Use year, month or both for updateOnPeriod.");
  }
  if (!(dialog instanceof HTMLDialogElement) || dialog.ownerDocument !== root.ownerDocument) {
    throw error("DATE_EDITOR_DIALOG", "Use a dialog in the bound component's document.");
  }
  const owned = (marker: string) => [...dialog.querySelectorAll(`[${marker}]`)].filter(element => element.closest("dialog") === dialog);
  const calendars = owned("data-datepicker"), cancels = owned("data-date-cancel");
  const calendar = calendars[0], cancel = cancels[0];
  if (calendars.length !== 1 || !(calendar instanceof HTMLElement) || cancels.length > 1 ||
    cancel && (!(cancel instanceof HTMLButtonElement) || cancel.type !== "button")) {
    throw error("DATE_EDITOR_DIALOG", "Use one data-datepicker and at most one type=button data-date-cancel in the dialog.");
  }

  const visibility = bindDialog(dialog);
  const hasPanel = (selector: string) => [...calendar.querySelectorAll(selector)]
    .some(element => element.closest("[data-datepicker]") === calendar);
  const mode = !hasPanel("[data-date-grid]") && hasPanel("[data-date-months]") ? "month" : "day";
  let picker: ReturnType<typeof mountDatePicker>;
  try {
    picker = mountDatePicker(calendar, { locale, weekStartsOn, mode, holidays, wheel, swipe,
      onPeriodChange: onPeriodChange && observePeriod }, choose, updateOnPeriod && writePeriod);
  }
  catch (cause) { visibility.dispose(); throw cause; }
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let opening: Opening | undefined;
  let busy = false;

  function available(target: DateEditorTarget, mode: DateMode): boolean {
    const { input } = target;
    return root.isConnected && dialog.isConnected && calendar.closest("dialog") === dialog &&
      root.contains(input) && !dialog.contains(input) && modeOf(input) === mode && !input.readOnly &&
      !input.matches(":disabled") && !input.closest("[hidden], [inert]") && target.current();
  }

  function current(candidate: Opening): boolean {
    if (opening !== candidate || signal.aborted) return false;
    if (available(candidate.target, candidate.mode)) return true;
    retire();
    return false;
  }

  function retire(scope?: HTMLElement): boolean {
    if (!opening || scope && !scope.contains(opening.target.input)) return false;
    opening = undefined;
    dialog.removeEventListener("close", onClose);
    const wasBusy = busy;
    busy = true;
    try { visibility.hide(); }
    finally { busy = wasBusy; }
    return true;
  }

  function context({ input, field, rowId }: DateEditorTarget, event: Event): DateEditorEvent {
    return { input, field, rowId, event };
  }

  function show(source: HTMLElement, event: Event, field?: string): void {
    if (signal.aborted || opening || busy || dialog.open || event.defaultPrevented || !root.contains(source) || dialog.contains(source)) return;
    const target = resolve(source, field);
    const mode = target ? modeOf(target.input) : undefined;
    if (!target || !mode || !available(target, mode)) return;
    if (event.cancelable) event.preventDefault();
    const candidate = { target, opener: source, mode, compact: false };
    const detail = context(target, event);
    opening = candidate;
    busy = true;
    try {
      const permitted = allows(beforeShow?.(detail));
      if (!current(candidate) || !permitted) return;
      const settings = fieldOptions(target.input, mode, target.read());
      if (!current(candidate)) return;
      candidate.compact = settings.compact;
      const focusDate = picker.configure(settings);
      if (!current(candidate)) return;
      if (source.ownerDocument.activeElement !== source) source.focus({ preventScroll: true });
      if (!current(candidate)) return;
      visibility.show();
      if (!current(candidate) || !dialog.open) return;
      dialog.addEventListener("close", onClose);
      focusDate();
      if (current(candidate) && dialog.open) onShow?.(detail);
      current(candidate);
    } catch (cause) {
      if (opening === candidate) retire();
      throw cause;
    } finally {
      if (opening === candidate && !dialog.open) retire();
      busy = false;
    }
  }

  function finish(candidate: Opening, detail: DateHideEvent): void {
    dialog.removeEventListener("close", onClose);
    visibility.hide();
    if (current(candidate)) {
      opening = undefined;
      onHide?.(detail);
    }
  }

  function requestHide(candidate: Opening, event: Event, reason: DateHideEvent["reason"]): void {
    if (busy || !current(candidate) || !dialog.open) return;
    const detail = { ...context(candidate.target, event), reason };
    busy = true;
    try {
      const permitted = allows(beforeHide?.(detail));
      if (current(candidate) && permitted && dialog.open) finish(candidate, detail);
    } finally { busy = false; }
  }

  function observePeriod(change: DatePeriodChange): void {
    const candidate = opening;
    if (!candidate || busy || !current(candidate) || !dialog.open) return;
    busy = true;
    try { onPeriodChange?.({ ...context(candidate.target, change.event), ...change }); }
    finally { busy = false; }
    current(candidate);
  }

  function writePeriod({ previous, current: value, event }: DatePeriodChange, pickerCurrent: () => boolean) {
    const year = previous.slice(0, 4) !== value.slice(0, 4);
    const month = previous.slice(5, 7) !== value.slice(5, 7);
    if (!(updateOnPeriod === "both" || updateOnPeriod === "year" && year || updateOnPeriod === "month" && month)) return false;
    return choose(value, event, pickerCurrent, false);
  }

  function choose(value: string, event: Event, pickerCurrent: () => boolean, close = true): false | (() => void) {
    const candidate = opening;
    if (!candidate || busy || !current(candidate) || !pickerCurrent() || !dialog.open) return false;
    const detail = { ...context(candidate.target, event), value };
    busy = true;
    try {
      const permitted = allows(beforeSelect?.(detail));
      if (!current(candidate) || !permitted || !pickerCurrent() || !dialog.open) return false;
      candidate.target.enter(candidate.compact ? value.replaceAll("-", "") : value);
      if (!current(candidate) || !pickerCurrent() || !dialog.open) return false;
    } finally { busy = false; }
    return () => {
      if (!current(candidate) || !dialog.open) return;
      busy = true;
      try { onSelect?.(detail); }
      finally { busy = false; }
      if (close && current(candidate)) requestHide(candidate, event, "select");
    };
  }

  function onClose(event: Event): void {
    const candidate = opening;
    if (!candidate || event.target !== dialog || dialog.open || !current(candidate)) return;
    const wasBusy = busy;
    busy = true;
    try { finish(candidate, { ...context(candidate.target, event), reason: "external" }); }
    finally { busy = wasBusy; }
  }

  dialog.addEventListener("cancel", event => {
    if (!opening || event.target !== dialog || event.defaultPrevented) return;
    event.preventDefault();
    requestHide(opening, event, "request");
  }, { signal });
  cancel?.addEventListener("click", event => {
    if (!opening || event.defaultPrevented || cancel.closest("dialog") !== dialog) return;
    requestHide(opening, event, "cancel");
  }, { signal });

  root.addEventListener("click", event => {
    const button = event.target instanceof Element ? event.target.closest("button[data-date-open]") : null;
    if (!(button instanceof HTMLButtonElement) || button.type !== "button" || button.matches(":disabled")) return;
    show(button, event, button.getAttribute("data-date-open")?.trim() || undefined);
  }, { signal });
  root.addEventListener("keydown", event => {
    if (event.key !== "ArrowDown" || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target instanceof HTMLInputElement && event.target.hasAttribute("data-date-input")) show(event.target, event);
  }, { signal });
  if (openOnFocus) root.addEventListener("focusin", event => {
    if (event.target instanceof HTMLInputElement && event.target.hasAttribute("data-date-input")) show(event.target, event);
  }, { signal });

  return {
    focusedOpener() {
      return dialog.open && dialog.contains(dialog.ownerDocument.activeElement) ? opening?.opener : undefined;
    },
    focusAfterRetire(move: () => void) {
      const wasBusy = busy;
      busy = true;
      try { move(); }
      finally { busy = wasBusy; }
    },
    retire,
    dispose() {
      if (signal.aborted) return;
      lifetime.abort();
      try { retire(); }
      finally { try { picker.handle.dispose(); } finally { visibility.dispose(); } }
    }
  };
}
