// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { mountPage } from "../../src/page/index.js";
import type { bindTabs } from "../../src/ui/index.js";

type Fixture = {
  root: HTMLElement;
  outer: HTMLElement;
  scroll: HTMLElement | null;
  button(key: string): HTMLButtonElement;
  panel(key: string): HTMLElement;
};

declare global {
  interface Window {
    makePolicyTabs: (keys: string[], variant?: "stack" | "side" | "overflow") => Fixture;
    tabPolicies?: { fixture: Fixture; handle: ReturnType<typeof bindTabs> };
  }
}

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const modules = { ui: source("../../src/ui/index.ts"), page: source("../../src/page/index.ts") };

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
  await page.evaluate(() => {
    window.makePolicyTabs = (keys, variant = "stack") => {
      const outer = document.createElement("section");
      const tabs = keys.map(key => `<button type="button" role="tab" data-tab="${key}">${key}</button>`).join("");
      const panels = keys.map(key => `<section role="tabpanel" data-panel="${key}" hidden></section>`).join("");
      const list = `<div role="tablist" aria-label="Policy tabs"${variant === "side" ? ' aria-orientation="vertical"' : ""}>${tabs}</div>`;
      const navigation = variant === "overflow" ? `<button type="button" data-tab-first>First tabs</button>
        <div data-tab-scroll style="width:240px;overflow-x:auto">${list}</div><button type="button" data-tab-last>Last tabs</button>` : list;
      if (variant === "overflow") {
        outer.style.cssText = "max-height:200px;overflow:auto";
        outer.innerHTML = '<div style="height:40px"></div>';
      }
      const root = document.createElement("article");
      root.dataset.tabs = variant;
      root.innerHTML = variant === "side" ?
        `<aside>${navigation}</aside><div>${panels}</div><output role="alert" data-tab-error></output>` :
        `${navigation}${panels}<output role="alert" data-tab-error></output>`;
      outer.append(root);
      if (variant === "overflow") {
        outer.append(Object.assign(document.createElement("div"), { textContent: "Outer end" }));
        outer.lastElementChild!.setAttribute("style", "height:280px");
        root.querySelector('[role="tablist"]')!.setAttribute("style", "display:flex;width:max-content");
        for (const button of root.querySelectorAll<HTMLButtonElement>("[data-tab]")) button.style.flex = "0 0 110px";
      }
      document.body.append(outer);
      return { root, outer, scroll: root.querySelector<HTMLElement>("[data-tab-scroll]"),
        button: key => root.querySelector<HTMLButtonElement>(`[data-tab="${key}"]`)!,
        panel: key => root.querySelector<HTMLElement>(`[data-panel="${key}"]`)! };
    };
  });
});

test("Tabs chooses the prepared active entry and suppresses only startup activation notification", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui, page }) => {
    const { bindTabs: bind }: { bindTabs: typeof bindTabs } = await import(ui);
    const { mountPage: mount }: { mountPage: typeof mountPage } = await import(page);
    const fixture = window.makePolicyTabs(["Classic", "Modern"]);
    const calls: string[] = [];
    const first = bind(fixture.root, {
      pages: {
        Classic: host => mount(host, { view: () => document.createElement("article"), controller: () => ({}) }),
        Modern: { active: true,
          prepare(mount, host) {
            return mount({ view: () => document.createElement("article"),
              controller({ input }) { return {
                init() { calls.push(`init:${input}:${host === fixture.panel("Modern")}`); },
                activate() { calls.push("controller:activate"); }
              }; } }, "fixed input");
          },
          onOpen({ key, data, button, panel }) {
            calls.push(`open:${key}:${String(data)}:${button === fixture.button(key) && panel === fixture.panel(key)}`);
          }
        }
      },
      suppressInitialActivate: true,
      onLoad({ key }) { calls.push("load:" + key); },
      onActivate({ key, data }) { calls.push(`active:${key}:${String(data)}`); }
    });
    await first.ready;
    const initial = first.selected(), started = calls.slice();
    await first.select("Classic", "classic data");
    await first.select("Modern", "return data");
    const selected = first.selected();
    await first.dispose();
    return { initial, started, selected, calls };
  }, modules);
  expect(actual.initial).toBe("Modern");
  expect(actual.started).toEqual(["init:fixed input:true", "load:Modern", "controller:activate", "open:Modern:undefined:true"]);
  expect(actual.selected).toBe("Modern");
  expect(actual.calls.slice(actual.started.length)).toEqual([
    "load:Classic", "active:Classic:classic data", "controller:activate", "active:Modern:return data", "open:Modern:return data:true"
  ]);
});

test("Tabs prewarms a URL while hidden without blocking initial selection and uses the prepared page before recreating", async ({ page }) => {
  let requests = 0;
  await page.route("**/m75-tab-details.html", route => {
    requests++;
    return route.fulfill({ contentType: "text/html", body: '<article><label>Detail <input value="authored"></label></article>' });
  });
  const actual = await page.evaluate(async ({ ui }) => {
    const { bindTabs: bind }: { bindTabs: typeof bindTabs } = await import(ui);
    const fixture = window.makePolicyTabs(["Home", "Details"], "side");
    let release!: () => void, enter!: () => void, markLoaded!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const loaded = new Promise<void>(resolve => { markLoaded = resolve; });
    const calls: string[] = [];
    let pages = 0, disposals = 0;
    const tabs = bind(fixture.root, { initial: "Home", pages: {
      Home: { prepare: mount => mount({ view: () => document.createElement("article"), controller: () => ({}) }) },
      Details: { active: true, preload: true, lifetime: "recreate",
        prepare(mount) {
          return mount({ view: new URL("/m75-tab-details.html", location.href), controller() {
            const instance = ++pages;
            return {
              init() { if (instance === 1) { enter(); return held; } },
              activate() { calls.push("activate:" + instance); },
              dispose() { disposals++; }
            };
          } });
        },
        onOpen({ data }) { calls.push("open:" + String(data)); }
      }
    }, onLoad({ key, panel }) {
      if (key === "Details") { calls.push("load:" + panel.hidden); markLoaded(); }
    } });
    await Promise.all([tabs.ready, entered]);
    const unblocked = tabs.selected() === "Home" && fixture.panel("Details").hidden && calls.length === 0;
    release();
    await loaded;
    const prepared = fixture.panel("Details").querySelector("input")!;
    const quiet = calls.slice();
    await tabs.select("Details", "first");
    const used = fixture.panel("Details").querySelector("input") === prepared;
    prepared.value = "discarded draft";
    await tabs.select("Home");
    const dropped = !prepared.isConnected && disposals === 1;
    await tabs.select("Details", "second");
    const next = fixture.panel("Details").querySelector("input")!;
    const recreated = next !== prepared && next.value === "authored" && pages === 2;
    await tabs.dispose();
    return { unblocked, quiet, used, dropped, recreated, disposals, calls };
  }, modules);
  expect(requests).toBe(2);
  expect(actual).toEqual({ unblocked: true, quiet: ["load:true"], used: true, dropped: true, recreated: true, disposals: 2,
    calls: ["load:true", "activate:1", "open:first", "load:false", "activate:2", "open:second"] });
});

test("Tabs disables live entries, keeps outside focus and restores the retained draft when re-enabled", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui }) => {
    const { bindTabs: bind }: { bindTabs: typeof bindTabs } = await import(ui);
    const fixture = window.makePolicyTabs(["A", "B", "C", "Locked"], "side");
    const outside = document.createElement("button");
    outside.textContent = "Outside tabs";
    document.body.append(outside);
    fixture.button("Locked").disabled = true;
    function content() {
      const page = document.createElement("article");
      page.innerHTML = '<label>Draft <input></label>';
      return page;
    }
    const tabs = bind(fixture.root, {
      initial: "B",
      pages: {
        A: { prepare: mount => mount({ view: content, controller: () => ({}) }) },
        B: { prepare: mount => mount({ view: content, controller: () => ({}) }) },
        C: { prepare: mount => mount({ view: content, controller: () => ({}) }) },
        Locked: { disabled: true, prepare: mount => mount({ view: content, controller: () => ({}) }) }
      }
    });
    await tabs.ready;
    const draft = fixture.panel("B").querySelector("input")!;
    draft.value = "stored draft";
    draft.focus();
    const rejected = await tabs.select("Locked").then(() => "resolved", (error: { code: string }) => error.code);
    await tabs.setDisabled("B", true);
    const advanced = tabs.selected() === "C" && document.activeElement === fixture.button("C") && fixture.button("B").disabled;
    await tabs.setDisabled("C", true);
    const wrapped = tabs.selected() === "A";
    outside.focus();
    await tabs.setDisabled("A", true);
    const none = tabs.selected() === null && document.activeElement === outside &&
      [...fixture.root.querySelectorAll('[role="tab"]')].every(item => item.getAttribute("tabindex") === "-1");
    await tabs.setDisabled("B", false);
    const restored = tabs.selected() === "B" && draft === fixture.panel("B").querySelector("input") && draft.value === "stored draft" &&
      document.activeElement === outside;
    await tabs.dispose();
    const authored = fixture.button("Locked").disabled && !fixture.button("A").disabled && !fixture.button("C").disabled;
    return { rejected, advanced, wrapped, none, restored, authored };
  }, modules);
  expect(actual).toEqual({ rejected: "TAB_DISABLED", advanced: true, wrapped: true, none: true, restored: true, authored: true });
});

test("Tabs aborts a superseded activation, recovers after failure and retries a fresh controller", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui }) => {
    const { bindTabs: bind }: { bindTabs: typeof bindTabs } = await import(ui);
    const fixture = window.makePolicyTabs(["Home", "Slow", "Other", "Same", "Self"]);
    function gate() {
      let release!: () => void;
      const wait = new Promise<void>(resolve => { release = resolve; });
      return { release, wait };
    }
    const entered = gate(), held = gate(), enteredSame = gate(), heldSame = gate(), returned = gate();
    const opened: string[] = [], disposed: number[] = [], signals: AbortSignal[] = [];
    let sameInstances = 0, selfDisabled = false;
    const tabs = bind(fixture.root, { initial: "Home", errorText: "Could not load this tab", pages: {
      Home: { prepare: mount => mount({ view: () => document.createElement("article"), controller: () => ({}) }) },
      Slow: {
        prepare(mount) { return mount({ view: () => document.createElement("article"), controller({ signal }) {
          const instance = signals.push(signal);
          return {
            activate() {
              if (instance === 1) { entered.release(); return held.wait; }
              if (instance === 2) throw new Error("Temporary activation failure");
            },
            dispose() { disposed.push(instance); }
          };
        } }); },
        onOpen({ data }) { opened.push("slow:" + String(data)); }
      },
      Other: { prepare: mount => mount({ view: () => document.createElement("article"), controller: () => ({}) }),
        onOpen({ data }) { opened.push("other:" + String(data)); } },
      Same: {
        prepare(mount) { return mount({ view: () => document.createElement("article"), controller() {
          const instance = ++sameInstances;
          return { activate() { if (instance === 1) { enteredSame.release(); return heldSame.wait; } } };
        } }); },
        onOpen({ data }) { opened.push("same:" + String(data)); }
      },
      Self: { prepare: mount => mount({ view: () => document.createElement("article"), controller: () => ({}) }),
        onOpen() { opened.push("self"); } }
    }, onActivate({ key, button }) {
      if (key === "Self") { selfDisabled = true; button.disabled = true; }
      if (key === "Home" && selfDisabled) returned.release();
    } });
    await tabs.ready;
    const older = tabs.select("Same", "old data").then(() => "resolved", (error: Error) => error.name);
    await enteredSame.wait;
    const newest = tabs.select("Same", "new data");
    heldSame.release();
    await newest;
    const same = await older;
    const first = tabs.select("Slow", "superseded").then(() => "resolved", (error: Error) => error.name);
    await entered.wait;
    await tabs.select("Other", "chosen");
    const aborted = await first;
    held.release();
    const second = await tabs.select("Slow", "failed").then(() => "resolved", (error: { code: string }) => error.code);
    const alert = fixture.root.querySelector<HTMLElement>("[data-tab-error]")!;
    const recovered = tabs.selected() === "Other" && !alert.hidden && alert.textContent === "Could not load this tab";
    await tabs.select("Slow", "retry");
    const retry = tabs.selected() === "Slow" && alert.hidden && signals[0].aborted && signals[1].aborted && !signals[2].aborted;
    await tabs.select("Self").catch((cause: Error) => { if (cause.name !== "AbortError") throw cause; });
    await returned.wait;
    const selfQuiet = fixture.button("Self").disabled && tabs.selected() === "Home";
    await tabs.dispose();
    return { same, sameInstances, aborted, second, recovered, retry, selfQuiet, disposed, opened };
  }, modules);
  expect(actual.aborted).toBe("AbortError");
  expect(actual.second).not.toBe("resolved");
  expect(actual).toMatchObject({ same: "AbortError", sameInstances: 2, recovered: true, retry: true, selfQuiet: true,
    disposed: [1, 2, 3], opened: ["same:new data", "other:chosen", "slow:retry"] });
});

test("Tabs reveals local overflow by keyboard, API and authored endpoints without moving ancestors", async ({ page }) => {
  await page.evaluate(async ({ ui, page }) => {
    const { bindTabs: bind }: { bindTabs: typeof bindTabs } = await import(ui);
    const { mountPage: mount }: { mountPage: typeof mountPage } = await import(page);
    const keys = ["One", "Two", "Three", "Four", "Five", "Six"];
    const fixture = window.makePolicyTabs(keys, "overflow");
    const pages = Object.fromEntries(keys.map(key => [key, (host: HTMLElement) =>
      mount(host, { view: () => document.createElement("article"), controller: () => ({}) })]));
    const handle = bind(fixture.root, { initial: "One", pages });
    await handle.ready;
    fixture.outer.scrollTop = 12;
    fixture.button("One").focus({ preventScroll: true });
    window.tabPolicies = { fixture, handle };
  }, modules);
  const tabs = page.locator('[data-tabs="overflow"]'), last = tabs.getByRole("tab", { name: "Six" });
  const firstScroll = tabs.getByRole("button", { name: "First tabs" }), lastScroll = tabs.getByRole("button", { name: "Last tabs" });
  const measure = () => page.evaluate(() => {
    const { fixture, handle } = window.tabPolicies!;
    const pane = fixture.scroll!, right = fixture.button("Six").getBoundingClientRect().right;
    return { local: pane.scrollLeft, outer: fixture.outer.scrollTop, window: window.scrollY,
      visible: right <= pane.getBoundingClientRect().right + 1, selected: handle.selected() };
  });
  const before = await measure();
  await expect(firstScroll).toHaveAttribute("aria-disabled", "true");
  await expect(lastScroll).toHaveAttribute("aria-disabled", "false");
  const scrollport = tabs.locator("[data-tab-scroll]");
  const width = await scrollport.evaluate(port => {
    const width = port.style.width;
    port.style.width = `${port.scrollWidth + 1}px`;
    return width;
  });
  await expect(lastScroll).toHaveAttribute("aria-disabled", "true");
  await scrollport.evaluate((port, width) => { port.style.width = width; }, width);
  await expect(lastScroll).toHaveAttribute("aria-disabled", "false");
  await page.keyboard.press("End");
  await expect(last).toBeFocused();
  await expect(tabs.getByRole("tab", { name: "One" })).toHaveAttribute("aria-selected", "true");
  const keyboard = await measure();
  expect(keyboard).toMatchObject({ outer: before.outer, window: before.window, visible: true, selected: "One" });
  expect(keyboard.local).toBeGreaterThan(200);
  await expect(lastScroll).toHaveAttribute("aria-disabled", "true");
  await firstScroll.click();
  expect((await measure()).local).toBe(0);
  await page.evaluate(() => window.tabPolicies!.handle.reveal("Six"));
  await expect.poll(async () => (await measure()).visible).toBe(true);
  await firstScroll.click();
  await lastScroll.click();
  await expect.poll(async () => (await measure()).visible).toBe(true);
  await page.evaluate(() => window.tabPolicies!.handle.select("One"));
  await expect.poll(async () => (await measure()).local).toBe(0);
  await page.evaluate(() => window.tabPolicies!.handle.select("Six", "programmatic"));
  await expect.poll(() => measure()).toMatchObject({ visible: true, selected: "Six" });
  const otherAxes = await page.evaluate(async ({ ui, page }) => {
    const { bindTabs: bind }: { bindTabs: typeof bindTabs } = await import(ui);
    const { mountPage: mount }: { mountPage: typeof mountPage } = await import(page);
    const keys = ["A", "B", "C", "D", "E"];
    const observed = [];
    for (const vertical of [false, true]) {
      const fixture = window.makePolicyTabs(keys, "overflow"), port = fixture.scroll!;
      const list = fixture.root.querySelector<HTMLElement>('[role="tablist"]')!;
      if (vertical) {
        list.setAttribute("aria-orientation", "vertical");
        list.style.cssText = "display:flex;flex-direction:column;width:130px";
        port.style.cssText = "width:160px;height:85px;overflow-y:auto";
        for (const key of keys) fixture.button(key).style.flex = "0 0 44px";
      } else {
        port.dir = "rtl";
      }
      const handle = bind(fixture.root, { initial: "A", pages: Object.fromEntries(keys.map(key => [key, (host: HTMLElement) =>
        mount(host, { view: () => document.createElement("article"), controller: () => ({}) })])) });
      await handle.ready;
      fixture.outer.scrollTop = 10;
      const before = fixture.outer.scrollTop;
      handle.reveal("E");
      const box = port.getBoundingClientRect(), item = fixture.button("E").getBoundingClientRect();
      const visible = vertical ? item.top >= box.top - 1 && item.bottom <= box.top + port.clientHeight + 1 :
        item.left >= box.left - 1 && item.right <= box.left + port.clientWidth + 1;
      observed.push({ visible, scrolled: vertical ? port.scrollTop > 70 : port.scrollLeft < -70,
        chosen: handle.selected(), outerKept: before === fixture.outer.scrollTop });
      await handle.dispose();
    }
    return observed;
  }, modules);
  expect(otherAxes).toEqual(Array.from({ length: 2 }, () => ({ visible: true, scrolled: true, chosen: "A", outerKept: true })));
});

test("Tabs separates a trusted mouse drag from a click and restores authored overflow controls on disposal", async ({ page }) => {
  await page.evaluate(async ({ ui, page }) => {
    const { bindTabs: bind }: { bindTabs: typeof bindTabs } = await import(ui);
    const { mountPage: mount }: { mountPage: typeof mountPage } = await import(page);
    const fixture = window.makePolicyTabs(["One", "Two", "Three", "Four", "Five"], "overflow");
    const pages = Object.fromEntries(["One", "Two", "Three", "Four", "Five"].map(key => [key, (host: HTMLElement) =>
      mount(host, { view: () => document.createElement("article"), controller: () => ({}) })]));
    const handle = bind(fixture.root, { initial: "One", pages });
    await handle.ready;
    window.tabPolicies = { fixture, handle };
  }, modules);
  const tabs = page.locator('[data-tabs="overflow"]'), second = tabs.getByRole("tab", { name: "Two" });
  await second.click();
  await expect(second).toHaveAttribute("aria-selected", "true");
  await page.evaluate(() => window.tabPolicies!.handle.select("One"));
  const box = (await second.boundingBox())!, x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 85, y, { steps: 5 });
  await page.mouse.up();
  const info = await page.evaluate(() => {
    const { fixture, handle } = window.tabPolicies!;
    return { offset: fixture.scroll!.scrollLeft, selected: handle.selected() };
  });
  expect(info.offset).toBeGreaterThan(40);
  expect(info.selected).toBe("One");
  await tabs.getByRole("button", { name: "First tabs" }).click();
  const clickBox = (await second.boundingBox())!;
  await page.mouse.move(clickBox.x + 40, clickBox.y + 6);
  await page.mouse.down();
  await page.mouse.move(clickBox.x + 42, clickBox.y + 6);
  await page.mouse.up();
  await expect(second).toHaveAttribute("aria-selected", "true");
  const restored = await page.evaluate(async () => {
    const { fixture, handle } = window.tabPolicies!;
    await handle.dispose();
    const controls = [...fixture.root.querySelectorAll<HTMLButtonElement>("[data-tab-first], [data-tab-last]")];
    return controls.every(button => !button.disabled && !button.hidden && !button.hasAttribute("aria-disabled")) &&
      !fixture.button("One").hasAttribute("aria-selected");
  });
  expect(restored).toBe(true);
});

test("Tabs releases a recreated tab when its replacement fails and respects a blur handler's external focus", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui }) => {
    const { bindTabs: bind }: { bindTabs: typeof bindTabs } = await import(ui);
    const fixture = window.makePolicyTabs(["A", "B", "C"]);
    const outside = document.createElement("button");
    outside.textContent = "Application focus";
    document.body.append(outside);
    let instances = 0, disposals = 0, movedFocus = 0;
    const tabs = bind(fixture.root, { initial: "A", pages: {
      A: { lifetime: "recreate", prepare(mount) { return mount({
        view() {
          const root = document.createElement("article");
          root.innerHTML = '<label>Draft <input value="authored"></label>';
          return root;
        },
        controller() { instances++; return { dispose() { disposals++; } }; }
      }); } },
      B: { prepare: mount => mount({ view: () => document.createElement("article"),
        controller: () => ({ activate() { throw new Error("Replacement failed"); } }) }) },
      C: { prepare: mount => mount({ view: () => document.createElement("article"), controller: () => ({}) }) }
    } });
    await tabs.ready;
    const old = fixture.panel("A").querySelector("input")!;
    old.value = "old draft";
    const button = fixture.button("A");
    button.focus();
    button.addEventListener("blur", () => { movedFocus++; outside.focus(); }, { once: true });
    const rejected = await tabs.setDisabled("A", true).then(() => "resolved", (error: { code: string }) => error.code);
    const released = tabs.selected() === null && !old.isConnected && disposals === 1 && fixture.panel("A").hidden;
    const external = movedFocus === 1 && document.activeElement === outside;
    await tabs.select("C");
    const selected = tabs.selected() === "C";
    await tabs.setDisabled("A", false);
    await tabs.select("A");
    const fresh = fixture.panel("A").querySelector("input");
    const recreated = tabs.selected() === "A" && instances === 2 && fresh !== old && fresh?.value === "authored";
    await tabs.dispose();
    return { rejected, released, external, selected, recreated, disposals };
  }, modules);
  expect(actual).toEqual({ rejected: "PAGE_ACTIVATE", released: true, external: true, selected: true, recreated: true, disposals: 2 });
});
