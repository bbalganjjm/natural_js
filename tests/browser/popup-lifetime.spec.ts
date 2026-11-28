// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { PageDefinition } from "../../src/page/index.js";
import type { bindDialog, bindPopup } from "../../src/ui/index.js";

declare global {
  interface Window {
    popupLifetimeWitness?: {
      opening: { close(data?: string): Promise<boolean>; result: Promise<unknown> };
      calls: string[];
      reopen(): Promise<void>;
      dispose(): Promise<void>;
    };
  }
}

const ui = `/@fs/${fileURLToPath(new URL("../../src/ui/index.ts", import.meta.url)).replaceAll("\\", "/")}`;

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
});

test("Popup cold loads a real URL and supplies typed input and per-opening metadata in order", async ({ page }) => {
  let requests = 0;
  await page.route("**/m74-picker.html", route => {
    requests++;
    return route.fulfill({ contentType: "text/html",
      body: '<article><label>Department <input value="Engineering"></label><button type="button">Choose</button></article>' });
  });
  const actual = await page.evaluate(async ui => {
    const { bindPopup: bind }: { bindPopup: typeof bindPopup } = await import(ui);
    const trigger = document.createElement("button"), metadata = document.createElement("button");
    trigger.textContent = "Open picker"; metadata.textContent = "Owning view";
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "Department picker");
    dialog.innerHTML = '<header>Department</header><section data-page-host></section>';
    document.body.append(trigger, metadata, dialog);
    const events: string[] = [];
    const definition: PageDefinition<{ kind: string }, number> = {
      view: new URL("/m74-picker.html", location.href),
      controller({ root, input }) {
        return {
          init() { events.push(`init:${input.kind}:${root.tagName}`); },
          activate() { events.push(`activate:${dialog.open}`); },
          deactivate() { events.push("deactivate"); }
        };
      }
    };
    const popup = bind(dialog, definition, { input: { kind: "employee" }, lifetime: "retain", openData: "fallback", closeData: "default close",
      onLoad(root) { events.push(`load:${dialog.open}:${root.tagName}`); },
      onOpen({ root, data, opener }) {
        events.push(`open:${dialog.open}:${data}:${opener === metadata}:${root.querySelector("input")?.value}`);
      },
      onClose(event) {
        if (event.reason === "request") events.push(`close:${event.data}:${event.openData}:${event.opener === metadata}:${document.activeElement === trigger}`);
      }
    });
    await popup.ready;
    const lazy = events.length === 0 && !dialog.open && !dialog.querySelector("[data-page-host] > *");
    trigger.focus();
    const opening = popup.open({ data: "select", opener: metadata });
    await opening.ready;
    const accepted = await opening.close("return");
    const result = await opening.result;
    await popup.dispose();
    return { lazy, accepted, result, events };
  }, ui);
  expect(requests).toBe(1);
  expect(actual).toEqual({ lazy: true, accepted: true, result: undefined, events: [
    "init:employee:ARTICLE", "activate:true", "open:true:select:true:Engineering", "load:true:ARTICLE",
    "deactivate", "close:return:select:true:true"
  ] });
});

test("Popup preloads while hidden and retains each authored layout and independent draft", async ({ page }) => {
  const actual = await page.evaluate(async ui => {
    const { bindPopup: bind }: { bindPopup: typeof bindPopup } = await import(ui);
    const calls: string[] = [];
    function make(key: string, stack: boolean) {
      const dialog = document.createElement("dialog");
      dialog.setAttribute("aria-label", key + " popup");
      dialog.innerHTML = stack ? "<header>Editor</header><section data-page-host></section>" :
        '<aside data-page-host style="padding: 12px"></aside><footer>Details</footer>';
      document.body.append(dialog);
      const popup = bind(dialog, {
        view() {
          const page = document.createElement(stack ? "article" : "section");
          page.innerHTML = `<label>Name <input value="${key}"></label>`;
          return page;
        },
        controller() { return {
          init() { calls.push(key + ":init"); },
          activate() { calls.push(key + ":activate:" + dialog.open); },
          deactivate() { calls.push(key + ":deactivate"); },
          dispose() { calls.push(key + ":dispose"); }
        }; }
      }, { preload: true, lifetime: "retain", modal: false,
        onLoad() { calls.push(key + ":load:" + dialog.open); },
        onOpen() { calls.push(key + ":open:" + dialog.open); }
      });
      return { dialog, popup };
    }
    const a = make("A", true), b = make("B", false);
    await Promise.all([a.popup.ready, b.popup.ready]);
    const hidden = !a.dialog.open && !b.dialog.open;
    const preloaded = calls.filter(call => call.startsWith("A:"));
    const aInput = a.dialog.querySelector("input")!, bInput = b.dialog.querySelector("input")!;
    const first = a.popup.open(), sibling = b.popup.open();
    await Promise.all([first.ready, sibling.ready]);
    aInput.value = "unsaved";
    await first.close();
    const retained = a.dialog.querySelector("input") === aInput && !a.dialog.open && b.dialog.open && bInput.value === "B";
    const again = a.popup.open();
    await again.ready;
    const reopened = a.dialog.querySelector("input") === aInput && aInput.value === "unsaved";
    await a.popup.dispose();
    const independent = b.dialog.open && b.dialog.querySelector("input") === bInput;
    await b.popup.dispose();
    return { hidden, preloaded, retained, reopened, independent, firstCalls: calls.filter(call => call.startsWith("A:")) };
  }, ui);
  expect(actual).toEqual({ hidden: true, preloaded: ["A:init", "A:load:false"], retained: true, reopened: true, independent: true,
    firstCalls: ["A:init", "A:load:false", "A:activate:true", "A:open:true", "A:deactivate", "A:activate:true", "A:open:true",
      "A:deactivate", "A:dispose"] });
});

test("Popup retires old opening publishers and keeps accepted open data as the later default", async ({ page }) => {
  const actual = await page.evaluate(async ui => {
    const { bindPopup: bind }: { bindPopup: typeof bindPopup } = await import(ui);
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "Publication scope");
    dialog.innerHTML = "<div data-page-host></div>";
    document.body.append(dialog);
    const opened: number[] = [], closed: string[] = [];
    const saved: { signal: AbortSignal; output(value: number): void; close(data?: string): Promise<boolean> }[] = [];
    const definition: PageDefinition<undefined, number> = {
      view: () => document.createElement("article"),
      controller: () => ({})
    };
    const popup = bind(dialog, definition, { lifetime: "retain", openData: 6, closeData: "default",
      onOpen(context) { opened.push(context.data!); saved.push(context); },
      onClose(event) { closed.push(event.reason === "output" ? `output:${event.value}` : `${event.reason}:${event.data}`); }
    });
    const first = popup.open({ data: 0 });
    await first.ready;
    await first.close("");
    const second = popup.open();
    await second.ready;
    saved[0].output(999);
    const stale = saved[0].signal.aborted && !saved[1].signal.aborted && !await saved[0].close("stale") && dialog.open;
    saved[1].output(42);
    const value = await second.result;
    const finished = saved[1].signal.aborted && !dialog.open;
    await popup.dispose();
    return { opened, closed, stale, value, finished };
  }, ui);
  expect(actual).toEqual({ opened: [0, 0], closed: ["request:", "output:42"], stale: true, value: 42, finished: true });
});

test("Popup aborts a pending activation on ordinary close and recreates its controller for retry", async ({ page }) => {
  const actual = await page.evaluate(async ui => {
    const { bindPopup: bind }: { bindPopup: typeof bindPopup } = await import(ui);
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "Pending activation");
    dialog.innerHTML = "<div data-page-host></div>";
    document.body.append(dialog);
    let next!: () => void, release!: () => void;
    const started = new Promise<void>(resolve => { next = resolve; });
    const held = new Promise<void>(resolve => { release = resolve; });
    let instances = 0, loaded = 0, opened = 0;
    const disposed: number[] = [], signals: AbortSignal[] = [];
    const popup = bind(dialog, {
      view: () => document.createElement("article"),
      controller({ signal }) {
        const instance = ++instances;
        signals.push(signal);
        return {
          activate() { if (instance === 1) { next(); return held; } },
          dispose() { disposed.push(instance); }
        };
      }
    }, { lifetime: "recreate", onLoad() { loaded++; }, onOpen() { opened++; } });
    const first = popup.open();
    const earlyReady = first.ready.then(() => "resolved", (cause: Error) => cause.name);
    await started;
    const accepted = await first.close();
    const early = { accepted, ready: await earlyReady, result: await first.result, loaded, opened,
      released: signals[0].aborted && disposed.join() === "1" && !dialog.open };
    release();
    const retry = popup.open();
    await retry.ready;
    await retry.close();
    const again = popup.open();
    await again.ready;
    await again.close();
    await popup.dispose();
    return { early, instances, loaded, opened, disposed };
  }, ui);
  expect(actual).toEqual({ early: { accepted: true, ready: "AbortError", result: undefined, loaded: 0, opened: 0, released: true },
    instances: 3, loaded: 2, opened: 2, disposed: [1, 2, 3] });
});

test("Popup guards output, requests and Escape and reports forced native close after focus restoration", async ({ page }) => {
  await page.evaluate(async ui => {
    const { bindPopup: bind }: { bindPopup: typeof bindPopup } = await import(ui);
    const opener = document.createElement("button");
    opener.textContent = "Open guarded popup";
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "Guarded popup");
    dialog.innerHTML = '<div data-page-host></div><form method="dialog"><button>Native close</button></form>';
    document.body.append(opener, dialog);
    dialog.addEventListener("close", event => event.stopImmediatePropagation(), { capture: true, once: true });
    const calls: string[] = [];
    opener.focus();
    const definition: PageDefinition<undefined, number> = {
      view() {
        const content = document.createElement("article");
        content.innerHTML = '<button type="button">Publish choice</button>';
        return content;
      },
      controller({ root, output, signal }) {
        root.querySelector("button")!.addEventListener("click", () => output(42), { signal });
        return {};
      }
    };
    const popup = bind(dialog, definition, {
      closeData: "default",
      beforeClose(event) {
        calls.push("before:" + event.reason);
        if (event.reason === "request" && event.data === "native in guard") dialog.close();
        return false;
      },
      onClose(event) {
        if (event.reason !== "output") calls.push(`after:${event.reason}:${event.data}:${!dialog.open}:${document.activeElement === opener}`);
      }
    });
    const opening = popup.open();
    await opening.ready;
    const witness = { opening, calls, dispose: popup.dispose, async reopen(): Promise<void> {
      witness.opening = popup.open();
      await witness.opening.ready;
    } };
    window.popupLifetimeWitness = witness;
  }, ui);
  const dialog = page.getByRole("dialog", { name: "Guarded popup" });
  await dialog.getByRole("button", { name: "Publish choice" }).click();
  expect(await page.evaluate(() => window.popupLifetimeWitness!.opening.close("request"))).toBe(false);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  expect(await page.evaluate(() => window.popupLifetimeWitness!.calls)).toEqual(["before:output", "before:request", "before:cancel"]);
  await dialog.getByRole("button", { name: "Native close" }).click();
  const result = await page.evaluate(async () => {
    const { opening, calls } = window.popupLifetimeWitness!;
    return { output: await opening.result, calls: calls.slice() };
  });
  const first = ["before:output", "before:request", "before:cancel", "after:native:default:true:true"];
  expect(result).toEqual({ output: undefined, calls: first });
  await expect(page.getByRole("button", { name: "Open guarded popup" })).toBeFocused();
  const reentrant = await page.evaluate(async () => {
    const witness = window.popupLifetimeWitness!;
    await witness.reopen();
    const accepted = await witness.opening.close("native in guard");
    const output = await witness.opening.result;
    await witness.reopen();
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const reopened = document.querySelector<HTMLDialogElement>('dialog[aria-label="Guarded popup"]')!.open;
    await witness.dispose();
    return { accepted, output, reopened, calls: witness.calls };
  });
  expect(reentrant).toEqual({ accepted: false, output: undefined, reopened: true,
    calls: [...first, "before:request", "after:native:default:true:true"] });
});

test("Popup cleans a failed hook before retry and aborts pending preload if a hidden host detaches", async ({ page }) => {
  const actual = await page.evaluate(async ui => {
    const { bindPopup: bind }: { bindPopup: typeof bindPopup } = await import(ui);
    function shell(name: string) {
      const dialog = document.createElement("dialog");
      dialog.setAttribute("aria-label", name);
      dialog.innerHTML = "<div data-page-host></div>";
      document.body.append(dialog);
      return dialog;
    }
    const root = shell("Recoverable popup");
    let fail: "open" | "load" | undefined = "open", disposals = 0;
    const opened: (string | undefined)[] = [];
    const outcome = (promise: Promise<unknown>) => promise.then(() => "resolved",
      (cause: Error & { code?: unknown }) => typeof cause.code === "string" ? cause.code : cause.name);
    const popup = bind(root, { view: () => document.createElement("article"),
      controller: () => ({ dispose() { disposals++; } }) }, {
      openData: "original",
      onOpen({ data }) { opened.push(data); if (fail === "open") throw new Error("Popup open hook"); },
      onLoad() { if (fail === "load") throw new Error("Popup load hook"); }
    });
    const clean = (count: number) => !root.open && root.querySelector("[data-page-host] > *") === null && disposals === count;
    const first = popup.open({ data: "failed explicit data" });
    const openErrors = await Promise.all([outcome(first.ready), outcome(first.result)]);
    const openClean = clean(1);
    fail = "load";
    const second = popup.open();
    const loadErrors = await Promise.all([outcome(second.ready), outcome(second.result)]);
    const failedClean = openClean && clean(2);
    fail = undefined;
    const retry = popup.open();
    await retry.ready;
    await retry.close();
    await popup.dispose();
    const recovered = clean(3);

    const pending = shell("Hidden preload");
    let entered!: () => void, resolveHtml!: (html: string) => void, signal: AbortSignal | undefined;
    const waiting = new Promise<void>(resolve => { entered = resolve; });
    const held = new Promise<string>(resolve => { resolveHtml = resolve; });
    const preload = bind(pending, {
      view: new URL("/m74-pending.html", location.href),
      loadHtml(_url, active) { signal = active; entered(); return held; },
      controller: () => ({})
    }, { preload: true });
    const canceled = outcome(preload.ready);
    await waiting;
    const hidden = !pending.open;
    const host = pending.querySelector("[data-page-host]")!;
    host.remove();
    const ready = await canceled;
    resolveHtml("<article>Late content</article>");
    pending.append(host);
    let retired = "";
    try { preload.open(); } catch (cause) { retired = (cause as { code: string }).code; }
    await preload.dispose();
    return { openErrors, loadErrors, opened, failedClean, recovered, hidden, preload: ready, retired,
      aborted: Boolean(signal?.aborted), empty: host.childElementCount === 0 };
  }, ui);
  expect(actual).toEqual({ openErrors: ["POPUP_HOOK", "POPUP_HOOK"], loadErrors: ["POPUP_HOOK", "POPUP_HOOK"],
    opened: ["failed explicit data", "original", "original"], failedClean: true, recovered: true, hidden: true,
    preload: "AbortError", retired: "POPUP_HOST", aborted: true, empty: true });
});

test("Popup rejects a detached close proposal and releases only its own shell during reentrant teardown", async ({ page }) => {
  const actual = await page.evaluate(async ui => {
    const { bindPopup: bind, bindDialog: dialogFor }: { bindPopup: typeof bindPopup; bindDialog: typeof bindDialog } = await import(ui);
    function shell(name: string) {
      const dialog = document.createElement("dialog");
      dialog.setAttribute("aria-label", name);
      dialog.innerHTML = '<div data-page-host></div><button type="button">Dialog control</button>';
      document.body.append(dialog);
      return dialog;
    }
    const detached = shell("Detached during guard"), host = detached.querySelector("[data-page-host]")!;
    let firstDisposals = 0, firstCloses = 0;
    const guarded = bind(detached, { view: () => document.createElement("article"),
      controller: () => ({ dispose() { firstDisposals++; } }) }, {
      beforeClose() { host.remove(); return true; },
      onClose() { firstCloses++; }
    });
    const first = guarded.open();
    const aborted = first.result.then(() => "resolved", (cause: Error) => cause.name);
    await first.ready;
    const accepted = await first.close();
    const detachedResult = await aborted;
    await guarded.dispose();

    const opener = document.createElement("button");
    opener.textContent = "Reentrant opener";
    document.body.append(opener);
    const shared = shell("Reclaimed shell");
    opener.focus();
    const replacement: { handle?: ReturnType<typeof bindDialog>; issue?: string } = {};
    let popupDisposals = 0, popupCloses = 0, abortCalls = 0;
    const popup = bind(shared, { view: () => document.createElement("article"),
      controller: () => ({ dispose() { popupDisposals++; } }) }, {
      onOpen({ signal }) {
        signal.addEventListener("abort", () => { abortCalls++; void popup.dispose(); }, { once: true });
      },
      onClose() { popupCloses++; }
    });
    const active = popup.open();
    await active.ready;
    opener.addEventListener("focus", () => {
      try {
        replacement.handle = dialogFor(shared, { modal: false });
        replacement.handle.show();
      } catch (cause) { replacement.issue = (cause as { code: string }).code; }
    }, { once: true });
    const closed = await active.close();
    const oldResult = await active.result;
    await popup.dispose();
    const reentered = shared.open && !shared.matches(":modal") && !await active.close();
    replacement.handle?.hide();
    let retainedClaim = false;
    try { dialogFor(shared).dispose(); }
    catch (cause) { retainedClaim = (cause as { code: string }).code === "DIALOG_ACTIVE"; }
    replacement.handle?.dispose();

    const getterShell = shell("Disposed from request getter");
    let started = 0, getterIssue = "";
    const getterOwner = bind(getterShell, { view: () => document.createElement("article"),
      controller() { started++; return {}; } });
    try { getterOwner.open({ get data() { void getterOwner.dispose(); return "unused"; } }); }
    catch (cause) { getterIssue = (cause as { code: string }).code; }
    await getterOwner.dispose();
    const reusable = dialogFor(getterShell);
    reusable.show();
    const getterQuiet = getterShell.open && started === 0;
    reusable.dispose();
    return { accepted, detachedResult, detachedClosed: !detached.open, firstDisposals, firstCloses,
      closed, oldResult, reentered, retainedClaim, issue: replacement.issue, popupDisposals, popupCloses, abortCalls, getterIssue, getterQuiet };
  }, ui);
  expect(actual).toEqual({ accepted: false, detachedResult: "AbortError", detachedClosed: true, firstDisposals: 1, firstCloses: 0,
    closed: true, oldResult: undefined, reentered: true, retainedClaim: true, issue: undefined, popupDisposals: 1, popupCloses: 1,
    abortCalls: 1, getterIssue: "POPUP_HOST", getterQuiet: true });
});
