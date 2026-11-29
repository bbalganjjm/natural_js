// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { bindNotify, NotifyHandle } from "../../src/ui/index.js";

type Options = NonNullable<Parameters<NotifyHandle["show"]>[1]>;
declare global {
  interface Window {
    notifyActions: {
      bind: typeof bindNotify;
      primary: HTMLElement;
      secondary: HTMLElement;
      first: NotifyHandle;
      second: NotifyHandle;
      original: string;
      template: Element;
      originalStatus: ChildNode;
      scopes(): { ids: string[]; linked: boolean };
      markup: string;
    };
  }
}

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const ui = source("../../src/ui/index.ts");
const layout = (label: string, alternate = false) => {
  const list = alternate ? "ol" : "ul", tag = alternate ? "aside" : "section";
  return `<${tag} data-notify aria-label="${label}">
    <${list} data-notify-list><li data-notify-template>
      <div data-notify-message><!---->Original message</div>
      <button type="button" data-notify-action>Run action</button>
      <a data-notify-link>Open detail</a>
      <button type="button" data-notify-close>Dismiss notice</button>
    </li></${list}>
    <p data-notify-status role="status" aria-live="off" class="visually-hidden"><span>Authored status</span></p>
    <p data-notify-alert role="alert" class="visually-hidden"><strong>Authored alert</strong></p>
  </${tag}>`;
};
const first = (page: Page) => page.getByRole("region", { name: "Main notifications" });
const second = (page: Page) => page.getByRole("region", { name: "Side notifications" });
const notices = (root: ReturnType<typeof first>) => root.locator("[data-notify-list] > li");
const fixedTime = new Date("2026-01-01T00:00:00Z");
async function freeze(page: Page) {
  await page.clock.install({ time: fixedTime });
  await page.clock.pauseAt(new Date(fixedTime.getTime() + 1000));
}

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
  await page.evaluate(async ({ ui, primaryMarkup, secondaryMarkup }) => {
    const { bindNotify: bind }: { bindNotify: typeof bindNotify } = await import(ui);
    document.body.innerHTML = `<style>
      .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      [data-notify] { margin: 32px 16px; }
    </style><main><button type="button" data-outside>Outside</button>${primaryMarkup}${secondaryMarkup}
      <div id="notify-local-detail">Local detail</div></main>`;
    const [primary, secondary] = [...document.querySelectorAll<HTMLElement>("[data-notify]")];
    const original = primary.outerHTML, template = primary.querySelector("[data-notify-template]")!;
    const originalStatus = primary.querySelector("[data-notify-status]")!.firstChild!;
    window.notifyActions = { bind, primary, secondary, first: bind(primary), second: bind(secondary), original, template, originalStatus,
      markup: primaryMarkup,
      scopes() {
        const ids = [...document.querySelectorAll<HTMLElement>("[id]")].map(element => element.id);
        const linked = [...document.querySelectorAll<HTMLElement>("[data-notify] [aria-describedby]")].every(control => {
          const message = control.closest("li")?.querySelector("[data-notify-message]");
          const names = control.getAttribute("aria-describedby")?.split(/\s+/);
          return !!message?.id && names?.includes(message.id) && document.getElementById(message.id) === message;
        });
        return { ids, linked };
      }
    };
  }, { ui, primaryMarkup: layout("Main notifications"), secondaryMarkup: layout("Side notifications", true) });
});

test("authored rich notices keep separate stack order and stable plain live channels", async ({ page }) => {
  const outside = page.getByRole("button", { name: "Outside" });
  await outside.focus();
  const summary = await page.evaluate(() => {
    const scope = window.notifyActions, template = document.createElement("template");
    template.innerHTML = '<p>Queued <strong class="count" lang="en">two</strong> tasks<br>Ready</p><p>Next</p>';
    const surface = document.createElement("div");
    surface.style.cssText = "position:fixed;top:12px;right:12px;width:16rem;height:12rem;z-index:2";
    document.body.append(surface);
    scope.secondary.style.cssText = "position:fixed;top:12px;right:12px;width:16rem;z-index:3;margin:0";
    const status = scope.primary.querySelector("[data-notify-status]"), alert = scope.primary.querySelector("[data-notify-alert]");
    const literal = scope.first.show("<em>Literal</em>");
    scope.first.show(template, { urgent: true });
    scope.second.show("Side entry");
    scope.first.show("Latest", { urgent: true });
    const stable = scope.primary.querySelector("[data-notify-status]") === status &&
      scope.primary.querySelector("[data-notify-alert]") === alert && alert?.textContent === "Latest";
    literal();
    const links = scope.scopes();
    const bounds = scope.secondary.getBoundingClientRect();
    const top = document.elementFromPoint(bounds.left + 8, bounds.top + 8);
    const authoredPlacement = bounds.top === 12 && Math.abs(document.documentElement.clientWidth - bounds.right - 12) < 1 &&
      top !== null && scope.secondary.contains(top) && !surface.contains(top);
    return { stable, authoredPlacement, unique: new Set(links.ids).size === links.ids.length, linked: links.linked,
      authored: template.content.querySelector("strong")?.textContent };
  });
  expect(summary).toEqual({ stable: true, authoredPlacement: true, unique: true, linked: true, authored: "two" });
  await expect(outside).toBeFocused();
  await expect(notices(first(page))).toHaveCount(2);
  await expect(notices(second(page))).toHaveCount(1);
  await expect(notices(first(page)).first().locator("strong.count[lang=en]")).toHaveText("two");
  await expect(notices(first(page)).last().locator("[data-notify-message]")).toHaveText("Latest");
  await expect(first(page).locator("li br")).toHaveCount(1);
  await page.evaluate(() => {
    const template = document.createElement("template");
    template.innerHTML = '<p>First <em>line</em><br>Second</p><p>Third</p>';
    window.notifyActions.first.show(template);
    window.notifyActions.first.show("<em>Literal</em>", { urgent: true });
  });
  await expect(first(page).getByRole("status")).toHaveText("First line Second Third");
  await expect(first(page).getByRole("alert")).toHaveText("<em>Literal</em>");
  await expect(first(page).getByRole("alert").locator("em")).toHaveCount(0);
  await expect(second(page).getByRole("status")).toHaveText("Side entry");
  await expect(first(page).getByRole("status")).toHaveAttribute("aria-atomic", "true");
  await expect(first(page).getByRole("alert")).toHaveAttribute("aria-live", "assertive");
});

test("native keyboard activates a function button and local link without implicit dismissal", async ({ page }) => {
  await page.evaluate(() => {
    const scope = window.notifyActions;
    const run = function (this: unknown, context: { element: HTMLButtonElement; event: MouseEvent; dismiss: () => void }) {
      "use strict";
      const { element, event, dismiss } = context;
      scope.primary.dataset.plainReceiver = String(this === undefined);
      if (event.isTrusted && element instanceof HTMLButtonElement) {
        scope.primary.dataset.calls = String(Number(scope.primary.dataset.calls ?? 0) + 1);
      }
      if (scope.primary.dataset.dismiss === "yes") dismiss();
    };
    scope.first.show("Run this notice", { action: { run } });
    const base = document.createElement("base");
    base.href = "/authored-base/";
    document.head.prepend(base);
    scope.first.show("Link notice", { action: { href: "#notify-local-detail" } });
  });
  const root = first(page), button = root.getByRole("button", { name: "Run action" });
  const link = root.getByRole("link", { name: "Open detail" });
  await button.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  await expect(root).toHaveAttribute("data-calls", "2");
  await expect(root).toHaveAttribute("data-plain-receiver", "true");
  await expect(notices(root)).toHaveCount(2);
  await button.evaluate(control => control.addEventListener("click", event => event.preventDefault(), { once: true }));
  await button.click();
  await expect(root).toHaveAttribute("data-calls", "2");
  await link.focus();
  await page.keyboard.press("Space");
  expect(new URL(page.url()).hash).toBe("");
  await link.evaluate(control => control.addEventListener("click", event => event.preventDefault(), { once: true }));
  await page.keyboard.press("Enter");
  expect(new URL(page.url()).hash).toBe("");
  await expect(link).toHaveAttribute("href", new URL("#notify-local-detail", page.url()).href);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#notify-local-detail$/);
  await expect(notices(root)).toHaveCount(2);
  await root.evaluate(element => { element.dataset.dismiss = "yes"; });
  await button.click();
  await expect(root).toHaveAttribute("data-calls", "3");
  await expect(notices(root)).toHaveCount(1);

  await page.evaluate(() => document.querySelector("base")?.remove());
  await page.route("**/m121-local-notice", route => route.fulfill({ contentType: "text/html", body: "<h1>Local receipt</h1>" }));
  await page.evaluate(() => window.notifyActions.second.show("Relative notice", { action: { href: "./m121-local-notice" } }));
  await second(page).getByRole("link", { name: "Open detail" }).click();
  await expect(page.getByRole("heading", { name: "Local receipt" })).toBeVisible();
});

test("independent deadlines pause while either pointer or focus remains in one notice", async ({ page }) => {
  await freeze(page);
  await page.evaluate(() => {
    const scope = window.notifyActions;
    scope.first.show("Persistent");
    scope.first.show("Paused together", { timeout: 100 });
    scope.first.show("Independent", { timeout: 100, urgent: true });
  });
  const root = first(page), paused = notices(root).filter({ hasText: "Paused together" });
  const inside = paused.getByRole("button", { name: "Dismiss notice" });
  const outside = page.getByRole("button", { name: "Outside" });
  const box = (await inside.boundingBox())!, exit = (await outside.boundingBox())!;
  await page.clock.runFor(40);
  await page.mouse.move(box.x + 5, box.y + 5);
  await page.clock.runFor(80);
  await expect(paused).toBeVisible();
  await expect(notices(root).filter({ hasText: "Independent" })).toHaveCount(0);
  await inside.focus();
  await page.mouse.move(exit.x + 5, exit.y + 5);
  await page.clock.runFor(100);
  await expect(paused).toBeVisible();
  await outside.focus();
  await page.clock.runFor(59);
  await expect(paused).toBeVisible();
  await page.clock.runFor(1);
  await expect(paused).toHaveCount(0);
  await expect(root.locator("[data-notify-message]")).toHaveText(["Persistent"]);
  await expect(outside).toBeFocused();
  await page.evaluate(() => window.notifyActions.first.show("Removed focus", { timeout: 100 }));
  const removedFocus = notices(root).filter({ hasText: "Removed focus" });
  const removedButton = removedFocus.getByRole("button", { name: "Dismiss notice" });
  await removedButton.focus();
  await page.clock.runFor(120);
  await expect(removedFocus).toBeVisible();
  await removedButton.evaluate(button => button.remove());
  await page.clock.runFor(100);
  await expect(removedFocus).toHaveCount(0);
});

test("clear, detachment and disposal revoke stale controls and preserve independently rebound notices", async ({ page }) => {
  await freeze(page);
  const lifecycle = await page.evaluate(async () => {
    const scope = window.notifyActions, { primary, first, second } = scope;
    const status = primary.querySelector("[data-notify-status]")!;
    const stale = first.show("Short timed link", { timeout: 50, action: { href: "#notify-local-detail" } });
    const staleLink = primary.querySelector<HTMLAnchorElement>("a[data-notify-link]")!;
    first.clear();
    stale();
    const clear = !staleLink.hasAttribute("href") && !primary.querySelector("[data-notify-message]");
    const extracted = first.show("Extracted link", { action: { href: "#notify-local-detail" } });
    const moved = primary.querySelector<HTMLAnchorElement>("a[data-notify-link]")!;
    document.body.append(moved);
    const blocked = !moved.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    const revoked = !moved.hasAttribute("href");
    moved.remove();
    extracted();
    const later = first.show("Detached timed link", { timeout: 50, action: { href: "#notify-local-detail" } });
    const link = primary.querySelector<HTMLAnchorElement>("a[data-notify-link]")!;
    const host = primary.parentElement!;
    second.show("Independent side");
    primary.remove();
    await Promise.resolve();
    const detached = !link.hasAttribute("href") && status.textContent === "";
    first.dispose();
    host.prepend(primary);
    const restored = primary.outerHTML === scope.original && primary.querySelector("[data-notify-template]") === scope.template &&
      status.firstChild === scope.originalStatus;
    scope.first = scope.bind(primary);
    scope.first.show("New persistent notice", { urgent: true });
    stale();
    later();
    staleLink.click();
    link.click();
    return { clear, blocked, revoked, detached, restored, hash: location.hash };
  });
  expect(lifecycle).toEqual({ clear: true, blocked: true, revoked: true, detached: true, restored: true, hash: "" });
  await page.clock.runFor(200);
  await expect(first(page).getByRole("alert")).toHaveText("New persistent notice");
  await expect(second(page).getByRole("status")).toHaveText("Independent side");
  await expect(notices(first(page))).toHaveCount(1);
});

test("invalid markup, passive content and link actions fail before changing visible notices", async ({ page }) => {
  const result = await page.evaluate(() => {
    const scope = window.notifyActions;
    scope.first.show("Keep text");
    const baseline = scope.primary.outerHTML;
    function capture(work: () => unknown) {
      try { work(); return ""; } catch (cause) { return (cause as { code: string }).code; }
    }
    const contents = [
      '<a href="/same-origin">Link belongs in the authored slot</a>',
      '<p id="repeated">Fixed ID</p>',
      '<strong onclick="void 0">Event attribute</strong>',
      '<template><span>Nested template</span></template>'
    ].map(html => {
      const template = document.createElement("template");
      template.innerHTML = html;
      return capture(() => scope.first.show(template));
    });
    const rejected = [
      { href: "javascript:void(0)" }, { href: "data:text/plain,local" },
      { href: "https://[invalid" }, { href: "#notify-local-detail", run() {} }
    ].map(action => capture(() => scope.first.show("Rejected", { action } as Options)));
    const timeout = capture(() => scope.first.show("Rejected", { timeout: -1 }));
    const atomic = scope.primary.outerHTML === baseline;
    const markup = [
      scope.markup.replace("Open detail</a>", "</a>"),
      scope.markup.replace("data-notify-close>", "data-notify-close data-notify-action>"),
      scope.markup.replace("Original message</div>", 'Original message<a href="/local">Unexpected</a></div>')
    ].map(html => {
      const author = document.createElement("template");
      author.innerHTML = html;
      const root = author.content.firstElementChild as HTMLElement;
      document.querySelector("main")!.append(root);
      const original = root.outerHTML;
      const code = capture(() => scope.bind(root).dispose());
      const unchanged = root.outerHTML === original;
      root.remove();
      return { code, unchanged };
    });
    const base = document.createElement("base");
    base.href = "/docs/application/";
    document.head.prepend(base);
    const safe = ["route", "#notify-local-detail", "mailto:local@example.invalid", "tel:+15550100"].map(href => {
      const remove = scope.first.show("Valid native action", { action: { href } });
      const added = scope.primary.querySelector<HTMLAnchorElement>("[data-notify-link]")!;
      const expected = new URL(href, href.startsWith("#") ? location.href : base.href).href;
      const hasExpectedHref = added.getAttribute("href") === expected;
      remove();
      return hasExpectedHref;
    });
    base.remove();
    return { contents, rejected, timeout, atomic, markup, safe };
  });
  expect(result).toEqual({
    contents: Array(4).fill("NOTIFY_MESSAGE"),
    rejected: Array(4).fill("NOTIFY_ACTION"),
    timeout: "NOTIFY_MESSAGE",
    atomic: true,
    markup: ["NOTIFY_NAME", "NOTIFY_MARKUP", "NOTIFY_MARKUP"].map(code => ({ code, unchanged: true })),
    safe: [true, true, true, true]
  });
});

test("authored action labels and scoped descriptions pass accessibility checks and support focus fallback", async ({ page }) => {
  await page.evaluate(() => {
    const scope = window.notifyActions;
    const rich = document.createElement("template");
    rich.innerHTML = '<p>Try the <strong>action</strong>.</p>';
    scope.first.show(rich, { action: { run({ dismiss }) { dismiss(); } } });
    scope.first.show("Read the local detail", { action: { href: "#notify-local-detail" } });
    scope.second.show("Other scope");
  });
  const root = first(page), button = root.getByRole("button", { name: "Run action" });
  const link = root.getByRole("link", { name: "Open detail" });
  await expect(button).toHaveAccessibleDescription("Try the action.");
  await expect(link).toHaveAccessibleDescription("Read the local detail");
  const results = await new AxeBuilder({ page }).include("[data-notify]")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"]).analyze();
  expect(results.violations.map(item => ({ id: item.id, targets: item.nodes.map(node => node.target) }))).toEqual([]);
  await root.getByRole("button", { name: "Dismiss notice" }).last().evaluate(element => { (element as HTMLButtonElement).disabled = true; });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(link).toBeFocused();
  await expect(notices(root)).toHaveCount(1);
  await expect(second(page).getByRole("status")).toHaveText("Other scope");
  const focus = await page.evaluate(() => {
    const { first, primary } = window.notifyActions;
    first.clear();
    const dismiss = first.show("Dismiss this notice");
    first.show("Neighbor");
    const [opener, moved] = primary.querySelectorAll<HTMLButtonElement>("[data-notify-close]");
    document.body.append(moved);
    opener.focus();
    const held = document.activeElement === opener;
    dismiss();
    const restored = document.activeElement === primary;
    moved.remove();
    return { held, restored };
  });
  expect(focus).toEqual({ held: true, restored: true });
});
