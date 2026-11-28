// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { createRows } from "../../src/data/index.js";
import type { mountPage } from "../../src/page/index.js";
import type { bindForm, bindMessage } from "../../src/ui/index.js";

declare global {
  interface Window {
    messageWitness?: {
      handle: ReturnType<typeof bindMessage>;
      stale?: () => void;
      hits?: number[];
    };
  }
}

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const modules = { ui: source("../../src/ui/index.ts"), page: source("../../src/page/index.ts"), data: source("../../src/data/index.ts") };

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
});

test("Message substitutes ordered text lines once and preserves a newer message and original markup", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui }) => {
    const { bindMessage: bind }: { bindMessage: typeof bindMessage } = await import(ui);
    const root = document.createElement("aside");
    root.dataset.messageActive = "authored";
    root.innerHTML = '<output data-message-content aria-live="assertive"><em>Original</em></output><button type="button" data-message-dismiss>Dismiss</button>';
    document.body.append(root);
    const content = root.querySelector("output")!, original = content.firstChild, button = root.querySelector("button")!;
    const html = root.outerHTML;
    const handle = bind(root);
    const initial = { hidden: button.hidden, live: content.getAttribute("aria-live") };
    const stale = handle.show("Before");
    const dismiss = handle.show(["입력 {0} / {1} / {5}", "값 {2} 와 {3} <strong>그대로</strong>"], { values: ["{1}", 0, false, null] });
    stale();
    const snapshot = { active: root.hasAttribute("data-message-active"), visible: !button.hidden, nodes: [...content.childNodes].map(node =>
      node instanceof HTMLBRElement ? "BR" : node.textContent), literal: content.querySelector("strong") === null };
    dismiss();
    const cleared = !root.hasAttribute("data-message-active") && button.hidden;
    handle.dispose(); handle.dispose();
    return { initial, snapshot, cleared, sameNode: content.firstChild === original, restored: root.outerHTML === html };
  }, modules);
  expect(actual).toEqual({ initial: { hidden: true, live: "assertive" },
    snapshot: { active: true, visible: true, nodes: ["입력 {1} / 0 / {5}", "BR", "값 false 와 null <strong>그대로</strong>"], literal: true },
    cleared: true, sameNode: true, restored: true });
});

test("Message clones passive authored content and rejects unsafe structure without changing the current message", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui }) => {
    const { bindMessage: bind }: { bindMessage: typeof bindMessage } = await import(ui);
    const root = document.createElement("aside");
    const template = document.createElement("template");
    template.innerHTML = '<p lang="ko" class="hint"><strong>{0}</strong><br><em title="Static {0}">계속 편집하세요</em></p>';
    document.body.append(root, template);
    const handle = bind(root);
    handle.show(template, { values: ["<strong>그대로</strong>"] });
    const shown = root.firstChild, source = template.innerHTML;
    const rejected = [
      '<strong id="repeated-message">Duplicate</strong>',
      '<span tabindex="0">Focusable</span>',
      '<a href="#local">Link</a>',
      '<strong onpointerdown="">Handler</strong>'
    ].map(html => {
      const invalid = document.createElement("template");
      invalid.innerHTML = html;
      try { handle.show(invalid); return false; }
      catch { return shown === root.firstChild && root.hasAttribute("data-message-active"); }
    });
    const passive = {
      live: root.getAttribute("aria-live"),
      value: root.querySelector("strong")?.textContent,
      title: root.querySelector("em")?.getAttribute("title"),
      rich: root.querySelector("p.hint[lang=ko] > br") !== null,
      unchanged: source === template.innerHTML
    };
    let disposedInOptions = "";
    try { handle.show("Stale", { get timeout() { handle.dispose(); return 1; } }); }
    catch (cause) { disposedInOptions = (cause as { code: string }).code; }
    const restored = root.childNodes.length === 0 && root.getAttribute("aria-live") === null;
    const disconnected = document.createElement("aside");
    const detached = bind(disconnected);
    const markup = disconnected.outerHTML;
    let detachedTimer = "";
    try { detached.show("Unobserved", { timeout: 1 }); }
    catch (cause) { detachedTimer = (cause as { code: string }).code; }
    const detachedUntouched = disconnected.outerHTML === markup;
    detached.dispose();
    return { rejected, passive, restored, disposedInOptions, detachedTimer, detachedUntouched };
  }, modules);
  expect(actual).toEqual({ rejected: [true, true, true, true], passive: {
    live: "polite", value: "<strong>그대로</strong>", title: "Static {0}", rich: true, unchanged: true
  }, restored: true, disposedInOptions: "MESSAGE_DISPOSED", detachedTimer: "MESSAGE_ROOT", detachedUntouched: true });
});

test("Message pauses expiry under pointer and focus and does not let an old timer clear a replacement", async ({ page }) => {
  const now = new Date("2026-01-01T00:00:00Z");
  await page.clock.install({ time: now });
  await page.clock.pauseAt(new Date(now.getTime() + 1000));
  await page.evaluate(async ({ ui }) => {
    const { bindMessage: bind }: { bindMessage: typeof bindMessage } = await import(ui);
    const region = document.createElement("aside"), outside = document.createElement("button");
    region.setAttribute("aria-label", "Timed message");
    region.style.cssText = "width:240px; padding:12px";
    region.innerHTML = '<p data-message-content></p><button type="button" data-message-dismiss>Dismiss timed message</button>';
    outside.textContent = "Outside timing region";
    document.body.append(region, outside);
    const handle = bind(region);
    handle.show("First timed message", { timeout: 100 });
    window.messageWitness = { handle };
  }, modules);
  const text = page.locator('[aria-label="Timed message"] [data-message-content]');
  const dismiss = page.getByRole("button", { name: "Dismiss timed message" });
  const outside = page.getByRole("button", { name: "Outside timing region" });
  const insideBox = (await dismiss.boundingBox())!, outsideBox = (await outside.boundingBox())!;
  await page.clock.runFor(40);
  await page.mouse.move(insideBox.x + 4, insideBox.y + 4);
  await page.clock.runFor(300);
  await expect(text).toHaveText("First timed message");
  await dismiss.focus();
  await page.mouse.move(outsideBox.x + 4, outsideBox.y + 4);
  await page.clock.runFor(300);
  await expect(text).toHaveText("First timed message");
  await outside.focus();
  await page.clock.runFor(59);
  await expect(text).toHaveText("First timed message");
  await page.clock.runFor(1);
  await expect(dismiss).toHaveCount(0);
  await page.evaluate(() => {
    const witness = window.messageWitness!;
    witness.stale = witness.handle.show("Short lived", { timeout: 50 });
  });
  await page.clock.runFor(30);
  await page.evaluate(() => {
    const witness = window.messageWitness!;
    witness.handle.show("Persistent replacement", { timeout: 0 });
    witness.stale!();
  });
  await page.clock.runFor(300);
  await expect(text).toHaveText("Persistent replacement");
  await expect(outside).toBeFocused();
  await page.evaluate(() => window.messageWitness!.handle.dispose());
  await page.clock.runFor(300);
  await expect(text).toBeEmpty();
});

test("Message blocks only the authored scope and restores owned focus without stealing outside focus", async ({ page }) => {
  await page.evaluate(async ({ ui }) => {
    const { bindMessage: bind }: { bindMessage: typeof bindMessage } = await import(ui);
    const wrapper = document.createElement("section");
    wrapper.innerHTML = `
      <div data-blocked-scope><button type="button">Scoped command</button></div>
      <aside data-block-status><p data-message-content></p><button type="button" data-message-dismiss>Dismiss lock</button></aside>
      <button type="button" data-neighbor>Outside command</button>`;
    document.body.append(wrapper);
    const block = wrapper.querySelector<HTMLElement>("[data-blocked-scope]")!, target = block.querySelector("button")!;
    const region = wrapper.querySelector<HTMLElement>("[data-block-status]")!, outside = wrapper.querySelector("[data-neighbor]")!;
    const hits = [0, 0];
    target.addEventListener("click", () => { hits[0]++; });
    outside.addEventListener("click", () => { hits[1]++; });
    target.focus();
    const handle = bind(region, { block });
    handle.show("Wait here");
    window.messageWitness = { handle, hits };
  }, modules);
  const block = page.locator("[data-blocked-scope]"), target = block.locator("button");
  const dismiss = page.getByRole("button", { name: "Dismiss lock" }), outside = page.getByRole("button", { name: "Outside command" });
  await expect(block).toHaveAttribute("inert", "");
  await expect(dismiss).toBeFocused();
  const rect = (await target.boundingBox())!;
  await page.mouse.click(rect.x + 5, rect.y + 5);
  await dismiss.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(target).not.toBeFocused();
  await dismiss.focus();
  await page.keyboard.press("Enter");
  await expect(target).toBeFocused();
  await expect(block).not.toHaveAttribute("inert", /.*/);
  await target.click();
  await page.evaluate(() => window.messageWitness!.handle.show("Please wait again"));
  await outside.click();
  await outside.focus();
  await page.evaluate(() => window.messageWitness!.handle.clear());
  await expect(outside).toBeFocused();
  expect(await page.evaluate(() => window.messageWitness!.hits)).toEqual([1, 1]);
  const restored = await page.evaluate(async ({ ui }) => {
    const { bindMessage: bind }: { bindMessage: typeof bindMessage } = await import(ui);
    const { handle } = window.messageWitness!;
    const block = document.querySelector<HTMLElement>("[data-blocked-scope]")!;
    const region = document.querySelector<HTMLElement>("[data-block-status]")!;
    const target = block.querySelector("button")!, dismiss = region.querySelector("button")!;
    const outside = document.querySelector<HTMLButtonElement>("[data-neighbor]")!;
    target.focus();
    dismiss.addEventListener("focus", () => handle.clear(), { once: true });
    handle.show("Cleared during focus handoff");
    const clearedInFocus = !block.inert && !region.hasAttribute("tabindex") &&
      !region.hasAttribute("data-message-active") && document.activeElement === target;
    dismiss.addEventListener("focus", () => outside.focus(), { once: true });
    handle.show("Focus moves outside");
    const redirected = !region.hasAttribute("tabindex") && document.activeElement === outside;
    outside.blur();
    handle.clear();
    outside.focus();
    handle.show("No focus handoff");
    outside.blur();
    handle.clear();
    const bodyKeptFocus = document.activeElement === document.body;
    handle.show("Dismiss control moves");
    region.after(dismiss);
    await Promise.resolve();
    const movedDismiss = !block.inert && !region.hasAttribute("data-message-active") && !dismiss.hasAttribute("hidden");
    region.append(dismiss);
    block.setAttribute("inert", "authored");
    handle.show("Keep the existing lock");
    handle.dispose();
    const initialInert = block.getAttribute("inert");
    block.removeAttribute("inert");
    const rebound = bind(region, { block });
    const stale = rebound.show("Temporary lock", { timeout: 1000 });
    region.remove();
    await Promise.resolve();
    const detached = !block.inert && !region.hasAttribute("data-message-active");
    stale();
    rebound.dispose();
    return { initialInert, detached, clearedInFocus, redirected, bodyKeptFocus, movedDismiss };
  }, modules);
  expect(restored).toEqual({ initialInert: "authored", detached: true, clearedInFocus: true, redirected: true, bodyKeptFocus: true, movedDismiss: true });
});

test("Message coexists with Form and two independently owned CVC layouts and a document-level region", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui, data, page }) => {
    const { bindForm: formFor, bindMessage: messageFor }: { bindForm: typeof bindForm; bindMessage: typeof bindMessage } = await import(ui);
    const { createRows: rowsFor }: { createRows: typeof createRows } = await import(data);
    const { mountPage: mount }: { mountPage: typeof mountPage } = await import(page);
    const hosts = [document.createElement("section"), document.createElement("article")], viewport = document.createElement("aside");
    document.body.append(...hosts, viewport);
    const windowMessage = messageFor(viewport);
    windowMessage.show("Status for this window");
    const layouts = ["first", "second"].map((layout, index) => mount(hosts[index], {
      view() {
        const root = document.createElement("div");
        const field = `<label>Name <input data-field="name" required aria-describedby="${layout}-context"></label><output data-error-for="name"></output>`;
        const hint = `<aside data-hint><p data-message-content id="${layout}-context"><em>Authored</em></p></aside>`;
        root.innerHTML = index ? `<form>${field}</form><section>${hint}</section>` : `<form>${field}${hint}</form>`;
        return root;
      },
      controller({ root, own }) { return { init() {
        const rows = rowsFor([{ name: layout }]);
        const form = formFor(root.querySelector("form")!, { rows });
        form.bind(rows.entries()[0].id);
        const hint = messageFor(root.querySelector<HTMLElement>("[data-hint]")!);
        hint.show("Hint for " + layout);
        own(rows.dispose);
        own(form.dispose);
        own(hint.dispose);
      } }; }
    }));
    await Promise.all(layouts.map(layout => layout.ready));
    const input = hosts[0].querySelector("input")!, original = hosts[0].querySelector("[data-message-content]")!;
    const otherInput = hosts[1].querySelector("input")!, otherDescription = otherInput.getAttribute("aria-describedby");
    const error = hosts[0].querySelector("[data-error-for]")!;
    input.value = "";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    const described = input.getAttribute("aria-describedby")?.split(/\s+/);
    const followsError = input.getAttribute("aria-invalid") === "true" && Boolean(error.textContent?.trim()) &&
      described?.includes(error.id) && described.includes("first-context");
    await layouts[0].dispose();
    const untouched = hosts[1].querySelector("[data-message-content]")?.textContent === "Hint for second" &&
      otherDescription?.split(/\s+/).includes("second-context") && otherInput.getAttribute("aria-describedby") === otherDescription &&
      viewport.textContent === "Status for this window";
    await layouts[1].dispose();
    windowMessage.dispose();
    return { followsError, untouched, restored: input.getAttribute("aria-describedby") === "first-context" && original.querySelector("em")?.textContent === "Authored",
      idsUnique: [...document.querySelectorAll("[id]")].length === new Set([...document.querySelectorAll("[id]")].map(element => element.id)).size };
  }, modules);
  expect(actual).toEqual({ followsError: true, untouched: true, restored: true, idsUnique: true });
});
