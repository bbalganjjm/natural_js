// SPDX-License-Identifier: Apache-2.0
import { FrameworkError } from "../internal/framework-error.js";
import { restoreAttributes } from "./dom-state.js";

export function bindTabScroll(root: HTMLElement, list: HTMLElement, buttons: readonly HTMLButtonElement[], items = list) {
  const scope = "[data-tabs], [data-documents]";
  const documentTabs = root.matches("[data-documents]");
  const owned = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)]
    .filter(element => element.closest(scope) === root);
  const ports = owned("[data-tab-scroll]"), firsts = owned("[data-tab-first]"), lasts = owned("[data-tab-last]");
  if (!ports.length && !firsts.length && !lasts.length) return;
  const [port] = ports, [first] = firsts, [last] = lasts;
  const edge = (element: HTMLElement | undefined): element is HTMLButtonElement =>
    element instanceof HTMLButtonElement && element.type === "button" && !port.contains(element) &&
    Boolean(element.getAttribute("aria-label")?.trim() || element.getAttribute("aria-labelledby")?.trim() ||
      element.textContent?.trim());
  if (ports.length !== 1 || !port.contains(list) || !port.contains(items) || firsts.length !== lasts.length || firsts.length > 1 ||
      (firsts.length === 1 && (!edge(first) || !edge(last) || first === last))) {
    throw new FrameworkError({ api: documentTabs ? "bindDocuments" : "bindTabs",
      code: documentTabs ? "DOCUMENT_MARKUP" : "TAB_MARKUP",
      message: "Use one tab scroll region and optional paired, named scroll buttons outside it." });
  }
  const document = root.ownerDocument, view = document.defaultView!;
  const owner = new AbortController(), { signal } = owner;
  const restore = first && last ? [restoreAttributes(first, ["aria-disabled"]), restoreAttributes(last, ["aria-disabled"])] : [];
  let cancelDrag: (() => void) | undefined;
  let blockedClick: number | undefined;

  function axis() {
    const vertical = list.getAttribute("aria-orientation") === "vertical";
    const style = view.getComputedStyle(port);
    const size = vertical ? port.clientHeight : port.clientWidth;
    const overflow = vertical ? style.overflowY : style.overflowX;
    const extent = vertical ? port.scrollHeight : port.scrollWidth;
    const max = size && (overflow === "auto" || overflow === "scroll" || overflow === "hidden") ?
      Math.max(0, extent - size) : 0;
    const sign = vertical || style.direction !== "rtl" ? 1 : -1;
    const offset = vertical ? port.scrollTop : port.scrollLeft;
    return { vertical, style, size, max, sign, offset };
  }

  function update(): void {
    if (signal.aborted || !first || !last) return;
    const { offset, sign, max } = axis();
    first.setAttribute("aria-disabled", String(first.matches(":disabled") || sign * offset < 0.5));
    last.setAttribute("aria-disabled", String(last.matches(":disabled") || max - sign * offset < 0.5));
  }

  function scroll(vertical: boolean, offset: number): void {
    if (vertical) port.scrollTo({ top: offset, behavior: "instant" });
    else port.scrollTo({ left: offset, behavior: "instant" });
    update();
  }

  function reveal(button: HTMLButtonElement): void {
    if (signal.aborted || !port.contains(button) || !button.getClientRects().length) return;
    const { vertical, style, size, max, offset } = axis();
    if (!max) return;
    const outer = port.getBoundingClientRect(), item = button.getBoundingClientRect();
    const itemStyle = view.getComputedStyle(button);
    const padding = (value: string) => (Number.parseFloat(value) || 0) * (value.endsWith("%") ? size / 100 : 1);
    const padStart = padding(vertical ? style.scrollPaddingTop : style.scrollPaddingLeft);
    const padEnd = padding(vertical ? style.scrollPaddingBottom : style.scrollPaddingRight);
    const marginStart = Number.parseFloat(vertical ? itemStyle.scrollMarginTop : itemStyle.scrollMarginLeft) || 0;
    const marginEnd = Number.parseFloat(vertical ? itemStyle.scrollMarginBottom : itemStyle.scrollMarginRight) || 0;
    const start = vertical ? outer.top + port.clientTop : outer.left + port.clientLeft;
    const before = (vertical ? item.top : item.left) - marginStart - start - padStart;
    const after = (vertical ? item.bottom : item.right) + marginEnd - start - size + padEnd;
    if ((before < 0) === (after > 0)) return;
    const fits = after - before <= 0;
    scroll(vertical, offset + ((before < 0) === fits ? before : after));
  }

  function jump(event: MouseEvent, lastEdge: boolean): void {
    if (event.defaultPrevented) return;
    event.preventDefault();
    const control = lastEdge ? last! : first!;
    const { vertical, sign, max, offset } = axis();
    const target = lastEdge ? sign * max : 0;
    if (!control.matches(":disabled") && Math.abs(target - offset) >= 0.5) scroll(vertical, target);
  }

  first?.addEventListener("click", event => jump(event, false), { signal });
  last?.addEventListener("click", event => jump(event, true), { signal });
  port.addEventListener("scroll", update, { signal, passive: true });
  const observer = new ResizeObserver(update);
  observer.observe(port);
  if (list !== port) observer.observe(list);
  if (items !== list && items !== port) observer.observe(items);
  for (const button of buttons) observer.observe(button);

  port.addEventListener("pointerdown", event => {
    if (!event.isPrimary) return;
    blockedClick = undefined;
    cancelDrag?.();
    if (event.defaultPrevented || event.pointerType !== "mouse" || event.button !== 0 ||
        !(event.target instanceof Element) || event.target.closest(scope) !== root) return;
    const { vertical, offset, max } = axis();
    if (!max) return;
    const { pointerId } = event, origin = vertical ? event.clientY : event.clientX;
    const gesture = new AbortController();
    let dragging = false;
    const finish = () => { gesture.abort(); cancelDrag = undefined; };
    cancelDrag = finish;
    const listening = { capture: true, signal: gesture.signal };
    document.addEventListener("pointermove", move => {
      if (move.pointerId !== pointerId) return;
      if (!(move.buttons & 1) || !port.isConnected) { finish(); return; }
      const distance = (vertical ? move.clientY : move.clientX) - origin;
      if (!dragging && Math.abs(distance) < 6) return;
      dragging = true;
      move.preventDefault();
      scroll(vertical, offset - distance);
    }, listening);
    document.addEventListener("pointerup", up => {
      if (up.pointerId !== pointerId) return;
      if (dragging) blockedClick = pointerId;
      finish();
    }, listening);
    document.addEventListener("pointercancel", cancel => { if (cancel.pointerId === pointerId) finish(); }, listening);
    view.addEventListener("blur", finish, { signal: gesture.signal });
    port.addEventListener("dragstart", drag => drag.preventDefault(), { signal: gesture.signal });
    port.addEventListener("selectstart", select => select.preventDefault(), { signal: gesture.signal });
  }, { signal });
  port.addEventListener("click", event => {
    if (blockedClick === undefined || !event.isTrusted || !event.detail ||
        ("pointerId" in event && event.pointerId !== blockedClick)) return;
    blockedClick = undefined;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true, signal });

  update();
  return {
    reveal,
    observe(button: HTMLButtonElement) { if (!signal.aborted) observer.observe(button); update(); },
    unobserve(button: HTMLButtonElement) { observer.unobserve(button); update(); },
    update,
    dispose() {
      if (signal.aborted) return;
      owner.abort();
      cancelDrag?.();
      observer.disconnect();
      for (const undo of restore) undo();
    }
  };
}
