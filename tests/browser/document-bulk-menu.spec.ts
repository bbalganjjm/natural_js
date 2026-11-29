// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { openAlert } from "../../src/ui/alert.js";
import type { bindDocuments, DocumentHandle } from "../../src/ui/documents.js";

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const urls = { documents: source("../../src/ui/documents.ts"), alert: source("../../src/ui/alert.ts") };
const tabs = `<div role="tablist" aria-label="Open documents">
  <template data-document-tab-template><div style="display:flex; flex:none">
    <button type="button" role="tab" data-document-tab style="min-width:110px"><span data-document-title></span></button>
    <button type="button" data-document-close aria-label="Close tab">×</button>
  </div></template></div><div data-document-items style="display:flex; width:max-content"></div>`;
const panels = `<div data-document-panels><template data-document-panel-template><section role="tabpanel"></section></template></div>
  <p data-document-empty>No documents</p><p data-document-error role="alert" hidden>Document error</p>`;
const menu = (id: string) => `<button type="button" popovertarget="${id}">Document menu</button>
  <div id="${id}" popover data-document-menu><ul data-document-menu-items><template data-document-menu-template><li>
    <button type="button" data-document-menu-select><span data-document-menu-title></span></button>
    <button type="button" data-document-menu-close aria-label="Close from menu">×</button>
  </li></template></ul></div>`;

test.beforeEach(async ({ page }) => { await page.goto("/"); });

test("Documents bulk close preserves original active and reopened entries while applying each close guard", async ({ page }) => {
  const result = await page.evaluate(async ({ url, markup }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(url);
    const root = document.createElement("section");
    root.dataset.documents = "";
    root.innerHTML = markup;
    document.body.append(root);
    const guards: string[] = [], mounts: string[] = [], activations: string[] = [], disposals: string[] = [];
    let release!: (value: boolean) => void;
    let started!: () => void;
    const admitted = new Promise<void>(resolve => { started = resolve; });
    let final = false;
    const docs = bind(root, { beforeClose(key) {
      guards.push(key);
      if (!final && key === "a") return new Promise<boolean>(resolve => { release = resolve; started(); });
      return final || key !== "b";
    } });
    const open = (key: string, title = key) => docs.open(key, { title, prepare(mount) {
      return mount({ view: () => document.createElement("article"), controller() {
        mounts.push(title);
        return { activate() { activations.push(title); }, dispose() { disposals.push(title); } };
      } });
    } });
    for (const key of ["a", "b", "c", "d"]) await open(key);
    const untilApproval = docs.closeAll({ keepActive: true });
    await admitted;
    await docs.close("c");
    await open("c", "New c");
    release(true);
    const partial = await untilApproval;
    const snapshot = { keys: docs.keys(), selected: docs.selected(), replacement: docs.metadata("c").title };
    const frozen = Object.isFrozen(partial) && Object.isFrozen(partial.closed) && Object.isFrozen(partial.refused);
    const afterPartial = activations.length;
    final = true;
    const all = await docs.closeAll();
    const remaining = docs.keys();
    await docs.dispose();
    return { partial, snapshot, frozen, all, remaining, guards, mounts, disposals,
      unexpectedActivate: activations.slice(afterPartial) };
  }, { url: urls.documents, markup: tabs + panels });
  expect(result).toEqual({
    partial: { closed: ["a"], refused: ["b"] },
    snapshot: { keys: ["b", "d", "c"], selected: "c", replacement: "New c" }, frozen: true,
    all: { closed: ["b", "d", "c"], refused: [] }, remaining: [],
    guards: ["a", "c", "b", "b", "d", "c"], mounts: ["a", "b", "c", "d", "New c"],
    disposals: ["c", "a", "b", "d", "New c"], unexpectedActivate: []
  });
});

declare global {
  interface Window { m123Menus: DocumentHandle[]; }
}

test("Documents authored menu selects and closes by keyboard, preserves scroll order and recovers focus", async ({ page }) => {
  await page.evaluate(async ({ url, markups }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(url);
    const handles: DocumentHandle[] = [];
    for (const [index, markup] of markups.entries()) {
      const root = document.createElement("section");
      root.dataset.documents = String(index);
      root.innerHTML = markup;
      document.body.append(root);
      if (index === 1) {
        const style = document.createElement("style");
        style.textContent = `[data-documents="1"] [data-document-items] > :only-child [data-document-close],
          [data-documents="1"] [data-document-menu-items] > li:only-of-type [data-document-menu-close] { display: none; }`;
        root.append(style);
      }
      const docs = bind(root, { addLast: true, onActivate({ source }) { root.dataset.lastNavigation = source; } });
      handles.push(docs);
      for (const key of ["North", "South", "East"]) {
        await docs.open(key, { title: key, prepare(mount) {
          return mount({ view: () => document.createElement("article"), controller: () => ({}) });
        } });
      }
    }
    handles[0].update("North", { title: "Updated North" });
    window.m123Menus = handles;
  }, { url: urls.documents, markups: [
    `<div data-tab-scroll style="width:150px;overflow:auto">${tabs}</div>${panels}${menu("scroll-documents")}`,
    tabs + panels + menu("fixed-documents") + '<button type="button">Outside menu</button>'
  ] });

  const overflow = page.locator('[data-documents="0"]');
  const scroll = overflow.locator("[data-tab-scroll]");
  const toggle = overflow.getByRole("button", { name: "Document menu" });
  const popup = overflow.locator("[data-document-menu]");
  await scroll.evaluate(node => { node.scrollLeft = 0; });
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(popup).toBeVisible();
  const current = popup.getByRole("button", { name: "East", exact: true });
  await expect(current).toHaveAttribute("aria-current", "true");
  await current.focus();
  await page.keyboard.press("Enter");
  await expect(popup).toBeHidden();
  await expect(toggle).toBeFocused();
  await expect.poll(() => scroll.evaluate(node => node.scrollLeft)).toBeGreaterThan(100);
  await expect(overflow.getByRole("tab")).toHaveText(["Updated North", "South", "East"]);

  await page.keyboard.press("Enter");
  const west = popup.getByRole("button", { name: "Updated North", exact: true });
  await west.focus();
  await page.keyboard.press("Enter");
  await expect(overflow.getByRole("tab", { name: "Updated North" })).toHaveAttribute("aria-selected", "true");
  await expect(overflow).toHaveAttribute("data-last-navigation", "menu");
  await expect.poll(() => scroll.evaluate(node => node.scrollLeft)).toBe(0);
  await toggle.focus();
  await page.keyboard.press("Enter");
  await popup.getByRole("button", { name: "South", exact: true }).focus();
  await page.evaluate(() => window.m123Menus[0].close("South"));
  await expect(popup).toBeHidden();
  await expect(toggle).toBeFocused();
  await expect(overflow.getByRole("tab", { name: "South" })).toHaveCount(0);

  const fixed = page.locator('[data-documents="1"]');
  const fixedMenu = fixed.locator("[data-document-menu]");
  const fixedToggle = fixed.getByRole("button", { name: "Document menu" });
  await fixedToggle.focus();
  await page.keyboard.press("Enter");
  await fixedMenu.getByRole("button", { name: "South", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(fixed.getByRole("tab")).toHaveText(["South", "North", "East"]);
  await fixedToggle.focus();
  await page.keyboard.press("Enter");
  await fixedMenu.getByRole("button", { name: "East", exact: true }).focus();
  await page.keyboard.press("Escape");
  await expect(fixedMenu).toBeHidden();
  await expect(fixedToggle).toBeFocused();
  await expect(fixed.getByRole("tab", { name: "South" })).toHaveAttribute("aria-selected", "true");

  await page.keyboard.press("Enter");
  const closeNorth = fixedMenu.getByRole("listitem").filter({ has: page.getByRole("button", { name: "North", exact: true }) })
    .getByRole("button", { name: "Close from menu" });
  await expect(closeNorth).toHaveAccessibleDescription("North");
  await closeNorth.focus();
  await page.keyboard.press("Enter");
  await expect(fixed.getByRole("tab", { name: "North" })).toHaveCount(0);
  await expect(fixedMenu).toBeHidden();
  await expect(fixedToggle).toBeFocused();
  await page.evaluate(() => window.m123Menus[1].close("East"));
  await expect(fixed.getByRole("button", { name: "Close tab" })).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(fixedMenu.getByRole("button", { name: "Close from menu" })).toHaveCount(0);
  await fixed.getByRole("button", { name: "Outside menu" }).click();
  await expect(fixedMenu).toBeHidden();
  expect(await page.evaluate(() => {
    const ids = Array.from(document.querySelectorAll<HTMLElement>("[id]"), node => node.id).filter(Boolean);
    return ids.length === new Set(ids).size;
  })).toBe(true);
  await fixedToggle.focus();
  await page.keyboard.press("Enter");
  const outside = fixed.getByRole("button", { name: "Outside menu" });
  await outside.focus();
  await expect(fixedMenu).toBeVisible();
  await page.evaluate(() => Promise.all(window.m123Menus.map(docs => docs.dispose())));
  await expect(fixedMenu).toBeHidden();
  await expect(outside).toBeFocused();
  await expect(fixedMenu).toHaveAttribute("popover", "");
  await expect(fixedToggle).toHaveAttribute("popovertarget", "fixed-documents");
  await expect(page.locator("[data-document-menu-select]")).toHaveCount(0);
});

test("Documents confirms authored bulk close and skips a redirect after cancellation or a close veto", async ({ page }) => {
  const target = "/m123-documents-home";
  await page.route(`**${target}`, route => route.fulfill({ contentType: "text/html", body: "<h1>Documents home</h1>" }));
  await page.evaluate(async ({ urls, markup, target }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(urls.documents);
    const { openAlert: confirm }: { openAlert: typeof openAlert } = await import(urls.alert);
    const root = document.createElement("section");
    root.dataset.documents = "";
    root.innerHTML = markup + `<button type="button" data-others>Close other documents</button>
      <button type="button" data-home>Close and go home</button><label><input type="checkbox">Keep unsaved document</label>
      <dialog aria-label="Confirm document closure"><p data-alert-message></p>
        <button type="button" data-alert-cancel>Cancel</button><button type="button" data-alert-ok>Confirm</button></dialog>`;
    document.body.append(root);
    const unsaved = root.querySelector("input")!;
    unsaved.checked = true;
    const docs = bind(root, { beforeClose: key => key !== "Unsaved" || !unsaved.checked });
    for (const key of ["Other", "Unsaved", "Active"]) {
      await docs.open(key, { title: key, prepare(mount) {
        return mount({ view: () => document.createElement("article"), controller: () => ({}) });
      } });
    }
    async function request(redirect: boolean) {
      const dialog = root.querySelector("dialog")!;
      const answer = await confirm(dialog, { message: redirect ? "Close documents and go home?" : "Close the other documents?" }).result;
      if (answer.action !== "ok") { root.dataset.bulk = "cancel"; return; }
      const outcome = await docs.closeAll({ keepActive: !redirect });
      root.dataset.bulk = outcome.refused.join() || "closed";
      if (redirect && !outcome.refused.length && !docs.keys().length) location.assign(target);
    }
    root.querySelector("[data-others]")!.addEventListener("click", () => { void request(false); });
    root.querySelector("[data-home]")!.addEventListener("click", () => { void request(true); });
  }, { urls, markup: tabs + panels, target });
  const root = page.locator("[data-documents]");
  const dialog = root.getByRole("dialog", { name: "Confirm document closure" });
  await root.getByRole("button", { name: "Close other documents" }).click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(root).toHaveAttribute("data-bulk", "cancel");
  await expect(root.getByRole("tab")).toHaveText(["Other", "Unsaved", "Active"]);
  await root.getByRole("button", { name: "Close and go home" }).click();
  await dialog.getByRole("button", { name: "Confirm" }).click();
  await expect(root).toHaveAttribute("data-bulk", "Unsaved");
  await expect(root.getByRole("tab")).toHaveText(["Unsaved"]);
  await expect(root.getByRole("tab", { name: "Unsaved" })).toHaveAttribute("aria-selected", "true");
  await root.getByRole("checkbox", { name: "Keep unsaved document" }).uncheck();
  await root.getByRole("button", { name: "Close and go home" }).click();
  await dialog.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("heading", { name: "Documents home" })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${target}$`));
});
