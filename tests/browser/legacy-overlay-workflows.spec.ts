// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const source = (file: string) => `/@fs/${fileURLToPath(new URL(file, import.meta.url)).replaceAll("\\", "/")}`;
const modules = { page: source("../../src/page/index.ts"), ui: source("../../src/ui/index.ts") };

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
});

test("authored Alert confirmation preserves local and shared decisions and distinguishes hiding from removal", async ({ page }) => {
  const witness = await page.evaluateHandle(async ({ ui }) => {
    const { openAlert }: typeof import("../../src/ui/index.js") = await import(ui);
    const region = document.createElement("section");
    region.innerHTML = `<button type="button">Remove employee</button>
      <dialog aria-label="퇴사 처리" aria-describedby="overlay-confirm-message">
        <p id="overlay-confirm-message" data-alert-message><strong>Ada</strong>의 기록을 삭제할까요?<br>삭제 후에는 복구할 수 없습니다.</p>
        <button type="button" data-alert-ok>삭제</button><button type="button" data-alert-cancel>취소</button>
      </dialog>`;
    document.body.append(region);
    const trigger = region.querySelector("button")!, dialog = region.querySelector("dialog")!;
    const events: string[] = [], removed: number[] = [];
    const message = dialog.querySelector("p")!, emphasis = message.firstElementChild;
    let sharedDecision: number | undefined = 0;
    function open(id: number, removeOnClose: boolean) {
      trigger.focus();
      const phase = removeOnClose ? "remove" : "hide";
      const handle = openAlert(dialog, {
        removeOnClose,
        beforeClose(result) {
          const local = () => { events.push("local:" + id); return id === 7 ? false : undefined; };
          const shared = () => { events.push("shared:" + id); return sharedDecision; };
          if (result.action === "ok" && (local() === false ? false : shared()) === 0) return false;
          events.push(`before:${phase}:${dialog.open}:${dialog.isConnected}`);
        },
        onClose() {
          events.push(`after:${phase}:${dialog.open}:${dialog.isConnected}:${document.activeElement === trigger}`);
        }
      });
      return { ready: handle.ready, result: handle.result.then(result => {
        if (result.action === "ok") removed.push(id);
        return result;
      }) };
    }
    let opening = open(7, false);
    await opening.ready;
    return {
      async reopen() { opening = open(8, true); await opening.ready; },
      result: () => opening.result,
      allow() { sharedDecision = undefined; },
      inspect: () => ({ events: events.slice(), removed: removed.slice(), original: message.firstElementChild === emphasis })
    };
  }, modules);
  const dialog = page.getByRole("dialog", { name: "퇴사 처리" }), confirm = dialog.getByRole("button", { name: "삭제" });
  await expect(dialog).toHaveAccessibleDescription(/Ada\s*의 기록을 삭제할까요\?\s*삭제 후에는 복구할 수 없습니다\./);
  await expect(dialog.locator("p > strong")).toHaveText("Ada");
  await expect(dialog.locator("p > br")).toHaveCount(1);
  await confirm.press("Enter");
  expect(await witness.evaluate(state => state.result())).toEqual({ action: "ok", reason: "ok" });
  await witness.evaluate(state => state.reopen());
  await confirm.press("Enter");
  await expect(dialog).toBeVisible();
  expect(await witness.evaluate(state => state.inspect())).toEqual({
    events: ["local:7", "before:hide:true:true", "after:hide:false:true:true", "local:8", "shared:8"], removed: [7], original: true
  });
  await witness.evaluate(state => state.allow());
  await confirm.press("Enter");
  expect(await witness.evaluate(state => state.result())).toEqual({ action: "ok", reason: "ok" });
  await expect(dialog).toHaveCount(0);
  expect(await witness.evaluate(state => state.inspect())).toEqual({
    events: ["local:7", "before:hide:true:true", "after:hide:false:true:true", "local:8", "shared:8",
      "local:8", "shared:8", "before:remove:true:true", "after:remove:false:false:true"], removed: [7, 8], original: true
  });
});

test("scoped input Messages dismiss on Escape and expiry and observe before and after removal once", async ({ page }) => {
  const now = new Date("2026-01-01T00:00:00Z");
  await page.clock.install({ time: now });
  await page.clock.pauseAt(new Date(now.getTime() + 1000));
  const witness = await page.evaluateHandle(async ({ page, ui }) => {
    const { mountPage }: typeof import("../../src/page/index.js") = await import(page);
    const { bindMessage }: typeof import("../../src/ui/index.js") = await import(ui);
    const events: string[] = [];
    function open(name: string, timeout?: number) {
      return mountPage(document.body.appendChild(document.createElement("section")), {
        view() {
          const root = document.createElement("article");
          root.innerHTML = `<label>${name}<input aria-describedby="overlay-${name}"></label>
            <p id="overlay-${name}" role="status"><span data-message-content>Authored value</span></p>`;
          return root;
        },
        controller({ root, signal, own }) {
          const input = root.querySelector("input")!, region = root.querySelector("p")!;
          const handle = bindMessage(region), dismiss = handle.show(["Check {0}", "Try again."], { values: [name] });
          let finished = false;
          function end(reason: string) {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            events.push(`before:${name}:${reason}:${region.hasAttribute("data-message-active")}`);
            dismiss();
            events.push(`after:${name}:${reason}:${region.hasAttribute("data-message-active")}`);
          }
          const timer = timeout === undefined ? undefined : window.setTimeout(() => end("expiry"), timeout);
          input.addEventListener("keydown", event => {
            if (event.key !== "Escape" || event.defaultPrevented || finished) return;
            event.preventDefault();
            end("escape");
          }, { signal });
          own(() => { clearTimeout(timer); handle.dispose(); });
          return {};
        }
      });
    }
    const first = open("Department", 100), second = open("Title", 200), retired = open("Retired", 100);
    await Promise.all([first.ready, second.ready, retired.ready]);
    await retired.dispose();
    return { inspect: () => events.slice(), dispose: () => Promise.all([first.dispose(), second.dispose()]) };
  }, modules);
  const department = page.getByRole("textbox", { name: "Department" }), title = page.getByRole("textbox", { name: "Title" });
  await expect(department).toHaveAccessibleDescription("Check Department Try again.");
  await expect(title).toHaveAccessibleDescription("Check Title Try again.");
  await department.press("Escape");
  await expect(department).toBeFocused();
  await expect(page.locator("#overlay-Department [data-message-content]")).toBeEmpty();
  await page.clock.runFor(199);
  await expect(page.locator("#overlay-Title")).toContainText("Check Title");
  await page.clock.runFor(1);
  await expect(page.locator("#overlay-Title [data-message-content]")).toBeEmpty();
  await page.clock.runFor(200);
  expect(await witness.evaluate(state => state.inspect())).toEqual([
    "before:Department:escape:true", "after:Department:escape:false", "before:Title:expiry:true", "after:Title:expiry:false"
  ]);
  await witness.evaluate(state => state.dispose());
});

test("retained Popup vetoes a trusted backdrop close, blocks backdrop scrolling and keeps its borrowed draft", async ({ page }) => {
  const witness = await page.evaluateHandle(async ({ ui }) => {
    const { bindPopup }: typeof import("../../src/ui/index.js") = await import(ui);
    const region = document.createElement("section");
    region.style.height = "2600px";
    region.innerHTML = `<button type="button" style="position:fixed;left:24px;top:24px">Open inline memo</button>
      <dialog aria-label="Inline memo" style="width:320px;min-height:180px;margin:auto;padding:24px">
        <div data-page-host><article><p data-opening-note></p><label>Memo <input value="Original"></label>
          <div style="height:50px;overflow:auto"><p style="margin:0;height:350px">Memo history</p></div>
        </article></div>
      </dialog>`;
    document.body.append(region);
    const trigger = region.querySelector("button")!, dialog = region.querySelector("dialog")!;
    const memo = dialog.querySelector("article")!, input = memo.querySelector("input")!;
    const calls: string[] = [];
    const beforeOpen: boolean[] = [];
    let allowed = false, wheel = 0, edits = 0;
    const popup = bindPopup<undefined, never, undefined, "backdrop">(dialog, { view: memo,
      controller({ signal }) {
        input.addEventListener("input", () => { edits++; }, { signal });
        return {
          init() { calls.push("init"); },
          deactivate() { calls.push("inactive"); },
          dispose() { calls.push("dispose"); }
        };
      }
    }, {
      lifetime: "retain",
      onOpen({ signal, close }) {
        let startedOutside: number | undefined;
        const beyondDialog = (event: MouseEvent) => {
          const bounds = dialog.getBoundingClientRect();
          return event.clientX < bounds.left || event.clientX >= bounds.right ||
            event.clientY < bounds.top || event.clientY >= bounds.bottom;
        };
        const outside = (event: MouseEvent) => event.target === dialog && beyondDialog(event);
        dialog.addEventListener("pointerdown", event => {
          startedOutside = event.isTrusted && event.isPrimary && event.button === 0 && outside(event) ? event.pointerId : undefined;
        }, { signal });
        dialog.addEventListener("pointerup", event => {
          const finished = event.isTrusted && event.button === 0 && startedOutside === event.pointerId && outside(event);
          startedOutside = undefined;
          if (finished && !event.defaultPrevented) void close("backdrop");
        }, { signal });
        dialog.addEventListener("pointercancel", () => { startedOutside = undefined; }, { signal });
        document.addEventListener("wheel", event => {
          if (event.isTrusted && dialog.open && beyondDialog(event)) {
            event.preventDefault();
            if (event.defaultPrevented) wheel++;
          }
        }, { capture: true, passive: false, signal });
      },
      beforeClose(event) {
        if (event.reason !== "request") return false;
        calls.push(`before:${event.reason}:${event.data}:${dialog.open}:${input.value}`);
        return allowed;
      },
      onClose({ reason }) { calls.push(`after:${reason}:${dialog.open}:${document.activeElement === trigger}`); }
    });
    function open(note: string) {
      beforeOpen.push(dialog.open);
      memo.querySelector("[data-opening-note]")!.textContent = note;
      trigger.focus({ preventScroll: true });
      return popup.open({ opener: trigger });
    }
    scrollTo(0, 180);
    let opening = open("New memo");
    await opening.ready;
    return {
      async reopen() { opening = open("Resumed memo"); await opening.ready; },
      allow() { allowed = true; },
      result: () => opening.result,
      inspect: () => ({ calls: calls.slice(), beforeOpen: beforeOpen.slice(), wheel, edits, owned: dialog.querySelector("article") === memo }),
      async dispose() {
        await popup.dispose();
        input.dispatchEvent(new Event("input"));
      }
    };
  }, modules);
  const dialog = page.getByRole("dialog", { name: "Inline memo" }), input = dialog.getByRole("textbox", { name: "Memo" });
  await expect(dialog.getByText("New memo")).toBeVisible();
  await input.fill("Unsent draft");
  const box = (await dialog.boundingBox())!, outside = { x: 5, y: 5 };
  await page.mouse.move(box.x + 7, box.y + 7);
  await page.mouse.down();
  await page.mouse.move(outside.x, outside.y);
  await page.mouse.up();
  expect((await witness.evaluate(state => state.inspect())).calls).toEqual(["init"]);
  const scroll = await page.evaluate(() => scrollY);
  expect(scroll).toBeGreaterThan(0);
  await page.mouse.wheel(0, 240);
  await expect.poll(() => witness.evaluate(state => state.inspect().wheel)).toBeGreaterThan(0);
  const blockedWheels = await witness.evaluate(state => state.inspect().wheel);
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  const history = dialog.locator("article > div"), historyBox = (await history.boundingBox())!;
  const innerScroll = await history.evaluate(node => node.scrollTop);
  await page.mouse.move(historyBox.x + 8, historyBox.y + 8);
  await page.mouse.wheel(0, 100);
  await expect.poll(() => history.evaluate(node => node.scrollTop)).toBeGreaterThan(innerScroll);
  await page.mouse.click(outside.x, outside.y);
  await expect(dialog).toBeVisible();
  expect((await witness.evaluate(state => state.inspect())).calls).toEqual(["init", "before:request:backdrop:true:Unsent draft"]);
  await witness.evaluate(state => state.allow());
  await page.mouse.click(outside.x, outside.y);
  expect(await witness.evaluate(state => state.result())).toBeUndefined();
  await expect(page.getByRole("button", { name: "Open inline memo" })).toBeFocused();
  await page.mouse.wheel(0, 240);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(scroll);
  await witness.evaluate(state => state.reopen());
  await expect(dialog.getByText("Resumed memo")).toBeVisible();
  await expect(input).toHaveValue("Unsent draft");
  await witness.evaluate(state => state.dispose());
  await expect(page.locator("dialog article input")).toHaveValue("Unsent draft");
  expect(await witness.evaluate(state => state.inspect())).toEqual({
    calls: ["init", "before:request:backdrop:true:Unsent draft", "before:request:backdrop:true:Unsent draft",
      "inactive", "after:request:false:true", "inactive", "dispose"],
    beforeOpen: [false, false], wheel: blockedWheels, edits: 1, owned: true
  });
});

test("Tabs expose scoped child capabilities after load and replace only recreated children", async ({ page }) => {
  await page.route("**/m82-tab-editor.html", route => route.fulfill({
    contentType: "text/html",
    headers: { "cache-control": "no-store" },
    body: "<article><label>Editor <input></label></article>"
  }));
  const witness = await page.evaluateHandle(async ({ ui }) => {
    const { bindTabs }: typeof import("../../src/ui/index.js") = await import(ui);
    function open(name: string) {
      const root = document.body.appendChild(document.createElement("section"));
      root.dataset.tabs = "";
      root.innerHTML = `<div role="tablist" aria-label="${name} tabs">
        <button type="button" role="tab" data-tab="home">Overview</button>
        <button type="button" role="tab" data-tab="kept">Retained editor</button>
        <button type="button" role="tab" data-tab="fresh">Recreated editor</button>
        </div>
        <div role="tabpanel" data-panel="home"></div>
        <div role="tabpanel" data-panel="kept" hidden></div>
        <div role="tabpanel" data-panel="fresh" hidden></div>
        <output role="alert" data-tab-error></output>`;
      const lookup = new Map<string, () => string>();
      const ready: string[] = [];
      let generation = 0;
      const makeEditor = (key: string) => ({
        view: new URL("/m82-tab-editor.html", location.href),
        controller({ root, own }: import("../../src/page/index.js").PageContext<undefined, never>) {
          const input = root.querySelector("input")!;
          input.value = name + " " + (++generation);
          const read = () => input.value;
          return { init() {
            lookup.set(key, read);
            own(() => { if (lookup.get(key) === read) lookup.delete(key); });
          } };
        }
      });
      const mounted = bindTabs(root, {
        initial: "home",
        pages: {
          home: { prepare(mount) {
            return mount({ view() {
              const view = document.createElement("article");
              view.innerHTML = `<button type="button">Read ${name} editors</button><output></output>`;
              return view;
            }, controller({ root, signal }) {
              const output = root.querySelector("output")!;
              root.querySelector("button")!.addEventListener("click", () => {
                output.value = (lookup.get("kept")?.() ?? "missing") + " / " + (lookup.get("fresh")?.() ?? "missing");
              }, { signal });
              return {};
            } });
          } },
          kept: { prepare: mount => mount(makeEditor("kept")), lifetime: "retain" },
          fresh: { prepare: mount => mount(makeEditor("fresh")), lifetime: "recreate" }
        },
        onLoad({ key }) { if (key !== "home") ready.push(`${key}:${lookup.get(key)?.()}`); }
      });
      return { mounted, lookup, ready };
    }
    const a = open("First"), b = open("Second");
    await Promise.all([a.mounted.ready, b.mounted.ready]);
    return {
      inspect: () => [a, b].map(scope => ({ ready: scope.ready.slice(), keys: [...scope.lookup.keys()] })),
      retireFirst: () => a.mounted.dispose(),
      retireSecond: () => b.mounted.dispose()
    };
  }, modules);
  const first = page.getByRole("tablist", { name: "First tabs" }), second = page.getByRole("tablist", { name: "Second tabs" });
  const read = page.getByRole("button", { name: "Read First editors" }), firstOutput = page.locator('[data-panel="home"] output').first();
  await read.click();
  await expect(firstOutput).toHaveText("missing / missing");
  await first.getByRole("tab", { name: "Retained editor" }).press("Enter");
  const editor = page.getByRole("textbox", { name: "Editor" });
  await expect(editor).toHaveValue("First 1");
  await editor.fill("Retained draft");
  await first.getByRole("tab", { name: "Recreated editor" }).press("Enter");
  await expect(editor).toHaveValue("First 2");
  await first.getByRole("tab", { name: "Overview" }).press("Enter");
  await read.click();
  await expect(firstOutput).toHaveText("Retained draft / missing");
  await first.getByRole("tab", { name: "Recreated editor" }).press("Enter");
  await expect(editor).toHaveValue("First 3");
  await second.getByRole("tab", { name: "Retained editor" }).press("Enter");
  const secondPanel = page.getByRole("tabpanel", { name: "Retained editor" });
  await expect(secondPanel.getByRole("textbox", { name: "Editor" })).toHaveValue("Second 1");
  await witness.evaluate(state => state.retireFirst());
  await expect(secondPanel.getByRole("textbox", { name: "Editor" })).toHaveValue("Second 1");
  expect(await witness.evaluate(state => state.inspect())).toEqual([
    { ready: ["kept:First 1", "fresh:First 2", "fresh:First 3"], keys: [] },
    { ready: ["kept:Second 1"], keys: ["kept"] }
  ]);
  await witness.evaluate(state => state.retireSecond());
});
