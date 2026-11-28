// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { mountPage } from "../../src/page/index.js";
import type { bindButton, ButtonHandle } from "../../src/ui/index.js";

declare global {
  interface Window {
    buttonWitness?: { handles: ButtonHandle[]; activations: string[]; delegated: number; submits: number };
  }
}

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const modules = { ui: source("../../src/ui/index.ts"), page: source("../../src/page/index.ts") };

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
});

test("Button keeps native form and input behavior and blocks a trusted click on a disabled button child", async ({ page }) => {
  await page.evaluate(async ({ ui }) => {
    const { bindButton: bind }: { bindButton: typeof bindButton } = await import(ui);
    const form = document.createElement("form");
    form.setAttribute("aria-label", "Native button form");
    form.innerHTML = `
      <button disabled><span data-command-child>Submit record</span></button>
      <fieldset><input type="button" value="Native input"></fieldset>`;
    document.body.append(form);
    const submit = form.querySelector("button")!, input = form.querySelector("input")!;
    const state = { handles: [] as ButtonHandle[], activations: [] as string[], delegated: 0, submits: 0 };
    form.addEventListener("click", event => {
      if (event.target instanceof Element && event.target.closest("button") === submit) state.delegated++;
    });
    form.addEventListener("submit", event => { event.preventDefault(); state.submits++; });
    submit.addEventListener("click", () => state.activations.push("submit"));
    input.addEventListener("click", () => state.activations.push("input"));
    const child = submit.querySelector("[data-command-child]")!;
    for (const type of ["click", "dblclick", "auxclick", "mousedown", "mouseup"]) {
      child.addEventListener(type, () => state.activations.push("child:" + type));
    }
    state.handles.push(bind(submit), bind(input));
    window.buttonWitness = state;
  }, modules);
  const form = page.getByRole("form", { name: "Native button form" });
  const submit = form.getByRole("button", { name: "Submit record" });
  const child = (await form.locator("[data-command-child]").boundingBox())!;
  await expect(submit).toBeDisabled();
  const x = child.x + child.width / 2, y = child.y + child.height / 2;
  await page.mouse.dblclick(x, y);
  await page.mouse.click(x, y, { button: "middle" });
  await submit.evaluate(element => {
    const label = document.createElement("strong");
    label.dataset.addedCommand = "";
    label.textContent = " Dynamic child";
    label.addEventListener("click", () => window.buttonWitness!.activations.push("added-child"));
    element.append(label);
  });
  const dynamic = form.locator("[data-added-command]");
  const added = (await dynamic.boundingBox())!;
  await page.mouse.click(added.x + added.width / 2, added.y + added.height / 2);
  const blocked = await page.evaluate(() => {
    const { handles: [submit], activations, delegated, submits } = window.buttonWitness!;
    return { disabled: submit.disabled(), activations, delegated, submits };
  });
  expect(blocked).toEqual({ disabled: true, activations: [], delegated: 0, submits: 0 });
  await dynamic.evaluate(element => element.closest("form")!.append(element));
  await dynamic.click();
  await page.evaluate(() => window.buttonWitness!.handles[0].setDisabled(false));
  await submit.focus();
  await page.keyboard.press("Enter");
  const input = form.getByRole("button", { name: "Native input" });
  await input.focus();
  await page.keyboard.press("Space");
  const inherited = await page.evaluate(() => {
    const { handles: [submit, button], activations, delegated, submits } = window.buttonWitness!;
    const form = document.querySelector<HTMLFormElement>('form[aria-label="Native button form"]')!;
    const input = form.querySelector("input")!, fieldset = form.querySelector("fieldset")!;
    fieldset.disabled = true;
    const inherited = button.disabled();
    input.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    fieldset.disabled = false;
    submit.dispose(); button.dispose();
    return { inherited, activations, delegated, submits, restored: form.querySelector("button")!.disabled && !input.disabled };
  });
  expect(inherited).toEqual({ inherited: true, activations: ["added-child", "submit", "input"], delegated: 1, submits: 1, restored: true });
});

test("Button preserves enabled links and gives action anchors one activation per pointer, Enter and Space", async ({ page }) => {
  await page.evaluate(async ({ ui }) => {
    const { bindButton: bind }: { bindButton: typeof bindButton } = await import(ui);
    const section = document.createElement("section");
    section.innerHTML = `
      <a href="#button-link-target">Go to target</a>
      <a class="authored"><span>Apply action</span></a>
      <a href="#unwanted-button-action" role="button">Confirm action</a>
      <span id="button-link-target"></span>`;
    document.body.append(section);
    const [link, action, command] = [...section.querySelectorAll("a")];
    const activations: string[] = [];
    link.addEventListener("click", () => activations.push("link"));
    action.addEventListener("click", () => activations.push("action"));
    command.addEventListener("click", event => { event.preventDefault(); activations.push("command"); });
    section.addEventListener("keydown", event => {
      if (event.target === link && event.key === " " && event.defaultPrevented) activations.push("link-space-cancelled");
    });
    window.buttonWitness = { handles: [bind(link), bind(action), bind(command)], activations, delegated: 0, submits: 0 };
  }, modules);
  const link = page.getByRole("link", { name: "Go to target" });
  await link.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#button-link-target$/);
  const action = page.getByRole("button", { name: "Apply action" });
  await expect(action).toHaveAttribute("tabindex", "0");
  await action.getByText("Apply action").click();
  await action.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  const command = page.getByRole("button", { name: "Confirm action" });
  await command.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  expect(await page.evaluate(() => window.buttonWitness!.activations)).toEqual(["link", "action", "action", "action", "command", "command"]);
  await expect(page).toHaveURL(/#button-link-target$/);
  const restored = await action.evaluate(element => {
    const action = element as HTMLAnchorElement, child = action.firstChild;
    window.buttonWitness!.handles[1].dispose();
    return { role: action.getAttribute("role"), tab: action.getAttribute("tabindex"), sameChild: action.firstChild === child, className: action.className };
  });
  expect(restored).toEqual({ role: null, tab: null, sameChild: true, className: "authored" });
});

test("Button blocks disabled anchor navigation and earlier bubble actions and restores authored attributes", async ({ page }) => {
  await page.evaluate(async ({ ui }) => {
    const { bindButton: bind }: { bindButton: typeof bindButton } = await import(ui);
    const section = document.createElement("section");
    section.innerHTML = `<a href="./#button-previous" aria-disabled="false" tabindex="2" class="quiet" style="padding: 2px"><span>Previous view</span></a>`;
    document.body.append(section);
    const anchor = section.querySelector("a")!;
    const activations: string[] = [];
    for (const type of ["click", "auxclick", "pointerdown", "keydown"]) {
      anchor.addEventListener(type, () => activations.push("target:" + type));
      section.addEventListener(type, () => activations.push("outer:" + type));
    }
    window.buttonWitness = { handles: [bind(anchor, { disabled: true })], activations, delegated: 0, submits: 0 };
  }, modules);
  const link = page.getByRole("link", { name: "Previous view" });
  await expect(link).toHaveAttribute("aria-disabled", "true");
  await expect(link).toHaveAttribute("tabindex", "-1");
  await expect(link).not.toHaveAttribute("href", /.+/);
  const target = (await link.getByText("Previous view").boundingBox())!;
  await page.mouse.click(target.x + target.width / 2, target.y + target.height / 2);
  await link.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  const result = await link.evaluate(element => {
    const anchor = element as HTMLAnchorElement, child = anchor.firstElementChild!;
    const { handles: [handle], activations } = window.buttonWitness!;
    const aux = new MouseEvent("auxclick", { button: 1, bubbles: true, cancelable: true });
    child.dispatchEvent(aux);
    const blocked = activations.slice();
    handle.setDisabled(false);
    const resumed = [anchor.getAttribute("href"), anchor.getAttribute("aria-disabled"), anchor.getAttribute("tabindex"), anchor.getAttribute("role")];
    handle.setDisabled(true);
    handle.dispose();
    return { blocked, aux: aux.defaultPrevented, resumed, restored: [anchor.getAttribute("href"), anchor.getAttribute("aria-disabled"),
      anchor.getAttribute("tabindex"), anchor.getAttribute("role"), anchor.className, anchor.style.padding], sameChild: child === anchor.firstElementChild };
  });
  expect(result).toEqual({ blocked: [], aux: true, resumed: ["./#button-previous", "false", "2", null],
    restored: ["./#button-previous", "false", "2", null, "quiet", "2px"], sameChild: true });
  await link.click();
  await expect(page).toHaveURL(/#button-previous$/);
});

test("Button clears a held Space on blur, disable and disposal", async ({ page }) => {
  await page.evaluate(async ({ ui }) => {
    const { bindButton: bind }: { bindButton: typeof bindButton } = await import(ui);
    const section = document.createElement("section");
    section.innerHTML = '<a>Queue action</a><button type="button">Other control</button>';
    document.body.append(section);
    const anchor = section.querySelector("a")!;
    const activations: string[] = [];
    anchor.addEventListener("click", () => activations.push("click"));
    window.buttonWitness = { handles: [bind(anchor)], activations, delegated: 0, submits: 0 };
  }, modules);
  const anchor = page.getByText("Queue action", { exact: true });
  await anchor.focus();
  await page.keyboard.down("Space");
  await page.keyboard.down("Space");
  expect(await page.evaluate(() => window.buttonWitness!.activations)).toEqual([]);
  await page.keyboard.up("Space");
  await page.keyboard.down("Space");
  await page.getByRole("button", { name: "Other control" }).focus();
  await anchor.focus();
  await page.keyboard.up("Space");
  await page.keyboard.down("Space");
  await page.evaluate(() => {
    const handle = window.buttonWitness!.handles[0];
    handle.setDisabled(true);
    handle.setDisabled(false);
  });
  await anchor.focus();
  await page.keyboard.up("Space");
  await page.keyboard.down("Space");
  await page.evaluate(() => window.buttonWitness!.handles[0].dispose());
  await page.keyboard.up("Space");
  expect(await page.evaluate(() => window.buttonWitness!.activations)).toEqual(["click"]);
});

test("Button owns ordered creation resources, rolls back failed hooks and can bind again", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui }) => {
    const { bindButton: bind }: { bindButton: typeof bindButton } = await import(ui);
    const native = document.createElement("input");
    native.type = "button";
    native.value = "Owned";
    document.body.append(native);
    const marks: string[] = [];
    const original = native.outerHTML;
    const attempt = (options: Parameters<typeof bindButton>[1]) => {
      try { bind(native, options).dispose(); return false; } catch { return native.outerHTML === original; }
    };
    const beforeFailure = attempt({ disabled: true, beforeCreate({ own }) {
      own(() => { marks.push("before failure cleanup"); }); throw new Error("Before creation");
    } });
    const afterFailure = attempt({ disabled: true, beforeCreate({ own }) {
      own(() => { marks.push("before cleanup"); });
    }, onCreate({ element, handle, own }) {
      marks.push(element === native && handle.disabled() ? "created disabled" : "bad creation");
      own(() => { marks.push("after cleanup"); }); throw new Error("After creation");
    } });
    const asyncFailure = attempt({ async beforeCreate({ own }) {
      own(() => { marks.push("async cleanup"); });
      throw new Error("Synchronous hooks only");
    } });
    let clicks = 0;
    const handle = bind(native, { beforeCreate({ element }) {
      marks.push(element === native && !native.disabled ? "before enabled" : "bad before");
    }, onCreate({ element, handle, own }) {
      marks.push(element === native && !handle.disabled() ? "created enabled" : "bad creation");
      const click = () => { clicks++; };
      element.addEventListener("click", click);
      own(() => element.removeEventListener("click", click));
    } });
    let duplicateRejected = false;
    try { bind(native); } catch { duplicateRejected = true; }
    native.click();
    handle.dispose(); handle.dispose();
    native.click();
    const rebound = bind(native);
    rebound.dispose();
    let unsupportedRejected = false;
    try { bind(Object.assign(document.createElement("input"), { type: "text" })); }
    catch { unsupportedRejected = true; }
    return { beforeFailure, afterFailure, asyncFailure, marks, clicks, duplicateRejected, unsupportedRejected, restored: native.outerHTML === original };
  }, modules);
  expect(actual).toEqual({ beforeFailure: true, afterFailure: true, asyncFailure: true,
    marks: ["before failure cleanup", "created disabled", "after cleanup", "before cleanup", "async cleanup", "before enabled", "created enabled"],
    clicks: 1, duplicateRejected: true, unsupportedRejected: true, restored: true });
});

test("Button uses explicit scoped presets and releases owned actions across two CVC page lifetimes", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui, page }) => {
    const { bindButton: bind }: { bindButton: typeof bindButton } = await import(ui);
    const { mountPage: mount }: { mountPage: typeof mountPage } = await import(page);
    const hosts = ["section", "article"].map(tag => document.createElement(tag));
    document.body.append(...hosts);
    const calls: string[] = [], cleans: string[] = [];
    const scopes = [
      { name: "First", disabled: false, markup: '<button type="button"><span>Open</span></button>' },
      { name: "Second", disabled: true, markup: '<nav><a>Open</a></nav>' }
    ];
    const pages = scopes.map((scope, index) => mount(hosts[index], {
      view() { const view = document.createElement("div"); view.innerHTML = scope.markup; return view; },
      controller({ root, own }) { return { init() {
        const element = root.querySelector<HTMLButtonElement | HTMLAnchorElement>("button, a")!;
        const handle = bind(element, { disabled: scope.disabled, onCreate({ element, own }) {
          const click = () => { calls.push(scope.name); };
          element.addEventListener("click", click);
          own(() => { element.removeEventListener("click", click); cleans.push(scope.name); });
        } });
        own(handle.dispose);
      } }; }
    }));
    await Promise.all(pages.map(page => page.ready));
    const first = hosts[0].querySelector("button")!, second = hosts[1].querySelector("a")!;
    first.click(); second.click();
    scopes[0].disabled = true;
    await pages[0].reload();
    const replacement = hosts[0].querySelector("button")!;
    first.click(); replacement.click();
    await pages[1].dispose();
    second.click();
    const independent = first !== replacement && replacement.disabled && replacement.isConnected && !second.isConnected;
    await pages[0].dispose();
    return { calls, cleans, independent, restored: !first.disabled && !replacement.disabled && second.getAttribute("role") === null };
  }, modules);
  expect(actual).toEqual({ calls: ["First"], cleans: ["First", "Second", "First"], independent: true, restored: true });
});
