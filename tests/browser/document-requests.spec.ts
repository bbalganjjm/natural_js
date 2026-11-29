// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { createCommunicator, RequestOptions } from "../../src/comm/index.js";
import type { bindDocuments } from "../../src/ui/documents.js";

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const modules = { documents: source("../../src/ui/documents.ts"), comm: source("../../src/comm/index.ts") };
const single = `<div data-document-panels><template data-document-panel-template><section></section></template></div>
  <p data-document-empty>Choose a document</p><p data-document-error role="alert" hidden>Error</p>`;
const multi = `<div role="tablist" aria-label="Documents">
  <template data-document-tab-template><div>
    <button type="button" role="tab" data-document-tab><span data-document-title></span></button>
    <button type="button" data-document-close aria-label="Close document">Close</button>
  </div></template></div><div data-document-items></div>${single.replace("<section>", '<section role="tabpanel">')}`;
const progress = `<button type="button" data-before-requests>Before requests</button>
  <div data-document-request-region aria-busy="false"><button type="button">Blocked action</button></div>
  <progress data-document-progress aria-label="Document requests" max="7" value="2" hidden></progress>
  <button type="button" data-cancel-requests>Cancel request</button>`;

test.beforeEach(async ({ page }) => { await page.goto("/"); });

test("Documents counts retained, active and shell requests through decoding, errors and keyboard cancellation", async ({ page }) => {
  const running = page.evaluate(async ({ modules, multi, single, progress }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(modules.documents);
    const { createCommunicator: communicate }: { createCommunicator: typeof createCommunicator } = await import(modules.comm);
    const root = document.createElement("main"), otherRoot = document.createElement("aside");
    root.dataset.documents = "concurrent";
    otherRoot.dataset.documents = "";
    root.innerHTML = progress + multi;
    otherRoot.innerHTML = single;
    document.body.append(root, otherRoot);
    const events: (string | number | null)[][] = [];
    let frozen = true, failure: unknown;
    const docs = bind(root, { requestProgress: {
      block: true,
      exclude: ({ url }) => url.endsWith("/silent"),
      onChange(state, event) {
        frozen &&= Object.isFrozen(state) && Object.isFrozen(event);
        if (event.phase === "reset") throw Error("Unexpected reset");
        if (event.phase === "error") failure = event.cause;
        events.push([event.phase, event.key, event.url.split("/").pop()!, state.pending, state.total, state.completed]);
      }
    } });
    const other = bind(otherRoot, { mode: "sdi" });
    const scoped = new Map<string, typeof docs.request>();
    for (const key of ["retained", "active"]) {
      await docs.open(key, { title: key, prepare(mount, _host, context) {
        scoped.set(key, context.request);
        return mount({ view: () => document.createElement("article"), controller: () => ({}) });
      } });
    }
    const sent: string[] = [];
    let quietWire: unknown;
    const comm = communicate({ baseURL: new URL("https://requests.test/"), async send(request) {
      const path = new URL(request.url).pathname;
      sent.push(path);
      if (path === "/silent" && request.method === "POST") quietWire = await request.json();
      return new Response(path, { status: path === "/failure" ? 503 : 200 });
    } });
    let reportReady!: () => void, finishRetained!: (value: number) => void;
    let activeReady!: () => void, finishActive!: (value: number) => void;
    const retainedReady = new Promise<void>(resolve => { reportReady = resolve; });
    const activeDecode = new Promise<void>(resolve => { activeReady = resolve; });
    const retained = scoped.get("retained")!(comm, { url: "/report", decode() {
      return new Promise<number>(resolve => { finishRetained = resolve; reportReady(); });
    } });
    const caller = new AbortController();
    root.querySelector("button[data-cancel-requests]")!.addEventListener("click", () => caller.abort(), { once: true });
    const active = scoped.get("active")!(comm, { url: "/cancel", signal: caller.signal, decode() {
      return new Promise<number>(resolve => { finishActive = resolve; activeReady(); });
    } }).catch((error: Error) => error.name);
    const failed = docs.request(comm, { url: "/failure" }).catch((error: Error) => error);
    await Promise.all([retainedReady, activeDecode]);
    const requestError = await failed;
    const quietOptions: RequestOptions<string> = { url: "/silent" };
    Object.setPrototypeOf(quietOptions, {
      method: "POST", json: { type: "heartbeat" }, decode: (response: Response) => response.text()
    });
    const quiet = await scoped.get("active")!(comm, quietOptions);
    const independentBefore = other.requestState();
    const isolated: number = await other.request(comm, { url: "/separate", decode: () => 9 });
    const independentAfter = other.requestState();
    const blocked = docs.requestState();
    if (caller.signal.aborted) throw Error("Cancellation preceded keyboard input");
    root.dataset.requestsWaiting = "true";
    const cancelled = await active;
    const stillRunning = docs.requestState();
    finishActive(99);
    finishRetained(41);
    const result: number = await retained;
    const final = docs.requestState();
    const meter = root.querySelector("progress")!;
    const region = root.querySelector<HTMLElement>("[data-document-request-region]")!;
    const restored = meter.hidden && meter.max === 7 && meter.value === 2 &&
      region.getAttribute("aria-busy") === "false" && !region.inert;
    const activeKey = docs.selected();
    await Promise.all([docs.dispose(), other.dispose()]);
    return { events, frozen, sameError: requestError === failure, errorCode: (requestError as { code?: string }).code,
      quiet, quietWire, result, cancelled, isolated, independentBefore, independentAfter, blocked, stillRunning, final,
      restored, activeKey, sent: sent.sort() };
  }, { modules, multi, single, progress });
  const root = page.locator('[data-documents="concurrent"][data-requests-waiting]');
  const meter = root.getByRole("progressbar", { name: "Document requests" });
  await Promise.race([expect(meter).toHaveAttribute("max", "3"), running]);
  await expect(meter).toHaveAttribute("value", "1");
  const region = root.locator("[data-document-request-region]");
  await expect(region).toHaveAttribute("aria-busy", "true");
  await expect(region).toHaveAttribute("inert", "");
  await root.getByRole("button", { name: "Before requests" }).focus();
  await page.keyboard.press("Tab");
  await expect(root.getByRole("button", { name: "Cancel request" })).toBeFocused();
  await page.keyboard.press("Enter");

  expect(await running).toEqual({
    events: [
      ["start", "retained", "report", 1, 1, 0], ["add", "active", "cancel", 2, 2, 0],
      ["add", null, "failure", 3, 3, 0], ["error", null, "failure", 2, 3, 1],
      ["abort", "active", "cancel", 1, 3, 2], ["success", "retained", "report", 0, 3, 3]
    ],
    frozen: true, sameError: true, errorCode: "REQUEST_HTTP", quiet: "/silent", quietWire: { type: "heartbeat" },
    result: 41, cancelled: "AbortError",
    isolated: 9, independentBefore: { pending: 0, total: 0, completed: 0, failed: 0, aborted: 0 },
    independentAfter: { pending: 0, total: 1, completed: 1, failed: 0, aborted: 0 },
    blocked: { pending: 2, total: 3, completed: 1, failed: 1, aborted: 0 },
    stillRunning: { pending: 1, total: 3, completed: 2, failed: 1, aborted: 1 },
    final: { pending: 0, total: 3, completed: 3, failed: 1, aborted: 1 }, restored: true, activeKey: "active",
    sent: ["/cancel", "/failure", "/report", "/separate", "/silent"]
  });
});

test("Documents attributes SDI initialization to the staged key and cancels only its retired generation", async ({ page }) => {
  const result = await page.evaluate(async ({ modules, single }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(modules.documents);
    const { createCommunicator: communicate }: { createCommunicator: typeof createCommunicator } = await import(modules.comm);
    const root = document.createElement("main");
    root.dataset.documents = "";
    root.innerHTML = single;
    document.body.append(root);
    const events: (string | null)[][] = [];
    const docs = bind(root, { mode: "sdi", requestProgress: { onChange(_state, event) {
      if (event.phase !== "reset") events.push([event.phase, event.key, event.url, docs.selected()]);
    } } });
    const transport = new Map<string, AbortSignal>();
    const comm = communicate({ baseURL: new URL("https://requests.test/"), async send(request) {
      transport.set(new URL(request.url).pathname, request.signal);
      return new Response("");
    } });
    const scopes: (typeof docs.request)[] = [];
    let reportInit!: () => void, finishInit!: (value: string) => void;
    const initStarted = new Promise<void>(resolve => { reportInit = resolve; });
    await docs.open("original", { title: "Original", prepare(mount) {
      return mount({ view: () => {
        const article = document.createElement("article"); article.textContent = "Original"; return article;
      }, controller: () => ({}) });
    } });
    const original = root.querySelector("article")!;
    const next = docs.open("next", { title: "Next", prepare(mount, _host, { request }) {
      scopes.push(request);
      const initial = scopes.length === 1;
      return mount({ view: () => document.createElement("article"), controller({ root }) { return {
        async init() {
          const text: string = initial ? await request(comm, { url: "/init", decode() {
            return new Promise<string>(resolve => { finishInit = resolve; reportInit(); });
          } }) : "Reloaded";
          root.textContent = text;
        }
      }; } });
    } });
    await initStarted;
    const staged = docs.keys().join() === "original" && docs.selected() === "original" &&
      original.isConnected && !original.closest("[hidden]") && docs.requestState().pending === 1;
    finishInit("Initialized");
    await next;
    const committed = docs.selected() === "next" && !original.isConnected &&
      root.querySelector("article")?.textContent === "Initialized";
    let reportLate!: () => void, finishLate!: (value: number) => void;
    const lateStarted = new Promise<void>(resolve => { reportLate = resolve; });
    const late = scopes[0](comm, { url: "/late", decode() {
      return new Promise<number>(resolve => { finishLate = resolve; reportLate(); });
    } }).catch((error: Error) => error.name);
    await lateStarted;
    await docs.reload("next");
    const cancelled = await late;
    finishLate(11);
    const retired = await scopes[0](comm, { url: "/retired" }).catch((error: Error) => error.name);
    const fresh: number = await scopes[1](comm, { url: "/fresh", decode: () => 12 });
    const reloaded = docs.selected() === "next" && root.querySelector("article")?.textContent === "Reloaded";
    await docs.dispose();
    return { staged, committed, cancelled, retired, fresh, reloaded, events,
      lateTransportAborted: transport.get("/late")?.aborted, retiredSent: transport.has("/retired") };
  }, { modules, single });
  expect(result).toEqual({
    staged: true, committed: true, cancelled: "AbortError", retired: "AbortError", fresh: 12, reloaded: true,
    lateTransportAborted: true, retiredSent: false,
    events: [
      ["start", "next", "/init", "original"], ["success", "next", "/init", "original"],
      ["start", "next", "/late", "next"], ["abort", "next", "/late", "next"],
      ["start", "next", "/fresh", "next"], ["success", "next", "/fresh", "next"]
    ]
  });
});

test("Documents reset retires accounting and disposal aborts transport without late events or DOM writes", async ({ page }) => {
  const result = await page.evaluate(async ({ modules, single, progress }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(modules.documents);
    const { createCommunicator: communicate }: { createCommunicator: typeof createCommunicator } = await import(modules.comm);
    const root = document.createElement("main");
    root.dataset.documents = "";
    root.innerHTML = progress + single;
    document.body.append(root);
    const meter = root.querySelector("progress")!;
    const region = root.querySelector<HTMLElement>("[data-document-request-region]")!;
    const attrs = () => [meter.getAttribute("max"), meter.getAttribute("value"), meter.hidden, region.getAttribute("aria-busy"), region.inert];
    const events: string[] = [];
    const docs = bind(root, { mode: "sdi", requestProgress: { block: true, onChange(_state, event) { events.push(event.phase); } } });
    const signals = new Map<string, AbortSignal>();
    const comm = communicate({ baseURL: new URL("https://requests.test/"), async send(request) {
      signals.set(new URL(request.url).pathname, request.signal);
      return new Response("");
    } });
    let notifyOld!: () => void, releaseOld!: (value: string) => void;
    const oldStarted = new Promise<void>(resolve => { notifyOld = resolve; });
    const old = docs.request(comm, { url: "/old", decode() {
      return new Promise<string>(resolve => { releaseOld = resolve; notifyOld(); });
    } });
    await oldStarted;
    docs.resetRequestProgress();
    const reset = { state: docs.requestState(), attrs: attrs(), oldAborted: signals.get("/old")?.aborted };
    let notifyNew!: () => void, releaseNew!: (value: string) => void;
    const newStarted = new Promise<void>(resolve => { notifyNew = resolve; });
    const fresh = docs.request(comm, { url: "/new", decode() {
      return new Promise<string>(resolve => { releaseNew = resolve; notifyNew(); });
    } }).catch((error: Error) => error.name);
    await newStarted;
    releaseOld("still delivered");
    const oldValue: string = await old;
    const afterOld = { state: docs.requestState(), attrs: attrs(), events: events.slice() };
    let nested: Promise<void> | undefined;
    signals.get("/new")!.addEventListener("abort", () => { nested = docs.dispose(); }, { once: true });
    const disposal = docs.dispose();
    await disposal;
    const cancelled = await fresh;
    const disposed = { state: docs.requestState(), attrs: attrs(), newAborted: signals.get("/new")?.aborted };
    releaseNew("ignored");
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    return { reset, oldValue, afterOld, disposed, cancelled, events, finalAttrs: attrs(), shared: nested === disposal };
  }, { modules, single, progress });
  const empty = { pending: 0, total: 0, completed: 0, failed: 0, aborted: 0 };
  const authored = ["7", "2", true, "false", false];
  expect(result).toEqual({
    reset: { state: empty, attrs: authored, oldAborted: false }, oldValue: "still delivered",
    afterOld: { state: { ...empty, pending: 1, total: 1 }, attrs: ["1", "0", false, "true", true],
      events: ["start", "reset", "start"] },
    disposed: { state: empty, attrs: authored, newAborted: true }, cancelled: "AbortError",
    events: ["start", "reset", "start"], finalAttrs: authored, shared: true
  });
});

test("Documents retires a preparing generation once when its canceled request opens a newer key", async ({ page }) => {
  const result = await page.evaluate(async ({ modules, multi }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(modules.documents);
    const { createCommunicator: communicate }: { createCommunicator: typeof createCommunicator } = await import(modules.comm);
    const root = document.createElement("main");
    root.dataset.documents = "";
    root.innerHTML = multi;
    document.body.append(root);
    const docs = bind(root);
    let retire = 0, signal: AbortSignal | undefined, nested: Promise<void> | undefined;
    let abort: Promise<string> | undefined;
    let decodeStarted!: () => void, finishPage!: () => void, finishDecode!: (value: string) => void;
    const decoding = new Promise<void>(resolve => { decodeStarted = resolve; });
    const preparing = new Promise<void>(resolve => { finishPage = resolve; });
    const comm = communicate({ async send(request) { signal = request.signal; return new Response("body"); } });
    const first = docs.open("first", { title: "First", page(_host, { request }) {
      abort = request(comm, { url: "/held", decode() {
        return new Promise<string>(resolve => { finishDecode = resolve; decodeStarted(); });
      } }).catch((error: Error) => error.name);
      return { ready: preparing, async activate() {}, async deactivate() {}, async dispose() { retire++; finishPage(); } };
    } }).catch((error: Error) => error.name);
    const open = (key: string) => docs.open(key, { title: key, prepare(mount) {
      return mount({ view: () => document.createElement("article"), controller: () => ({}) });
    } });
    await decoding;
    signal!.addEventListener("abort", () => { nested = open("latest"); }, { once: true });
    const earlier = open("earlier").catch((error: Error) => error.name);
    const cancellations = await Promise.all([first, earlier, abort, nested]);
    finishDecode("ignored");
    const selected = docs.selected(), accounting = docs.requestState();
    await docs.dispose();
    return { selected, accounting, retire, cancellations: cancellations.slice(0, 3) };
  }, { modules, multi });
  expect(result).toEqual({
    selected: "latest", retire: 1, cancellations: ["AbortError", "AbortError", "AbortError"],
    accounting: { pending: 0, total: 1, completed: 1, failed: 0, aborted: 1 }
  });
});

test("Documents keeps native request attributes current when a custom element resets or disposes the shell", async ({ page }) => {
  const result = await page.evaluate(async ({ modules, single }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(modules.documents);
    const { createCommunicator: communicate }: { createCommunicator: typeof createCommunicator } = await import(modules.comm);
    const reactions = new WeakMap<HTMLElement, (value: string | null) => void>();
    customElements.define("request-progress-region", class extends HTMLElement {
      static observedAttributes = ["aria-busy"];
      attributeChangedCallback(_name: string, _previous: string | null, value: string | null): void {
        reactions.get(this)?.(value);
      }
    });

    function fixture() {
      const root = document.createElement("main");
      root.dataset.documents = "";
      root.innerHTML = single + `<request-progress-region data-document-request-region aria-busy="false"></request-progress-region>
        <progress data-document-progress aria-label="Document requests" max="7" value="2" hidden></progress>`;
      document.body.append(root);
      const region = root.querySelector<HTMLElement>("[data-document-request-region]")!;
      const meter = root.querySelector<HTMLProgressElement>("progress")!;
      const phases: string[] = [];
      const docs = bind(root, { mode: "sdi", requestProgress: { block: true, onChange: (_state, event) => { phases.push(event.phase); } } });
      return { docs, region, phases, attrs: () => [meter.max, meter.value, meter.hidden, region.getAttribute("aria-busy"), region.inert] };
    }

    let sent = 0;
    const comm = communicate({ send: async () => { sent++; return new Response("ok"); } });
    const options = { url: `${location.origin}/request`, decode: (response: Response) => response.text() };
    const disposed = fixture();
    reactions.set(disposed.region, value => { if (value === "true") void disposed.docs.dispose(); });
    const abort = await disposed.docs.request(comm, options).then(() => null, cause => (cause as Error).name);
    await disposed.docs.dispose();
    const discarded = { abort, sent, attrs: disposed.attrs(), phases: disposed.phases };

    const reset = fixture();
    let release!: () => void;
    const waiting = new Promise<void>(resolve => { release = resolve; });
    const deferred = communicate({ send: async () => { await waiting; return new Response("ok"); } });
    let latest: Promise<string> | undefined;
    reactions.set(reset.region, value => {
      if (value === "false" && !latest) latest = reset.docs.request(deferred, options);
    });
    const first = reset.docs.request(deferred, options);
    reset.docs.resetRequestProgress();
    const active = { attrs: reset.attrs(), state: reset.docs.requestState() };
    release();
    await Promise.all([first, latest]);
    const restored = { attrs: reset.attrs(), phases: reset.phases };
    await reset.docs.dispose();
    return { discarded, active, restored };
  }, { modules, single });
  const original = [7, 2, true, "false", false];
  expect(result).toEqual({
    discarded: { abort: "AbortError", sent: 0, attrs: original, phases: [] },
    active: { attrs: [1, 0, false, "true", true], state: { pending: 1, total: 1, completed: 0, failed: 0, aborted: 0 } },
    restored: { attrs: original, phases: ["start", "reset", "start", "success"] }
  });
});

test("Documents keeps request events ordered when authored busy and idle reactions start requests", async ({ page }) => {
  const result = await page.evaluate(async ({ modules, single }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(modules.documents);
    const { createCommunicator: communicate }: { createCommunicator: typeof createCommunicator } = await import(modules.comm);
    let react: (value: string | null) => void = () => {};
    customElements.define("ordered-request-region", class extends HTMLElement {
      static observedAttributes = ["aria-busy"];
      attributeChangedCallback(_name: string, _previous: string | null, value: string | null) { react(value); }
    });
    const root = document.createElement("main");
    root.dataset.documents = "";
    root.innerHTML = single + `<ordered-request-region data-document-request-region aria-busy="false"></ordered-request-region>`;
    document.body.append(root);
    const region = root.querySelector<HTMLElement>("ordered-request-region")!;
    const events: [string, string, number, number, number, string | null, boolean][] = [];
    const docs = bind(root, { mode: "sdi", requestProgress: { block: true, onChange(state, event) {
      if (event.phase !== "reset") events.push([event.phase, new URL(event.url).pathname, state.pending, state.total,
        state.completed, region.getAttribute("aria-busy"), Object.isFrozen(state) && Object.isFrozen(event)]);
    } } });
    const release = new Map<string, () => void>();
    const replies = new Map(["/a", "/b", "/c"].map(path => [path, new Promise<void>(resolve => { release.set(path, resolve); })]));
    const comm = communicate({ send: async request => {
      await replies.get(new URL(request.url).pathname); return new Response("ok");
    } });
    const request = (path: string) => docs.request(comm, { url: new URL(path, location.origin), decode: response => response.text() });
    let added: Promise<string> | undefined, restarted: Promise<string> | undefined;
    react = value => {
      if (value === "true" && !added) added = request("/b");
      if (value === "false" && !restarted) { react = () => {}; restarted = request("/c"); }
    };
    const first = request("/a");
    release.get("/a")!(); await first;
    release.get("/b")!(); await added;
    release.get("/c")!(); await restarted;
    const state = docs.requestState();
    await docs.dispose();
    return { events, state, restored: region.getAttribute("aria-busy") === "false" && !region.inert };
  }, { modules, single });
  expect(result).toEqual({ events: [
    ["start", "/a", 1, 1, 0, "true", true], ["add", "/b", 2, 2, 0, "true", true],
    ["success", "/a", 1, 2, 1, "true", true], ["success", "/b", 0, 2, 2, "true", true],
    ["start", "/c", 1, 1, 0, "true", true], ["success", "/c", 0, 1, 1, "false", true]
  ], state: { pending: 0, total: 1, completed: 1, failed: 0, aborted: 0 }, restored: true });
});

test("Documents counts default JSON and preserves decoder and HTTP failures across later cancellation", async ({ page }) => {
  const result = await page.evaluate(async ({ modules, single }) => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(modules.documents);
    const { createCommunicator: communicate }: { createCommunicator: typeof createCommunicator } = await import(modules.comm);
    const root = document.createElement("main");
    root.dataset.documents = "";
    root.innerHTML = single;
    document.body.append(root);
    const phases: string[] = [], causes: unknown[] = [];
    const docs = bind(root, { mode: "sdi", requestProgress: { onChange(_state, event) {
      phases.push(event.phase);
      if (event.phase === "error") causes.push(event.cause);
    } } });
    const comm = communicate({ send: async request => new URL(request.url).pathname === "/http"
      ? new Response("Unavailable", { status: 503 }) : Response.json({ count: 2 }) });
    const json = await docs.request<{ count: number }>(comm, { url: "/json" });
    const badDecode = new Error("Application decode failed");
    type RequestFailure = { code?: string; cause?: unknown };
    const decode = await docs.request(comm, { url: "/decode", decode() { throw badDecode; } })
      .then(() => null, (error: RequestFailure) => error);
    const late = new AbortController();
    const wrapper = { request<Result>(options: RequestOptions<Result>) {
      const outcome = comm.request(options);
      void outcome.catch(() => late.abort());
      return outcome;
    } };
    const http = await docs.request(wrapper, { url: "/http", signal: late.signal })
      .then(() => null, (error: RequestFailure) => error);
    const accounting = docs.requestState();
    const explicit = new AbortController(), reason = Number.NaN;
    const canceled = docs.request({ request<Result>({ signal }: RequestOptions<Result>) {
      return new Promise<Result>((_resolve, reject) => {
        signal!.addEventListener("abort", () => reject(signal!.reason), { once: true });
      });
    } }, { url: "/cancel", signal: explicit.signal }).then(() => false, cause => Object.is(cause, reason));
    explicit.abort(reason);
    const sameReason = await canceled, cancelAccounting = docs.requestState();
    await docs.dispose();
    return { json, phases, accounting, cancelAccounting, sameReason, decoderCode: decode?.code, httpCode: http?.code,
      decoderCause: decode?.cause === badDecode, tracked: causes[0] === decode && causes[1] === http, aborted: late.signal.aborted };
  }, { modules, single });
  expect(result).toEqual({
    json: { count: 2 }, phases: ["start", "success", "start", "error", "start", "error", "start", "abort"],
    accounting: { pending: 0, total: 1, completed: 1, failed: 1, aborted: 0 },
    cancelAccounting: { pending: 0, total: 1, completed: 1, failed: 0, aborted: 1 }, sameReason: true,
    decoderCode: "REQUEST_DECODE", httpCode: "REQUEST_HTTP", decoderCause: true, tracked: true, aborted: true
  });
});
