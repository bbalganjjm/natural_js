// SPDX-License-Identifier: Apache-2.0
import { FrameworkError } from "../internal/framework-error.js";
import type { PageContext } from "../page/index.js";
import { bindButton } from "./button.js";
import type { ButtonHandle } from "./button.js";
import { restoreAttributes } from "./dom-state.js";
import { openModalPage } from "./popup.js";

type Result = Readonly<
  { action: "ok"; reason: "ok" } |
  { action: "cancel"; reason: "cancel" | "escape" | "backdrop" } |
  { action: "close"; reason: "api" | "native" }
>;
type Completion = { result: Result } | { cause: unknown };
type Control = HTMLButtonElement | HTMLInputElement | HTMLAnchorElement;

export interface AlertHandle {
  readonly ready: Promise<void>;
  readonly result: Promise<Result>;
  close(): Promise<boolean>;
  dispose(): Promise<void>;
}

function error(code: string, message: string, cause?: unknown): FrameworkError {
  return new FrameworkError({ api: "openAlert", code, message, cause });
}

function call<T, Output>(phase: string, hook: ((value: T) => Output) | undefined, value: T): Output | undefined {
  try {
    const returned = hook?.(value);
    if (returned && (typeof returned === "object" || typeof returned === "function") &&
        "then" in returned && typeof returned.then === "function") {
      void Promise.resolve(returned).catch(() => {});
      throw new TypeError("Alert hooks must finish synchronously.");
    }
    return returned;
  } catch (cause) {
    throw error("ALERT_HOOK", `Alert ${phase} failed.`, cause);
  }
}

export function openAlert(dialog: HTMLDialogElement, options: {
  message?: string;
  escape?: boolean;
  backdrop?: boolean;
  removeOnClose?: boolean;
  beforeOpen?: (dialog: HTMLDialogElement) => void;
  onOpen?: (dialog: HTMLDialogElement) => void;
  beforeClose?: (result: Result) => boolean | void;
  onClose?: (result: Result) => void;
} = {}): AlertHandle {
  if (!(dialog instanceof HTMLDialogElement) || !dialog.isConnected) {
    throw error("ALERT_HOST", "Alert requires a connected dialog.");
  }
  if (!(dialog.getAttribute("aria-label")?.trim() || dialog.getAttribute("aria-labelledby")?.trim())) {
    throw error("ALERT_MARKUP", "Give the Alert an authored aria-label or aria-labelledby.");
  }
  if (!options || typeof options !== "object" || Array.isArray(options)) throw error("ALERT_OPTIONS", "Alert options must be an object.");
  const { message, escape = true, backdrop = false, removeOnClose = false, beforeOpen, onOpen, beforeClose, onClose } = options;
  if (message !== undefined && typeof message !== "string" ||
      [escape, backdrop, removeOnClose].some(value => typeof value !== "boolean") ||
      [beforeOpen, onOpen, beforeClose, onClose].some(value => value !== undefined && typeof value !== "function")) {
    throw error("ALERT_OPTIONS", "Alert accepts text, boolean close policies and synchronous callbacks.");
  }
  const scoped = (marker: string) => [...dialog.querySelectorAll(`[${marker}]`)].filter(element => element.closest("dialog") === dialog);
  const ok = scoped("data-alert-ok"), cancels = scoped("data-alert-cancel"), messages = scoped("data-alert-message");
  const slot = messages[0];
  if (ok.length !== 1 || messages.length > 1 || message !== undefined && !slot ||
      slot && (!(slot instanceof HTMLElement) || slot.matches("script, style, template"))) {
    throw error("ALERT_MARKUP", "Alert needs one OK control and a single message slot when supplying text.");
  }
  const actions = new Map<Element, { control: Control; result: Result }>();
  const elements = [ok[0], ...cancels];
  for (const element of elements) {
    if (!(element instanceof HTMLButtonElement || element instanceof HTMLAnchorElement ||
        element instanceof HTMLInputElement && element.type === "button") ||
        elements.filter(other => other.contains(element) || element.contains(other)).length !== 1 ||
        messages.some(slot => slot.contains(element) || element.contains(slot))) {
      throw error("ALERT_MARKUP", "Alert needs distinct action controls and a separate message slot.");
    }
    const result: Result = element === ok[0] ? { action: "ok", reason: "ok" } : { action: "cancel", reason: "cancel" };
    actions.set(element, { control: element, result: Object.freeze(result) });
  }

  const listeners = new AbortController();
  const buttons = new Map<Element, ButtonHandle>();
  let restoreMarkup: (() => void) | undefined;
  let page: PageContext<undefined, Completion> | undefined;
  let activated = false, attempting = false, terminal = false, disposed = false, finished = false;
  let outsidePointer: number | undefined, outsideRelease = false;

  function live(): boolean {
    return activated && !terminal && !disposed && !finished && dialog.open && dialog.isConnected &&
      page !== undefined && !page.signal.aborted;
  }

  function request(candidate: Result): boolean {
    if (attempting || !live()) return false;
    attempting = true;
    try {
      const allowed = call("beforeClose", beforeClose, candidate);
      if (allowed !== undefined && typeof allowed !== "boolean") {
        throw error("ALERT_HOOK", "Alert beforeClose must return a boolean or undefined.");
      }
      if (allowed === false || !live()) return false;
      terminal = true;
      page!.output({ result: candidate });
      return true;
    } catch (cause) {
      if (live()) {
        terminal = true;
        page!.output({ cause });
      }
      return false;
    } finally { attempting = false; }
  }

  function outside(event: MouseEvent): boolean {
    const bounds = dialog.getBoundingClientRect();
    return event.target === dialog && (event.clientX < bounds.left || event.clientX >= bounds.right ||
      event.clientY < bounds.top || event.clientY >= bounds.bottom);
  }

  function click(event: MouseEvent): void {
    const releasedOutside = event.isTrusted && outsideRelease;
    if (event.isTrusted) outsideRelease = false;
    const target = event.target;
    if (event.defaultPrevented || !(target instanceof Element) || target.closest("dialog") !== dialog) return;
    if (backdrop && releasedOutside && event.button === 0 && outside(event)) {
      event.preventDefault();
      request(Object.freeze({ action: "cancel", reason: "backdrop" }));
      return;
    }
    const control = target.closest("[data-alert-ok], [data-alert-cancel]");
    const action = control && actions.get(control);
    if (!action) return;
    event.preventDefault();
    if (!live() || buttons.get(action.control)?.disabled()) return;
    request(action.result);
  }

  function restore(): void {
    listeners.abort();
    restoreMarkup?.();
    restoreMarkup = undefined;
    buttons.clear();
    page = undefined;
  }

  const modal = (() => {
    try {
      return openModalPage<undefined, Completion>(dialog, {
        view: dialog,
        controller(context) {
          page = context;
          return {
            init() {
              for (const { control } of actions.values()) {
                if (!dialog.contains(control) || control.closest("dialog") !== dialog) {
                  throw error("ALERT_MARKUP", "Alert controls must remain inside the dialog.");
                }
                const button = bindButton(control);
                buttons.set(control, button);
                context.own(button.dispose);
              }
            },
            activate() { call("onOpen", onOpen, dialog); }
          };
        }
      }, undefined, {
        host: dialog,
        beforeShow() {
          call("beforeOpen", beforeOpen, dialog);
          if (message !== undefined && slot.closest("dialog") !== dialog) {
            throw error("ALERT_MARKUP", "The Alert message slot must remain inside the dialog.");
          }
          const nodes = message === undefined ? [] : [...slot.childNodes];
          const restoreClosedBy = restoreAttributes(dialog, ["closedby"]);
          restoreMarkup = () => {
            if (message !== undefined) slot.replaceChildren(...nodes);
            restoreClosedBy();
          };
          if (message !== undefined) slot.textContent = message;
          dialog.setAttribute("closedby", "closerequest");
          const { signal } = listeners;
          dialog.addEventListener("click", click, { signal });
          dialog.addEventListener("cancel", event => {
            if (event.target !== dialog || event.defaultPrevented) return;
            event.preventDefault();
            if (escape) request(Object.freeze({ action: "cancel", reason: "escape" }));
          }, { signal });
          if (backdrop) {
            dialog.addEventListener("pointerdown", event => {
              outsideRelease = false;
              outsidePointer = event.isPrimary && event.button === 0 && outside(event) ? event.pointerId : undefined;
            }, { signal });
            dialog.addEventListener("pointerup", event => {
              outsideRelease = outsidePointer === event.pointerId && event.button === 0 && outside(event);
              outsidePointer = undefined;
            }, { signal });
            dialog.addEventListener("pointercancel", () => { outsidePointer = undefined; outsideRelease = false; }, { signal });
          }
        },
        afterCleanup(end) {
          finished = true;
          restore();
          if (removeOnClose && (end.kind === "close" || end.kind === "output" && "result" in end.value)) dialog.remove();
        }
      });
    } catch (cause) {
      restore();
      throw cause;
    }
  })();

  const ready = modal.ready.then(() => { activated = true; });
  const result = modal.result.then(completion => {
    if (completion && "cause" in completion) throw completion.cause;
    const outcome = completion?.result ?? Object.freeze({ action: "close", reason: "native" } as const);
    call("onClose", onClose, outcome);
    return outcome;
  });
  void ready.catch(() => {});
  void result.catch(() => {});

  return {
    ready,
    result,
    async close() {
      if (terminal || disposed || finished) return false;
      await ready;
      const accepted = request(Object.freeze({ action: "close", reason: "api" }));
      if (terminal) await result;
      return accepted;
    },
    async dispose() {
      disposed = true;
      await modal.dispose();
      await result.catch(() => {});
    }
  };
}
