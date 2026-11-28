// SPDX-License-Identifier: Apache-2.0
import { FrameworkError } from "../internal/framework-error.js";
import { dialogOwners, returnDialogFocus, trapDialogTab } from "./dialog-dom.js";
import { bindScrollBoundary, restoreAttributes } from "./dom-state.js";

export interface DialogHandle {
  show(): void;
  hide(): void;
  dispose(): void;
}

function error(code: string, message: string, cause?: unknown): FrameworkError {
  return new FrameworkError({ api: "bindDialog", code, message, cause });
}

function marker(dialog: HTMLDialogElement, name: string): HTMLElement | undefined {
  const elements = [...dialog.querySelectorAll(`[${name}]`)].filter(element => element.closest("dialog") === dialog);
  if (elements.length > 1) throw error("DIALOG_MARKUP", `Use at most one ${name} in the dialog.`);
  const element = elements[0];
  if (element && !(element instanceof HTMLElement)) throw error("DIALOG_MARKUP", `Use an HTML element for ${name}.`);
  return element;
}

function ownedStyle(element: HTMLElement, property: string) {
  const original = element.getAttribute("style");
  const value = element.style.getPropertyValue(property), priority = element.style.getPropertyPriority(property);
  const restore = restoreAttributes(element, ["style"]);
  let installed = original, authorChanged = false;
  return {
    set(value: string, precedence = priority) {
      authorChanged ||= element.getAttribute("style") !== installed;
      element.style.setProperty(property, value, precedence);
      installed = element.getAttribute("style");
    },
    restore() {
      authorChanged ||= element.getAttribute("style") !== installed;
      if (!authorChanged) restore();
      else if (value) element.style.setProperty(property, value, priority);
      else {
        element.style.removeProperty(property);
        if (original === null && !element.getAttribute("style")) element.removeAttribute("style");
      }
      installed = element.getAttribute("style");
    }
  };
}

function dialogMovement(dialog: HTMLDialogElement, grip: HTMLButtonElement) {
  const document = dialog.ownerDocument, view = document.defaultView!;
  const translate = ownedStyle(dialog, "translate"), touch = ownedStyle(grip, "touch-action");
  const restoreKeys = restoreAttributes(grip, ["aria-keyshortcuts"]);
  touch.set("none");
  grip.setAttribute("aria-keyshortcuts", "ArrowUp ArrowDown ArrowLeft ArrowRight Shift+ArrowUp Shift+ArrowDown Shift+ArrowLeft Shift+ArrowRight");
  let x = 0, y = 0, baseX = 0, baseY = 0;

  function move(nextX: number, nextY: number): void {
    const bounds = dialog.getBoundingClientRect(), handle = grip.getBoundingClientRect();
    const width = document.documentElement.clientWidth, height = document.documentElement.clientHeight;
    const horizontal = bounds.width <= width ? bounds : handle;
    const vertical = bounds.height <= height ? bounds : handle;
    const clamp = (change: number, start: number, end: number, limit: number) =>
      Math.max(-start, Math.min(limit - end, change));
    x += clamp(nextX - x, horizontal.left, horizontal.right, width);
    y += clamp(nextY - y, vertical.top, vertical.bottom, height);
    translate.set(`${baseX + x}px ${baseY + y}px`, "important");
  }

  return {
    start(signal: AbortSignal) {
      translate.restore();
      const authored = dialog.getBoundingClientRect();
      translate.set("0px 0px", "important");
      const origin = dialog.getBoundingClientRect(), retainedX = x, retainedY = y;
      baseX = authored.left - origin.left;
      baseY = authored.top - origin.top;
      x = y = 0;
      translate.set(`${baseX}px ${baseY}px`, "important");
      move(retainedX, retainedY);

      let drag: { id: number; clientX: number; clientY: number; x: number; y: number } | undefined;
      let frame = 0;
      const clearFrame = () => { view.cancelAnimationFrame(frame); frame = 0; };
      function end(cancel: boolean, event?: PointerEvent): void {
        if (!drag || event && event.pointerId !== drag.id) return;
        const start = drag;
        drag = undefined;
        clearFrame();
        if (cancel) {
          if (dialog.open && dialog.isConnected) move(start.x, start.y);
          else { x = start.x; y = start.y; }
        } else if (event) move(start.x + event.clientX - start.clientX, start.y + event.clientY - start.clientY);
        if (grip.hasPointerCapture(start.id)) grip.releasePointerCapture(start.id);
      }
      grip.addEventListener("pointerdown", event => {
        if (event.defaultPrevented || !event.isTrusted || !event.isPrimary || event.button !== 0 || drag) return;
        event.preventDefault();
        grip.focus({ preventScroll: true });
        if (signal.aborted) return;
        drag = { id: event.pointerId, clientX: event.clientX, clientY: event.clientY, x, y };
        try { grip.setPointerCapture(event.pointerId); } catch { /* Document listeners still track the pointer. */ }
      }, { signal });
      document.addEventListener("pointermove", event => {
        if (!drag || event.pointerId !== drag.id) return;
        if (event.pointerType === "mouse" && !(event.buttons & 1)) { end(true, event); return; }
        clearFrame();
        const { x, y, clientX, clientY } = drag;
        frame = view.requestAnimationFrame(() => move(x + event.clientX - clientX, y + event.clientY - clientY));
      }, { signal });
      document.addEventListener("pointerup", event => end(false, event), { signal });
      document.addEventListener("pointercancel", event => end(true, event), { signal });
      grip.addEventListener("lostpointercapture", event => end(true, event), { signal });
      grip.addEventListener("keydown", event => {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
        const step = event.shiftKey ? 1 : 10;
        const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
        const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
        if (!dx && !dy) return;
        event.preventDefault();
        move(x + dx, y + dy);
      }, { signal });
      const resize = () => { if (dialog.open && dialog.isConnected) move(x, y); };
      const observer = new ResizeObserver(resize);
      observer.observe(dialog);
      observer.observe(grip);
      view.addEventListener("resize", resize, { signal });
      signal.addEventListener("abort", () => {
        observer.disconnect();
        end(true);
      }, { once: true });
      return () => {
        if (!drag) return false;
        end(true);
        return true;
      };
    },
    dispose() {
      translate.restore();
      touch.restore();
      restoreKeys();
    }
  };
}

export function bindDialog(dialog: HTMLDialogElement, options: { modal?: boolean; escape?: boolean } = {}): DialogHandle {
  if (!(dialog instanceof HTMLDialogElement) || !dialog.isConnected) {
    throw error("DIALOG_HOST", "Dialog requires a connected dialog element.");
  }
  if (dialog.open || dialogOwners.has(dialog)) throw error("DIALOG_ACTIVE", "Dialog is already in use.");
  if (!(dialog.getAttribute("aria-label")?.trim() || dialog.getAttribute("aria-labelledby")?.trim())) {
    throw error("DIALOG_MARKUP", "Give the dialog an authored aria-label or aria-labelledby.");
  }
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw error("DIALOG_OPTIONS", "Dialog options must be an object.");
  }
  const { modal = true, escape = true } = options;
  if (typeof modal !== "boolean" || typeof escape !== "boolean") {
    throw error("DIALOG_OPTIONS", "Dialog modal and escape options must be boolean.");
  }
  const grip = marker(dialog, "data-dialog-move"), scroll = marker(dialog, "data-dialog-scroll");
  if (grip && (!(grip instanceof HTMLButtonElement) || grip.getAttribute("type")?.toLowerCase() !== "button" ||
      grip.matches(":disabled") || grip.tabIndex < 0 ||
      !(grip.getAttribute("aria-label")?.trim() || grip.getAttribute("aria-labelledby")?.trim() || grip.textContent?.trim()))) {
    throw error("DIALOG_MARKUP", "Use a named, focusable button[type=button] for data-dialog-move.");
  }
  if (scroll?.matches("dialog, script, style, template")) {
    throw error("DIALOG_MARKUP", "Use an authored scroll region for data-dialog-scroll.");
  }
  if (dialog.open || dialogOwners.has(dialog)) throw error("DIALOG_ACTIVE", "Dialog is already in use.");

  const document = dialog.ownerDocument;
  const movement = grip ? dialogMovement(dialog, grip) : undefined;
  const restoreClosePolicy = restoreAttributes(dialog, ["closedby"]);
  let disposed = false;
  let opening: { resources: AbortController; restoreFocus: () => void; hadFocus: boolean } | undefined;
  dialogOwners.add(dialog);
  dialog.setAttribute("closedby", "closerequest");

  function focusedInside(): boolean { return dialog.contains(document.activeElement); }
  const scoped = () => (!grip || grip.closest("dialog") === dialog) && (!scroll || scroll.closest("dialog") === dialog);

  function finish(close: boolean): void {
    const current = opening;
    const restore = current && (modal || (close ? focusedInside() : current.hadFocus && document.activeElement === document.body));
    opening = undefined;
    current?.resources.abort();
    if (disposed) {
      movement?.dispose();
      restoreClosePolicy();
      dialogOwners.delete(dialog);
    }
    if (close && current && dialog.open) dialog.close();
    if (restore && !opening && !dialog.open && (!disposed || !dialogOwners.has(dialog))) current.restoreFocus();
  }

  function show(): void {
    if (disposed) throw error("DIALOG_DISPOSED", "Dialog binding has been disposed.");
    if (opening && dialog.open) return;
    finish(false);
    if (opening || disposed) return;
    if (!dialog.isConnected) throw error("DIALOG_HOST", "Connect the dialog before showing it.");
    if (!scoped()) throw error("DIALOG_MARKUP", "Keep dialog controls and the scroll region inside their dialog.");
    if (dialog.open) throw error("DIALOG_ACTIVE", "Show the dialog through its binding.");
    const resources = new AbortController(), { signal } = resources;
    const current = { resources, restoreFocus: returnDialogFocus(dialog), hadFocus: false };
    opening = current;
    dialog.addEventListener("beforetoggle", event => {
      if ((event as ToggleEvent).newState === "closed") current.hadFocus = focusedInside();
    }, { signal });
    dialog.addEventListener("close", () => { if (opening === current && !dialog.open) finish(false); }, { signal });
    dialog.addEventListener("cancel", event => { if (!escape) event.preventDefault(); }, { signal });
    let cancelDrag: (() => boolean) | undefined;
    dialog.addEventListener("keydown", event => {
      if (event.defaultPrevented) return;
      if (event.key === "Escape" && event.target instanceof Element && event.target.closest("dialog[open]") === dialog) {
        if (cancelDrag?.()) event.preventDefault();
        else if (!modal && escape) {
          event.preventDefault();
          dialog.requestClose();
        }
      }
      if (modal) trapDialogTab(dialog, event);
    }, { signal });
    try {
      if (modal) dialog.showModal();
      else dialog.show();
      if (opening !== current) return;
      if (!dialog.open) throw error("DIALOG_OPEN", "Dialog opening was prevented.");
      if (!dialog.isConnected || !scoped()) { finish(true); return; }
      const observer = new MutationObserver(() => {
        if (opening !== current) return;
        if (!dialog.isConnected || !scoped()) finish(true);
        else if (!dialog.open) finish(false);
      });
      observer.observe(document, { subtree: true, childList: true });
      observer.observe(dialog, { attributes: true, attributeFilter: ["open"] });
      signal.addEventListener("abort", () => observer.disconnect(), { once: true });
      if (scroll) signal.addEventListener("abort", bindScrollBoundary(scroll), { once: true });
      cancelDrag = movement?.start(signal);
    } catch (cause) {
      if (opening === current) finish(true);
      if (cause instanceof FrameworkError) throw cause;
      throw error("DIALOG_OPEN", "Dialog could not open.", cause);
    }
  }

  return {
    show,
    hide() { if (!disposed) finish(true); },
    dispose() {
      if (disposed) return;
      disposed = true;
      finish(true);
    }
  };
}
