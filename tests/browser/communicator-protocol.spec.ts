// SPDX-License-Identifier: Apache-2.0
import { createServer } from "node:http";
import type { Server } from "node:http";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { createCommunicator } from "../../src/comm/index.js";
import type { sendEmployee } from "../../examples/vite/m4/employee-xhr.js";

type Echo = { method: string; query: string; headers: Record<string, string>; body: string; base64: string };
declare global {
  interface Window { employeeProtocols: { create: typeof createCommunicator; send: typeof sendEmployee }; }
}
const source = (file: string) => "http://127.0.0.1:4173/@fs/" + fileURLToPath(new URL(file, import.meta.url)).replaceAll("\\", "/");
const modules = { comm: source("../../src/comm/index.ts"), xhr: source("../../examples/vite/m4/employee-xhr.ts") };
const reportModified = "Tue, 01 Dec 2020 00:00:00 GMT";
const reportTag = '"employee-report-v1"';
let server: Server, endpoint: string;
const seen: string[] = [];
const held = new Set<() => void>();
let released = false;

test.beforeAll(async () => {
  server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://fixture");
    seen.push(request.method + ":" + url.pathname);
    if (url.pathname !== "/denied" && url.pathname !== "/blocked") {
      response.setHeader("Access-Control-Allow-Origin", request.headers.origin ?? "http://127.0.0.1:4173");
      response.setHeader("Access-Control-Allow-Credentials", "true");
      response.setHeader("Access-Control-Allow-Headers", request.headers["access-control-request-headers"] ?? "*");
      response.setHeader("Access-Control-Allow-Methods", "GET, POST, HEAD, OPTIONS");
      response.setHeader("Access-Control-Expose-Headers", "ETag, X-Fixture");
    }
    response.setHeader("Cache-Control", "no-store");
    if (request.method === "OPTIONS") { response.statusCode = url.pathname === "/blocked" ? 403 : 204; response.end(); return; }
    if (url.pathname === "/") { response.setHeader("Content-Type", "text/html"); response.end('<!doctype html><html lang="en"><title>Employee protocol fixture</title><body></body></html>'); return; }
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(Buffer.from(chunk));
      const body = Buffer.concat(chunks);
      if (url.pathname === "/auth" && request.headers.authorization !== "Basic " + Buffer.from("fixture:secret").toString("base64")) {
        response.statusCode = 401; response.setHeader("WWW-Authenticate", 'Basic realm="employee-fixture"'); response.end(); return;
      }
      if (url.pathname === "/etag") {
        response.setHeader("ETag", '"employee-v1"');
        if (request.headers["if-none-match"] === '"employee-v1"') { response.statusCode = 304; response.end(); return; }
      }
      if (url.pathname === "/d05-report") {
        const validator = request.headers["if-modified-since"];
        const tag = request.headers["if-none-match"];
        response.setHeader("Last-Modified", reportModified);
        response.setHeader("ETag", reportTag);
        response.setHeader("X-Fixture", [validator, tag].filter(Boolean).join(" | ") || "unconditional");
        if (tag ? tag === reportTag : validator === reportModified) { response.statusCode = 304; response.end(); return; }
        const output = url.searchParams.get("output");
        response.setHeader("Content-Type", output === "unknown" ? "application/octet-stream"
          : output === "text" || output === "conflict" ? "text/plain; charset=utf-8" : "Application/JSON; charset=utf-8");
        if (output === "conflict") { response.statusCode = 409; response.end("Record is stale"); return; }
        response.end("report\n" + (output === "malformed" ? "{" : output === "text" ? "김" : '{"name":"김"}'));
        return;
      }
      if (url.pathname === "/d05-session") {
        const outcome = url.searchParams.get("outcome");
        response.statusCode = outcome === "expired" ? 401 : outcome === "forbidden" ? 403 : 200;
        response.setHeader("Content-Type", "application/json");
        response.setHeader("X-Fixture", request.headers["x-requested-with"] ?? "missing");
        if (outcome === "malformed") { response.end("{"); return; }
        response.end(JSON.stringify(outcome === "wrapped" ? { result: { name: "Ada" } }
          : outcome === "bare" ? { name: "Bea" } : { error: outcome }));
        return;
      }
      if (url.pathname === "/xml" || url.pathname === "/xml-bad") {
        response.setHeader("Content-Type", "text/plain"); response.end(url.pathname === "/xml" ? "<people><name>김</name></people>" : "<people>"); return;
      }
      if (url.pathname === "/html") {
        response.setHeader("Content-Type", "text/html");
        response.end('<section>Kim</section><script>globalThis.employeeProtocolExecuted = true</script>'); return;
      }
      if (url.pathname === "/latin") { response.setHeader("Content-Type", "text/plain;charset=windows-1252"); response.end(Buffer.from([99, 97, 102, 233])); return; }
      if (url.pathname === "/list.json" && request.method === "HEAD") { response.setHeader("X-Fixture", url.search); response.end(); return; }
      if (url.pathname === "/empty" || url.pathname === "/empty205" || request.method === "HEAD") { response.statusCode = url.pathname === "/empty" ? 204 : url.pathname === "/empty205" ? 205 : 200; response.setHeader("X-Fixture", "head"); response.end(); return; }
      if (url.pathname.startsWith("/status/")) response.statusCode = Number(url.pathname.slice(8));
      if (url.pathname === "/download") {
        response.setHeader("Content-Type", "application/octet-stream");
        if (url.searchParams.has("known")) response.setHeader("Content-Length", 262144);
        for (let index = 0; index < 4 && !response.destroyed; index++) {
          response.write(Buffer.alloc(65536, 65)); await new Promise(resolve => setTimeout(resolve, 5));
        }
        response.end(); return;
      }
      if (url.pathname === "/network-error") { request.socket.destroy(); return; }
      if (url.pathname === "/release") { released = true; for (const release of held) release(); }
      if (url.pathname === "/held" && !released || url.pathname === "/timeout-held") {
        if (response.destroyed) return;
        await new Promise<void>(resolve => {
          const release = () => { held.delete(release); resolve(); };
          held.add(release); response.once("close", release);
        });
        if (response.destroyed) return;
      }
      if (url.pathname === "/slow") await new Promise(resolve => setTimeout(resolve, 100));
      response.setHeader("Content-Type", "application/json"); response.setHeader("X-Fixture", "employee");
      response.end(JSON.stringify({ method: request.method, query: url.search, headers: request.headers,
        body: body.toString("utf8"), base64: body.toString("base64") }));
    } catch (cause) {
      if (!response.destroyed) { response.statusCode = 500; response.end(String(cause)); }
    }
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address(); if (!address || typeof address === "string") throw new Error("Missing protocol address");
  endpoint = "http://127.0.0.1:" + address.port;
});
test.afterAll(async () => {
  for (const release of held) release();
  await new Promise<void>((resolve, reject) => server.close(cause => cause ? reject(cause) : resolve()));
});
test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
  await page.evaluate(async modules => {
    const [{ createCommunicator }, { sendEmployee }] = await Promise.all([import(modules.comm), import(modules.xhr)]);
    window.employeeProtocols = { create: createCommunicator, send: sendEmployee };
  }, modules);
});

test("native request recipes preserve query JSON repeated keys headers and explicit bodies", async ({ page, browserName }) => {
  const result = await page.evaluate(async base => {
    const h = window.employeeProtocols, query = { value: "A&B #+%=한글", ids: [1, 2] };
    const url = new URL("/echo", base); url.searchParams.set("q", JSON.stringify(query));
    url.searchParams.append("x", "1"); url.searchParams.append("x", "2"); url.searchParams.set("empty", "");
    const comm = h.create({ prepare: request => { request.headers.set("X-Employee", "employee"); request.headers.set("Accept", "application/json"); return request; } });
    const get = await comm.request<Echo>({ url });
    const params = new URLSearchParams(); params.append("tag", "one"); params.append("tag", "two"); params.set("name", "A&B");
    const form = await comm.request<Echo>({ url: new URL("/echo", base), method: "POST", body: params });
    let preparedType: string | null = "unset";
    const raw = await h.create({ prepare: request => { request.headers.delete("Content-Type"); return request; },
      send: request => { preparedType = request.headers.get("Content-Type"); return fetch(request); } })
      .request<Echo>({ url: new URL("/echo", base), method: "POST", body: "literal & text" });
    const control = new Request(new URL("/echo", base), { method: "POST", body: "literal & text" });
    control.headers.delete("Content-Type");
    const native = await (await fetch(control)).json() as Echo;
    const received = new URL("http://fixture/" + get.query).searchParams;
    return { query: JSON.parse(received.get("q")!), repeated: received.getAll("x"), empty: received.get("empty"),
      header: get.headers["x-employee"], accept: get.headers.accept, form: { body: form.body, type: form.headers["content-type"] },
      raw: { body: raw.body, base64: raw.base64, type: raw.headers["content-type"] ?? null, preparedType },
      native: { body: native.body, base64: native.base64, type: native.headers["content-type"] ?? null } };
  }, endpoint);
  expect(result.raw).toEqual({ ...result.native, preparedType: null });
  const type = browserName === "webkit" && process.platform === "win32" ? "application/x-www-form-urlencoded" : null;
  if (type) test.info().annotations.push({ type: "platform-conformance-limit", description: "Windows WebKit adds Content-Type after native Request header deletion; native control and framework agree, wire omission is not certified." });
  expect(result).toEqual({ query: { value: "A&B #+%=한글", ids: [1, 2] }, repeated: ["1", "2"], empty: "",
    header: "employee", accept: "application/json", form: { body: "tag=one&tag=two&name=A%26B", type: "application/x-www-form-urlencoded;charset=UTF-8" },
    raw: { body: "literal & text", base64: "bGl0ZXJhbCAmIHRleHQ=", type, preparedType: null },
    native: { body: "literal & text", base64: "bGl0ZXJhbCAmIHRleHQ=", type } });
});

test("an app reads legacy query flags and values from the actual request URL", async ({ page }) => {
  const query = "?duplicate=first&bare&empty=&literal=A+B&encoded=A%2BB&space=A%20B&%6Bey=%EA%B9%80&equals=a=b&=ignored&duplicate=last";
  const result = await page.evaluate(async ({ base, query }) => {
    history.replaceState(null, "", "?duplicate=address&addressOnly=yes");
    let params: Record<string, string | true> = {};
    const comm = window.employeeProtocols.create({ prepare(request) {
      const entries: [string, string | true][] = [];
      for (const part of new URL(request.url).search.slice(1).split("&")) {
        const [name, value] = part.split("=");
        if (name) entries.push([name, decodeURIComponent(String(value)) || true]);
      }
      params = Object.fromEntries(entries);
      return request;
    } });
    const echo = await comm.request<Echo>({ url: base + "/echo" + query });
    const projected = params, single = params.duplicate, missing = params.addressOnly;
    await comm.request({ url: base + "/echo" });
    const malformed = await comm.request({ url: base + "/echo?bad=%GG" }).then(() => null, cause => {
      const error = cause as { code?: string; cause?: Error };
      return { code: error.code, cause: error.cause?.name };
    });
    return { projected, single, missing, withoutQuery: params, wire: echo.query, malformed };
  }, { base: endpoint, query });
  expect(result).toEqual({ projected: { duplicate: "last", bare: "undefined", empty: true, literal: "A+B",
    encoded: "A+B", space: "A B", "%6Bey": "김", equals: "a" }, single: "last", missing: undefined, withoutQuery: {}, wire: query,
    malformed: { code: "REQUEST_PREPARE", cause: "URIError" } });
});

test("an app replaces the cache nonce on GET and HEAD while preserving the list query and POST URL", async ({ page }) => {
  const result = await page.evaluate(async base => {
    const comm = window.employeeProtocols.create();
    const endpoint = new URL("/list.json?q=%7B%22a%22:1%7D&_=stale&team=dev", base);
    let nonce = 0;
    const replies = [];
    for (const method of ["GET", "HEAD", "GET", "POST"]) {
      const url = new URL(endpoint);
      if (method === "GET" || method === "HEAD") {
        url.searchParams.delete("_");
        url.searchParams.append("_", String(++nonce));
      }
      const wire = method === "HEAD"
        ? await comm.request({ url, method, decode: response => response.headers.get("X-Fixture")! })
        : (await comm.request<Echo>({ url, method })).query;
      const params = new URLSearchParams(wire);
      replies.push({ method, wire, query: JSON.parse(params.get("q")!), nonce: params.getAll("_"), team: params.get("team") });
    }
    return replies;
  }, endpoint);
  expect(result).toEqual([
    { method: "GET", wire: "?q=%7B%22a%22%3A1%7D&team=dev&_=1", query: { a: 1 }, nonce: ["1"], team: "dev" },
    { method: "HEAD", wire: "?q=%7B%22a%22%3A1%7D&team=dev&_=2", query: { a: 1 }, nonce: ["2"], team: "dev" },
    { method: "GET", wire: "?q=%7B%22a%22%3A1%7D&team=dev&_=3", query: { a: 1 }, nonce: ["3"], team: "dev" },
    { method: "POST", wire: "?q=%7B%22a%22:1%7D&_=stale&team=dev", query: { a: 1 }, nonce: ["stale"], team: "dev" }
  ]);
});

test("an app sends the documented save body and chooses named form fields or unchanged bytes", async ({ page }) => {
  const result = await page.evaluate(async base => {
    const url = new URL("/save.json", base), method = "POST";
    const comm = window.employeeProtocols.create();
    const legacy = await comm.request<Echo>({ url, method, body: new URLSearchParams({ id: "1" }) });
    const json = await comm.request<Echo>({ url, method, json: { id: 1 } });
    const repeated = await comm.request<Echo>({ url, method, body: new URLSearchParams([["id", "1"], ["tag", "one"], ["tag", "A B"]]) });
    const bracketed = await comm.request<Echo>({ url, method, body: new URLSearchParams([["id", "1"], ["tag[]", "one"], ["tag[]", "A B"]]) });
    const explicitBody = window.employeeProtocols.create({ prepare(request) {
      request.headers.set("Content-Type", "application/x-www-form-urlencoded");
      return request;
    } });
    const raw = await explicitBody.request<Echo>({ url, method, body: "id=1&tag=one&tag=A%20B" });
    return [legacy, json, repeated, bracketed, raw].map(echo => [echo.method, echo.headers["content-type"], echo.body]);
  }, endpoint);
  const form = "application/x-www-form-urlencoded;charset=UTF-8";
  expect(result).toEqual([
    ["POST", form, "id=1"], ["POST", "application/json", '{"id":1}'],
    ["POST", form, "id=1&tag=one&tag=A+B"], ["POST", form, "id=1&tag%5B%5D=one&tag%5B%5D=A+B"],
    ["POST", "application/x-www-form-urlencoded", "id=1&tag=one&tag=A%20B"]
  ]);
});

test("default fetch and opt-in XHR preserve generated multipart headers and file bytes", async ({ page }) => {
  const result = await page.evaluate(async base => {
    const h = window.employeeProtocols, results = [];
    for (const native of [false, true]) {
      const body = new FormData(); body.append("name", "한글"); body.append("file", new File([new Uint8Array([0, 255, 128, 65])], "report.bin"));
      const echo = await h.create({ send: native ? request => h.send(request) : undefined })
        .request<Echo>({ url: base + "/echo", method: "POST", body });
      const binary = atob(echo.base64), text = new TextDecoder().decode(Uint8Array.from(binary, char => char.charCodeAt(0)));
      const boundary = echo.headers["content-type"].split("boundary=")[1];
      results.push({ type: echo.headers["content-type"].startsWith("multipart/form-data;"),
        boundary: binary.startsWith("--" + boundary) && binary.includes("--" + boundary + "--"),
        name: text.includes("한글"), file: binary.includes('filename="report.bin"') && binary.includes(String.fromCharCode(0, 255, 128, 65)) });
    }
    return results;
  }, endpoint);
  expect(result).toEqual([0, 1].map(() => ({ type: true, boundary: true, name: true, file: true })));
});

test("second-origin credentials preserve Request policy and report native wire behavior", async ({ page, context, browserName }) => {
  await context.addCookies([{ name: "employee-protocol", value: "yes", url: endpoint }]);
  const result = await page.evaluate(async base => {
    const h = window.employeeProtocols, cookies = [], native = [], prepared: string[] = [];
    for (const credentials of ["omit", "same-origin", "include"] as const) {
      const echo = await h.create({ prepare: request => new Request(request, { credentials }),
        send: request => { prepared.push(request.credentials); return fetch(request); } }).request<Echo>({ url: base + "/echo" });
      cookies.push(echo.headers.cookie?.includes("employee-protocol=yes") ?? false);
      const control = await (await fetch(new Request(base + "/echo", { credentials }))).json() as Echo;
      native.push(control.headers.cookie?.includes("employee-protocol=yes") ?? false);
    }
    const echo = await h.create({ prepare: request => new Request(request, { credentials: "include" }), send: request => h.send(request) })
      .request<Echo>({ url: base + "/echo" });
    return { cookies, native, prepared, xhrIncluded: echo.headers.cookie?.includes("employee-protocol=yes") ?? false };
  }, endpoint);
  expect(result.cookies).toEqual(result.native);
  const cookies = browserName === "webkit" && process.platform === "win32" ? [true, true, true] : [false, false, true];
  if (cookies[0]) test.info().annotations.push({ type: "platform-conformance-limit", description: "Windows WebKit sends cookies for native omit/same-origin controls; delegation agrees, cookie withholding is not certified." });
  expect(result).toEqual({ cookies, native: cookies, prepared: ["omit", "same-origin", "include"], xhrIncluded: true });
});

test("explicit endpoint cache handles 304 before HTTP validation and exposes selected status headers", async ({ page }) => {
  const result = await page.evaluate(async base => {
    const h = window.employeeProtocols, statuses: number[] = [];
    let cached = "", etag = "";
    const comm = h.create({
      prepare(request) { if (etag) request.headers.set("If-None-Match", etag); return request; },
      async after(response) {
        statuses.push(response.status);
        if (response.status === 304) return new Response(cached, { headers: { "Content-Type": "application/json" } });
        etag = response.headers.get("ETag") ?? ""; cached = await response.clone().text(); return response;
      }
    });
    const first = await comm.request<Echo>({ url: base + "/etag" }), second = await comm.request<Echo>({ url: base + "/etag" });
    let failure: unknown;
    try { await h.create().request({ url: base + "/status/409" }); }
    catch (cause) { const error = cause as { code: string; detail: unknown }; failure = { code: error.code, detail: error.detail }; }
    const recovered = await h.create({ after: response => response.status === 503 ? new Response('{"fallback":true}') : response })
      .request({ url: base + "/status/503" });
    return { statuses, etag, same: JSON.stringify(first) === JSON.stringify(second), failure, recovered };
  }, endpoint);
  expect(result).toEqual({ statuses: [200, 304], etag: '"employee-v1"', same: true,
    failure: { code: "REQUEST_HTTP", detail: { status: 409, statusText: "Conflict" } }, recovered: { fallback: true } });
});

test("an endpoint sends its Last-Modified validator and delivers the original bodyless 304", async ({ page }) => {
  const url = endpoint + "/d05-report";
  const result = await page.evaluate(async url => {
    let modified: string | null = null;
    let tag: string | null = null, sendTag = false;
    let received: Response | undefined;
    const comm = window.employeeProtocols.create({
      prepare(request) {
        const headers = new Headers(request.headers);
        if (modified) headers.set("If-Modified-Since", modified);
        if (sendTag && tag) headers.set("If-None-Match", tag);
        return new Request(request, { headers, cache: "no-store" });
      },
      after(response) { received = response; return response; }
    });
    async function load() {
      try {
        const value = await comm.request({ url, decode: response => response.text() });
        modified = received?.headers.get("Last-Modified") ?? null;
        tag = received?.headers.get("ETag") ?? null;
        return { kind: "data", value };
      } catch (cause) {
        const error = cause as { code?: string; detail?: { status?: number } };
        if (error.code !== "REQUEST_HTTP" || error.detail?.status !== 304 || received?.status !== 304) throw cause;
        return { kind: "not-modified" };
      }
    }
    const first = await load();
    const firstEcho = received?.headers.get("X-Fixture");
    const second = await load();
    const dateOnly = { status: received?.status, bytes: (await received?.arrayBuffer())?.byteLength,
      nativeURL: received?.url, echoedValidators: received?.headers.get("X-Fixture") };
    sendTag = true;
    const third = await load();
    const both = { status: received?.status, bytes: (await received?.arrayBuffer())?.byteLength,
      nativeURL: received?.url, echoedValidators: received?.headers.get("X-Fixture") };
    return { first, firstEcho, second, third, modified, tag, dateOnly, both };
  }, url);
  expect(result).toEqual({ first: { kind: "data", value: 'report\n{"name":"김"}' }, firstEcho: "unconditional",
    second: { kind: "not-modified" }, third: { kind: "not-modified" }, modified: reportModified, tag: reportTag,
    dateOnly: { status: 304, bytes: 0, nativeURL: url, echoedValidators: reportModified },
    both: { status: 304, bytes: 0, nativeURL: url, echoedValidators: `${reportModified} | ${reportTag}` } });
});

test("an endpoint filters and decodes known media before delivering its settled status hook", async ({ page }) => {
  const url = endpoint + "/d05-report";
  const result = await page.evaluate(async base => {
    type Outcome = { outcome: "success"; value: unknown } | { outcome: "failure"; code?: string; cause: string | null };
    async function load(output: string) {
      let received: Response | undefined;
      const trace: string[] = [];
      const comm = window.employeeProtocols.create({ after(response) { received = response; trace.push("after"); return response; } });
      let settled: Outcome;
      try {
        const value = await comm.request({ url: `${base}?output=${output}`, async decode(response) {
          if (response !== received) throw new Error("Expected original Response");
          const media = response.headers.get("Content-Type")?.split(";", 1)[0].trim().toLowerCase();
          if (media !== "application/json" && media !== "text/plain") throw new TypeError("Unknown report media type");
          const raw = await response.clone().text();
          trace.push("filter");
          if (!raw.startsWith("report\n")) throw new SyntaxError("Missing report preamble");
          const filtered = raw.slice("report\n".length);
          trace.push(media === "application/json" ? "json" : "text");
          return media === "application/json" ? JSON.parse(filtered) as unknown : filtered;
        } });
        settled = { outcome: "success", value };
        trace.push("success");
      } catch (cause) {
        const error = cause as { code?: string; cause?: Error };
        settled = { outcome: "failure", code: error.code, cause: error.cause?.name ?? null };
        trace.push("error");
      }
      type Reporter = { trace: string[]; observed?: { status: number; settled: Outcome } };
      const reporter: Reporter = { trace };
      function reportStatus(this: Reporter, response: Response, settled: Outcome) {
        this.trace.push("status:" + response.status);
        this.observed = { status: response.status, settled };
      }
      const statusHooks = new Map([[200, reportStatus], [409, reportStatus]]);
      try { if (received) statusHooks.get(received.status)?.call(reporter, received, settled); }
      finally { trace.push("complete"); }
      const bodyUsed = received?.bodyUsed;
      return { trace, observed: reporter.observed, bodyUsed, originalText: await received?.text(), originalURL: received?.url };
    }
    return Promise.all(["json", "text", "malformed", "conflict", "unknown"].map(load));
  }, url);

  expect(result).toEqual([
    { trace: ["after", "filter", "json", "success", "status:200", "complete"],
      observed: { status: 200, settled: { outcome: "success", value: { name: "김" } } }, bodyUsed: false,
      originalText: 'report\n{"name":"김"}', originalURL: url + "?output=json" },
    { trace: ["after", "filter", "text", "success", "status:200", "complete"],
      observed: { status: 200, settled: { outcome: "success", value: "김" } }, bodyUsed: false,
      originalText: "report\n김", originalURL: url + "?output=text" },
    { trace: ["after", "filter", "json", "error", "status:200", "complete"],
      observed: { status: 200, settled: { outcome: "failure", code: "REQUEST_DECODE", cause: "SyntaxError" } }, bodyUsed: false,
      originalText: "report\n{", originalURL: url + "?output=malformed" },
    { trace: ["after", "error", "status:409", "complete"],
      observed: { status: 409, settled: { outcome: "failure", code: "REQUEST_HTTP", cause: null } }, bodyUsed: false,
      originalText: "Record is stale", originalURL: url + "?output=conflict" },
    { trace: ["after", "error", "status:200", "complete"],
      observed: { status: 200, settled: { outcome: "failure", code: "REQUEST_DECODE", cause: "TypeError" } }, bodyUsed: false,
      originalText: 'report\n{"name":"김"}', originalURL: url + "?output=unknown" }
  ]);
});

test("ordered application filters leave raw data awaitable and distinguish consumer exceptions from HTTP and decode failures", async ({ page }) => {
  const started = seen.length;
  const result = await page.evaluate(async base => {
    type Employee = { result: { name: string } };
    type Failure = { phase: "request" | "consumer"; response?: Response; cause: unknown; receiver: boolean };
    const label = (cause: unknown) => (cause as { code?: string }).code ?? (cause as Error).message;
    async function load(kind: "success" | "consumer" | "http" | "decode") {
      const outcome = kind === "http" ? "forbidden" : kind === "decode" ? "malformed" : "wrapped";
      const url = `${base}?outcome=${outcome}`, trace: string[] = [];
      const consumerCause = new Error("Employee observer failed");
      let received: Response | undefined, decodeCause: unknown, failure: Failure | undefined;
      const owner = {
        deliver(value: string) {
          trace.push("success");
          if (kind === "consumer") throw consumerCause;
          return value;
        },
        fail(phase: Failure["phase"], cause: unknown, response?: Response): never {
          trace.push("error:" + phase);
          failure = { phase, response, cause, receiver: this === owner };
          throw cause;
        }
      };
      const comm = window.employeeProtocols.create({ after(response) { received = response; trace.push("after"); return response; } });
      const raw = comm.request({ url, async decode(response) {
        trace.push("decode");
        try { return await response.json() as Employee; }
        catch (cause) { decodeCause = cause; throw cause; }
      } });
      function auditName(value: string): string | undefined { trace.push("2:omega:" + value); return undefined; }
      const observed = raw.then(employee => {
        trace.push("1:unwrap"); const name = employee.result.name;
        trace.push("2:alpha"); const upperName = name.toUpperCase();
        const audited = auditName(upperName) ?? upperName;
        trace.push("unranked:label"); const output = `Employee ${audited}`;
        try { return owner.deliver(output); }
        catch (cause) { return owner.fail("consumer", cause, received); }
      }, cause => owner.fail("request", cause, received)).finally(() => { trace.push("complete"); });
      const [original, callback] = await Promise.allSettled([raw, observed]);
      const problem = failure && callback.status === "rejected" ? {
        phase: failure.phase, code: label(failure.cause), status: failure.response?.status,
        sameResponse: failure.response === received && failure.response?.url === url,
        receiver: failure.receiver, sameCause: failure.cause === callback.reason &&
          (failure.phase === "consumer" ? failure.cause === consumerCause : original.status === "rejected" && failure.cause === original.reason),
        originalDecodeCause: kind === "decode" ? decodeCause !== undefined && (failure.cause as { cause?: unknown }).cause === decodeCause : null
      } : null;
      const lateSameRaw = original.status === "fulfilled" ? await raw.then(value => value) === original.value : null;
      return { raw: original.status === "fulfilled" ? original.value : label(original.reason),
        observed: callback.status === "fulfilled" ? callback.value : label(callback.reason), trace, problem, lateSameRaw };
    }
    return Promise.all([load("success"), load("consumer"), load("http"), load("decode")]);
  }, endpoint + "/d05-session");
  const employee = { result: { name: "Ada" } };
  const applied = ["after", "decode", "1:unwrap", "2:alpha", "2:omega:ADA", "unranked:label", "success"];
  const shared = { sameResponse: true, receiver: true, sameCause: true };
  expect(result).toEqual([
    { raw: employee, observed: "Employee ADA", trace: [...applied, "complete"], problem: null, lateSameRaw: true },
    { raw: employee, observed: "Employee observer failed", trace: [...applied, "error:consumer", "complete"], lateSameRaw: true,
      problem: { ...shared, phase: "consumer", code: "Employee observer failed", status: 200, originalDecodeCause: null } },
    { raw: "REQUEST_HTTP", observed: "REQUEST_HTTP", trace: ["after", "error:request", "complete"], lateSameRaw: null,
      problem: { ...shared, phase: "request", code: "REQUEST_HTTP", status: 403, originalDecodeCause: null } },
    { raw: "REQUEST_DECODE", observed: "REQUEST_DECODE", trace: ["after", "decode", "error:request", "complete"], lateSameRaw: null,
      problem: { ...shared, phase: "request", code: "REQUEST_DECODE", status: 200, originalDecodeCause: true } }
  ]);
  expect(seen.slice(started).filter(request => request === "GET:/d05-session")).toHaveLength(4);
});

test("a session policy sends its header, unwraps JSON and routes only HTTP 401 to login", async ({ page }) => {
  await page.route("**/login", route => route.fulfill({ contentType: "text/html", body: "<h1>Sign in</h1>" }));
  await page.evaluate(url => {
    const initialPath = location.pathname;
    let login = false;
    async function load(outcome: string) {
      let received: Response | undefined;
      const events: string[] = [];
      const comm = window.employeeProtocols.create({
        prepare(request) { request.headers.set("X-Requested-With", "XMLHttpRequest"); return request; },
        after(response) { received = response; return response; }
      });
      let result: unknown;
      try {
        const value = await comm.request({ url: `${url}?outcome=${outcome}`, async decode(response) {
          events.push("decode");
          const data: unknown = await response.json();
          return data && typeof data === "object" && "result" in data && data.result !== undefined ? data.result : data;
        } });
        events.push("success");
        result = { value };
      } catch (cause) {
        const error = cause as { code?: string; detail?: { status?: number } };
        if (error.code === "REQUEST_HTTP" && error.detail?.status === 401) {
          login = true;
          events.push("login");
        } else events.push("error");
        result = { code: error.code, status: error.detail?.status };
      } finally { events.push("complete"); }
      return { result, status: received?.status, header: received?.headers.get("X-Fixture"), events };
    }
    void Promise.all(["wrapped", "bare", "expired", "forbidden"].map(load)).then(requests => {
      sessionStorage.setItem("session-policy-witness", JSON.stringify({ initialPath, requests }));
      if (login) location.assign("/login");
    });
  }, endpoint + "/d05-session");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  const result = await page.evaluate(() => JSON.parse(sessionStorage.getItem("session-policy-witness")!));
  expect(result).toEqual({ initialPath: "/", requests: [
    { result: { value: { name: "Ada" } }, status: 200, header: "XMLHttpRequest", events: ["decode", "success", "complete"] },
    { result: { value: { name: "Bea" } }, status: 200, header: "XMLHttpRequest", events: ["decode", "success", "complete"] },
    { result: { code: "REQUEST_HTTP", status: 401 }, status: 401, header: "XMLHttpRequest", events: ["login", "complete"] },
    { result: { code: "REQUEST_HTTP", status: 403 }, status: 403, header: "XMLHttpRequest", events: ["error", "complete"] }
  ] });
});

test("explicit text XML charset and empty decoders keep errors and native values distinct", async ({ page }) => {
  const result = await page.evaluate(async base => {
    const h = window.employeeProtocols, comm = h.create();
    const latin = await comm.request({ url: base + "/latin", decode: async response => new TextDecoder("windows-1252").decode(await response.arrayBuffer()) });
    const xml = async (response: Response) => {
      const document = new DOMParser().parseFromString(await response.text(), "application/xml");
      if (document.getElementsByTagName("parsererror").length) throw new Error("Invalid employee XML");
      return document.querySelector("name")?.textContent;
    };
    const name = await comm.request({ url: base + "/xml", decode: xml });
    const html = await comm.request({ url: base + "/html", decode: response => response.text() });
    const executed = Reflect.has(globalThis, "employeeProtocolExecuted");
    let malformed = "", empty = "";
    try { await comm.request({ url: base + "/xml-bad", decode: xml }); }
    catch (cause) { malformed = (cause as { code: string }).code; }
    try { await comm.request({ url: base + "/empty" }); }
    catch (cause) { empty = (cause as { code: string }).code; }
    const none = await comm.request({ url: base + "/empty", decode: () => null });
    const head = await comm.request({ url: base + "/echo", method: "HEAD", decode: response => ({ status: response.status, marker: response.headers.get("X-Fixture") }) });
    return { latin, name, html, executed, malformed, empty, none, head };
  }, endpoint);
  expect(result).toEqual({ latin: "café", name: "김", html: '<section>Kim</section><script>globalThis.employeeProtocolExecuted = true</script>',
    executed: false, malformed: "REQUEST_DECODE", empty: "REQUEST_EMPTY", none: null, head: { status: 200, marker: "head" } });
});

test("native XHR open credentials satisfy a local browser-managed Basic challenge", async ({ page }) => {
  await page.goto(endpoint + "/");
  const result = await page.evaluate(async ({ modules, base }) => {
    const [{ createCommunicator }, { sendEmployee }] = await Promise.all([import(modules.comm), import(modules.xhr)]);
    let nativeURL = "", nativeStatus = 0;
    const comm = createCommunicator({
      send: (request: Request) => sendEmployee(request, { username: "fixture", password: "secret",
        response(url: string, status: number) { nativeURL = url; nativeStatus = status; } })
    });
    const echo = await comm.request({ url: base + "/auth", decode: async (response: Response) => ({ value: await response.json() as Echo, syntheticURL: response.url }) });
    const resource = new URL(nativeURL);
    resource.username = resource.password = "";
    return { authorization: echo.value.headers.authorization, nativeURL: resource.href, nativeStatus, syntheticURL: echo.syntheticURL };
  }, { modules, base: endpoint });
  expect(result).toEqual({ authorization: "Basic Zml4dHVyZTpzZWNyZXQ=", nativeURL: endpoint + "/auth", nativeStatus: 200, syntheticURL: "" });
});

test("native upload and download observers report bytes while fetch supports unknown-length reads", async ({ page }) => {
  const result = await page.evaluate(async base => {
    const h = window.employeeProtocols, upload: number[] = [], download: number[] = [];
    const comm = h.create({ send: request => h.send(request, { progress(phase, loaded) { (phase === "upload" ? upload : download).push(loaded); } }) });
    const sent = await comm.request<Echo>({ url: base + "/echo", method: "POST", body: new Blob([new Uint8Array(262144)]) });
    download.length = 0;
    const received = await comm.request({ url: base + "/download?known=1", decode: async response => (await response.arrayBuffer()).byteLength });
    const totals: (number | null)[] = [], loaded: number[] = [];
    const streamed = await h.create().request({ url: base + "/download", decode: async response => {
      const reader = response.body!.getReader(); let count = 0;
      try { for (;;) { const item = await reader.read(); if (item.done) break;
        count += item.value.byteLength; loaded.push(count); totals.push(response.headers.has("Content-Length") ? Number(response.headers.get("Content-Length")) : null);
      } } finally { reader.releaseLock(); }
      return count;
    } });
    const increasing = (values: number[]) => values.length > 0 && values.every((value, index) => index === 0 || value >= values[index - 1]);
    return { sent: atob(sent.base64).length, received, streamed,
      upload: increasing(upload) && upload.at(-1) === 262144,
      download: increasing(download) && download.at(-1) === 262144,
      streamedProgress: increasing(loaded) && totals.every(total => total === null) };
  }, endpoint);
  expect(result).toEqual({ sent: 262144, received: 262144, streamed: 262144, upload: true, download: true, streamedProgress: true });
});

test("aborted native transfer stops observers while another same-URL request completes", async ({ page }) => {
  const result = await page.evaluate(async base => {
    const h = window.employeeProtocols, controller = new AbortController();
    let reports = 0, firstAfter = 0, completed = 0, siblingDone = false;
    let firstStarted!: () => void, siblingStarted!: () => void;
    const firstUpload = new Promise<void>(resolve => { firstStarted = resolve; });
    const siblingUpload = new Promise<void>(resolve => { siblingStarted = resolve; });
    const first = h.create({ send: request => h.send(request, { progress(phase, loaded) {
      reports++; if (phase === "upload" && loaded > 0) firstStarted();
    } }), after(response) { firstAfter++; return response; } });
    const firstResult = first.request({ url: base + "/held", method: "POST", body: new Blob([new Uint8Array(262144)]), signal: controller.signal })
      .then(() => "delivered", (cause: Error) => cause.name).finally(() => { completed++; });
    const sibling = h.create({ send: request => h.send(request, { progress(phase, loaded) {
      if (phase === "upload" && loaded > 0) siblingStarted();
    } }) }).request<Echo>({ url: base + "/held", method: "POST", body: "sibling" }).finally(() => { siblingDone = true; });
    await Promise.all([firstUpload, siblingUpload]);
    const concurrent = !siblingDone;
    controller.abort(); const aborted = await firstResult, stoppedAt = reports;
    await fetch(base + "/release");
    const received = await sibling;
    return { concurrent, aborted, completed, reports: reports > 0, quiet: reports === stoppedAt, firstAfter, sibling: received.body };
  }, endpoint);
  expect(result).toEqual({ concurrent: true, aborted: "AbortError", completed: 1, reports: true, quiet: true, firstAfter: 0, sibling: "sibling" });
});

test("native observer failure releases work and unsupported fetch policies stay explicit", async ({ page }) => {
  const result = await page.evaluate(async base => {
    const h = window.employeeProtocols, errors: { code: string; cause: string }[] = [];
    for (const request of [new Request(base + "/echo", { credentials: "omit" }), new Request(base + "/echo", { cache: "no-store" })]) {
      try { await h.create({ prepare: () => request, send: active => h.send(active) }).request({ url: request.url }); }
      catch (cause) { const error = cause as { code: string; cause: Error }; errors.push({ code: error.code, cause: error.cause.name }); }
    }
    let after = 0, failure: unknown;
    try { await h.create({ send: request => h.send(request, { response() { throw new Error("Application observer failed"); } }),
      after(response) { after++; return response; } }).request({ url: base + "/echo" }); }
    catch (cause) { const error = cause as { code: string; cause: Error }; failure = { code: error.code, message: error.cause.message }; }
    return { errors, after, failure };
  }, endpoint);
  expect(result).toEqual({ errors: [0, 1].map(() => ({ code: "REQUEST_NETWORK", cause: "TypeError" })),
    after: 0, failure: { code: "REQUEST_NETWORK", message: "Application observer failed" } });
});

test("request-local URL predicate suppresses stale delivery without disposing the page", async ({ page }) => {
  const result = await page.evaluate(async base => {
    const h = window.employeeProtocols, started = location.href.replaceAll("!", "");
    let delivered = 0, completed = 0, aborted = "";
    async function load(): Promise<void> {
      try {
        await h.create().request({ url: base + "/slow" });
        if (location.href.replaceAll("!", "") !== started) throw new DOMException("Employee route changed", "AbortError");
        delivered++;
      } finally { completed++; }
    }
    const pending = load(); history.pushState(null, "", "#employee-next");
    try { await pending; } catch (cause) { aborted = (cause as Error).name; }
    finally { history.replaceState(null, "", started); }
    return { aborted, delivered, completed, restored: location.href.replaceAll("!", "") === started };
  }, endpoint);
  expect(result).toEqual({ aborted: "AbortError", delivered: 0, completed: 1, restored: true });
});

test("CORS denial blocks response delivery while denied preflight prevents the protected send", async ({ page }) => {
  const start = seen.length;
  const errors = await page.evaluate(async base => {
    const h = window.employeeProtocols, errors: string[] = [];
    for (const protectedSend of [false, true]) {
      const comm = h.create({ prepare: request => { if (protectedSend) request.headers.set("X-Protected", "employee"); return request; } });
      try { await comm.request({ url: base + (protectedSend ? "/blocked" : "/denied"),
        method: protectedSend ? "POST" : "GET", json: protectedSend ? { employee: 1 } : undefined }); }
      catch (cause) { errors.push((cause as { code: string }).code); }
    }
    return errors;
  }, endpoint);
  expect(errors).toEqual(["REQUEST_NETWORK", "REQUEST_NETWORK"]);
  const observed = seen.slice(start);
  expect(observed).toContain("GET:/denied");
  expect(observed).toContain("OPTIONS:/blocked");
  expect(observed).not.toContain("POST:/blocked");
});

test("body buffering cancellation prevents native transport from starting", async ({ page }) => {
  const start = seen.length;
  const result = await page.evaluate(async base => {
    const controller = new AbortController();
    const request = new Request(base + "/body-cancel", { method: "POST", body: new Uint8Array([1, 2, 3]), signal: controller.signal });
    const pending = window.employeeProtocols.send(request);
    controller.abort();
    try { await pending; return "delivered"; } catch (cause) { return (cause as Error).name; }
  }, endpoint);
  expect(result).toBe("AbortError");
  expect(seen.slice(start)).not.toContain("POST:/body-cancel");
});

test("native sender preserves null-body responses for 204 205 HEAD and 304", async ({ page }) => {
  const result = await page.evaluate(async base => {
    const h = window.employeeProtocols, statuses: number[] = [], nullBodies: boolean[] = [];
    const comm = h.create({
      prepare(request) { if (new URL(request.url).pathname === "/etag") request.headers.set("If-None-Match", '"employee-v1"'); return request; },
      send: request => h.send(request),
      after(response) { statuses.push(response.status); nullBodies.push(response.body === null);
        return response.status === 304 ? new Response(null, { status: 204 }) : response; }
    });
    const values: number[] = [];
    for (const [path, method] of [["/empty", "GET"], ["/empty205", "GET"], ["/echo", "HEAD"], ["/etag", "GET"]]) {
      values.push(await comm.request({ url: base + path, method, decode: response => response.status }));
    }
    return { statuses, nullBodies, values };
  }, endpoint);
  expect(result).toEqual({ statuses: [204, 205, 200, 304], nullBodies: [true, true, true, true], values: [204, 205, 200, 204] });
});

test("a native connection failure releases observers before a later transfer", async ({ page }) => {
  const start = seen.length;
  const result = await page.evaluate(async base => {
    const h = window.employeeProtocols; let reports = 0, after = 0, completed = 0, failure: unknown;
    try { await h.create({ send: request => h.send(request, { progress() { reports++; } }),
      after(response) { after++; return response; } }).request({ url: base + "/network-error", method: "POST", body: "employee" }); }
    catch (cause) { const error = cause as { code: string; cause: Error }; failure = { code: error.code, name: error.cause.name }; }
    finally { completed++; }
    const stoppedAt = reports;
    const later = await h.create({ send: request => h.send(request) }).request<Echo>({ url: base + "/echo" });
    return { failure, after, completed, quiet: reports === stoppedAt, later: later.method };
  }, endpoint);
  expect(seen.slice(start)).toContain("POST:/network-error");
  expect(result).toEqual({ failure: { code: "REQUEST_NETWORK", name: "TypeError" }, after: 0, completed: 1, quiet: true, later: "GET" });
});

test("native timeout begins after upload starts and releases quiet observers", async ({ page }) => {
  const start = seen.length;
  const result = await page.evaluate(async base => {
    const h = window.employeeProtocols, controller = new AbortController();
    let started = false, timeoutFired = false, reports = 0, after = 0, completed = 0, failure = "";
    const comm = h.create({ send: request => h.send(request, { progress(phase, loaded) {
      reports++;
      if (phase === "upload" && loaded > 0 && !started) {
        started = true;
        const deadline = AbortSignal.timeout(20);
        deadline.addEventListener("abort", () => { timeoutFired = deadline.reason.name === "TimeoutError"; controller.abort(deadline.reason); }, { once: true });
      }
    } }), after(response) { after++; return response; } });
    try { await comm.request({ url: base + "/timeout-held", method: "POST", body: new Blob([new Uint8Array(262144)]), signal: controller.signal }); }
    catch (cause) { failure = (cause as Error).name; }
    finally { completed++; }
    const stoppedAt = reports;
    const later = await h.create({ send: request => h.send(request) }).request<Echo>({ url: base + "/echo" });
    return { started, timeoutFired, failure, after, completed, quiet: reports === stoppedAt, later: later.method };
  }, endpoint);
  expect(seen.slice(start)).toContain("POST:/timeout-held");
  expect(result).toEqual({ started: true, timeoutFired: true, failure: "AbortError", after: 0, completed: 1, quiet: true, later: "GET" });
});

test("a throwing native progress callback aborts work and suppresses late observers", async ({ page }) => {
  const result = await page.evaluate(async base => {
    const h = window.employeeProtocols; let reports = 0, after = 0, responseCalls = 0, failure: unknown;
    try { await h.create({ send: request => h.send(request, {
      progress(phase, loaded) { reports++; if (phase === "upload" && loaded > 0) throw new Error("Progress observer failed"); },
      response() { responseCalls++; }
    }), after(response) { after++; return response; } }).request({ url: base + "/slow", method: "POST", body: new Blob([new Uint8Array(262144)]) }); }
    catch (cause) { const error = cause as { code: string; cause: Error }; failure = { code: error.code, message: error.cause.message }; }
    const stoppedAt = reports;
    await h.create({ send: request => h.send(request) }).request({ url: base + "/slow" });
    return { failure, reported: reports > 0, quiet: reports === stoppedAt, after, responseCalls };
  }, endpoint);
  expect(result).toEqual({ failure: { code: "REQUEST_NETWORK", message: "Progress observer failed" }, reported: true, quiet: true, after: 0, responseCalls: 0 });
});
