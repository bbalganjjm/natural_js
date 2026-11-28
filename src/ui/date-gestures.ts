// SPDX-License-Identifier: Apache-2.0
import { restoreAttributes } from "./dom-state.js";

type Direction = -1 | 1;

export function bindDateGestures(grid: HTMLTableElement, options: {
  wheel?: boolean;
  swipe?: boolean;
  canBrowse: (direction: Direction) => boolean;
  browse: (direction: Direction, event: Event) => void;
  generation: () => number;
}): () => void {
  const { canBrowse, browse, generation } = options;
  const owner = new AbortController(), { signal } = owner;
  const active = () => !signal.aborted && grid.isConnected && !grid.closest("[hidden], [inert], dialog:not([open])");
  let finishTouch: (() => void) | undefined;
  let restoreTouch: (() => void) | undefined;
  let blockedClick: { id: number; at: number } | undefined;
  if (options.wheel) {
    let last = -Infinity;
    grid.addEventListener("wheel", event => {
      if (event.defaultPrevented || !event.cancelable || event.ctrlKey || event.metaKey || event.shiftKey ||
          Math.abs(event.deltaY) <= Math.abs(event.deltaX) || !active()) return;
      const direction = event.deltaY > 0 ? 1 : -1;
      const now = performance.now();
      if (!canBrowse(direction) || now - last < 120) return;
      last = now;
      event.preventDefault();
      browse(direction, event);
    }, { passive: false, signal });
  }
  if (options.swipe) {
    const document = grid.ownerDocument;
    const property = "touch-action", installedValue = "pan-y pinch-zoom";
    const value = grid.style.getPropertyValue(property), priority = grid.style.getPropertyPriority(property);
    const restore = restoreAttributes(grid, ["style"]);
    grid.style.setProperty(property, installedValue, priority);
    const installed = grid.getAttribute("style");
    restoreTouch = () => {
      if (grid.getAttribute("style") === installed) restore();
      else if (grid.style.getPropertyValue(property) === installedValue && grid.style.getPropertyPriority(property) === priority) {
        if (value) grid.style.setProperty(property, value, priority);
        else grid.style.removeProperty(property);
      }
    };
    grid.addEventListener("pointerdown", event => {
      blockedClick = undefined;
      if (event.defaultPrevented || event.pointerType !== "touch" || !event.isPrimary || !active()) return;
      finishTouch?.();
      const gesture = new AbortController(), { pointerId, clientX, clientY } = event, version = generation();
      const finish = () => { gesture.abort(); finishTouch = undefined; };
      finishTouch = finish;
      const listening = { capture: true, signal: gesture.signal };
      document.addEventListener("pointerdown", other => { if (other.pointerType === "touch") finish(); }, listening);
      document.addEventListener("pointermove", move => {
        if (move.pointerId !== pointerId) return;
        const horizontal = Math.abs(move.clientX - clientX), vertical = Math.abs(move.clientY - clientY);
        if (vertical > 12 && vertical > horizontal * 1.25) finish();
      }, listening);
      document.addEventListener("pointercancel", cancel => { if (cancel.pointerId === pointerId) finish(); }, listening);
      document.defaultView?.addEventListener("blur", finish, { signal: gesture.signal });
      document.addEventListener("pointerup", up => {
        if (up.pointerId !== pointerId) return;
        finish();
        const x = up.clientX - clientX, y = up.clientY - clientY;
        if (Math.abs(x) < 36 || Math.abs(x) <= Math.abs(y) * 1.25) return;
        blockedClick = { id: pointerId, at: performance.now() };
        const direction = x < 0 ? 1 : -1;
        if (active() && version === generation() && canBrowse(direction)) browse(direction, up);
      }, listening);
    }, { signal });
    grid.addEventListener("click", event => {
      if (!blockedClick || !event.isTrusted || !event.detail || performance.now() - blockedClick.at > 500 ||
          "pointerId" in event && event.pointerId !== blockedClick.id) return;
      blockedClick = undefined;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, { capture: true, signal });
  }
  return () => {
    owner.abort();
    finishTouch?.();
    restoreTouch?.();
  };
}
