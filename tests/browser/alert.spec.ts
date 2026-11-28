// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { openAlert, openPopup } from "../../src/ui/index.js";

declare global {
  interface Window {
    alertWitness?: {
      handle: ReturnType<typeof openAlert>;
      events: string[];
      allow: boolean;
    };
  }
}

const ui = `/@fs/${fileURLToPath(new URL("../../src/ui/index.ts", import.meta.url)).replaceAll("\\", "/")}`;

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
});

test("Alert confirms from an authored form without validating it and restores its exact message and focus", async ({ page }) => {
  await page.evaluate(async ui => {
    const { openAlert: open }: { openAlert: typeof openAlert } = await import(ui);
    const opener = document.createElement("button");
    opener.textContent = "Open confirmation";
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-labelledby", "alert-confirmation-title");
    dialog.setAttribute("closedby", "any");
    dialog.innerHTML = `
      <h2 id="alert-confirmation-title">Confirm deletion</h2>
      <p data-alert-message><em>Authored message</em></p>
      <form method="dialog"><label>Password <input type="password" required></label>
        <button data-alert-ok>Delete record</button><button type="button" autofocus data-alert-cancel>Keep record</button>
      </form>`;
    document.body.append(opener, dialog);
    opener.focus();
    const message = dialog.querySelector("[data-alert-message]")!, original = message.firstChild;
    const events: string[] = [];
    dialog.querySelector("form")!.addEventListener("submit", event => { event.preventDefault(); events.push("unexpected submit"); });
    const handle = open(dialog, { message: "<em>Delete?</em>",
      beforeOpen(dialog) { events.push(`before open:${dialog.open}`); },
      onOpen(dialog) { events.push(`open:${dialog.open}`); },
      beforeClose(result) {
        events.push(`before close:${result.action}:${dialog.open}:${Object.isFrozen(result)}`);
        return window.alertWitness!.allow;
      },
      onClose(result) {
        events.push(`close:${result.action}:${dialog.open}:${document.activeElement === opener}:${message.firstChild === original}`);
      }
    });
    window.alertWitness = { handle, events, allow: false };
    await handle.ready;
  }, ui);
  const dialog = page.getByRole("dialog", { name: "Confirm deletion" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Keep record" })).toBeFocused();
  await expect(dialog.locator("[data-alert-message]")).toHaveText("<em>Delete?</em>");
  await expect(dialog.locator("[data-alert-message] em")).toHaveCount(0);
  await expect(dialog).toHaveAttribute("closedby", "closerequest");
  const approve = dialog.getByRole("button", { name: "Delete record" });
  await approve.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await expect(approve).toBeFocused();
  await page.evaluate(() => { window.alertWitness!.allow = true; });
  await page.keyboard.press("Space");
  const actual = await page.evaluate(async () => {
    const { handle, events } = window.alertWitness!;
    const result = await handle.result;
    const root = document.querySelector<HTMLDialogElement>('dialog[aria-labelledby="alert-confirmation-title"]')!;
    return { result, events: [...events, "result"], frozen: Object.isFrozen(result), open: root.open,
      dismissPolicy: root.getAttribute("closedby"), valid: root.querySelector("form")!.checkValidity() };
  });
  expect(actual).toEqual({ result: { action: "ok", reason: "ok" }, frozen: true, open: false, dismissPolicy: "any", valid: false,
    events: ["before open:false", "open:true", "before close:ok:true:true", "before close:ok:true:true", "close:ok:false:true:true", "result"] });
  await expect(page.getByRole("button", { name: "Open confirmation" })).toBeFocused();
});

test("Alert distinguishes real backdrop gestures, Escape and veto without dismissing on drag or padding", async ({ page }) => {
  await page.evaluate(async ui => {
    const { openAlert: open }: { openAlert: typeof openAlert } = await import(ui);
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "Backdrop confirmation");
    dialog.style.cssText = "width: 320px; min-height: 120px; padding: 24px; margin: auto";
    dialog.innerHTML = '<button type="button" data-alert-ok>Continue</button>';
    document.body.append(dialog);
    const events: string[] = [];
    const handle = open(dialog, { backdrop: true, beforeClose({ reason }) {
      events.push(reason); return window.alertWitness!.allow;
    } });
    window.alertWitness = { handle, events, allow: false };
    await handle.ready;
  }, ui);
  const dialog = page.getByRole("dialog", { name: "Backdrop confirmation" });
  const bounds = (await dialog.boundingBox())!;
  const inside = { x: bounds.x + 7, y: bounds.y + 7 }, outside = { x: 5, y: 5 };
  await page.mouse.click(inside.x, inside.y);
  await page.mouse.move(inside.x, inside.y);
  await page.mouse.down();
  await page.mouse.move(outside.x, outside.y);
  await page.mouse.up();
  await page.mouse.move(outside.x, outside.y);
  await page.mouse.down();
  await page.mouse.move(inside.x, inside.y);
  await page.mouse.up();
  expect(await page.evaluate(() => window.alertWitness!.events)).toEqual([]);
  await page.mouse.click(outside.x, outside.y);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  expect(await page.evaluate(() => window.alertWitness!.events)).toEqual(["backdrop", "escape"]);
  await page.evaluate(() => { window.alertWitness!.allow = true; });
  await page.mouse.move(outside.x, outside.y);
  await page.mouse.down();
  await dialog.evaluate(element => (element as HTMLDialogElement).click());
  await expect(dialog).toBeVisible();
  expect(await page.evaluate(() => window.alertWitness!.events)).toEqual(["backdrop", "escape"]);
  await page.mouse.up();
  expect(await page.evaluate(() => window.alertWitness!.handle.result)).toEqual({ action: "cancel", reason: "backdrop" });
  await page.evaluate(async ui => {
    const { openAlert: open }: { openAlert: typeof openAlert } = await import(ui);
    const root = document.querySelector<HTMLDialogElement>('dialog[aria-label="Backdrop confirmation"]')!;
    const handle = open(root);
    window.alertWitness!.handle = handle;
    await handle.ready;
  }, ui);
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => window.alertWitness!.handle.result)).toEqual({ action: "cancel", reason: "escape" });
  await expect(dialog).toHaveCount(0);
});

test("Alert preserves styled controls, owns native and configured close paths, and can reopen", async ({ page }) => {
  const actual = await page.evaluate(async ui => {
    const { openAlert: open }: { openAlert: typeof openAlert } = await import(ui);
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "Message preferences");
    dialog.innerHTML = `
      <header><a class="quiet" href="#unexpected-alert-fragment" aria-label="Close preferences" data-alert-cancel>×</a></header>
      <section><p>Authored <strong>content</strong></p></section>
      <footer><input type="button" disabled value="Back" data-alert-cancel><button type="button" data-alert-ok>OK</button></footer>`;
    document.body.append(dialog);
    const anchor = dialog.querySelector<HTMLAnchorElement>("a")!, input = dialog.querySelector("input")!;
    const original = dialog.innerHTML, destination = location.hash;
    const events: string[] = [];
    const options: Parameters<typeof openAlert>[1] = {
      escape: false,
      beforeClose({ reason }) { events.push("before:" + reason); return reason !== "api"; },
      onClose({ reason }) { events.push("after:" + reason); }
    };
    const first = open(dialog, options);
    await first.ready;
    input.click();
    const disabledQuiet = dialog.open && events.length === 0;
    const syntheticEscape = new Event("cancel", { cancelable: true });
    dialog.dispatchEvent(syntheticEscape);
    const escapeQuiet = syntheticEscape.defaultPrevented && dialog.open && events.length === 0;
    anchor.click();
    const firstResult = await first.result;
    const restored = dialog.innerHTML === original && location.hash === destination;
    const second = open(dialog, options);
    await second.ready;
    const veto = await second.close();
    dialog.close("authored native");
    const native = await second.result;
    const last = open(dialog, { removeOnClose: true, onClose({ reason }) { events.push(`${reason}:connected:${dialog.isConnected}`); } });
    await last.ready;
    const accepted = await last.close();
    return { disabledQuiet, escapeQuiet, restored, firstResult, native, veto, accepted, last: await last.result, events };
  }, ui);
  expect(actual).toEqual({ disabledQuiet: true, escapeQuiet: true, restored: true, veto: false, accepted: true,
    firstResult: { action: "cancel", reason: "cancel" }, native: { action: "close", reason: "native" }, last: { action: "close", reason: "api" },
    events: ["before:cancel", "after:cancel", "before:api", "after:native", "api:connected:false"] });
});

test("Alert cleans failed hooks and forced outcomes and permits repeated ownership", async ({ page }) => {
  const actual = await page.evaluate(async ui => {
    const { openAlert: open }: { openAlert: typeof openAlert } = await import(ui);
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "Lifecycle test");
    dialog.setAttribute("closedby", "none");
    dialog.innerHTML = '<p data-alert-message><strong>Original</strong></p><a data-alert-ok>Done</a>';
    document.body.append(dialog);
    const original = dialog.innerHTML;
    const outcome = (promise: Promise<unknown>) => promise.then(() => "resolved",
      (error: Error & { code?: unknown }) => typeof error.code === "string" ? error.code : error.name);
    const failure = () => { throw new Error("Test callback"); };
    async function opening(options: Parameters<typeof openAlert>[1]) {
      try {
        const attempt = open(dialog, { ...options, message: "Temporary" });
        return await Promise.all([outcome(attempt.ready), outcome(attempt.result)]);
      } catch (cause) {
        return [(cause as Error & { code: string }).code];
      }
    }
    const startFailure = await opening({ beforeOpen: failure });
    const shownFailure = await opening({ onOpen: failure });
    const slot = dialog.querySelector("[data-alert-message]")!;
    const movedSlot = await opening({ beforeOpen() { document.body.append(slot); } });
    const movedSlotUntouched = slot.textContent === "Original" && !dialog.open;
    dialog.prepend(slot);
    const attempts: string[] = [];
    for (const options of [{ beforeClose: failure }, { onClose: failure }]) {
      const alert = open(dialog, { ...options, message: "Temporary" });
      const result = outcome(alert.result);
      await alert.ready;
      await outcome(alert.close());
      attempts.push(await result);
    }
    const forced = open(dialog, { message: "Temporary" });
    const forcedResult = outcome(forced.result);
    const ready = outcome(forced.ready);
    await forced.dispose();
    await ready;
    const disposed = await forcedResult;
    const detached = open(dialog);
    const detachedResult = outcome(detached.result);
    await detached.ready;
    dialog.remove();
    const removed = await detachedResult;
    document.body.append(dialog);
    const retry = open(dialog);
    await retry.ready;
    await retry.close();
    return { startFailure, shownFailure, movedSlot, movedSlotUntouched, attempts, disposed, removed, retry: await retry.result,
      restored: !dialog.open && dialog.innerHTML === original && dialog.getAttribute("closedby") === "none" };
  }, ui);
  expect(actual.startFailure[0]).toBe("ALERT_HOOK");
  expect(actual.shownFailure[0]).toBe("ALERT_HOOK");
  expect(actual).toMatchObject({ movedSlot: ["ALERT_MARKUP"], movedSlotUntouched: true,
    attempts: ["ALERT_HOOK", "ALERT_HOOK"], disposed: "AbortError", removed: "AbortError",
    retry: { action: "close", reason: "api" }, restored: true });
});

test("Alert releases its message and removal policy before focus restoration can reopen the dialog", async ({ page }) => {
  const actual = await page.evaluate(async ui => {
    const { openAlert: open }: { openAlert: typeof openAlert } = await import(ui);
    const opener = document.createElement("button"), alternate = document.createElement("button");
    opener.textContent = "Open alert"; alternate.textContent = "Alternate focus";
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "Reopen from focus");
    dialog.setAttribute("closedby", "none");
    dialog.innerHTML = '<p data-alert-message><strong>Original</strong></p><button type="button" data-alert-ok>OK</button>';
    const message = dialog.querySelector("[data-alert-message]")!, original = message.firstChild;
    document.body.append(opener, alternate, dialog);
    opener.focus();
    let replacement: ReturnType<typeof openAlert> | undefined;
    let retired = false, failure = "";
    dialog.addEventListener("close", () => {
      alternate.focus();
      opener.addEventListener("focus", () => {
        retired = !dialog.isConnected && message.firstChild === original && dialog.getAttribute("closedby") === "none";
        if (!dialog.isConnected) document.body.append(dialog);
        try { replacement = open(dialog, { message: "Replacement" }); }
        catch (cause) { failure = String(cause); }
      }, { once: true });
    }, { once: true });
    const first = open(dialog, { message: "Retired", removeOnClose: true });
    await first.ready;
    await first.close();
    if (!replacement) return { failure, retired, replacement: false };
    const ready = await replacement.ready.then(() => true, () => false);
    const current = ready && dialog.isConnected && dialog.open &&
      message.textContent === "Replacement" && dialog.getAttribute("closedby") === "closerequest";
    if (current) await replacement.close();
    return { failure, retired, replacement: current, restored: message.firstChild === original && dialog.getAttribute("closedby") === "none" };
  }, ui);
  expect(actual).toEqual({ failure: "", retired: true, replacement: true, restored: true });
});

test("Alert restores a surviving opener inside a real CVC Popup and aborts when the page ends", async ({ page }) => {
  const actual = await page.evaluate(async ui => {
    const { openAlert: alert, openPopup: popup }: { openAlert: typeof openAlert; openPopup: typeof openPopup } = await import(ui);
    const launcher = document.createElement("button");
    launcher.textContent = "Open page";
    const popupDialog = document.createElement("dialog");
    popupDialog.setAttribute("aria-label", "Employee page");
    popupDialog.innerHTML = '<div data-page-host></div>';
    document.body.append(launcher, popupDialog);
    launcher.focus();
    let pending: ReturnType<typeof openAlert> | undefined;
    const outer = popup(popupDialog, {
      view() {
        const view = document.createElement("section");
        view.innerHTML = `<button type="button" data-open-confirm>Delete</button><button type="button" data-fallback>Keep editing</button>
          <dialog aria-label="Delete record"><button type="button" data-alert-ok>OK</button></dialog>`;
        return view;
      },
      controller({ own }) { own(() => pending?.dispose()); return {}; }
    });
    await outer.ready;
    const opener = popupDialog.querySelector<HTMLButtonElement>("[data-open-confirm]")!;
    const fallback = popupDialog.querySelector<HTMLButtonElement>("[data-fallback]")!;
    const dialog = popupDialog.querySelector("dialog")!;
    let afterFocus = false;
    opener.focus();
    pending = alert(dialog, { onClose() { afterFocus = document.activeElement === fallback && popupDialog.open; } });
    await pending.ready;
    opener.remove();
    dialog.querySelector<HTMLButtonElement>("[data-alert-ok]")!.click();
    const inner = await pending.result;
    pending = alert(dialog);
    const interrupted = pending.result.then(() => "resolved", (error: Error) => error.name);
    await pending.ready;
    await outer.close();
    return { inner, afterFocus, interrupted: await interrupted, outer: await outer.result,
      closed: !popupDialog.open && document.activeElement === launcher && !dialog.isConnected };
  }, ui);
  expect(actual).toEqual({ inner: { action: "ok", reason: "ok" }, afterFocus: true, interrupted: "AbortError", outer: undefined, closed: true });
});
