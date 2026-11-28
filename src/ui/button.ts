// SPDX-License-Identifier: Apache-2.0
import { FrameworkError } from "../internal/framework-error.js";
import { restoreAttributes } from "./dom-state.js";

type ButtonElement = HTMLButtonElement | HTMLInputElement | HTMLAnchorElement;

interface Creation<T extends ButtonElement> {
  readonly element: T;
  own(cleanup: () => void): void;
}

export interface ButtonHandle {
  disabled(): boolean;
  setDisabled(disabled: boolean): void;
  dispose(): void;
}

const bound = new WeakSet<ButtonElement>();
const mouseActions = ["click", "auxclick", "dblclick", "mousedown", "mouseup"] as const;
const activations = [...mouseActions, "pointerdown", "pointerup",
  "touchstart", "touchend", "keydown", "keypress", "keyup"] as const;

function error(code: string, message: string, cause?: unknown): FrameworkError {
  return new FrameworkError({ api: "bindButton", code, message, cause });
}

function synchronous(value: unknown): void {
  if (value && (typeof value === "object" || typeof value === "function") && "then" in value && typeof value.then === "function") {
    void Promise.resolve(value).catch(() => {});
    throw new TypeError("Button setup and cleanup must finish synchronously.");
  }
}

export function bindButton<T extends ButtonElement>(element: T, options: {
  disabled?: boolean;
  beforeCreate?: (creation: Creation<T>) => void;
  onCreate?: (creation: Creation<T> & { readonly handle: ButtonHandle }) => void;
} = {}): ButtonHandle {
  const view = element?.ownerDocument?.defaultView;
  if (!view || !(element instanceof view.HTMLButtonElement || element instanceof view.HTMLAnchorElement ||
      element instanceof view.HTMLInputElement && element.type === "button")) {
    throw error("BUTTON_ELEMENT", "Bind an HTML button, input type=button or anchor.");
  }
  if (bound.has(element)) throw error("BUTTON_OWNED", "This Button is already bound.");
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw error("BUTTON_OPTIONS", "Button options must be an object.");
  }
  const { disabled: initial, beforeCreate, onCreate } = options;
  if (initial !== undefined && typeof initial !== "boolean" ||
      beforeCreate !== undefined && typeof beforeCreate !== "function" || onCreate !== undefined && typeof onCreate !== "function") {
    throw error("BUTTON_OPTIONS", "Button accepts a boolean disabled option and synchronous creation hooks.");
  }
  const anchor = element instanceof view.HTMLAnchorElement ? element : null;
  const native = element instanceof view.HTMLButtonElement || element instanceof view.HTMLInputElement ? element : null;
  const listeners = new view.AbortController();
  const cleanups: (() => void)[] = [];
  let restoreAnchor: (() => void) | undefined;
  let disposed = false, disabled = false, space = false;

  function active(): void {
    if (disposed) throw error("BUTTON_DISPOSED", "This Button has been disposed.");
  }

  function blocked(): boolean {
    return disabled || Boolean(native?.matches(":disabled")) ||
      Boolean(element.closest('[hidden], [inert], [aria-disabled="true"]'));
  }

  function setDisabled(value: boolean): void {
    active();
    if (typeof value !== "boolean") throw error("BUTTON_OPTIONS", "Button needs a boolean disabled state.");
    disabled = value;
    if (value) space = false;
    if (native && native.disabled !== value) native.disabled = value;
    if (!anchor) return;
    if (value) {
      restoreAnchor ??= restoreAttributes(anchor, ["href", "role", "tabindex", "aria-disabled"]);
      if (!anchor.hasAttribute("role")) anchor.setAttribute("role", anchor.hasAttribute("href") ? "link" : "button");
      anchor.removeAttribute("href");
      anchor.setAttribute("aria-disabled", "true");
      anchor.tabIndex = -1;
    } else {
      restoreAnchor?.();
      restoreAnchor = undefined;
      if (anchor.getAttribute("aria-disabled") === "true") anchor.removeAttribute("aria-disabled");
    }
  }

  function guard(event: Event): void {
    if (("key" in event && event.key !== "Enter" && event.key !== " ") || !blocked()) return;
    space = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function guardChild(event: Event): void {
    if (element.contains(event.currentTarget as Node)) guard(event);
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.target !== anchor || event.defaultPrevented || blocked() || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === " ") {
      event.preventDefault();
      if (!event.repeat) space = true;
    } else if (event.key === "Enter" && anchor && !anchor.hasAttribute("href")) {
      event.preventDefault();
      if (!event.repeat) anchor.click();
    }
  }

  function onKeyUp(event: KeyboardEvent): void {
    if (event.key !== " " || !space) return;
    space = false;
    if (event.target !== anchor || event.defaultPrevented || blocked() || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    anchor?.click();
  }

  function runHook<Context>(phase: string, hook: ((context: Context & Creation<T>) => void) | undefined, context: Context): void {
    if (!hook) return;
    let open = true;
    function own(cleanup: () => void): void {
      if (!open || disposed || typeof cleanup !== "function") throw error("BUTTON_HOOK", "Register cleanup synchronously during a creation hook.");
      cleanups.push(cleanup);
    }
    try { synchronous(hook({ ...context, element, own })); }
    catch (cause) {
      if (cause instanceof FrameworkError && cause.api === "bindButton") throw cause;
      throw error("BUTTON_HOOK", `Button ${phase} failed.`, cause);
    } finally { open = false; }
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    space = false;
    listeners.abort();
    let failure: { cause: unknown } | undefined;
    for (const cleanup of cleanups.reverse()) {
      try { synchronous(cleanup()); } catch (cause) { failure ??= { cause }; }
    }
    cleanups.length = 0;
    bound.delete(element);
    if (failure) throw error("BUTTON_CLEANUP", "Button cleanup failed.", failure.cause);
  }

  const handle: ButtonHandle = {
    disabled() { active(); return blocked(); },
    setDisabled,
    dispose
  };
  if (bound.has(element)) throw error("BUTTON_OWNED", "This Button is already bound.");
  bound.add(element);
  try {
    runHook("beforeCreate", beforeCreate, {});
    const restore = restoreAttributes(element, anchor ? ["role", "tabindex", "aria-disabled"] : ["disabled"]);
    cleanups.push(() => { restoreAnchor?.(); restore(); });
    const authoredRole = anchor?.getAttribute("role");
    const withoutHref = anchor && !anchor.hasAttribute("href");
    const command = authoredRole === "button" || withoutHref && !authoredRole;
    if (withoutHref && command) {
      if (!authoredRole) anchor.setAttribute("role", "button");
      if (!anchor.hasAttribute("tabindex")) anchor.tabIndex = 0;
    }
    setDisabled(initial ?? (native ? native.disabled : anchor?.getAttribute("aria-disabled") === "true"));
    const { signal } = listeners;
    const capture = { capture: true, passive: false, signal };
    for (const type of activations) element.addEventListener(type, guard, capture);
    if (native instanceof view.HTMLButtonElement) {
      // A trusted mouse event can reach a child of a disabled button without including the button in its path.
      const children = new Set<Element>();
      const releaseChild = (child: Element) => {
        for (const type of mouseActions) child.removeEventListener(type, guardChild, true);
        children.delete(child);
      };
      const syncChildren = () => {
        for (const child of children) if (!native.contains(child)) releaseChild(child);
        for (const child of native.querySelectorAll("*")) if (!children.has(child)) {
          for (const type of mouseActions) child.addEventListener(type, guardChild, true);
          children.add(child);
        }
      };
      const observer = new view.MutationObserver(syncChildren);
      syncChildren();
      observer.observe(native, { childList: true, subtree: true });
      cleanups.push(() => {
        observer.disconnect();
        for (const child of children) releaseChild(child);
      });
    }
    if (anchor && command) {
      anchor.addEventListener("keydown", onKeyDown, { signal });
      anchor.addEventListener("keyup", onKeyUp, { signal });
      anchor.addEventListener("blur", () => { space = false; }, { signal });
    }
    runHook("onCreate", onCreate, { handle });
    active();
    return handle;
  } catch (cause) {
    try { dispose(); } catch { /* Preserve the setup failure. */ }
    throw cause;
  }
}
