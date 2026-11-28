// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { mountPage } from "../../src/page/index.js";
import type { bindDialog, openAlert, openPopup } from "../../src/ui/index.js";

declare global {
  interface Window {
    dialogWitness?: { handles: ReturnType<typeof bindDialog>[]; pointer?: number; styles?: (string | null)[] };
  }
}

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const modules = { ui: source("../../src/ui/index.ts"), page: source("../../src/page/index.ts") };

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
});

test("Dialog keeps nonmodal edits and scrolling across immediate close and reopen without stealing outside focus", async ({ page }) => {
  await page.evaluate(async ({ ui }) => {
    const { bindDialog: bind }: { bindDialog: typeof bindDialog } = await import(ui);
    const root = document.createElement("section");
    root.innerHTML = `
      <button type="button">Open editing</button>
      <dialog aria-label="Retained editor" style="position:fixed; inset:40px auto auto 35px; margin:0">
        <label>Draft <input autofocus></label>
        <div data-dialog-scroll style="height:55px;overflow:auto"><div style="height:230px">Scrollable details</div></div>
        <button type="button">Last in editor</button>
      </dialog>
      <button type="button" data-editor-outside>Outside editor</button>`;
    document.body.append(root);
    root.querySelector("button")!.focus();
    const outside = root.querySelector<HTMLButtonElement>("[data-editor-outside]")!;
    outside.addEventListener("click", () => { outside.dataset.clicked = ""; });
    const handle = bind(root.querySelector("dialog")!, { modal: false });
    window.dialogWitness = { handles: [handle] };
    handle.show();
  }, modules);
  const dialog = page.locator('dialog[aria-label="Retained editor"]');
  const input = dialog.getByRole("textbox", { name: "Draft" });
  const outside = page.getByRole("button", { name: "Outside editor" });
  await expect(dialog).toBeVisible();
  await expect(input).toBeFocused();
  await input.fill("unsaved text");
  await dialog.getByRole("button", { name: "Last in editor" }).focus();
  await page.keyboard.press("Tab");
  await expect(outside).toBeFocused();
  await outside.click();
  await expect(outside).toHaveAttribute("data-clicked", "");
  await outside.focus();
  await dialog.evaluate(element => window.dialogWitness!.handles[0].hide());
  await expect(outside).toBeFocused();
  const retained = await dialog.evaluate(async element => {
    const root = element as HTMLDialogElement, handle = window.dialogWitness!.handles[0];
    const field = root.querySelector("input")!, scroll = root.querySelector("[data-dialog-scroll]")!;
    handle.show();
    scroll.scrollTop = 23;
    const previousClose = new Promise<void>(resolve => root.addEventListener("close", () => resolve(), { once: true }));
    handle.hide();
    handle.show();
    await previousClose;
    const retained = { open: root.open, sameNode: field === root.querySelector("input"), draft: field.value, scroll: scroll.scrollTop };
    const nativeClose = new Promise<void>(resolve => root.addEventListener("close", () => resolve(), { once: true }));
    root.close("authored");
    await nativeClose;
    handle.show();
    return { retained, reopened: root.open, mode: root.matches(":modal"), value: root.querySelector("input")?.value };
  });
  expect(retained).toEqual({ retained: { open: true, sameNode: true, draft: "unsaved text", scroll: 23 },
    reopened: true, mode: false, value: "unsaved text" });
  await input.focus();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await page.evaluate(() => window.dialogWitness!.handles[0].dispose());
  await expect(dialog).not.toBeVisible();
});

test("Dialog shares modal focus rules with Popup and Alert and reserves its shell while hidden", async ({ page }) => {
  const claims = await page.evaluate(async ({ ui }) => {
    const { bindDialog: bind, openAlert: alert, openPopup: popup }: {
      bindDialog: typeof bindDialog; openAlert: typeof openAlert; openPopup: typeof openPopup;
    } = await import(ui);
    const root = document.createElement("section");
    root.innerHTML = `
      <button type="button">Open outer dialog</button>
      <dialog aria-label="Outer dialog"><button type="button">Open inner dialog</button>
        <button type="button" tabindex="2">Second in tab order</button><button type="button" tabindex="1">First in tab order</button></dialog>
      <dialog aria-label="Inner dialog"><div data-page-host></div><button type="button" data-alert-ok>Inner action</button></dialog>`;
    document.body.append(root);
    const [outer, inner] = [...root.querySelectorAll("dialog")];
    root.querySelector("button")!.focus();
    const handles = [bind(outer), bind(inner, { escape: false })];
    const rejects = [
      () => bind(inner), () => alert(inner),
      () => popup(inner, { view: () => document.createElement("div"), controller: () => ({}) })
    ].map(attempt => { try { attempt(); return false; } catch { return !inner.open; } });
    handles[0].show();
    outer.querySelector("button")!.focus();
    handles[1].show();
    window.dialogWitness = { handles };
    return rejects;
  }, modules);
  expect(claims).toEqual([true, true, true]);
  const inner = page.getByRole("dialog", { name: "Inner dialog" });
  await expect(inner.getByRole("button", { name: "Inner action" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(inner).toBeVisible();
  await page.evaluate(() => window.dialogWitness!.handles[1].hide());
  const outer = page.getByRole("dialog", { name: "Outer dialog" });
  const opener = outer.getByRole("button", { name: "Open inner dialog" });
  const first = outer.getByRole("button", { name: "First in tab order" }), second = outer.getByRole("button", { name: "Second in tab order" });
  const crossTabIndexGroups = async (key: "Tab" | "Shift+Tab") => {
    await page.keyboard.press(key);
    const stop = await outer.evaluate(element => {
      const focused = element.ownerDocument.activeElement;
      return { inside: element.contains(focused), onDialog: focused === element };
    });
    expect(stop.inside).toBe(true);
    if (stop.onDialog) await page.keyboard.press(key);
  };
  await expect(opener).toBeFocused();
  await first.focus();
  await page.keyboard.press("Tab");
  await expect(second).toBeFocused();
  await crossTabIndexGroups("Tab");
  await expect(opener).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(opener).toBeFocused();
  await crossTabIndexGroups("Shift+Tab");
  await expect(second).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(first).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(outer).not.toBeVisible();
  await expect(page.getByRole("button", { name: "Open outer dialog" })).toBeFocused();
});

test("Dialog moves with keys and pointer within the viewport, cancels a gesture and restores author styling", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 620 });
  await page.evaluate(async ({ ui }) => {
    const { bindDialog: bind }: { bindDialog: typeof bindDialog } = await import(ui);
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "Move dialog");
    dialog.setAttribute("style", "width:220px;height:105px;margin:auto;color:navy");
    dialog.innerHTML = '<button type="button" data-dialog-move aria-label="Move panel" aria-keyshortcuts="M" style="color:green">Panel</button><button type="button">Other action</button>';
    document.body.append(dialog);
    const grip = dialog.querySelector("button")!;
    const styles = [dialog.getAttribute("style"), grip.getAttribute("style"), grip.getAttribute("aria-keyshortcuts")];
    const handle = bind(dialog);
    window.dialogWitness = { handles: [handle], styles };
    grip.addEventListener("pointerdown", event => { window.dialogWitness!.pointer = event.pointerId; });
    handle.show();
  }, modules);
  const dialog = page.locator('dialog[aria-label="Move dialog"]'), grip = page.getByRole("button", { name: "Move panel" });
  const initial = (await dialog.boundingBox())!;
  await grip.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowDown");
  const keyed = (await dialog.boundingBox())!;
  expect(Math.abs(keyed.x - initial.x - 10)).toBeLessThanOrEqual(1);
  expect(Math.abs(keyed.y - initial.y - 1)).toBeLessThanOrEqual(1);
  const dragFromGrip = async () => {
    const source = (await grip.boundingBox())!;
    await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
    await page.mouse.down();
  };
  await dragFromGrip();
  await page.mouse.move(50, 30);
  await expect.poll(async () => (await dialog.boundingBox())!.x).toBeLessThan(keyed.x - 25);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(dialog).toBeVisible();
  const canceled = (await dialog.boundingBox())!;
  expect(Math.abs(canceled.x - keyed.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(canceled.y - keyed.y)).toBeLessThanOrEqual(1);
  await dragFromGrip();
  await page.mouse.move(720, 540);
  await expect.poll(async () => (await dialog.boundingBox())!.x).toBeGreaterThan(keyed.x + 25);
  await grip.evaluate(element => element.dispatchEvent(new PointerEvent("pointercancel", {
    pointerId: window.dialogWitness!.pointer, bubbles: true
  })));
  await page.mouse.up();
  const interrupted = (await dialog.boundingBox())!;
  expect(Math.abs(interrupted.x - keyed.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(interrupted.y - keyed.y)).toBeLessThanOrEqual(1);
  await dragFromGrip();
  await page.mouse.move(750, 560);
  await page.mouse.up();
  await expect.poll(async () => (await dialog.boundingBox())!.x).toBeGreaterThan(keyed.x + 25);
  const within = async (width: number, height: number) => {
    const box = (await dialog.boundingBox())!;
    return box.x >= -1 && box.y >= -1 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1;
  };
  await expect.poll(() => within(800, 620)).toBe(true);
  const moved = (await dialog.boundingBox())!;
  expect(moved.y).toBeGreaterThan(keyed.y + 25);
  await page.setViewportSize({ width: 470, height: 390 });
  await expect.poll(() => within(470, 390)).toBe(true);
  const reopened = await dialog.evaluate(element => {
    const dialog = element as HTMLDialogElement, before = dialog.getBoundingClientRect();
    const handle = window.dialogWitness!.handles[0];
    handle.hide(); handle.show();
    const after = dialog.getBoundingClientRect();
    return Math.abs(before.x - after.x) <= 1 && Math.abs(before.y - after.y) <= 1;
  });
  expect(reopened).toBe(true);
  const restored = await dialog.evaluate(element => {
    const { handles: [handle], styles } = window.dialogWitness!;
    const grip = element.querySelector("button")!;
    const expectedGrip = document.createElement("button");
    expectedGrip.setAttribute("style", styles![1]!);
    expectedGrip.style.backgroundColor = grip.style.backgroundColor = "rgb(1, 2, 3)";
    handle.dispose();
    return element.getAttribute("style") === styles![0] && grip.getAttribute("style") === expectedGrip.getAttribute("style") &&
      grip.getAttribute("aria-keyshortcuts") === styles![2];
  });
  expect(restored).toBe(true);
});

test("Dialog keeps the named movement control reachable when an authored dialog is larger than its viewport", async ({ page }) => {
  await page.setViewportSize({ width: 540, height: 400 });
  await page.evaluate(async ({ ui }) => {
    const { bindDialog: bind }: { bindDialog: typeof bindDialog } = await import(ui);
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "Oversized dialog");
    dialog.style.cssText = "position:fixed; top:0; left:0; margin:14px; max-width:none; max-height:none; width:750px; height:530px";
    dialog.innerHTML = '<header><button type="button" data-dialog-move>Move large dialog</button></header>';
    document.body.append(dialog);
    const handle = bind(dialog, { modal: false });
    window.dialogWitness = { handles: [handle] };
    handle.show();
  }, modules);
  const grip = page.getByRole("button", { name: "Move large dialog" });
  const start = (await grip.boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(539, 399);
  await page.mouse.up();
  const end = (await grip.boundingBox())!;
  expect(end.x).toBeGreaterThan(start.x + 50);
  expect(end.y).toBeGreaterThan(start.y + 50);
  expect(end.x + end.width).toBeLessThanOrEqual(541);
  expect(end.y + end.height).toBeLessThanOrEqual(401);
  await grip.focus();
  await page.keyboard.press("ArrowLeft");
  const keyed = (await grip.boundingBox())!;
  expect(Math.abs(end.x - keyed.x - 10)).toBeLessThanOrEqual(1);
});

test("Dialog contains only the authored vertical wheel scope and releases it on hide or detachment", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui }) => {
    const { bindDialog: bind }: { bindDialog: typeof bindDialog } = await import(ui);
    const dialogue = document.createElement("dialog");
    dialogue.setAttribute("aria-label", "Scroll dialog");
    dialogue.innerHTML = `<div data-dialog-scroll style="overflow:auto;height:60px;width:130px"><div style="height:400px">Long text</div></div>
      <div data-unmanaged style="overflow:auto;height:60px"><div style="height:400px">Other scroller</div></div>`;
    document.body.append(dialogue);
    const screen = dialogue.querySelector<HTMLElement>("[data-dialog-scroll]")!, other = dialogue.querySelector("[data-unmanaged]")!;
    const property = "overscroll-behavior-y", supported = CSS.supports(property, "contain");
    if (supported) screen.style.setProperty(property, "none", "important");
    const style = screen.getAttribute("style");
    const wheel = (target: Element, deltaY = -60, deltaX = 0) => {
      const event = new WheelEvent("wheel", { deltaX, deltaY, bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const handle = bind(dialogue, { modal: false });
    const initiallyQuiet = !wheel(screen);
    handle.show();
    const atEdge = wheel(screen), horizontal = wheel(screen, 0, 50), unmanaged = wheel(other), downward = wheel(screen, 60);
    const contained = !supported || screen.style.getPropertyValue(property) === "contain";
    screen.scrollTop = 105;
    handle.hide();
    const restoredOnHide = !wheel(screen) && screen.getAttribute("style") === style;
    handle.show();
    const retainedScroll = screen.scrollTop;
    dialogue.after(screen);
    await Promise.resolve();
    const movedScope = !dialogue.open && !wheel(screen) && screen.getAttribute("style") === style;
    let rejectsMissingScope = false;
    try { handle.show(); } catch { rejectsMissingScope = !dialogue.open; }
    dialogue.prepend(screen);
    handle.show();
    dialogue.remove();
    await Promise.resolve();
    const detached = !wheel(screen) && screen.getAttribute("style") === style;
    handle.dispose();
    document.body.append(dialogue);
    const rebound = bind(dialogue, { modal: false });
    rebound.show();
    screen.scrollTop = 0;
    const newActive = wheel(screen);
    rebound.dispose();
    return { initiallyQuiet, atEdge, horizontal, unmanaged, downward, contained, restoredOnHide, retainedScroll, movedScope, rejectsMissingScope, detached,
      newActive, restoredFinal: !dialogue.open && !wheel(screen) && screen.getAttribute("style") === style };
  }, modules);
  expect(actual).toEqual({ initiallyQuiet: true, atEdge: true, horizontal: false, unmanaged: false, downward: false, contained: true,
    restoredOnHide: true, retainedScroll: 105, movedScope: true, rejectsMissingScope: true, detached: true, newActive: true, restoredFinal: true });
});

test("Dialog belongs to independent CVC layouts and rejected markup leaves the authored shell reusable", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui, page }) => {
    const { bindDialog: bind }: { bindDialog: typeof bindDialog } = await import(ui);
    const { mountPage: mount }: { mountPage: typeof mountPage } = await import(page);
    const hosts = [document.createElement("article"), document.createElement("section")];
    document.body.append(...hosts);
    const handles: ReturnType<typeof bindDialog>[] = [];
    const pages = hosts.map((host, index) => mount(host, {
      view() {
        const root = document.createElement("div");
        const markup = '<label>Name <input></label><div data-dialog-scroll style="height:80px;overflow:auto">Details</div>';
        root.innerHTML = index ? `<section><dialog aria-label="Side workspace">${markup}</dialog></section>` :
          `<dialog aria-label="Stacked workspace"><header>Details</header>${markup}</dialog>`;
        return root;
      },
      controller({ root, own }) { return { init() {
        const handle = bind(root.querySelector("dialog")!, { modal: false });
        handles[index] = handle;
        own(handle.dispose);
        handle.show();
      } }; }
    }));
    await Promise.all(pages.map(page => page.ready));
    const first = hosts[0].querySelector("dialog")!, second = hosts[1].querySelector("dialog")!;
    second.querySelector("input")!.value = "local draft";
    await pages[0].dispose();
    const independent = !first.open && second.open && !first.isConnected && second.querySelector("input")!.value === "local draft";
    await pages[1].dispose();
    document.body.append(second);
    const invalid = document.createElement("button");
    invalid.dataset.dialogMove = "";
    invalid.textContent = "Wrong type";
    second.append(invalid);
    const original = second.outerHTML;
    let rejected = false;
    try { bind(second); } catch { rejected = second.outerHTML === original; }
    invalid.type = "button";
    const nested: { handle?: ReturnType<typeof bindDialog> } = {};
    let outerError = "";
    try {
      bind(second, { get modal() { nested.handle = bind(second, { modal: false }); return true; } }).dispose();
    } catch (cause) { outerError = (cause as { code: string }).code; }
    nested.handle?.show();
    const innerUsable = second.open && !second.matches(":modal") && second.querySelector("input")!.value === "local draft";
    nested.handle?.dispose();
    const rebound = bind(second);
    rebound.show();
    const reopens = second.open && second.querySelector("input")!.value === "local draft";
    rebound.dispose();
    return { independent, rejected, outerError, innerUsable, reopens, closed: !second.open };
  }, modules);
  expect(actual).toEqual({ independent: true, rejected: true, outerError: "DIALOG_ACTIVE", innerUsable: true, reopens: true, closed: true });
});
