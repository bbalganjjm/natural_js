// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { createRows, RowId } from "../../src/data/index.js";
import type { createCommunicator } from "../../src/comm/index.js";
import type { createHtmlInspector, mountPage, PageDefinition } from "../../src/page/index.js";
import type { bindDocuments, bindGrid, bindList, bindTabs, GridHandle, ListHandle, openPopup } from "../../src/ui/index.js";
import type { RowBinding } from "../../src/ui/grid-hooks.js";

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const modules = {
  page: source("../../src/page/index.ts"), comm: source("../../src/comm/index.ts"),
  data: source("../../src/data/index.ts"), ui: source("../../src/ui/index.ts")
};
type Entry = { name: string; team: string; score: number };
declare global {
  interface Window {
    inspectionActions: Array<{
      view: GridHandle<Entry> | ListHandle<Entry>;
      events: string[];
      registered: Map<RowId, HTMLElement>;
      old: HTMLButtonElement;
    }>;
  }
}

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
});

test("migration HTML inspection reports each scoped legacy finding without evaluating or rewriting source", async ({ page }) => {
  const html = [
    "<article>",
    '<!-- <script>N(".comment-block")</script> -->',
    '<textarea><script>N(".embedded-text")</script></textarea>',
    "<script>",
    '  // N(".line-comment");',
    '  const text = \'N(".string")\';',
    '  const regex = /N\\(".regex"\\)/;',
    '  N(".scoped", view);',
    '  $(".getter", view).val();',
    '  N(".allow-this");',
    '  N(".first");',
    "</script>",
    '<template><script>N(".uninstantiated");</script></template>',
    '<script type="application/json">N(".data");</script>',
    '<script src="/external-inspection.js">N(".body-of-external");</script>',
    '<script type="module">',
    '  $(".value", view).val("changed");',
    '  N(".second" + key);',
    "</script>",
    "</article>"
  ].join("\r\n");
  const actual = await page.evaluate(async ({ path, html }) => {
    const { createHtmlInspector: create }: { createHtmlInspector: typeof createHtmlInspector } = await import(path);
    const url = new URL("/m38/diagnostic-view.html?mode=editor", location.href);
    const inspect = create({ rules: ["unscoped-query", "direct-value-write"], exclude: [".allow-this"] });
    const findings = await inspect({ html, url });
    const scriptless = await inspect({ html: '<section data-source=\'N(".not-code")\'></section>' });
    return { findings: findings.map(({ rule, severity, line, text, url: source }) => [rule, severity, line, text, source === url.href]),
      immutable: Object.isFrozen(findings) && findings.every(Object.isFrozen), scriptless };
  }, { path: modules.page, html });
  expect(actual).toEqual({ findings: [
    ["unscoped-query", "Critical", 11, 'N(".first");', true],
    ["unscoped-query", "Critical", 18, 'N(".second" + key);', true],
    ["direct-value-write", "Major", 17, '$(".value", view).val("changed");', true]
  ], immutable: true, scriptless: [] });
});

test("custom inspection preserves findings, severity thresholds, captured config and useful failure causes", async ({ page }) => {
  const result = await page.evaluate(async path => {
    const { createHtmlInspector: create }: { createHtmlInspector: typeof createHtmlInspector } = await import(path);
    const html = "<article>\r\n<h2>Title</h2>\r\n<p>Ignore this</p>\r\n</article>", url = "fixtures/case.html";
    const receivers: unknown[] = [];
    const rules: NonNullable<NonNullable<Parameters<typeof createHtmlInspector>[0]>["rules"]>[number][] = [
      { name: "heading", async run(this: unknown, source, report) {
        "use strict";
        receivers.push(this);
        await Promise.resolve();
        if (source.html === html && source.url === url && Object.isFrozen(source) &&
            source.exclude.join() === "Ignore this" && Object.isFrozen(source.exclude)) {
          report({ severity: "Major", message: "Use the configured heading.", offset: source.html.indexOf("<h2>"), length: 4 });
          report({ severity: "Minor", message: "Excluded markup.", offset: source.html.indexOf("<p>") });
        }
      } },
      { name: "policy", run(source, report) {
        report({ severity: "Critical", message: "Critical view finding.", offset: source.html.indexOf("<article>") });
        report({ severity: "Blocker", message: "Blocking view finding.", offset: source.html.indexOf("</article>") });
      } }
    ];
    const exclude = ["Ignore this"], seen: string[] = [];
    const reportOnly = create({ rules, exclude, onFinding: async finding => { seen.push(finding.rule + ":" + finding.severity); } });
    const blocked: string[] = [];
    const strict = create({ rules, exclude, abortOnError: true, onFinding(finding) { blocked.push(finding.severity); } });
    rules.length = 0;
    exclude.length = 0;
    const ordinary = await reportOnly({ html, url });
    let code = "", stopping: unknown;
    try { await strict({ html, url }); } catch (cause) {
      const error = cause as { api: string; code: string; detail: { finding: unknown } };
      code = error.api + ":" + error.code;
      stopping = error.detail.finding;
    }
    const marker = new Error("original reporter failure");
    const badReporter = create({ rules: ["unscoped-query"], onFinding: async () => { throw marker; } });
    async function failed(run: () => unknown) {
      try { await run(); return ""; } catch (cause) {
        const error = cause as { code: string; cause?: unknown };
        return error.code + (error.cause === marker ? ":original" : "");
      }
    }
    const errors = await Promise.all([
      failed(() => create({ rules: ["unscoped-query", "unscoped-query"] })),
      failed(() => create({ rules: [{ name: "bad-offset", run(_source, report) {
        report({ severity: "Major", message: "Bad offset", offset: -1 });
      } }] })({ html })),
      failed(() => badReporter({ html: '<script>N(".unscoped");</script>', url }))
    ]);
    return { seen, blocked, code, stopping, errors, plain: receivers.length === 2 && receivers.every(receiver => receiver === undefined),
      ordinary: ordinary.map(({ rule, severity, line, text }) => [rule, severity, line, text]) };
  }, modules.page);
  expect(result).toEqual({
    seen: ["heading:Major", "policy:Critical", "policy:Blocker"], blocked: ["Major", "Critical"],
    code: "createHtmlInspector:HTML_INSPECTION_BLOCKED",
    stopping: { rule: "policy", severity: "Critical", message: "Critical view finding.", line: 1, text: "<article>", url: "fixtures/case.html" },
    errors: ["HTML_INSPECTION_OPTIONS", "HTML_INSPECTION_RULE", "HTML_INSPECTION_REPORT:original"], plain: true,
    ordinary: [["heading", "Major", 2, "<h2>"], ["policy", "Critical", 1, "<article>"], ["policy", "Blocker", 4, "</article>"]]
  });
});

test("an application localizes inspection findings and reports while preserving source coordinates", async ({ page }) => {
  const path = "/m81/inspection.html?view=employee";
  const html = ["<article>", "<script>", 'N(".employee");',
    '$(".amount", view).val("3");', "</script>", "</article>"].join("\r\n");
  await page.route(/\/m81\/inspection\.html\?view=employee$/, route => route.fulfill({ contentType: "text/html", body: html }));
  const consoleReports: [string, string][] = [];
  page.on("console", message => {
    if (message.text().includes(path)) consoleReports.push([message.type(), message.text()]);
  });
  const { url, reports, findings, source, outcome, unchanged, clean } = await page.evaluate(async ({ pageModule, path, html }) => {
    const { createHtmlInspector: create, mountPage: mount }: {
      createHtmlInspector: typeof createHtmlInspector; mountPage: typeof mountPage;
    } = await import(pageModule);
    const message = {
      en: { "unscoped-query": "Keep the selector in this view.", "direct-value-write": "Update the bound value." },
      ko: { "unscoped-query": "이 화면 안에서 요소를 찾으세요.", "direct-value-write": "바인딩된 값을 수정하세요." }
    };
    const levels = { Critical: "error", Blocker: "error", Major: "warn", Minor: "log" } as const;
    let locale: keyof typeof message = "en";
    const reports: [string, string][] = [];
    type Finding = Awaited<ReturnType<ReturnType<typeof createHtmlInspector>>>[number];
    function translate(finding: Finding) {
      const catalog: Readonly<Record<string, string>> = message[locale];
      return { ...finding, message: catalog[finding.rule] ?? finding.message };
    }
    const inspect = create({ onFinding(raw) {
      const finding = translate(raw);
      const level = levels[finding.severity];
      const text = `[${finding.severity}] ${finding.url} - ${finding.line} : ${finding.text}\n${finding.message}`;
      reports.push([level, text]);
      console[level](text);
    } });
    const url = new URL(path, location.href);
    const direct = await inspect({ html, url });
    locale = "ko";
    const findings = direct.map(translate);
    const host = document.createElement("main");
    document.body.append(host);
    let controllers = 0, source: { url: string; exact: boolean } | undefined;
    const view = mount(host, {
      view: url,
      async inspectHtml(input) {
        source = { url: input.url, exact: input.html === html };
        await inspect(input);
      },
      controller() { controllers++; return {}; }
    });
    try {
      const outcome = await view.ready.then(() => "ready", cause => (cause as { code: string }).code);
      const clean = controllers === 0 && host.childElementCount === 0;
      return { url: url.href, reports, findings, source, outcome, clean, unchanged: Object.isFrozen(direct[0]) &&
        direct[0].message === "Scope the selector to the current page root." &&
        direct[1].message === "Write the field through its bound component or Rows." };
    } finally { await view.dispose(); host.remove(); }
  }, { pageModule: modules.page, path, html });
  expect(source).toEqual({ url, exact: true });
  expect({ outcome, unchanged, clean }).toEqual({ outcome: "PAGE_HTML", unchanged: true, clean: true });
  const scoped = `[Critical] ${url} - 3 : N(".employee");\n`;
  const value = `[Major] ${url} - 4 : $(".amount", view).val("3");\n`;
  expect(findings).toEqual([
    { rule: "unscoped-query", severity: "Critical", url, line: 3, text: 'N(".employee");', message: "이 화면 안에서 요소를 찾으세요." },
    { rule: "direct-value-write", severity: "Major", url, line: 4, text: '$(".amount", view).val("3");', message: "바인딩된 값을 수정하세요." }
  ]);
  expect(reports).toEqual([
    ["error", scoped + "Keep the selector in this view."], ["warn", value + "Update the bound value."],
    ["error", scoped + "이 화면 안에서 요소를 찾으세요."], ["warn", value + "바인딩된 값을 수정하세요."]
  ]);
  await expect.poll(() => consoleReports).toEqual(reports.map(([level, text]) => [level === "warn" ? "warning" : level, text]));
});

test("URL views inspect decoded response before controllers and preserve the inert Page HTML boundary", async ({ page }) => {
  await page.route("**/m38/inspect.html?view=*", route => {
    const mode = new URL(route.request().url()).searchParams.get("view");
    return route.fulfill({ contentType: "text/html", body: mode === "plain"
      ? "<section><p data-name>Ordinary view</p></section>"
      : '<section><script>document.body.dataset.inspectionExecuted = "yes"; N(".bad");</script></section>' });
  });
  const result = await page.evaluate(async paths => {
    const { createHtmlInspector: create, mountPage: mount }: {
      createHtmlInspector: typeof createHtmlInspector; mountPage: typeof mountPage;
    } = await import(paths.page);
    const { createCommunicator: comm }: { createCommunicator: typeof createCommunicator } = await import(paths.comm);
    const events: string[] = [];
    const communicator = comm();
    const hosts = Array.from({ length: 3 }, () => document.createElement("main"));
    document.body.append(...hosts);
    const pages = ["blocked", "inert", "plain"].map((mode, index) => {
      const inspect = create({ abortOnError: mode === "blocked", onFinding(finding) {
        events.push(`${mode}:report:${finding.rule}`);
      } });
      return mount(hosts[index], {
        view: new URL("/m38/inspect.html?view=" + mode, location.href),
        loadHtml: (url, signal) => communicator.request({
          url, signal, decode: response => response.text()
        }),
        async inspectHtml(source) {
          events.push(`${mode}:inspect:${source.html.startsWith("<section>")}:${source.url.endsWith("view=" + mode)}`);
          await inspect(source);
        },
        controller({ root }) {
          events.push(`${mode}:controller:${root.querySelector("[data-name]")?.textContent}`);
          return {};
        }
      });
    });
    const outcomes = await Promise.all(pages.map(handle => handle.ready.then(() => "ready", cause => (cause as { code: string }).code)));
    const ordered = ["blocked", "inert", "plain"].map(mode => events.filter(event => event.startsWith(mode + ":")));
    const found = hosts.map(host => host.firstElementChild?.textContent ?? "");
    await Promise.all(pages.map(handle => handle.dispose()));
    return { outcomes, ordered, found, executed: !!document.body.dataset.inspectionExecuted, cleared: hosts.every(host => !host.firstElementChild) };
  }, modules);
  expect(result).toEqual({ outcomes: ["HTML_INSPECTION_BLOCKED", "PAGE_HTML", "ready"],
    ordered: [
      ["blocked:inspect:true:true", "blocked:report:unscoped-query"],
      ["inert:inspect:true:true", "inert:report:unscoped-query"],
      ["plain:inspect:true:true", "plain:controller:Ordinary view"]
    ], found: ["", "", "Ordinary view"], executed: false, cleared: true });
});

test("one inspected remote page definition works in content, Popup, Tabs and Documents", async ({ page }) => {
  const result = await page.evaluate(async paths => {
    const [{ createHtmlInspector: create, mountPage: mount }, { openPopup: open, bindTabs: tabsFor, bindDocuments: docsFor }]: [
      { createHtmlInspector: typeof createHtmlInspector; mountPage: typeof mountPage },
      { openPopup: typeof openPopup; bindTabs: typeof bindTabs; bindDocuments: typeof bindDocuments }
    ] = await Promise.all([import(paths.page), import(paths.ui)]);
    const host = document.createElement("div"), tabsRoot = document.createElement("section");
    const dialog = document.createElement("dialog"), docsRoot = document.createElement("section");
    dialog.setAttribute("aria-label", "Inspected popup");
    dialog.innerHTML = "<article data-page-host></article>";
    tabsRoot.dataset.tabs = "";
    tabsRoot.innerHTML = `<div role="tablist" aria-label="Inspected tabs"><button role="tab" type="button" data-tab="editor">Editor</button></div>
      <div role="tabpanel" data-panel="editor"></div><p data-tab-error role="alert"></p>`;
    docsRoot.dataset.documents = "";
    docsRoot.innerHTML = `<div role="tablist" aria-label="Inspected documents"><template data-document-tab-template><span>
      <button role="tab" type="button" data-document-tab><span data-document-title></span></button>
      <button type="button" data-document-close>Close document</button></span></template></div><div data-document-items></div>
      <div data-document-panels><template data-document-panel-template><section role="tabpanel"></section></template></div>
      <p data-document-empty>Empty</p><p data-document-error role="alert"></p>`;
    document.body.append(host, tabsRoot, docsRoot, dialog);
    const events: string[] = [], html = '<article><p data-inspected-text>Shared editor</p></article>';
    const file = new URL("data:text/html;charset=utf-8," + encodeURIComponent(html));
    const inspect = create({ rules: [{ name: "authored-view", run(source, report) {
      if (source.html === html && source.url === file.href && source.signal) {
        report({ severity: "Minor", message: "Shared editor loaded.", offset: source.html.indexOf("<p"), length: 2 });
      }
    } }], onFinding(finding) { events.push(finding.text); } });
    const definition: PageDefinition<string> = {
      view: file, inspectHtml: inspect, controller({ root, input }) {
        if (root.querySelector("[data-inspected-text]")?.textContent === "Shared editor") events.push(input);
        return {};
      }
    };
    const main = mount(host, definition, "main");
    await main.ready;
    const tabs = tabsFor(tabsRoot, { pages: { editor: { prepare: prepare => prepare(definition, "tab") } } });
    await tabs.ready;
    const documents = docsFor(docsRoot);
    await documents.open("editor", { title: "Editor", page: target => mount(target, definition, "document") });
    const popup = open(dialog, definition, "popup");
    await popup.ready;
    const loaded = [host, tabsRoot, docsRoot, dialog].every(root => root.querySelector("[data-inspected-text]")?.textContent === "Shared editor");
    await popup.close();
    await documents.dispose();
    await tabs.dispose();
    await main.dispose();
    const factory = mount(host, { view: () => document.createElement("aside"), inspectHtml: inspect, controller() { return {}; } });
    await factory.ready;
    await factory.dispose();
    return { events, loaded, removed: [host, tabsRoot, docsRoot, dialog].every(root => !root.querySelector("[data-inspected-text]")) };
  }, modules);
  expect(result).toEqual({ events: ["<p", "main", "<p", "tab", "<p", "document", "<p", "popup"], loaded: true, removed: true });
});

test("a pending inspection aborts on reload and late findings cannot overwrite the replacement", async ({ page }) => {
  const actual = await page.evaluate(async path => {
    const { createHtmlInspector: create, mountPage: mount }: {
      createHtmlInspector: typeof createHtmlInspector; mountPage: typeof mountPage;
    } = await import(path);
    const root = document.createElement("div");
    document.body.append(root);
    const html = "<section>Inspected page</section>";
    const file = new URL("data:text/html;charset=utf-8," + encodeURIComponent(html));
    let runs = 0, entered!: () => void, release!: () => void, completed!: () => void;
    let previousSignal: AbortSignal | undefined;
    const enteredRule = new Promise<void>(resolve => { entered = resolve; });
    const holdRule = new Promise<void>(resolve => { release = resolve; });
    const oldFinished = new Promise<void>(resolve => { completed = resolve; });
    const events: string[] = [];
    const inspect = create({ rules: [{ name: "async-policy", async run(source, report) {
      if (++runs === 1) {
        previousSignal = source.signal;
        entered();
        await holdRule;
        report({ severity: "Blocker", message: "Canceled finding", offset: 0 });
        completed();
      } else report({ severity: "Minor", message: "Replacement finding", offset: 0 });
    } }], onFinding(finding) { events.push(finding.message); } });
    const first = mount(root, { view: file, inspectHtml: inspect, controller() { events.push("controller"); return {}; } });
    const firstOutcome = first.ready.then(() => "ready", cause => (cause as Error).name);
    await enteredRule;
    const withheld = root.firstElementChild === null;
    await first.reload();
    const beforeLate = first.root;
    release();
    await oldFinished;
    await Promise.resolve();
    const current = first.root === beforeLate && root.textContent === "Inspected page";
    await first.dispose();
    return { withheld, before: await firstOutcome, retired: previousSignal?.aborted, current, events, removed: !root.firstElementChild };
  }, modules.page);
  expect(actual).toEqual({ withheld: true, before: "AbortError", retired: true, current: true,
    events: ["Replacement finding", "controller"], removed: true });
});

test("Grid and List retain function filters and comparators after rejecting unsupported strings", async ({ page }) => {
  const results = await page.evaluate(async paths => {
    const [{ createRows: create }, { bindGrid: gridFor, bindList: listFor }]: [
      { createRows: typeof createRows }, { bindGrid: typeof bindGrid; bindList: typeof bindList }
    ] = await Promise.all([import(paths.data), import(paths.ui)]);
    return ["grid", "list"].map(kind => {
      const rows = create<Entry>([
        { name: "Zero", team: "Core Support", score: 0 },
        { name: "One", team: "Core Support", score: 10 },
        { name: "No space", team: "CoreSupport", score: 12 },
        { name: "Two", team: "Core Support", score: 8 }
      ]);
      const host = document.createElement("main");
      host.innerHTML = kind === "grid"
        ? '<table><tbody><tr data-row-template><td data-field="name"></td></tr></tbody></table>'
        : '<ol><li data-row-template><span data-field="name"></span></li></ol>';
      document.body.append(host);
      const handle = kind === "grid" ? gridFor(host.querySelector("table")!, { rows, multiple: true })
        : listFor(host.querySelector("ol")!, { rows, multiple: true });
      const [zero, one, noSpace, two] = rows.entries().map(row => row.id);
      handle.setSelected([zero, one]);
      handle.setChecked([noSpace, two]);
      handle.setFilter(value => value.score >= 8 && value.team === "Core Support");
      handle.setSort((left, right) => left.score - right.score);
      const projected = handle.rowIds("visible"), before = host.innerHTML;
      const codes = [handle.setFilter, handle.setSort].map(change => {
        try { Reflect.apply(change, handle, ["score >= 8 && team === 'Core Support'"]); return ""; }
        catch (cause) { return (cause as { code: string }).code; }
      });
      const atomic = host.innerHTML === before && handle.rowIds("visible") === projected;
      rows.set(two, "name", "Two updated");
      const live = host.textContent?.includes("Two updated") && handle.rowIds("visible").join() === [two, one].join();
      const scoped = [handle.selectedIds().join(), handle.checkedIds().join(), handle.rowIds("filtered").join()];
      handle.setFilter(null);
      const cleared = handle.rowIds("visible").join();
      const changes = rows.changes().map(row => row.value.name);
      handle.dispose();
      rows.dispose();
      host.remove();
      return { kind, codes, atomic, live, scoped, cleared, changes,
        expected: { scoped: [[zero, one].join(), [noSpace, two].join(), [two, one].join()], cleared: [zero, two, one, noSpace].join() } };
    });
  }, modules);
  expect(results).toEqual(results.map(({ kind, expected }) => ({
    kind, codes: [kind.toUpperCase() + "_FILTER", kind.toUpperCase() + "_SORT"], atomic: true, live: true,
    scoped: expected.scoped, cleared: expected.cleared, changes: ["Two updated"], expected
  })));
});

test("owned Grid and List action handlers retain native order, row identity and independent cleanup", async ({ page }) => {
  await page.evaluate(async paths => {
    const [{ createRows: create }, { bindGrid: gridFor, bindList: listFor }]: [
      { createRows: typeof createRows }, { bindGrid: typeof bindGrid; bindList: typeof bindList }
    ] = await Promise.all([import(paths.data), import(paths.ui)]);
    window.inspectionActions = ["grid", "list"].map(kind => {
      const host = document.createElement("section");
      host.dataset.inspectOwner = kind;
      const cells = '<button type="button" data-row-action="audit"><span data-field="name"></span></button>';
      host.innerHTML = kind === "grid" ? `<table><tbody><tr data-row-template><td>${cells}</td></tr></tbody></table>`
        : `<ol><li data-row-template>${cells}</li></ol>`;
      document.body.append(host);
      const rows = create<Entry>([{ name: "First", score: 1, team: kind }, { name: "Second", score: 2, team: kind }]);
      const registered = new Map<RowId, HTMLElement>(), events: string[] = [];
      const options: Pick<Parameters<typeof bindList<Entry>>[1], "onRowAction"> & {
        rows: typeof rows; onRowBind(context: RowBinding<Entry, HTMLElement>): void;
      } = {
        rows, onRowBind({ row, elements, own }) {
          const element = elements[0], button = element.querySelector<HTMLButtonElement>("[data-row-action]")!;
          registered.set(row.id, element);
          const record = (event: Event) => {
            if (button.hasAttribute("data-cancel-action")) event.preventDefault();
            else events.push("bound:" + button.textContent);
          };
          button.addEventListener("click", record);
          own(() => {
            button.removeEventListener("click", record);
            if (registered.get(row.id) === element) registered.delete(row.id);
          });
        },
        onRowAction({ id, row, element, event }) {
          if (registered.get(id)?.contains(element) && rows.get(id) === row && event.isTrusted) events.push("action:" + row.value.name);
        }
      };
      const view = kind === "grid" ? gridFor(host.querySelector("table")!, options) : listFor(host.querySelector("ol")!, options);
      const old = host.querySelector<HTMLButtonElement>("[data-row-action]")!;
      return { view, events, registered, old };
    });
  }, modules);
  for (const kind of ["grid", "list"]) {
    const button = page.locator(`[data-inspect-owner="${kind}"]`).getByRole("button", { name: "First" });
    await button.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
    await button.evaluate(element => element.toggleAttribute("data-cancel-action", true));
    await button.click();
    await button.evaluate(element => { (element as HTMLButtonElement).disabled = true; });
    await button.evaluate(element => { (element as HTMLButtonElement).click(); });
  }
  const states = await page.evaluate(() => {
    const [grid, list] = window.inspectionActions;
    grid.view.setFilter(row => row.name !== "First");
    grid.old.click();
    grid.view.dispose();
    list.view.setFilter(row => row.name !== "First");
    list.old.click();
    return [grid, list].map(scope => [scope.events, scope.registered.size]);
  });
  expect(states).toEqual([
    [["bound:First", "action:First", "bound:First", "action:First"], 0],
    [["bound:First", "action:First", "bound:First", "action:First"], 1]
  ]);
});
