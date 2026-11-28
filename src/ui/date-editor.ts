// SPDX-License-Identifier: Apache-2.0
import type { RowId } from "../data/index.js";
import { FrameworkError } from "../internal/framework-error.js";
import { mountDatePicker } from "./datepicker.js";
import { bindDialog } from "./dialog.js";

type DateEditorEvent = { readonly input: HTMLInputElement; readonly field: string; readonly rowId: RowId | null; readonly event: Event };
type DateSelectEvent = DateEditorEvent & { readonly value: string };
type DateHideEvent = DateEditorEvent & { readonly reason: "select" | "cancel" | "request" | "external" };

export interface DateEditorOptions {
  dialog: HTMLDialogElement;
  locale?: string;
  weekStartsOn?: 0 | 1;
  openOnFocus?: boolean;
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

type Opening = { target: DateEditorTarget; opener: HTMLElement; compact: boolean };

function error(code: string, message: string): FrameworkError {
  return new FrameworkError({ api: "dateEditor", code, message });
}

function allows(result: boolean | void): boolean {
  if (result !== undefined && typeof result !== "boolean") {
    throw error("DATE_EDITOR_HOOK", "Return a boolean or undefined from a date editor veto hook.");
  }
  return result !== false;
}

function fieldOptions(input: HTMLInputElement, raw: unknown) {
  const mode = input.getAttribute("data-date-raw");
  if (mode !== null && mode !== "iso" && !(mode === "compact" && input.type === "text")) {
    throw error("DATE_EDITOR_FIELD", "A date editor uses ISO date values or data-date-raw=compact on a text input.");
  }
  const compact = mode === "compact";
  const value = compact && typeof raw === "string"
    ? /^\d{8}$/.test(raw) ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}` : null
    : raw;
  return { compact, value,
    min: input.getAttribute("data-date-min") ?? (input.type === "date" ? input.min || undefined : undefined),
    max: input.getAttribute("data-date-max") ?? (input.type === "date" ? input.max || undefined : undefined) };
}

export function bindDateEditor(root: HTMLElement, options: DateEditorOptions,
  resolve: (source: HTMLElement, field?: string) => DateEditorTarget | undefined) {
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw error("DATE_EDITOR_OPTIONS", "Use an authored dialog and optional date editor settings.");
  }
  const { dialog, locale, weekStartsOn, openOnFocus = false, beforeShow, onShow, beforeSelect, onSelect, beforeHide, onHide } = options;
  if (typeof openOnFocus !== "boolean" || [beforeShow, onShow, beforeSelect, onSelect, beforeHide, onHide]
    .some(hook => hook !== undefined && typeof hook !== "function")) {
    throw error("DATE_EDITOR_OPTIONS", "Use a boolean openOnFocus and optional date editor hooks.");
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
  let picker: ReturnType<typeof mountDatePicker>;
  try { picker = mountDatePicker(calendar, { locale, weekStartsOn }, choose); }
  catch (cause) { visibility.dispose(); throw cause; }
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let opening: Opening | undefined;
  let busy = false;

  function available(target: DateEditorTarget): boolean {
    const { input } = target;
    return root.isConnected && dialog.isConnected && calendar.closest("dialog") === dialog &&
      root.contains(input) && !dialog.contains(input) && input.hasAttribute("data-date-input") &&
      (input.type === "date" || input.type === "text") && !input.readOnly &&
      !input.matches(":disabled") && !input.closest("[hidden], [inert]") && target.current();
  }

  function current(candidate: Opening): boolean {
    if (opening !== candidate || signal.aborted) return false;
    if (available(candidate.target)) return true;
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
    if (!target || !available(target)) return;
    if (event.cancelable) event.preventDefault();
    const candidate = { target, opener: source, compact: false };
    const detail = context(target, event);
    opening = candidate;
    busy = true;
    try {
      const permitted = allows(beforeShow?.(detail));
      if (!current(candidate) || !permitted) return;
      const settings = fieldOptions(target.input, target.read());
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

  function choose(value: string, event: Event): false | (() => void) {
    const candidate = opening;
    if (!candidate || busy || !current(candidate) || !dialog.open) return false;
    const detail = { ...context(candidate.target, event), value };
    busy = true;
    try {
      const permitted = allows(beforeSelect?.(detail));
      if (!current(candidate) || !permitted || !dialog.open) return false;
      candidate.target.enter(candidate.compact ? value.replaceAll("-", "") : value);
      if (!current(candidate) || !dialog.open) return false;
    } finally { busy = false; }
    return () => {
      if (!current(candidate) || !dialog.open) return;
      busy = true;
      try { onSelect?.(detail); }
      finally { busy = false; }
      if (current(candidate)) requestHide(candidate, event, "select");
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
