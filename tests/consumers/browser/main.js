import { createHtmlInspector, mountPage } from "@bbalganjjm/natural_js/page";
import { createRows } from "@bbalganjjm/natural_js/data";
import { createCommunicator } from "@bbalganjjm/natural_js/comm";
import { createRules, createInputMask, bindButton, bindForm, bindGrid, bindList, bindSelect, bindChoiceGroup, bindPagination, bindTree, bindDatePicker, bindNotify, bindDocuments, bindMessage, bindDialog, bindPopup, openAlert, bindTabs } from "@bbalganjjm/natural_js/ui";

const notifyMarkup = `<section data-notify aria-label="Notifications">
  <ol data-notify-list><li data-notify-template><div data-notify-message></div>
    <button type="button" data-notify-action>Review notice</button><a data-notify-link>Open workspace</a>
    <button type="button" data-notify-close>Dismiss</button></li></ol>
  <p data-notify-status role="status"></p><p data-notify-alert role="alert"></p>
</section>`;

const state = { ready: false, screens: {}, handles: {}, outputs: [], allowClose: false, documentControllers: 0 };
window.packedConsumer = state;

state.checkRequests = async () => {
  const order = [], receivers = [];
  let reads = 0, completed = 0;
  const options = {
    get prepare() {
      reads++;
      return function(request) { receivers.push(this); order.push("prepare"); return request; };
    },
    async after(response) {
      receivers.push(this); order.push("after");
      const { employees } = await response.json();
      return new Response(JSON.stringify(employees));
    }
  };
  const comm = createCommunicator(options);
  options.after = () => { throw new Error("Late replacement must not run"); };
  async function load(query) {
    try {
      order.push("beforeInit");
      if (!query.trim()) throw new Error("Query required");
      const decoded = await comm.request({
        url: "data:application/json," + encodeURIComponent(JSON.stringify({ employees: [{ name: query }] })),
        decode: async function(response) {
          receivers.push(this); order.push("decode"); return await response.json();
        }
      });
      order.push("success");
      return decoded.map(row => ({ ...row, name: row.name.trim() }));
    } finally { completed++; order.push("complete"); }
  }
  const result = await load(" Ada ");
  let stopped = false;
  try { await load(" "); } catch (cause) { stopped = cause.message === "Query required"; }
  const controller = new AbortController();
  let enter;
  const entered = new Promise(resolve => { enter = resolve; });
  const hanging = createCommunicator({ after: () => { enter(); return new Promise(() => undefined); } });
  let abortComplete = 0, abortName;
  const pending = (async () => {
    try { return await hanging.request({ url: "data:application/json,[]", signal: controller.signal }); }
    finally { abortComplete++; }
  })();
  await entered;
  controller.abort();
  try { await pending; } catch (cause) { abortName = cause.name; }
  const customStages = [];
  const custom = createCommunicator({
    send: async function(request) {
      customStages.push(["send", this === undefined, request.url]);
      return new Response('{"employee":"A&B"}');
    },
    after(response) { customStages.push(["after"]); return response; }
  });
  const customValue = await custom.request({ url: "https://example.test/employees",
    decode: async response => { customStages.push(["decode"]); return await response.json(); } });
  return { result, order, reads, completed, plain: receivers.every(value => value === undefined),
    stopped, abortName, abortComplete, customValue, customStages };
};

state.checkPageLoading = async () => {
  const host = document.createElement("div"); document.querySelector("main").append(host);
  let reads = 0, loads = 0, controllers = 0, cleaned = 0, plain = true, prepared = 0, processed = 0, decoded = 0;
  let factoryReads = 0, viewReads = 0, factoryPlain = true;
  const contexts = [], instances = [], outputs = [];
  const inspection = [];
  const input = { caller: { accept(value) { outputs.push(value); } }, parent: { key: "packed", signal: new AbortController().signal },
    request: { zero: 0, enabled: false, empty: null }, context: { locale: "en_US", scope: "packed" } };
  class Controller {
    constructor(context) { this.context = context; this.order = []; contexts.push(context); instances.push(this); context.own(() => { cleaned++; }); }
    init() { this.order.push("init"); }
    activate() { this.order.push("activate"); }
    deactivate() { this.order.push("deactivate"); }
    dispose() { this.order.push("dispose"); }
  }
  const factory = function(context) {
    "use strict";
    factoryPlain &&= this === undefined;
    inspection.push("controller"); controllers++;
    return new Controller(context);
  };
  const comm = createCommunicator({
    prepare(request) { prepared++; request.headers.set("X-Page-Policy", "packed"); return request; },
    async after(response) { processed++; return new Response((await response.text()).replace("Original", "Processed"), { status: response.status, headers: response.headers }); }
  });
  const readHtml = (url, signal) => comm.request({ url, signal, decode(response) { decoded++; return response.text(); } });
  const loader = async function(url, signal) { inspection.push("load"); loads++; plain &&= this === undefined; return readHtml(url, signal); };
  const inspectHtml = createHtmlInspector({
    rules: [{ name: "page-policy", run({ html, url, signal, exclude }, report) {
      if (host.childElementCount || !url || !signal || signal.aborted || exclude[0] !== "ignored") {
        throw new Error("Installed inspection did not receive an unopened scoped HTML source.");
      }
      inspection.push("rule");
      const blocked = html.includes("Blocked");
      const marker = blocked ? "Blocked" : "Processed";
      report({ severity: blocked ? "Critical" : "Minor", message: "Page policy", offset: html.indexOf(marker), length: marker.length });
    } }],
    exclude: ["ignored"], abortOnError: true,
    onFinding({ rule, severity, line, text }) { inspection.push(`${rule}:${severity}:${line}:${text}`); }
  });
  const html = '<section><span>Original</span><template><input id="packed-page-inert"><input id="packed-page-inert"></template></section>';
  let url = new URL("data:text/html;charset=utf-8," + encodeURIComponent(html));
  const definition = {
    get view() { viewReads++; return url; },
    get loadHtml() { reads++; return loader; },
    inspectHtml,
    get controller() { factoryReads++; return factory; }
  };
  const handle = mountPage(host, definition, input);
  Object.defineProperty(definition, "loadHtml", { value: () => { throw new Error("Late page loader replacement"); } });
  Object.defineProperty(definition, "inspectHtml", { value: () => { throw new Error("Late HTML inspection replacement"); } });
  Object.defineProperty(definition, "controller", { value: () => { throw new Error("Late controller factory replacement"); } });
  await handle.ready;
  if (reads !== 1 || loads !== 1) throw new Error("Installed PageDefinition.loadHtml was not captured and used.");
  const initial = { text: handle.root.querySelector("span").textContent,
    inertIds: handle.root.querySelector("template").content.querySelectorAll('[id="packed-page-inert"]').length,
    liveIds: document.querySelectorAll('[id="packed-page-inert"]').length };
  handle.onOutput(value => input.caller.accept(value)); contexts[0].output("initial");
  url = new URL("data:text/html;charset=utf-8," + encodeURIComponent(html.replace("Original", "Original next")));
  await handle.reload(); const reloaded = handle.root.querySelector("span").textContent;
  contexts[0].output("stale"); contexts[1].output("current"); await handle.dispose(); contexts[1].output("closed");
  const lifetime = { factoryReads, viewReads, factoryPlain,
    methods: instances.map(instance => instance.order), inputs: contexts.every(context => context.input === input && context.input.request.zero === 0 &&
      context.input.request.enabled === false && context.input.request.empty === null && context.input.context.scope === context.input.parent.key), outputs };

  const blocked = mountPage(host, { view: new URL("https://example.test/blocked-page"),
    loadHtml() { inspection.push("load"); return Promise.resolve("<section>Blocked</section>"); }, inspectHtml, controller: factory });
  const blockedCode = await blocked.ready.then(() => "none", cause => cause.code);
  await blocked.dispose();
  const acceptedInspection = "load,rule,page-policy:Minor:1:Processed,controller";
  if (blockedCode !== "HTML_INSPECTION_BLOCKED" || host.childElementCount || blocked.root ||
      inspection.join() !== `${acceptedInspection},${acceptedInspection},load,rule,page-policy:Critical:1:Blocked`) {
    throw new Error("Installed HTML inspection did not run in order or block before controller creation.");
  }

  let enter, release, activeSignal, afterAbort = 0, decodeAbort = 0, canceledControllers = 0;
  const entered = new Promise(resolve => { enter = resolve; });
  const waiting = createCommunicator({ send(request) { activeSignal = request.signal; enter(); return new Promise(resolve => { release = resolve; }); },
    after(response) { afterAbort++; return response; } });
  const canceled = mountPage(host, { view: new URL("https://example.test/pending-page"),
    loadHtml: (url, signal) => waiting.request({ url, signal, decode(response) { decodeAbort++; return response.text(); } }),
    controller() { canceledControllers++; return {}; } });
  const canceledReady = canceled.ready.then(() => "ready", cause => cause.name); await entered; await canceled.dispose();
  release(new Response("<section>Late</section>")); await new Promise(resolve => setTimeout(resolve, 0));
  const canceledResult = { outcome: await canceledReady, signalAborted: activeSignal.aborted, controllers: canceledControllers,
    empty: host.childElementCount === 0 && canceled.root === null, after: afterAbort, decode: decodeAbort };

  let badControllers = 0;
  const unsafe = '<section><template><template><script>globalThis.__packedTemplateExecuted = true</script></template></template></section>';
  const failed = mountPage(host, { view: new URL("data:text/html;charset=utf-8," + encodeURIComponent(unsafe)), loadHtml: readHtml,
    controller() { badControllers++; return {}; } });
  const failedCode = await failed.ready.then(() => "none", cause => cause.code); await failed.dispose();
  const rejected = { code: failedCode, controllers: badControllers, empty: host.childElementCount === 0,
    executed: globalThis.__packedTemplateExecuted === true };

  const order = []; let primitive, reentrant;
  primitive = mountPage(host, { view: () => document.createElement("section"), controller({ own, signal }) {
    signal.addEventListener("abort", () => { reentrant = primitive.dispose(); }, { once: true });
    own(() => { order.push("owned"); });
    return { deactivate() { order.push("deactivate"); throw undefined; }, dispose() { order.push("dispose"); throw new Error("Later cleanup failure"); } };
  } });
  await primitive.ready;
  const first = primitive.dispose(), second = primitive.dispose(), reason = await first.then(() => null, cause => cause);
  const late = primitive.dispose(), lateReason = await late.then(() => null, cause => cause);
  const disposal = { same: first === second && first === reentrant && first === late && lateReason === reason,
    code: reason?.code, ownCause: Object.hasOwn(reason, "cause"), undefinedCause: reason?.cause === undefined,
    empty: host.childElementCount === 0 && primitive.root === null, order };

  host.innerHTML = '<button type="button">Open</button><dialog aria-label="Packaged confirmation" closedby="none">' +
    '<p data-alert-message><em>Authored content</em></p><button type="button" data-alert-cancel autofocus>Keep</button>' +
    '<a data-alert-ok href="#installed-alert">Apply</a></dialog>';
  const opener = host.querySelector("button"), dialog = host.querySelector("dialog"), message = dialog.querySelector("p");
  const authored = message.firstChild, destination = window.location.hash;
  const steps = [];
  opener.focus();
  const alert = openAlert(dialog, { message: "<strong>Literal confirmation</strong>",
    beforeOpen(element) { if (element === dialog && !element.open) steps.push("beforeOpen"); },
    onOpen(element) { if (element === dialog && element.open) steps.push("onOpen"); },
    beforeClose(candidate) {
      if (!Object.isFrozen(candidate)) throw new Error("Installed Alert passed a mutable close candidate.");
      steps.push(candidate.reason); return candidate.reason !== "api";
    },
    onClose(result) {
      if (result.action === "ok" && !dialog.open && message.firstChild === authored && document.activeElement === opener) steps.push("closed");
    } });
  await alert.ready;
  if (message.textContent !== "<strong>Literal confirmation</strong>" || message.querySelector("strong") || await alert.close() !== false || !dialog.open) {
    throw new Error("Installed Alert did not bind plain text or respect its close veto.");
  }
  dialog.querySelector("[data-alert-ok]").click();
  const accepted = await alert.result;
  if (accepted.action !== "ok" || accepted.reason !== "ok" || !Object.isFrozen(accepted) || window.location.hash !== destination ||
      dialog.getAttribute("closedby") !== "none" || steps.join() !== "beforeOpen,onOpen,api,ok,closed") {
    throw new Error("Installed Alert did not settle the accepted action after authored and focus restoration.");
  }
  const reopen = openAlert(dialog, { removeOnClose: true });
  await reopen.ready;
  if (await reopen.close() !== true || (await reopen.result).reason !== "api" || dialog.isConnected) {
    throw new Error("Installed Alert did not reopen and remove its authored dialog after controlled closure.");
  }

  host.innerHTML = '<button type="button" data-outside>Outside</button>' +
    '<dialog aria-label="Installed retained details" style="position:fixed;inset:auto;left:80px;top:80px;margin:0;width:240px;transform:scale(1)">' +
    '<button type="button" data-dialog-move>Move details</button>' +
    '<div data-dialog-scroll style="height:50px;overflow:auto"><label>Draft <input value="Original"></label><div style="height:180px"></div></div></dialog>';
  const panel = host.querySelector("dialog"), outside = host.querySelector("[data-outside]");
  const move = panel.querySelector("button"), draft = panel.querySelector("input"), scroll = panel.querySelector("[data-dialog-scroll]");
  const retained = bindDialog(panel, { modal: false });
  retained.show();
  const boundary = new WheelEvent("wheel", { deltaY: -40, cancelable: true });
  scroll.dispatchEvent(boundary);
  const left = panel.getBoundingClientRect().left;
  move.focus();
  move.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
  const moved = panel.getBoundingClientRect().left;
  if (!panel.open || panel.matches(":modal") || !boundary.defaultPrevented || Math.abs(moved - left - 10) > 1) {
    throw new Error("Installed Dialog did not open nonmodally, move by keyboard or contain its scroll region.");
  }
  draft.value = "Retained edit";
  scroll.scrollTop = 35;
  outside.focus();
  retained.hide();
  if (panel.open || document.activeElement !== outside) throw new Error("Installed Dialog changed outside focus on hide.");
  retained.show();
  await new Promise(resolve => setTimeout(resolve, 0));
  if (!panel.open || panel.querySelector("input") !== draft || draft.value !== "Retained edit" ||
      scroll.scrollTop !== 35 || Math.abs(panel.getBoundingClientRect().left - moved) > 1) {
    throw new Error("Installed Dialog did not retain editing, scroll or position through immediate reopening.");
  }
  retained.dispose();
  if (panel.open || panel.style.translate || panel.style.transform !== "scale(1)" || !panel.isConnected) {
    throw new Error("Installed Dialog did not release its owned style and leave the authored shell.");
  }

  {
    host.innerHTML = '<button type="button">Pick employee</button><dialog aria-label="Installed retained Popup"><div data-page-host></div></dialog>';
    const shell = host.querySelector("dialog"), launch = host.querySelector("button"), pageHost = shell.querySelector("[data-page-host]");
    const timeline = [], openings = [];
    let fetched = 0, initialized = 0, activated = 0, deactivated = 0, released = 0;
    const binding = bindPopup(shell, {
      view: new URL("https://example.test/installed-picker"),
      async loadHtml() { fetched++; return '<section><label>Employee <input value="Initial"></label></section>'; },
      controller({ input, own }) {
        own(() => { released++; });
        return {
          init() { if (input.tenant === "packed") initialized++; },
          activate() { activated++; },
          deactivate() { deactivated++; }
        };
      }
    }, { input: { tenant: "packed" }, preload: true, lifetime: "retain", openData: "default",
      onLoad(root) { if (pageHost.contains(root)) timeline.push("load"); },
      onOpen(opening) { openings.push(opening); timeline.push(`open:${opening.data}`); },
      onClose({ reason }) { timeline.push(`close:${reason}`); } });
    await binding.ready;
    const draft = pageHost.querySelector("input");
    if (fetched !== 1 || initialized !== 1 || activated || shell.open || !draft || timeline.join() !== "load") {
      throw new Error("Installed Popup did not preload one inactive page.");
    }

    launch.focus();
    const openingA = binding.open({ opener: launch });
    await openingA.ready;
    const first = openings[0];
    if (first.opener !== launch || first.signal.aborted || activated !== 1) throw new Error("Installed Popup did not activate the first opening.");
    draft.value = "Retained draft";
    first.output("chosen first");
    if (await openingA.result !== "chosen first" || !first.signal.aborted || deactivated !== 1 || released || document.activeElement !== launch) {
      throw new Error("Installed Popup did not close its opening while retaining the initialized page.");
    }

    const openingB = binding.open({ data: "second", opener: launch });
    await openingB.ready;
    const second = openings[1];
    if (pageHost.querySelector("input") !== draft || draft.value !== "Retained draft" || second.signal === first.signal || second.signal.aborted ||
        activated !== 2 || fetched !== 1 || initialized !== 1) {
      throw new Error("Installed Popup did not reuse retained state under a new opening lifetime.");
    }
    first.output("obsolete result");
    second.output("chosen second");
    if (await openingB.result !== "chosen second" || !second.signal.aborted || deactivated !== 2 || released ||
        timeline.join() !== "load,open:default,close:output,open:second,close:output") {
      throw new Error("Installed Popup accepted stale output or changed its opening callback order.");
    }
    await binding.dispose();
    if (shell.open || pageHost.childElementCount || released !== 1) throw new Error("Installed Popup did not release its retained page.");
  }
  {
    const strip = document.createElement("section");
    strip.dataset.tabs = "";
    strip.innerHTML = `
      <button type="button" data-tab-first aria-label="First tabs">First</button>
      <div data-tab-scroll style="width: 140px; overflow-x: auto">
        <div role="tablist" aria-label="Packed tabs" style="display: flex; width: max-content">
          <button type="button" role="tab" data-tab="one" style="width: 90px">One</button>
          <button type="button" role="tab" data-tab="two" style="width: 90px">Two</button>
          <button type="button" role="tab" data-tab="three" style="width: 90px">Three</button>
        </div>
      </div>
      <button type="button" data-tab-last aria-label="Last tabs" aria-disabled="false">Last</button>
      <section role="tabpanel" data-panel="one" hidden></section>
      <section role="tabpanel" data-panel="two" hidden></section>
      <section role="tabpanel" data-panel="three" hidden></section>
      <p data-tab-error role="alert" hidden></p>`;
    host.append(strip);
    const port = strip.querySelector("[data-tab-scroll]"), first = strip.querySelector("[data-tab-first]");
    const last = strip.querySelector("[data-tab-last]"), tab = strip.querySelector('[data-tab="one"]');
    const calls = [];
    let warmed;
    const preload = new Promise(resolve => { warmed = resolve; });
    const view = () => document.createElement("article");
    const legacy = panel => mountPage(panel, { view, controller: () => ({}) });
    const tabs = bindTabs(strip, {
      initial: "one", suppressInitialActivate: true,
      pages: {
        one: legacy,
        two: { preload: true, prepare: mount => mount({ view, controller: ({ input }) => ({
          init() { calls.push(`init:${input}`); }, activate() { calls.push("activate:two"); }
        }) }, "fixed"), onOpen: ({ data }) => { calls.push(`open:${data}`); } },
        three: legacy
      },
      onLoad({ key, panel }) { if (key === "two") warmed(panel.hidden); },
      onActivate({ key, data }) { calls.push(`select:${key}:${data}`); }
    });
    const [, hiddenPreload] = await Promise.all([tabs.ready, preload]);
    if (!hiddenPreload || calls.join() !== "init:fixed") throw new Error("Installed Tabs activated its preload.");
    const extent = port.scrollWidth - port.clientWidth;
    if (!(extent > 0) || first.getAttribute("aria-disabled") !== "true") throw new Error("Installed Tabs scroll start.");
    last.focus({ preventScroll: true });
    last.click();
    if (port.scrollLeft !== extent || last.getAttribute("aria-disabled") !== "true" || document.activeElement !== last) {
      throw new Error("Installed Tabs scroll end.");
    }
    first.click();
    tab.focus({ preventScroll: true });
    tab.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true }));
    if (port.scrollLeft !== extent || document.activeElement?.dataset.tab !== "three" || tabs.selected() !== "one") {
      throw new Error("Installed Tabs keyboard reveal.");
    }
    await tabs.select("two", "picked");
    if (tabs.selected() !== "two" || calls.join() !== "init:fixed,activate:two,select:two:picked,open:picked") {
      throw new Error("Installed Tabs lost typed activation data or reinitialized its prepared page.");
    }
    await tabs.dispose();
    if (first.hasAttribute("aria-disabled") || last.getAttribute("aria-disabled") !== "false" || tab.hasAttribute("id") || strip.querySelector("article")) {
      throw new Error("Installed Tabs scroll teardown.");
    }
    strip.remove();
  }
  {
    const root = document.createElement("ol");
    root.setAttribute("aria-label", "Packed hierarchy");
    root.innerHTML = `<li data-row-template>
      <button type="button" data-tree-toggle aria-label="Toggle branch"></button>
      <input type="checkbox" data-tree-check>
      <span data-tree-label><small data-field="profile.name"></small></span>
      <ol data-tree-children></ol></li>`;
    host.append(root);
    const template = root.firstElementChild;
    const authoredTree = root.outerHTML;
    const values = [
      { code: 7, parent: "middle", level: 3, profile: { name: "Same name" } },
      { code: "7", parent: "middle", level: 3, profile: { name: "Same name" } },
      { code: "head", parent: "legacy-root", level: 1, profile: { name: "Head" } },
      { code: "middle", parent: "head", level: 2, profile: { name: "Branch" } },
      { code: "spare", parent: "legacy-root", level: 1, profile: { name: "Spare" } },
      { code: "child", parent: "spare", level: 2, profile: { name: "Child" } }
    ];
    const rows = createRows(values);
    const [numberRow, stringRow, headRow, branchRow] = rows.entries();
    const calls = [];
    const checks = [];
    const tree = bindTree(root, {
      rows, key: row => row.code, parent: row => row.level === 1 ? null : row.parent,
      folderSelectable: false,
      onActivate({ id, row, element, index, event }) {
        if (rows.entries()[index] !== row || row.id !== id || !root.contains(element) ||
            element.getAttribute("role") !== "treeitem") throw new Error("Installed Tree activation context.");
        calls.push(`activate:${typeof row.value.code}:${event?.type ?? "api"}`);
      },
      onSelect({ row }) { calls.push(`select:${typeof row?.value.code}`); },
      onCheck({ id, row, element, index, checked, event, checkedLeafIds }) {
        if (row !== rows.entries()[index] || row.id !== id || !root.contains(element)) {
          throw new Error("Installed Tree check context.");
        }
        checks.push({ id, checked, event: event?.type ?? null, checkedLeafIds });
      }
    });
    const [head, branch, numericItem, stringItem] = root.querySelectorAll('[role="treeitem"]');
    tree.collapseAll();
    head.querySelector("[data-tree-label]").click();
    if (head.getAttribute("aria-expanded") !== "true" || head.hasAttribute("aria-selected") || tree.selected() !== null) {
      throw new Error("Installed Tree folder label changed selection.");
    }
    branch.querySelector("[data-tree-toggle]").click();
    if (branch.getAttribute("aria-expanded") !== "true" || calls.length) throw new Error("Installed Tree folder icon activation.");
    tree.selectKey(7);
    if (tree.selected() !== numberRow.id || tree.selectedKey() !== 7) throw new Error("Installed Tree numeric identity.");
    tree.selectKey("7");
    if (tree.selected() !== stringRow.id || tree.selectedKey() !== "7" ||
        numericItem.getAttribute("aria-labelledby") === stringItem.getAttribute("aria-labelledby")) {
      throw new Error("Installed Tree string identity or repeated label association.");
    }
    calls.length = 0;
    const label = numericItem.querySelector("[data-tree-label]");
    label.click();
    label.click();
    if (calls.join() !== "activate:number:click,select:number,activate:number:click") {
      throw new Error("Installed Tree repeated activation order.");
    }
    const numericCheck = numericItem.querySelector("[data-tree-check]");
    const branchCheck = branch.querySelector(":scope > [data-tree-check]");
    numericCheck.click();
    if (!numericCheck.checked || !branchCheck.indeterminate || branch.getAttribute("aria-checked") !== "mixed" ||
        !tree.checkState(branchRow.id).indeterminate || tree.checkedIds("leaves").join() !== String(numberRow.id) ||
        tree.selected() !== numberRow.id) {
      throw new Error("Installed Tree native check lost the mixed branch, checked RowId or selection.");
    }
    tree.setChecked(branchRow.id, true);
    const leafIds = [numberRow.id, stringRow.id].join();
    if (!branchCheck.checked || branchCheck.indeterminate || !tree.checkState(stringRow.id).checked ||
        tree.checkedIds("leaves").join() !== leafIds || tree.selected() !== numberRow.id || checks.length !== 2 ||
        checks[0].id !== numberRow.id || checks[0].event !== "change" || !checks[0].checked ||
        checks[1].id !== branchRow.id || checks[1].event !== null || checks[1].checkedLeafIds.join() !== leafIds) {
      throw new Error("Installed Tree cascade did not project the checked leaves or report one event per action.");
    }
    tree.expandAll();
    numericItem.focus({ preventScroll: true });
    tree.collapseAll({ openFirstRoot: true });
    if (tree.expanded().length !== 1 || tree.expanded()[0] !== headRow.id ||
        document.activeElement !== branch || branch.tabIndex !== 0 || tree.selected() !== numberRow.id) {
      throw new Error("Installed Tree retained selection or visible focus after collapse.");
    }
    tree.dispose();
    if (root.firstElementChild !== template || root.outerHTML !== authoredTree) {
      throw new Error("Installed Tree did not restore its authored template.");
    }
    rows.dispose();
    root.remove();
  }
  {
    const root = document.createElement("section");
    root.innerHTML = `<form aria-label="Installed appointment"><label>Appointment
      <input data-field="profile.date" data-date-input data-date-raw="compact" data-date-min="2026-10-03" required>
      </label><button type="button" data-date-open="profile.date">Pick appointment</button>
      <label>Native month <input type="month" min="2026-10" max="2026-12" data-field="profile.month" data-date-input></label>
      <button type="button" data-date-open="profile.month">Pick native month</button>
      <label>Compact month <input data-field="profile.compactMonth" data-date-input="month" data-date-raw="compact"></label>
      <button type="button" data-date-open="profile.compactMonth">Pick compact month</button></form>
      <dialog aria-label="Appointment calendar"><section data-datepicker><h2 data-date-title>Appointments</h2>
        <table data-date-grid><thead><tr>${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
          .map(day => `<th scope="col">${day}</th>`).join("")}</tr></thead>
          <tbody><tr data-date-week-template>${'<td><button type="button" data-date-day></button></td>'.repeat(7)}</tr></tbody>
        </table><div data-date-months>${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
          .map((name, index) => `<button type="button" data-date-month-value="${index + 1}">${name}</button>`).join("")}</div>
      </section><button type="button" data-date-cancel>Cancel appointment</button></dialog>`;
    host.append(root);
    const authorMarkup = root.innerHTML, template = root.querySelector("[data-date-week-template]");
    const dialog = root.querySelector("dialog"), panel = root.querySelector("[data-date-months]"), firstMonth = panel.firstElementChild;
    const input = root.querySelector('[data-field="profile.date"]'), opener = root.querySelector('[data-date-open="profile.date"]');
    const month = root.querySelector('[data-field="profile.month"]'), openMonth = root.querySelector('[data-date-open="profile.month"]');
    const compact = root.querySelector('[data-field="profile.compactMonth"]'), openCompact = root.querySelector('[data-date-open="profile.compactMonth"]');
    const fields = { "profile.date": input, "profile.month": month, "profile.compactMonth": compact };
    const rows = createRows([{ profile: { date: "20261005", month: "2026-10", compactMonth: "202610" } }]), id = rows.entries()[0].id;
    const calls = [];
    const form = bindForm(root.querySelector("form"), { rows,
      rules: { fields: { "profile.date": { format: [["iso"]] }, "profile.compactMonth": { format: [["month"]] } },
        format: { iso: value => value.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3"),
          month: value => value.replace(/^(\d{4})(\d{2})$/, "$1-$2") } },
      dateEditor: { dialog, onSelect({ input: target, field, rowId, value, event }) {
        if (fields[field] !== target || rowId !== id || event.type !== "click") {
          throw new Error("Installed date editor selection context.");
        }
        calls.push(value);
      } }
    });
    form.bind(id);
    opener.click();
    if (!dialog.open || !panel.hidden || document.activeElement?.dataset.dateValue !== "2026-10-05" ||
        !dialog.querySelector('[data-date-value="2026-10-02"]').disabled) {
      throw new Error("Installed date editor did not open the bound raw date and range.");
    }
    dialog.querySelector('[data-date-value="2026-10-08"]').click();
    if (dialog.open || document.activeElement !== opener || input.value !== "2026-10-08" ||
        rows.get(id).value.profile.date !== "20261008" || rows.original(id).profile.date !== "20261005" ||
        calls.join() !== "2026-10-08") {
      throw new Error("Installed date editor lost raw/display separation, callback or focus.");
    }
    openMonth.click();
    if (!dialog.open || panel.hidden || !root.querySelector("[data-date-grid]").hidden ||
        document.activeElement?.dataset.dateValue !== "2026-10" || !panel.querySelector('[data-date-value="2026-09"]').disabled) {
      throw new Error("Installed native month did not open in bounds in the shared dialog.");
    }
    panel.querySelector('[data-date-value="2026-11"]').click();
    if (dialog.open || document.activeElement !== openMonth || month.value !== "2026-11" || rows.get(id).value.profile.month !== "2026-11") {
      throw new Error("Installed native month lost ISO source, display or focus.");
    }
    openCompact.click();
    panel.querySelector('[data-date-value="2026-12"]').click();
    if (dialog.open || document.activeElement !== openCompact || compact.value !== "2026-12" ||
        rows.get(id).value.profile.compactMonth !== "202612" || rows.original(id).profile.compactMonth !== "202610" ||
        rows.get(id).value.profile.date !== "20261008" || calls.join() !== "2026-10-08,2026-11,2026-12") {
      throw new Error("Installed compact month lost raw/display separation, ISO callback or focus.");
    }
    openCompact.click();
    form.dispose();
    if (dialog.open || document.activeElement !== openCompact || root.innerHTML !== authorMarkup ||
        root.querySelector("[data-date-week-template]") !== template || panel.firstElementChild !== firstMonth) {
      throw new Error("Installed date editor did not restore authored markup and focus on disposal.");
    }
    rows.dispose();
    root.remove();
  }
  {
    const fixture = document.createElement("template");
    fixture.innerHTML = notifyMarkup;
    const root = fixture.content.firstElementChild;
    host.append(root);
    const status = root.querySelector("[data-notify-status]"), alert = root.querySelector("[data-notify-alert]");
    const authoredStatus = status.appendChild(document.createTextNode("Authored status"));
    const authored = root.outerHTML, item = root.querySelector("[data-notify-template]");
    const handle = bindNotify(root), rich = document.createElement("template");
    rich.innerHTML = '<p><strong>Two</strong> notices<br>Ready</p>';
    let clicks = 0;
    const stale = handle.show(rich, { urgent: true, action: { run({ element, event, dismiss }) {
      if (!(element instanceof HTMLButtonElement) || event.type !== "click" || typeof dismiss !== "function") {
        throw new Error("Installed notification action lost its native context.");
      }
      clicks++;
    } } });
    const action = root.querySelector("[data-notify-action]");
    action.click();
    if (clicks !== 1 || !root.contains(action) || root.querySelector("[data-notify-message] strong")?.textContent !== "Two" ||
        alert.textContent !== "Two notices Ready" || alert.getAttribute("aria-live") !== "assertive") {
      throw new Error("Installed rich notice lost its authored content, live text or retained native action.");
    }
    handle.show("Workspace link", { action: { href: "#packed-workspace" } });
    const link = root.querySelector("[data-notify-link]");
    if (!(link instanceof HTMLAnchorElement) || link.href !== new URL("#packed-workspace", document.baseURI).href ||
        root.querySelector("[data-notify-list] li:last-child [data-notify-message]")?.textContent !== "Workspace link") {
      throw new Error("Installed notification did not mount the native link.");
    }
    handle.clear();
    stale();
    if (link.hasAttribute("href") || root.querySelector("[data-notify-list] li") || status.textContent || alert.textContent) {
      throw new Error("Installed notification clear retained an entry, link or announcement.");
    }
    const expire = handle.show("Short notice", { timeout: 5 });
    if (status.textContent !== "Short notice") throw new Error("Installed timed notification was not shown.");
    await new Promise(resolve => window.setTimeout(resolve, 25));
    if (root.querySelector("[data-notify-list] li") || status.textContent) throw new Error("Installed notification did not expire.");
    handle.dispose();
    expire();
    if (root.outerHTML !== authored || root.querySelector("[data-notify-template]") !== item || status.firstChild !== authoredStatus) {
      throw new Error("Installed notification did not restore its authored template and live status.");
    }
    root.remove();
  }
  host.remove();
  return { reads, loads, plain, initial, reloaded, controllers, cleaned, prepared, processed, decoded, lifetime, canceled: canceledResult, rejected, disposal };
};

state.checkFormWorkflows = async () => {
  const root = document.createElement("form"); root.setAttribute("aria-label", "Installed employee preparation");
  root.innerHTML = `<label>Name <input data-field="name" value="Captured" required></label>
    <label>Amount <input data-field="amount" value="0" required pattern="[0-9]+" aria-describedby="packed-amount-hint" data-format='[["commas"]]'></label>
    <output data-error-for="amount"></output>`;
  const notice = document.createElement("aside");
  notice.innerHTML = '<p data-message-content id="packed-amount-hint" aria-live="assertive"><em>Authored hint</em></p>' +
    '<button type="button" data-message-dismiss hidden>Dismiss</button><template><strong class="authored">Amount {0}</strong></template>';
  document.querySelector("main").append(root, notice);
  const rows = createRows([{ name: "Received", amount: 1200 }]);
  const id = rows.entries()[0].id, checkpoint = rows.get(id).value, original = rows.original(id);
  let reads = 0;
  const form = bindForm(root, { rows, parse: { amount(value) { reads++; return Number(String(value).replaceAll(",", "")); } } });
  try {
    form.bind(id); reads = 0;
    const name = root.querySelector('[data-field="name"]'), amount = root.querySelector('[data-field="amount"]');
    name.value = "Candidate";
    const candidate = form.prepare(), parseReads = reads, untouched = rows.get(id).value === checkpoint && rows.changes().length === 0;
    if (!candidate.valid || candidate.values === null || typeof candidate.values.name !== "string" || typeof candidate.values.amount !== "number") throw new Error("Installed entered employee is invalid.");
    const created = rows.add({ name: candidate.values.name, amount: candidate.values.amount });
    const defaults = form.defaults();
    rows.set(id, "extra", true); rows.remove(id);
    const beforeReset = rows.get(id);
    root.reset(); await new Promise(resolve => setTimeout(resolve, 0));
    const preview = { name: name.value, amount: amount.value, disabled: name.disabled && amount.disabled,
      marker: root.getAttribute("data-row-status"), sourceQuiet: rows.get(id) === beforeReset, valid: form.validate().valid, inert: root.inert };
    rows.restore(id, checkpoint);
    const restored = { value: rows.get(id).value, status: rows.get(id).status, id: rows.get(id).id === id,
      original: rows.original(id) === original, extra: Object.hasOwn(rows.get(id).value, "extra"),
      enabled: !name.disabled && !amount.disabled, marker: root.hasAttribute("data-row-status") };
    const same = rows.get(id), entries = rows.entries(); rows.restore(id, checkpoint);

    const content = notice.querySelector("p"), initial = content.firstChild, dismiss = notice.querySelector("button");
    const association = amount.getAttribute("aria-describedby"), message = bindMessage(notice, { block: root });
    try {
      amount.focus();
      const stale = message.show(["Amount {0}", "Details {1}"], { values: ["{1}", "<i>literal</i>"] });
      if (!root.inert || content.textContent !== "Amount {1}Details <i>literal</i>" || !content.querySelector("br") ||
          content.querySelector("i") || content.getAttribute("aria-live") !== "assertive" || document.activeElement !== dismiss) {
        throw new Error("Installed Message did not keep substituted lines literal or move focus out of the blocked scope.");
      }
      message.show(notice.querySelector("template"), { values: [1200] });
      stale();
      if (!root.inert || content.querySelector("strong.authored")?.textContent !== "Amount 1200" ||
          amount.getAttribute("aria-describedby") !== association) {
        throw new Error("Installed Message did not preserve the rich replacement and independent Form description.");
      }
      dismiss.click();
      if (root.inert || document.activeElement !== amount) throw new Error("Installed Message did not restore the blocked scope and focus.");
    } finally { message.dispose(); }
    if (content.firstChild !== initial || !dismiss.hidden || notice.hasAttribute("data-message-active") || content.getAttribute("aria-live") !== "assertive") {
      throw new Error("Installed Message did not restore its authored elements and live state.");
    }
    return { prepared: { valid: candidate.valid, values: candidate.values, parseReads, untouched },
      defaults, created: { value: rows.get(created).value, status: rows.get(created).status, distinct: created !== id },
      preview, restored, noOp: rows.get(id) === same && rows.entries() === entries };
  } finally { form.dispose(); rows.dispose(); root.remove(); notice.remove(); }
};

state.checkSourceProjection = async () => {
  const host = document.createElement("section"); host.innerHTML = '<form><label>Name <input data-field="name"></label></form>' +
    '<table><caption>Installed shared data</caption><thead><tr><th scope="col">Name</th></tr></thead><tbody><tr data-row-template><td><span data-field="name"></span></td></tr></tbody></table>' +
    '<ul><li data-row-template><span data-field="name"></span></li></ul>';
  document.querySelector("main").append(host);
  const source = { id: "business-a", name: "Ada", note: null, active: false, count: 0, profile: { team: "Core" }, choices: [{ code: 0 }], tenant: "T", status: "approved", rowStatus: "domain", value: { amount: 0 } };
  const rows = createRows([source]), id = rows.entries()[0].id, form = bindForm(host.querySelector("form"), { rows }),
    grid = bindGrid(host.querySelector("table"), { rows }), list = bindList(host.querySelector("ul"), { rows }); form.bind(id);
  source.profile.team = "External"; const detached = rows.get(id).value.profile.team;
  rows.set(id, "profile", { team: "Support" }); rows.set(id, "name", "Edith");
  const columns = Object.freeze(["id", "name", "note", "active", "count", "profile", "choices", "status", "rowStatus", "value", "tenant", "missing"]);
  const project = () => rows.changes().map(({ status, value }) => ({ ...Object.fromEntries(columns.flatMap(key => {
    const item = value[key]; return item === undefined ? [] : [[key, item]];
  })), operation: status }));
  let wire; const comm = createCommunicator({ send: async request => { wire = await request.json(); return new Response(null, { status: 204 }); } });
  await comm.request({ url: new URL("https://example.test/projected"), method: "POST", json: project(), decode: () => undefined });
  const shared = [host.querySelector("input").value, host.querySelector("table span").textContent, host.querySelector("ul span").textContent], read = form.read();
  rows.remove(id); const deleted = project(), currentDeleted = rows.get(id).value.name;
  const result = { detached, shared, read, wire, deleted, currentDeleted,
    frozen: Object.isFrozen(rows.original(id).choices[0]), businessId: wire[0].id !== id };
  form.dispose(); grid.dispose(); list.dispose(); rows.dispose(); host.remove(); return result;
};

state.checkListRows = async () => {
  const host = document.createElement("section");
  host.innerHTML = '<ul><li data-row-template><button type="button" data-row-action><span data-field="name"></span></button></li><li data-empty hidden>Empty</li></ul>';
  document.querySelector("main").append(host);
  const root = host.querySelector("ul"), rows = createRows([{ name: "Ada" }, { name: "Grace" }]);
  const events = [], calls = []; let active = 0, cleaned = 0, reads = 0, plain = true, placed = true;
  const onRowBind = function(context) { "use strict";
    plain = plain && this === undefined;
    const { row, elements, own } = context, element = elements[0], button = element.querySelector("button");
    placed = placed && element.parentElement === root && button.textContent === row.value.name &&
      Object.isFrozen(context) && Object.isFrozen(elements) && elements.length === 1;
    calls.push(row.value.name); active++;
    const action = event => events.push({ id: row.id, name: row.value.name, type: event.type });
    button.addEventListener("click", action); element.addEventListener("row-action", action);
    own(() => { button.removeEventListener("click", action); element.removeEventListener("row-action", action); active--; cleaned++; });
  };
  const options = { rows, get onRowBind() { reads++; return onRowBind; } }, handle = bindList(root, options);
  Object.defineProperty(options, "onRowBind", { value: () => { throw new Error("Late installed List callback replacement"); } });
  const first = root.querySelector("button"); first.click(); first.click();
  handle.setSort((left, right) => right.name.localeCompare(left.name));
  const afterSort = calls.length; root.querySelector("button").click();
  handle.setFilter(row => row.name === "Ada"); const filtered = { active, calls: calls.length };
  handle.setFilter(null); const restored = { active, calls: calls.length };
  rows.set(rows.entries()[0].id, "name", "Ada2"); first.click();
  first.closest("li").dispatchEvent(new CustomEvent("row-action", { bubbles: true }));
  handle.setPage({ page: 1, size: 1 }); const paged = active;
  handle.setPage(null); handle.refresh(); root.querySelector("button").click();
  handle.dispose(); const before = events.length; first.click();
  const result = { reads, plain, placed, afterSort, filtered, restored, paged, events,
    calls: calls.length, cleaned, active, silent: events.length === before,
    template: root.querySelectorAll("li[data-row-template]").length };
  const choices = Object.freeze([
    Object.freeze({ label: "Zero", value: 0 }), Object.freeze({ label: "False", value: false }),
    Object.freeze({ label: "Empty string", value: "" })
  ]);
  const declarations = Object.freeze([0, false, "", null].map(value => Object.freeze({ choices, value })));
  const initial = JSON.stringify(declarations), controls = declarations.map((_declaration, index) => {
    const select = document.createElement("select"); select.setAttribute("aria-label", "Code default " + index); host.append(select); return select;
  });
  const handles = declarations.map((declaration, index) => bindSelect(controls[index], declaration));
  result.defaults = { values: handles.map(handle => handle.value()),
    intact: initial === JSON.stringify(declarations) && declarations.every(Object.isFrozen) && Object.isFrozen(choices),
    separate: handles.every((handle, index) => handle !== declarations[index]) };
  for (const handle of handles) handle.dispose();
  root.innerHTML = '<li data-row-template><button type="button" data-select-row>Select</button><label>Check Row <input type="checkbox" data-check-row></label><label>Name <input data-field="name" required></label><small data-error-for="name"></small><label>Quantity <input type="number" data-field="quantity" value="3"></label><button type="button" data-row-action="inspect">Inspect</button></li>';
  const master = document.createElement("input");
  master.type = "checkbox"; master.setAttribute("data-check-all", "visible"); master.setAttribute("aria-label", "Check page");
  master.checked = true; master.indeterminate = true; host.append(master);
  const completions = [], actions = [];
  const editable = bindList(root, { rows, editable: true, revealInvalid: true, multiple: true, checkAllControls: [master],
    parse: { quantity: Number }, addSelect: true, onBind: result => completions.push(result),
    onRowAction: ({ action, row }) => actions.push([action, row.id, row.value.name]) });
  const id = rows.entries()[0].id, input = root.querySelector("input[data-field]");
  input.value = ""; input.dispatchEvent(new Event("input", { bubbles: true }));
  root.querySelector("button[data-select-row]").click();
  root.querySelector("input[data-check-row]").click();
  if (editable.selected() !== id || editable.selectedIds().join() !== String(id) || editable.checkedIds().join() !== String(id) ||
      master.checked || !master.indeterminate || editable.checkState("store").count !== 1) {
    throw new Error("Installed List did not publish independent native selection and mixed checks.");
  }
  editable.setPage({ page: 2, size: 1 });
  if (master.checked || master.indeterminate || editable.rowIds("visible").includes(id)) {
    throw new Error("Installed List check-all did not follow the authored scope.");
  }
  master.click();
  if (!master.checked || editable.checkState("store").count !== 2 || editable.selected() !== id) {
    throw new Error("Installed List did not preserve off-page checked and active identities.");
  }
  if (editable.validate(id).valid || document.activeElement !== input || editable.value(id).name !== "Ada2") {
    throw new Error("Installed List failed to preserve and reveal an invalid draft.");
  }
  input.value = "Ada Lovelace"; input.dispatchEvent(new Event("input", { bubbles: true }));
  editable.update(id, ["name"]);
  if (editable.rowForm(id)?.read().name !== "Ada Lovelace" || !editable.validate(id).valid) {
    throw new Error("Installed List did not edit the projected Rows entry.");
  }
  editable.setPage(null);
  completions.length = 0;
  const defaults = editable.defaults();
  const added = editable.add({ ...defaults, name: "Edsger" });
  if (defaults.quantity !== 3 || editable.value(added).quantity !== 3 || editable.rowIds("store")[0] !== added ||
      editable.selected() !== added || editable.selectedIds().join() !== String(added) || editable.checkedIds().length !== 2) {
    throw new Error("Installed List did not insert typed defaults and select the new identity.");
  }
  const [loaded] = rows.append([{ name: "Barbara", quantity: 7 }]);
  const [completion] = completions;
  if (completions.length !== 1 || completion.event?.type !== "append" || completion.event.ids[0] !== loaded ||
      completion.visible !== 4 || rows.get(loaded)?.status !== "clean") {
    throw new Error("Installed List did not signal the completed clean append.");
  }
  rows.set(loaded, "name", "Barbara Liskov");
  [...root.querySelectorAll("button[data-row-action]")].at(-1).click();
  if (JSON.stringify(actions) !== JSON.stringify([["inspect", loaded, "Barbara Liskov"]]) || editable.selected() !== added) {
    throw new Error("Installed List did not dispatch a fresh independent row action.");
  }
  editable.dispose();
  if (!master.checked || !master.indeterminate) throw new Error("Installed List did not restore its authored check-all control.");
  host.innerHTML = `<div style="height: 72px; overflow-y: auto; overscroll-behavior-y: auto !important">
    <ol aria-busy="false" style="margin: 0"><li data-row-template style="height: 48px"><span data-field="name"></span></li></ol>
    </div><button type="button" aria-label="Resize rows">Resize</button>`;
  const pane = host.querySelector("div"), ordered = host.querySelector("ol"), resize = host.querySelector("button");
  const progressive = bindList(ordered, { rows, progressive: { size: 2 }, scroll: { root: pane, auto: false },
    heightResize: { root: pane, handle: resize, min: 48, max: 144 } });
  const ready = await progressive.whenBound(), firstRow = ordered.firstElementChild;
  const property = "overscroll-behavior-y", cssSupported = CSS.supports(property, "contain");
  const boundaryWheel = new WheelEvent("wheel", { deltaY: -40, cancelable: true });
  pane.dispatchEvent(boundaryWheel);
  if (ready.visible !== 4 || ready.mounted !== 2 || ready.last || ordered.children.length !== 2 ||
      !pane.id || resize.getAttribute("aria-controls") !== pane.id || !boundaryWheel.defaultPrevented ||
      cssSupported && pane.style.getPropertyValue(property) !== "contain") {
    throw new Error("Installed List did not admit a prefix or connect its authored scroll and resize controls.");
  }
  const pending = progressive.renderMore(), coalesced = pending === progressive.whenBound();
  const stopped = progressive.cancelBinding(), aborted = await pending.then(() => false, cause => cause.name === "AbortError");
  if (!coalesced || !aborted || stopped.mounted !== 2 || ordered.children.length !== 2 || ordered.getAttribute("aria-busy") !== "false") {
    throw new Error("Installed List did not cancel pending admission and keep its committed prefix.");
  }
  if (!progressive.reveal(loaded, { block: "end" }) || ordered.children.length !== 4 || ordered.firstElementChild !== firstRow || pane.scrollTop <= 0) {
    throw new Error("Installed List did not reveal a later row inside its scroll root while preserving the prefix.");
  }
  resize.dispatchEvent(new KeyboardEvent("keydown", { key: "End" }));
  if (resize.getAttribute("aria-valuenow") !== "144") throw new Error("Installed List did not resize to its authored maximum.");
  progressive.dispose();
  if (pane.id || resize.hasAttribute("aria-controls") || pane.style.height !== "72px" ||
      cssSupported && (pane.style.getPropertyValue(property) !== "auto" || pane.style.getPropertyPriority(property) !== "important") ||
      ordered.getAttribute("aria-busy") !== "false" || !ordered.firstElementChild?.hasAttribute("data-row-template")) {
    throw new Error("Installed List did not restore its scroll root, resize handle and template.");
  }
  host.innerHTML = `<nav aria-label="Pages"><button type="button" data-page-prev-set>Previous set</button>
    <button type="button" data-page-template><span data-page-number></span></button><button type="button" data-page-next-set>Next set</button>
    <output data-page-status aria-live="assertive"><strong>Original</strong></output></nav>
    <ul><li data-row-template><span data-field="name"></span></li></ul>`;
  const navRoot = host.querySelector("nav"), status = navRoot.querySelector("output"), originalStatus = status.firstChild;
  const pagedList = bindList(host.querySelector("ul"), { rows });
  pagedList.setPage({ page: 1, size: 1 });
  const requests = [];
  let locale = "en", label = "Page";
  const pager = bindPagination(navRoot, { state: pagedList.page(), windowSize: 2, locale: () => locale,
    messages: () => ({ page: number => `${label} ${number}`, status: (page, pages) => `${label} ${page}/${pages}` }),
    onPage(request, event, navigation) { requests.push({ request, event, navigation }); } });
  navRoot.querySelector("[data-page-next-set]").click();
  const [target] = requests;
  if (requests.length !== 1 || target.event.type !== "click" || target.request.page !== 3 || target.request.size !== 1 ||
      target.navigation.firstPage !== 3 || target.navigation.lastPage !== 4 || target.navigation.startIndex !== 2 ||
      target.navigation.endIndex !== 3 || !Object.isFrozen(target.navigation) || pager.state().page !== 1) {
    throw new Error("Installed Pagination did not request the adjacent set with prospective navigation.");
  }
  pagedList.setPage(target.request);
  pager.set(pagedList.page());
  const current = navRoot.querySelector('[aria-current="page"]');
  current.focus();
  locale = "ar-EG"; label = "Result";
  pager.set(pager.state());
  const digits = new Intl.NumberFormat(locale, { useGrouping: false });
  if (requests.length !== 1 || pager.navigation().set !== 2 || pagedList.rowIds("visible")[0] !== rows.entries()[2].id ||
      navRoot.querySelector('[aria-current="page"]') !== current || document.activeElement !== current ||
      current.getAttribute("aria-label") !== `Result ${digits.format(3)}` || status.textContent !== `Result ${digits.format(3)}/${digits.format(4)}`) {
    throw new Error("Installed Pagination did not quietly confirm the List page and update its live labels without replacing focus.");
  }
  pager.dispose(); pagedList.dispose();
  if (status.firstChild !== originalStatus || status.getAttribute("aria-live") !== "assertive") {
    throw new Error("Installed Pagination did not restore the authored live status.");
  }
  rows.dispose(); host.remove(); return result;
};

state.checkConfiguration = async () => {
  const roots = [], handles = [], receivers = [];
  const send = async request => new Response(JSON.stringify(request.url));
  const original = new URL("https://one.test/api/"); let baseReads = 0;
  const options = { get baseURL() { baseReads++; return original; }, send };
  const scopes = ["one", "two"].map((key, index) => ({ locale: "en_US", messages: {}, handles: new Map(),
    rows: createRows([{ name: "" }]), service: createCommunicator(index ? { baseURL: new URL("https://two.test/api/"), send } : options) }));
  const form = (scope, live, root, page) => {
    const rules = { locale: live ? function() { receivers.push(this); return scope.locale; } : scope.locale,
      messages: live ? function() { receivers.push(this); return scope.messages; } : scope.messages };
    const handle = bindForm(root, { rows: scope.rows, rules }); handle.bind(scope.rows.entries()[0].id);
    const close = () => { if (scope.handles.get("detail") === handle) scope.handles.delete("detail"); handle.dispose(); };
    page.own(close); return { root, handle, close };
  };
  const hosts = scopes.map(() => document.createElement("div")); document.querySelector("main").append(...hosts);
  const forms = [];
  const pages = scopes.map((scope, index) => mountPage(hosts[index], {
    view() { const root = document.createElement("section"), fields = '<input aria-label="Name" data-field="name" data-validate=\'[["required"]]\'><output data-error-for="name"></output>';
      root.innerHTML = '<form data-live>' + fields + '</form><form data-fixed>' + fields + '</form>'; return root; },
    controller(page) { return { init() {
      page.own(() => scope.rows.dispose());
      const pair = { live: form(scope, true, page.root.querySelector("[data-live]"), page), fixed: form(scope, false, page.root.querySelector("[data-fixed]"), page) };
      forms[index] = pair; scope.handles.set("detail", pair.live.handle); scope.handles.set("optional", undefined);
    } }; }
  }));
  await Promise.all(pages.map(page => page.ready));
  const read = () => forms.flatMap(pair => [pair.live.handle.validate().issues[0].message, pair.fixed.handle.validate().issues[0].message]);
  const initial = read(); scopes[0].locale = "ko_KR"; const changed = read();
  scopes[0].messages.required = "<b>Scoped</b>"; const override = forms[0].live.handle.validate().issues[0].message;
  const inert = forms[0].live.root.querySelector("b") === null && forms[0].live.root.querySelector("output").textContent === override;
  original.pathname = "/mutated/"; Object.defineProperty(options, "baseURL", { value: new URL("https://updated.test/api/") });
  const forwards = scopes.map(scope => () => scope.service.request({ url: "row" }));
  const urlsBefore = await Promise.all(forwards.map(run => run())); scopes[0].service = createCommunicator(options);
  const urlsAfter = await Promise.all(forwards.map(run => run()));
  scopes[0].handles.set("detail", forms[0].fixed.handle); forms[0].live.close();
  const ownership = scopes[0].handles.get("detail") === forms[0].fixed.handle && scopes[1].handles.get("detail") === forms[1].live.handle &&
    scopes[0].handles.has("optional") && !scopes[0].handles.has("missing");

  const table = document.createElement("table"); table.innerHTML = '<caption>Owned Rows</caption><thead><tr><th scope="col">Name</th></tr></thead><tbody><tr data-row-template><td><input data-field="name"><button type="button" data-select-row>Select</button></td></tr></tbody>';
  document.querySelector("main").append(table); roots.push(table);
  const one = createRows([{ name: "A" }]), two = createRows([{ name: "B" }]), id = one.entries()[0].id; let selected;
  const gridOptions = { rows: one, onSelect({ row }) { selected = row.value.name; } }, grid = bindGrid(table, gridOptions); handles.push(grid);
  gridOptions.rows = two; one.set(id, "name", "A changed"); grid.select(id);
  const field = table.querySelector("input"); field.value = "A edited"; field.dispatchEvent(new Event("change", { bubbles: true }));
  const rows = { colliding: id === two.entries()[0].id, selected, own: one.get(id).value.name, other: two.get(id).value.name };
  handles.forEach(handle => handle.dispose()); roots.forEach(root => root.remove());
  await pages[0].dispose(); const firstClosed = pages[0].root === null && !scopes[0].handles.has("detail");
  const siblingAlive = pages[1].root?.isConnected === true && scopes[1].handles.get("detail") === forms[1].live.handle;
  await pages[1].dispose(); const finalClosed = pages[1].root === null && scopes.every(scope => !scope.handles.has("detail"));
  hosts.forEach(host => host.remove());

  const controls = document.createElement("section");
  controls.innerHTML = '<a href="#installed-action" class="authored" tabindex="0"><span>Link action</span></a><button type="button" disabled="authored">Native action</button>';
  document.querySelector("main").append(controls);
  const link = controls.querySelector("a"), native = controls.querySelector("button"), content = link.firstElementChild;
  const phases = [], released = [];
  let linkClicks = 0, nativeClicks = 0;
  link.addEventListener("click", event => { event.preventDefault(); linkClicks++; });
  native.addEventListener("click", () => { nativeClicks++; });
  const linked = bindButton(link, { disabled: true,
    beforeCreate({ element, own }) {
      phases.push(element.getAttribute("href")); own(() => released.push("before"));
    },
    onCreate({ element, handle, own }) {
      phases.push(handle.disabled() && element.getAttribute("aria-disabled") === "true"); own(() => released.push("after"));
    } });
  const nativeAction = bindButton(native);
  const blocked = new MouseEvent("click", { bubbles: true, cancelable: true });
  const middle = new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 });
  content.dispatchEvent(blocked); link.dispatchEvent(middle); native.click();
  if (linkClicks || nativeClicks || !blocked.defaultPrevented || !middle.defaultPrevented || link.hasAttribute("href") ||
      !nativeAction.disabled() || JSON.stringify(phases) !== '["#installed-action",true]') {
    throw new Error("Installed Button did not suppress disabled activation or order its creation hooks.");
  }
  linked.setDisabled(false); nativeAction.setDisabled(false);
  link.click(); native.click();
  linked.setDisabled(true); linked.dispose(); nativeAction.dispose();
  link.click(); native.click();
  if (linkClicks !== 2 || nativeClicks !== 1 || link.getAttribute("href") !== "#installed-action" ||
      link.getAttribute("tabindex") !== "0" || link.hasAttribute("aria-disabled") || link.className !== "authored" ||
      link.firstElementChild !== content || native.getAttribute("disabled") !== "authored" || released.join() !== "after,before") {
    throw new Error("Installed Button did not restore authored state and release hooks after disposal.");
  }
  controls.remove();
  return { initial, changed, override, inert, urlsBefore, urlsAfter, baseReads, ownership, plain: receivers.every(value => value === undefined), rows,
    pageCleanup: { firstClosed, siblingAlive, finalClosed } };
};

function view() {
  const root = document.createElement("article");
  root.innerHTML = `
    <h2>Employee</h2>
    <form>
      <label>Name <input data-field="person.name" required></label>
      <output data-error-for="person.name"></output>
    </form>
    <table data-consumer-grid>
      <thead><tr>
        <th scope="col" data-column="person">Person
          <button type="button" data-sort-column="person">Sort Person</button>
          <label>Check page <input type="checkbox" data-check-all="visible"></label>
          <button type="button" data-resize-column="person" aria-label="Resize Person column">Resize</button>
        </th>
        <th scope="col" data-column="choice">Choice
          <label>Find choices <input type="search" data-filter-search="choice"></label>
          <button type="button" data-apply-filter="choice">Apply choices</button>
        </th>
      </tr></thead>
      <tbody><tr data-row-template>
        <th scope="row" data-column="person">
          <button type="button" data-select-row><span data-field="person.name"></span></button>
          <label>Check row <input type="checkbox" data-check-row></label>
          <button type="button" data-row-action="inspect">Inspect</button>
        </th>
        <td data-column="choice"><label>Choice
          <select data-field="choice" data-options="choices"
            data-option-label="label" data-option-value="value">
            <option value="">Choose</option>
          </select>
        </label></td>
      </tr></tbody>
    </table>
    <ul data-consumer-tree aria-label="People hierarchy">
      <li data-row-template><span data-tree-label data-field="person.name"></span>
        <ul data-tree-children></ul>
      </li>
    </ul>
    <section data-datepicker>
      <h3 data-date-title>Calendar</h3>
      <label>Year <select data-date-year><option>2025</option><option>2026</option></select></label>
      <table data-date-grid>
        <thead><tr><th scope="col">Sunday</th><th scope="col">Monday</th><th scope="col">Tuesday</th>
          <th scope="col">Wednesday</th><th scope="col">Thursday</th><th scope="col">Friday</th><th scope="col">Saturday</th></tr></thead>
        <tbody><tr data-date-week-template>${"<td><button type=button data-date-day></button></td>".repeat(7)}</tr></tbody>
      </table>
    </section>
    ${notifyMarkup}
    <section data-documents>
      <div role="tablist" aria-label="Documents">
        <template data-document-tab-template><span>
          <button type="button" role="tab" data-document-tab><span data-document-title></span></button>
          <button type="button" data-document-close>Close document</button>
        </span></template>
      </div>
      <div data-document-items></div>
      <div data-document-panels><template data-document-panel-template>
        <section role="tabpanel"></section>
      </template></div>
      <p data-document-empty>No documents</p><p data-document-error role="alert" hidden></p>
    </section>
    <button type="button" data-action="save">Save</button>`;
  return root;
}
state.checkEmployeeAdvice = async () => {
  const host = document.createElement("div"); document.body.append(host);
  const order = [], comm = createCommunicator({ send: async () => new Response(JSON.stringify([{ name: "Ada" }])) });
  let constructed = 0;
  const page = mountPage(host, {
    view() { const root = document.createElement("form"); root.innerHTML = '<label>Name <input data-field="name"></label>'; return root; },
    advice: [{
      match: (path, _owner, context) => /^actions\.(?:search)$/.test(path) && context.root.matches("form"),
      wrap: proceed => async (...args) => {
        order.push("before");
        const query = args[0];
        const result = await proceed(typeof query === "string" ? query.trim() : query);
        order.push("after");
        return result;
      }
    }],
    controller({ root, signal, own }) {
      let rows;
      const actions = { async search(name) {
        signal.throwIfAborted();
        if (!rows) throw new Error("Employee bindings are not ready.");
        rows.set(rows.entries()[0].id, "name", name); order.push("core"); return true;
      } };
      return {
        actions,
        async init() {
          order.push("prepare");
          const initial = await comm.request({ url: "https://example.test/employees", signal });
          signal.throwIfAborted();
          constructed++; order.push("construct");
          rows = createRows(initial); const current = rows; own(() => current.dispose());
          const form = bindForm(root, { rows }); own(() => form.dispose()); form.bind(rows.entries()[0].id);
          await actions.search(" Grace ");
        },
        activate() { order.push("activate"); }
      };
    }
  });
  await page.ready;
  const first = host.querySelector("input").value;
  await page.reload();
  const value = host.querySelector("input").value;
  await page.dispose();
  const released = host.childElementCount === 0; host.remove();
  return { order, constructed, first, value, released };
};


const definition = {
  view,
  controller({ root, input, signal, own, output }) {
    const choices = [{ label: "Eleven", value: 11 }, { label: "Twenty two", value: 22 }];
    const rows = createRows([
      { key: 1, parent: null, date: "2026-10-05", person: { name: input.name }, choices, choice: 11 },
      { key: 2, parent: 1, date: "2026-10-06", person: { name: "Off page" }, choices, choice: 22 }
    ]);
    const columnEvents = [];
    const gridEvents = [];
    const pasteEvents = [];
    const idsEvent = kind => ({ ids, previous, event }) =>
      gridEvents.push({ kind, ids, previous, type: event?.type ?? null });
    const grid = bindGrid(root.querySelector("table"), {
      rows, initialPage: { page: 1, size: 1 }, multiple: true, toggleSelection: true, selectOnRowClick: true,
      paste: true,
      onPaste: result => pasteEvents.push({
        valid: result.valid,
        issues: result.issues.map(({ rowId, field, rule }) => ({ rowId, field, rule }))
      }),
      canSelect: row => row.value.key > 0,
      canCheck: row => row.value.key > 0,
      beforeSelect: ({ id, event }) => {
        gridEvents.push({ kind: "before-active", id, type: event?.type ?? null });
        return true;
      },
      onSelect: ({ id, row, event }) => gridEvents.push({
        kind: "active", id, name: row?.value.person.name ?? null, type: event?.type ?? null
      }),
      beforeSelectionChange: change => { idsEvent("before-selection")(change); return true; },
      onSelectionChange: idsEvent("selection"),
      beforeCheckChange: change => { idsEvent("before-check")(change); return true; },
      onCheckChange: idsEvent("check"),
      sorts: { person: (a, b) => a.person.name.localeCompare(b.person.name) },
      filters: { person: { value: row => row.person.name }, choice: {
        value: row => row.choice,
        label: value => choices.find(choice => choice.value === value)?.label ?? String(value)
      } },
      onRowAction: ({ action, id, row, element, event }) => gridEvents.push({
        kind: "action", action, id, name: row.value.person.name,
        element: element.dataset.rowAction, current: rows.get(id) === row, type: event.type
      }),
      columns: [{ key: "person", width: 180 }, { key: "choice", width: 120 }],
      onColumnsChange: ({ columns, event }) => columnEvents.push({ columns, type: event?.type ?? null })
    });
    const form = bindForm(root.querySelector("form"), { rows });
    form.bind(rows.entries()[0].id);
    const tree = bindTree(root.querySelector("[data-consumer-tree]"), {
      rows, key: row => row.key, parent: row => row.parent
    });
    const picker = bindDatePicker(root.querySelector("[data-datepicker]"), {
      value: rows.entries()[0].value.date, min: "2025-10-01", max: "2026-10-31",
      onChange: value => rows.set(rows.entries()[0].id, "date", value)
    });
    const year = root.querySelector("[data-date-year]");
    year.value = "2025";
    year.dispatchEvent(new Event("change", { bubbles: true }));
    if (!root.querySelector('[data-date-value="2025-10-05"]') || picker.value() !== "2026-10-05") {
      throw Error("Installed DatePicker year browsing changed the selected value or left the wrong period");
    }
    picker.setValue(rows.entries()[0].value.date);
    const notifications = bindNotify(root.querySelector("[data-notify]"));
    const documents = bindDocuments(root.querySelector("[data-documents]"), {
      beforeClose: () => state.allowClose
    });
    const openDocument = key => documents.open(key, {
      title: key,
      page: host => mountPage(host, {
        view() {
          const section = document.createElement("section");
          section.innerHTML = '<form><label>Document name <input data-field="person.name" required></label><output data-error-for="person.name"></output></form>';
          return section;
        },
        controller({ root: pageRoot, own: ownPage }) {
          pageRoot.dataset.documentController = String(++state.documentControllers);
          const documentForm = bindForm(pageRoot.querySelector("form"), { rows });
          documentForm.bind(rows.entries()[0].id);
          ownPage(() => documentForm.dispose());
          return {};
        }
      })
    });
    const screen = { rows, grid, gridEvents, columnEvents, pasteEvents, form, tree, picker, notifications, documents, openDocument, disposed: false };
    state.screens[input.slot] = screen;
    own(async () => {
      await documents.dispose();
      notifications.dispose();
      picker.dispose();
      tree.dispose();
      form.dispose();
      grid.dispose();
      rows.dispose();
      screen.disposed = true;
    });
    root.querySelector('[data-action="save"]').addEventListener(
      "click", () => output(input.slot), { signal }
    );
    return {};
  }
};

async function checkSingleDocument() {
  const host = document.createElement("section");
  host.dataset.documents = "";
  host.innerHTML = `<div data-document-panels><template data-document-panel-template><section></section></template></div>
    <p data-document-empty>Choose a report</p><p data-document-error hidden role="alert">Error</p>`;
  document.body.append(host);
  const authored = host.innerHTML;
  const committed = [], mounted = [];
  let canLeave = false;
  const shell = bindDocuments(host, { mode: "sdi", beforeClose: () => canLeave,
    onActivate({ caller, document, reason, source }) {
      if (caller.selected() !== document.key) throw Error("Documents observer ran before the commit");
      committed.push(`${document.key}:${reason}:${source}`);
    }
  });
  const open = (key, amount, source) => shell.open(key, { title: key, data: { amount },
    prepare(mount, _host, { document }) {
      return mount({
        view: () => host.ownerDocument.createElement("article"),
        controller({ root, input }) {
          root.textContent = String(input);
          mounted.push(input);
          return {};
        }
      }, document.data.amount);
    }
  }, { source });
  try {
    await open("report", 7, "initial");
    const first = host.querySelector("article");
    const metadata = shell.update("report", { title: "Revised report", data: { amount: 9 } });
    await open("report", 99, "duplicate");
    const refused = await open("other", 5, "menu").then(() => "", error => error.code);
    if (!Object.isFrozen(metadata) || shell.metadata("report").title !== "Revised report" ||
        host.querySelector("article") !== first || first.textContent !== "7" || refused !== "DOCUMENT_VETO") {
      throw Error("Installed Documents lost the current page or metadata");
    }
    await shell.reload("report", { source: "refresh" });
    canLeave = true;
    await open("other", 5, "menu");
    if (mounted.join() !== "7,9,5" || committed.join() !== "report:open:initial,report:reload:refresh,other:open:menu" ||
        shell.keys().join() !== "other" || host.querySelector("article").textContent !== "5" ||
        host.querySelector('[role="tablist"],[role="tab"],[role="tabpanel"]')) {
      throw Error("Installed Documents SDI commit or CVC reload failed");
    }
  } finally {
    try { await shell.dispose(); }
    finally { host.remove(); }
  }
  if (host.innerHTML !== authored) throw Error("Installed Documents did not restore authored SDI markup");
}

async function checkDocumentMenu() {
  const host = document.createElement("section");
  host.dataset.documents = "";
  host.innerHTML = `<div role="tablist" aria-label="Reports"><template data-document-tab-template><div>
    <button type="button" role="tab" data-document-tab><span data-document-title></span></button>
    <button type="button" data-document-close>Close tab</button>
  </div></template></div><div data-document-items></div>
  <div data-document-panels><template data-document-panel-template><section role="tabpanel"></section></template></div>
  <p data-document-empty>Choose a report</p><p data-document-error hidden role="alert">Error</p>
  <button type="button" popovertarget="packed-document-menu">Open documents</button>
  <div id="packed-document-menu" popover data-document-menu><ul data-document-menu-items>
    <template data-document-menu-template><li>
      <button type="button" data-document-menu-select><span data-document-menu-title></span></button>
      <button type="button" data-document-menu-close>Close report</button>
    </li></template></ul></div>`;
  document.body.append(host);
  const shell = bindDocuments(host, { beforeClose: key => key !== "protected" });
  try {
    for (const key of ["protected", "old", "current"]) {
      await shell.open(key, { title: key, prepare(mount) {
        return mount({ view: () => document.createElement("article"), controller: () => ({}) });
      } });
    }
    const outcome = await shell.closeAll({ keepActive: true });
    const display = host.querySelector("[data-document-menu]");
    const titles = [...display.querySelectorAll("[data-document-menu-title]")].map(title => title.textContent);
    const current = display.querySelector('[aria-current="true"]');
    if (outcome.closed.join() !== "old" || outcome.refused.join() !== "protected" ||
        titles.join() !== "protected,current" || current?.textContent !== "current") {
      throw Error("Installed Documents menu and bulk close failed");
    }
  } finally {
    await shell.dispose();
    host.remove();
  }
}

async function checkDocumentRequests() {
  const host = document.createElement("section");
  host.dataset.documents = "";
  host.innerHTML = `<div data-document-panels><template data-document-panel-template><section></section></template></div>
    <p data-document-empty>Choose a report</p><p data-document-error hidden role="alert">Error</p>
    <progress data-document-progress aria-label="Report requests" max="7" value="2" hidden></progress>`;
  document.body.append(host);
  const observed = [];
  const shell = bindDocuments(host, { mode: "sdi", requestProgress: {
    exclude: ({ url }) => url.endsWith("/health"),
    onChange(state, event) {
      if (event.phase !== "reset") observed.push(`${event.phase}:${event.key}:${state.pending}`);
    }
  } });
  const comm = createCommunicator({ baseURL: new URL("https://requests.test/"),
    send: async () => new Response("12") });
  try {
    await shell.open("report", { title: "Report", prepare(mount, _host, { request }) {
      return mount({ view: () => document.createElement("article"), controller({ root }) {
        return { async init() {
          const value = await request(comm, { url: "/report", decode: async response => Number(await response.text()) });
          root.textContent = String(value + 1);
        } };
      } });
    } });
    const health = await shell.request(comm, { url: "/health", decode: response => response.text() });
    const progress = host.querySelector("progress");
    if (health !== "12" || host.querySelector("article").textContent !== "13" ||
        observed.join() !== "start:report:1,success:report:0" || shell.requestState().completed !== 1 ||
        !progress.hidden || progress.max !== 7 || progress.value !== 2) {
      throw Error("Installed Documents request progress failed");
    }
  } finally {
    await shell.dispose();
    host.remove();
  }
}

try {
  await checkDocumentRequests();
  await checkDocumentMenu();
  await checkSingleDocument();
  const blockRoot = document.createElement("section");
  blockRoot.dataset.consumerBlocks = "";
  blockRoot.innerHTML = `<h2>Authored record blocks</h2><table><caption>Grouped assignments</caption>
    <thead><tr><th scope="col">Group</th><th scope="col">Name or choice</th><th scope="col">Notes</th></tr></thead>
    <tbody data-row-template><tr><th scope="rowgroup" rowspan="0" data-merge="group"><span data-field="group"></span></th>
      <td colspan="2"><label>Name <input data-field="profile.name" required></label></td></tr>
      <tr><td><label>Choice <select data-field="profile.choice" data-options="profile.options" data-option-label="label" data-option-value="value"></select></label></td>
        <td><label>Note <textarea data-field="profile.note"></textarea></label><button type="button" data-row-action="inspect">Inspect</button>
          <fieldset><legend>Mode</legend><label><input type="radio" name="packed-mode" data-field="settings.mode" value="office">Office</label>
            <label><input type="radio" name="packed-mode" data-field="settings.mode" value="remote">Remote</label></fieldset>
          <label><input type="checkbox" data-field="settings.tags" value="alpha">Alpha</label><label><input type="checkbox" data-field="settings.tags" value="beta">Beta</label>
          <label>Typed choices <select multiple data-field="settings.selected" data-options="settings.options" data-option-label="label" data-option-value="code"></select></label>
          <span data-field="summary"></span><label>Check assignment <input type="checkbox" data-check-row></label></td></tr></tbody></table>
    <form data-block-detail><label>Assignment name <input data-field="profile.name" required></label><output data-error-for="profile.name"></output><span data-field="summary"></span></form>`;
  document.querySelector("main").append(blockRoot);
  const blockTable = blockRoot.querySelector("table");
  const originalBlock = blockTable.outerHTML;
  const blockRows = createRows(Array.from({ length: 4 }, (_, index) => ({ group: "Same", summary: `Summary ${index + 1}`,
    settings: { mode: "office", tags: ["alpha"], selected: [11],
      options: [{ label: "Eleven", code: 11 }, { label: "False", code: false }, { label: "Empty", code: null }] }, profile: {
    name: `Assignment ${index + 1}`, choice: 11, note: `Note ${index + 1}`,
    options: [{ label: "Eleven", value: 11 }, { label: "Twenty two", value: 22 }]
  } })));
  const blockGrid = bindGrid(blockTable, { rows: blockRows, paste: true, checkMode: "single", validateOn: "manual", revealInvalid: true,
    render: { summary(value, context) { const strong = context.element.ownerDocument.createElement("strong"); strong.textContent = String(value ?? ""); return strong; } },
    onRowAction: ({ id }) => { state.blocks.lastAction = id; } });
  const blockDetail = blockRoot.querySelector("[data-block-detail]");
  const originalDetail = blockDetail.outerHTML;
  const blockForm = bindForm(blockDetail, { rows: blockRows, render: { summary(value, context) {
    const em = context.element.ownerDocument.createElement("em"); em.textContent = String(value ?? ""); return em;
  } } });
  blockForm.bind(blockRows.entries()[0].id);
  state.blocks = { root: blockRoot, table: blockTable, rows: blockRows, grid: blockGrid, original: originalBlock,
    form: blockForm, detail: blockDetail, originalDetail };
  const lifecycleRoot = document.createElement("section");
  lifecycleRoot.dataset.consumerLifecycle = "";
  lifecycleRoot.innerHTML = `<h2>Row lifecycle</h2><table><caption>Loaded and edited employees</caption>
    <thead><tr><th scope="col" data-column="name">Name</th><th scope="col" data-column="score">Score</th></tr></thead>
    <tbody><tr data-row-template><th scope="row" data-column="name"><label>Name <input data-field="name" value="Default employee" required></label>
      <button type="button" data-row-action="undo">Undo row changes</button></th>
      <td data-column="score"><label>Score <input type="number" data-field="score" value="25" min="0"></label></td></tr></tbody>
    <tfoot><tr data-empty hidden><td data-columns="name score" colspan="2">No matching employees</td></tr></tfoot></table>`;
  document.querySelector("main").append(lifecycleRoot);
  const lifecycleTable = lifecycleRoot.querySelector("table");
  const lifecycleRows = createRows([{ name: "Original", score: 10 }]);
  const lifecycle = { root: lifecycleRoot, table: lifecycleTable, rows: lifecycleRows, original: lifecycleTable.outerHTML,
    active: 0, clicks: 0, before: 0, bound: 0, binds: [], events: [], plain: true };
  state.lifecycle = lifecycle;
  const lifecycleOptions = { rows: lifecycleRows, parse: { score: Number },
    beforeRowBind(context) {
      lifecycle.plain &&= this === undefined;
      lifecycle.before++;
      for (const element of context.elements) element.dataset.lifecycleBefore = String(context.row.id);
      context.own(() => { for (const element of context.elements) delete element.dataset.lifecycleBefore; });
    },
    onRowBind(context) {
      lifecycle.plain &&= this === undefined;
      lifecycle.bound++; lifecycle.active++;
      const click = () => lifecycle.clicks++;
      for (const element of context.elements) element.addEventListener("click", click);
      context.own(() => {
        for (const element of context.elements) element.removeEventListener("click", click);
        lifecycle.active--;
      });
    },
    onBind(result) {
      lifecycle.plain &&= this === undefined;
      lifecycle.binds.push({ total: result.total, filtered: result.filtered, visible: result.visible, mounted: result.mounted, event: result.event?.type ?? null });
    },
    onRowAction({ action, id }) { if (action === "undo") lifecycleRows.revert(id); }
  };
  lifecycle.grid = bindGrid(lifecycleTable, lifecycleOptions);
  const replacedBindingCallback = () => { throw new Error("Grid must retain its validated binding callbacks."); };
  lifecycleOptions.beforeRowBind = replacedBindingCallback;
  lifecycleOptions.onRowBind = replacedBindingCallback;
  lifecycleOptions.onBind = replacedBindingCallback;
  lifecycle.stop = lifecycleRows.subscribe(event => lifecycle.events.push(event));
  const progressiveRoot = document.createElement("section");
  progressiveRoot.dataset.consumerProgressive = "";
  progressiveRoot.innerHTML = '<h2>Progressive loaded records</h2><table aria-busy="false"><caption>Loaded prefixes</caption><thead><tr><th scope="col">Name</th><th scope="col">Choice</th></tr></thead><tbody><tr data-row-template><th scope="row"><span data-field="name"></span></th><td><label>Choice <select data-field="choice" data-options="choices" data-option-label="label" data-option-value="value"></select></label></td></tr></tbody></table>';
  document.querySelector("main").append(progressiveRoot);
  const progressiveTable = progressiveRoot.querySelector("table");
  const progressiveRows = createRows(Array.from({ length: 17 }, (_, index) => ({ index,
    name: 'Loaded ' + (index + 1), choice: 1, choices: [{ label: 'One', value: 1 }, { label: 'Two', value: 2 }] })));
  const progressive = { root: progressiveRoot, table: progressiveTable, rows: progressiveRows,
    original: progressiveTable.outerHTML, binds: [], active: 0, grid: null };
  state.progressive = progressive;
  progressive.grid = bindGrid(progressiveTable, { rows: progressiveRows, progressive: { size: 5, delay: 0 },
    onRowBind(context) { progressive.active++; context.own(() => { progressive.active--; }); },
    onBind(result) { progressive.binds.push({ ...result, event: result.event?.type ?? null }); }
  });

  const geometry = document.createElement("section");
  geometry.dataset.consumerGeometry = "";
  geometry.innerHTML = `<h2>Grid geometry</h2><div style="height:240px;overflow:auto;box-sizing:border-box;border:1px solid">
    <table style="border-collapse:collapse;width:100%"><caption>Geometry employees</caption>
      <thead style="position:sticky;top:0;background:white"><tr><th scope="col">Name</th></tr></thead>
      <tbody><tr data-row-template style="height:48px"><td><span data-field="name"></span></td></tr></tbody>
      <tfoot style="position:sticky;bottom:0;background:white"><tr><td>End of employees</td></tr></tfoot></table>
    </div><button type="button" aria-label="Resize employee area">Resize height</button>`;
  document.querySelector("main").append(geometry);
  const geometryRoot = geometry.querySelector("div"), geometryTable = geometry.querySelector("table");
  const geometryHandle = geometry.querySelector("button"), geometryRows = createRows(Array.from({ length: 100 }, (_, index) => ({ name: `Geometry ${index + 1}` })));
  geometryRoot.style.cssText = geometryRoot.style.cssText;
  const originalGeometry = geometry.outerHTML;
  const geometryGrid = bindGrid(geometryTable, { rows: geometryRows,
    viewport: { root: geometryRoot, estimate: 48 }, heightResize: { root: geometryRoot, handle: geometryHandle, min: 160, max: 640 } });
  state.geometry = { container: geometry, root: geometryRoot, table: geometryTable, handle: geometryHandle,
    grid: geometryGrid, rows: geometryRows, original: originalGeometry };
  const pinnedRoot = document.createElement("section");
  pinnedRoot.dataset.consumerPinned = "";
  pinnedRoot.style.cssText = "position:relative;width:420px;height:200px;overflow:auto;border:2px solid;padding:4px";
  pinnedRoot.innerHTML = `<table style="table-layout:fixed;border-collapse:separate;border-spacing:2px">
    <caption>Installed pinned records</caption><colgroup span="2"></colgroup><colgroup span="1"></colgroup>
    <thead><tr><th scope="col" data-column="name">Name <button type="button" data-resize-column="name" aria-label="Resize pinned Name">Resize</button></th>
      <th scope="col" data-column="note">Note</th><th scope="col" data-column="amount">Amount</th></tr></thead>
    <tbody><tr data-row-template><th scope="row" data-column="name"><button type="button" data-select-row>Select</button><label>Name <input data-field="name"></label></th>
      <td data-column="note" data-field="note"></td><td data-column="amount" data-field="amount"></td></tr></tbody>
    <tfoot><tr><td colspan="3" data-columns="name note amount">Native spanning summary</td></tr></tfoot></table>`;
  document.querySelector("main").append(pinnedRoot);
  const pinnedTable = pinnedRoot.querySelector("table");
  const originalPinned = pinnedTable.outerHTML;
  const pinnedRows = createRows(Array.from({ length: 24 }, (_, index) => ({ name: "Pinned " + (index + 1), note: "Note " + (index + 1), amount: index })));
  const pinnedEvents = [];
  const pinnedGrid = bindGrid(pinnedTable, { rows: pinnedRows,
    columns: [{ key: "name", width: 150, pinned: true }, { key: "note", width: 170, pinned: true }, { key: "amount", width: 420 }],
    onColumnsChange: change => pinnedEvents.push(change) });
  state.pinned = { root: pinnedRoot, table: pinnedTable, rows: pinnedRows, grid: pinnedGrid, original: originalPinned, events: pinnedEvents };
  const scrollRoot = document.createElement("section");
  scrollRoot.dataset.consumerViewport = "";
  scrollRoot.setAttribute("aria-label", "Viewport assignments");
  scrollRoot.style.cssText = "height:400px;overflow:auto;";
  scrollRoot.innerHTML = `<table style="border-collapse:collapse;width:100%"><caption>Viewport employees</caption>
    <thead><tr><th scope="col">Name</th><th scope="col">Choice</th></tr></thead>
    <tbody><tr data-row-template style="height:48px"><th scope="row"><label>Name <input data-field="name" required></label></th>
      <td><label>Choice <select data-field="choice" data-options="choices" data-option-label="label" data-option-value="value"></select></label></td></tr></tbody></table>`;
  document.querySelector("main").append(scrollRoot);
  const viewportRows = createRows(Array.from({ length: 5000 }, (_, index) => ({
    name: `Employee ${index + 1}`, choice: 11,
    choices: [{ label: "Eleven", value: 11 }, { label: "Twenty two", value: 22 }]
  })));
  const viewportTable = scrollRoot.querySelector("table");
  const originalViewport = viewportTable.outerHTML;
  const viewportGrid = bindGrid(viewportTable, { rows: viewportRows,
    viewport: { root: scrollRoot, estimate: 48, overscan: 3 }, paste: true, multiple: true });
  state.viewport = { root: scrollRoot, table: viewportTable, rows: viewportRows, grid: viewportGrid, original: originalViewport };
  const ruleRoot = document.createElement("section");
  ruleRoot.innerHTML = `<h2>Shared rules</h2><form><label>Name <input data-field="profile.name"></label>
    <label>Salary <input data-field="salary" required></label><output data-error-for="salary"></output>
    <label>Raw choice <select data-field="assignment.chosen" data-options="assignment.choices"
      data-option-label="meta.label" data-option-value="code"><option value="">Choose</option></select></label><output data-error-for="assignment.chosen"></output>
    <label>Raw choices <select multiple data-field="assignment.selected" data-options="assignment.choices"
      data-option-label="meta.label" data-option-value="code"></select></label><output data-error-for="assignment.selected"></output></form>
    <table><caption>Rule-backed employees</caption><tbody><tr data-row-template><td data-field="profile.name"></td>
      <td><label>Salary <input type="number" data-field="salary" required></label><output data-error-for="salary"></output></td></tr></tbody></table>
    <ul><li data-row-template><span data-field="profile.name"></span><span data-field="salary"></span><output data-error-for="salary"></output></li></ul>`;
  document.querySelector("main").append(ruleRoot);
  const originalRules = ruleRoot.outerHTML;
  const ruleRows = createRows([{ profile: { name: "Ada" }, salary: 150, assignment: {
    choices: [{ meta: { label: "Number one" }, code: 1 }, { meta: { label: "Text one" }, code: "1" },
      { meta: { label: "Off" }, code: false }, { meta: { label: "Empty string" }, code: "" }],
    chosen: false, selected: [1, "1"]
  } }]);
  const rules = { format: { upper: value => value.toUpperCase() }, fields: {
    "profile.name": { format: [["upper"]] }, salary: { validate: [["minvalue", 100]] },
    "profile.unbound": { validate: [["required"]] }
  } };
  const parse = { salary: value => value.trim() && Number.isFinite(Number(value)) ? Number(value) : undefined };
  const ruleForm = bindForm(ruleRoot.querySelector("form"), { rows: ruleRows, rules, parse, autoValidate: false });
  ruleForm.bind(ruleRows.entries()[0].id);
  const ruleGrid = bindGrid(ruleRoot.querySelector("table"), { rows: ruleRows, rules, parse, autoValidate: false, paste: true });
  const ruleList = bindList(ruleRoot.querySelector("ul"), { rows: ruleRows, rules });
  state.sharedRules = { root: ruleRoot, rows: ruleRows, form: ruleForm, grid: ruleGrid, list: ruleList, original: originalRules };
  const choiceRoot = document.createElement("section");
  choiceRoot.innerHTML = `<h2>Authored choice groups</h2><form>
    <fieldset data-field="gender"><legend>Gender</legend><template data-choice-template><label><input type="radio" required><span data-choice-label></span></label></template></fieldset><output data-error-for="gender"></output>
    <fieldset data-field="fruits" data-validate='[["required"]]'><legend>Fruit</legend><template data-choice-template><label><input type="checkbox"><span data-choice-label></span></label></template></fieldset><output data-error-for="fruits"></output>
    <fieldset data-field="empty"><legend>Empty choices</legend><template data-choice-template><label><input type="checkbox"><span data-choice-label></span></label></template></fieldset>
    </form>`;
  document.querySelector("main").append(choiceRoot);
  const choiceOriginal = choiceRoot.outerHTML;
  const genderGroup = bindChoiceGroup(choiceRoot.querySelector('[data-field="gender"]'), {
    choices: [{ value: "male", label: "Male" }, { value: "female", label: "Female" }], value: "male"
  });
  const fruitGroup = bindChoiceGroup(choiceRoot.querySelector('[data-field="fruits"]'), {
    choices: [{ value: "apple", label: "Apple" }, { value: "banana", label: "Banana" }], value: ["apple"]
  });
  const emptyGroup = bindChoiceGroup(choiceRoot.querySelector('[data-field="empty"]'), { choices: [] });
  const choiceRows = createRows([{ gender: "female", fruits: ["banana"], empty: [] }]);
  const choiceForm = bindForm(choiceRoot.querySelector("form"), { rows: choiceRows });
  const choiceDefaults = choiceForm.defaults(); choiceForm.bind(choiceRows.entries()[0].id);
  state.choiceGroups = { root: choiceRoot, original: choiceOriginal, rows: choiceRows, form: choiceForm,
    gender: genderGroup, fruit: fruitGroup, empty: emptyGroup, defaults: choiceDefaults };
  const valueRoot = document.createElement("section");
  valueRoot.innerHTML = `<h2>Form value callbacks</h2><form><p>Summary <span data-field="summary"></span></p>
    <label>Name <input data-field="name" minlength="3"></label><output data-error-for="name"></output>
    <label><input type="checkbox" data-field="active" required>Active</label><output data-error-for="active"></output>
    <label>Choice <select data-field="choice" data-options="choices" data-option-label="label" data-option-value="code"></select></label></form>`;
  document.querySelector("main").append(valueRoot);
  const valueRows = createRows([{ summary: "ada", name: "ab", active: false, choice: 1,
    choices: [{ label: "One", code: 1 }, { label: "Two", code: 2 }] }]);
  const valueCalls = [];
  const valueForm = bindForm(valueRoot.querySelector("form"), { rows: valueRows,
    beforeBindValue(value, context) {
      valueCalls.push(["before", context.field, context.phase, value]);
      if (context.field === "summary") return String(value).toUpperCase();
      if (context.field === "name") return "display:" + value;
      if (context.field === "active") return true;
      if (context.field === "choice") return 2;
    },
    onBindValue(value, context) {
      valueCalls.push(["after", context.field, context.phase, value,
        context.field === "summary" ? context.element.textContent : null]);
      if (context.field === "summary") return value + "!";
    }
  });
  valueForm.bind(valueRows.entries()[0].id);
  state.formValues = { root: valueRoot, rows: valueRows, form: valueForm, calls: valueCalls };
  const bindingRoot = document.createElement("form");
  bindingRoot.innerHTML = `<label>Name <input data-field="name" required></label><output data-error-for="name"></output>
    <p>Summary <span data-field="summary"></span></p>
    <label>Choice <select data-field="choice" data-options="options" data-option-label="label" data-option-value="value"></select></label>`;
  document.querySelector("main").append(bindingRoot);
  const bindingReceived = [
    { name: "Ada", summary: "First", choice: 1, options: [{ label: "One", value: 1 }],
      hidden: { code: "A", amount: "12.5", enabled: "true", details: [{ count: "2" }] } },
    { name: "Bea", summary: "Second", choice: 2, options: [{ label: "Two", value: 2 }],
      hidden: { code: "B", amount: "21.5", enabled: "false", details: [{ count: "3" }] } }
  ];
  const bindingReceivedText = JSON.stringify(bindingReceived);
  const bindingRows = createRows(bindingReceived.map(row => ({ ...row, hidden: { ...row.hidden,
    amount: Number(row.hidden.amount), enabled: row.hidden.enabled === "true",
    details: row.hidden.details.map(detail => ({ ...detail, count: Number(detail.count) }))
  } })));
  const bindingCalls = [], bindingSources = [], bindingCommitted = [];
  const bindingForm = bindForm(bindingRoot, { rows: bindingRows,
    beforeBind({ root, row, event }) {
      bindingSources.push({ stage: "before", id: row.id, entries: Object.entries(row.value) });
      bindingCalls.push(["before", row.id, event?.type ?? null, row.value.hidden.code,
        root === bindingRoot && Object.isFrozen(row) && Object.isFrozen(row.value.hidden)]);
      return false;
    },
    onBind({ row, event }) {
      bindingSources.push({ stage: "after", id: row.id, entries: Object.entries(row.value) });
      bindingCalls.push(["after", row.id, event?.type ?? null, bindingRoot.querySelector("input").value]);
    }
  });
  const stopBindingSource = bindingRows.subscribe(event => {
    bindingCommitted.push({ event, rows: bindingRows.entries() });
  });
  state.formBinding = { root: bindingRoot, rows: bindingRows, form: bindingForm, calls: bindingCalls,
    source: { received: bindingReceived, receivedText: bindingReceivedText, whole: bindingSources,
      committed: bindingCommitted, stop: stopBindingSource } };
  const presetsRoot = document.createElement("section");
  presetsRoot.innerHTML = `<h2>Explicit Form presets</h2><template><form>
    <label>Name <input data-field="name" value="Captured" required></label><output data-error-for="name"></output>
    <label>Active <input data-field="active" type="checkbox"></label></form></template>`;
  document.querySelector("main").append(presetsRoot);
  const presetCalls = [];
  const localValue = function(value, context) {
    presetCalls.push({ handler: "local", context, plain: this === undefined });
    if (context.field === "name") return String(value ?? "").trim();
  };
  const sharedValue = function(value, context) {
    presetCalls.push({ handler: "shared", context, plain: this === undefined });
    if (context.field === "name") return String(value).toUpperCase();
  };
  const sharedFormOptions = Object.freeze({ autoValidate: false,
    beforeBindValue(value, context) {
      const local = localValue(value, context);
      if (local !== null && (typeof local === "object" || typeof local === "function") && typeof local.then === "function") return local;
      const shared = sharedValue(local === undefined ? value : local, context);
      return shared === undefined ? local : shared;
    }
  });
  const presetRows = [" ada ", " bea ", " cy "].map(name => createRows([{ name, active: true }]));
  const presetForms = presetRows.map((rows, index) => {
    const root = presetsRoot.querySelector("template").content.firstElementChild.cloneNode(true);
    presetsRoot.append(root);
    const options = index === 0 ? { ...sharedFormOptions, rows, autoValidate: true } :
      index === 1 ? { ...sharedFormOptions, rows, autoValidate: undefined, beforeBindValue: undefined } : { ...sharedFormOptions, rows };
    const form = bindForm(root, Object.freeze(options)); form.bind(rows.entries()[0].id);
    return form;
  });
  state.formPresets = { root: presetsRoot, forms: presetForms, rows: presetRows, shared: sharedFormOptions, calls: presetCalls };
  const defaultsRoot = document.createElement("section");
  defaultsRoot.innerHTML = `<h2>Captured defaults</h2><form data-defaults-local>
    <label>Amount <input data-field="amount" value="1000" data-format='[["commas"]]' required></label>
    <output data-error-for="amount"></output><label>Attachment <input type="file" data-field="attachment"></label>
    <span data-field="summary"><em>Authored summary</em></span></form>
    <form data-defaults-rows><label>Name <input data-field="name" value="Initial field" required></label>
    <output data-error-for="name"></output><span data-field="note"><em>Authored note</em></span></form>`;
  document.querySelector("main").append(defaultsRoot);
  const defaultsLocal = defaultsRoot.querySelector("[data-defaults-local]");
  defaultsLocal.querySelector('[data-field="amount"]').value = "1200";
  const capturedFile = new File(["Captured payload"], "captured.txt", { type: "text/plain", lastModified: 1 });
  const capturedFiles = new DataTransfer(); capturedFiles.items.add(capturedFile);
  defaultsLocal.querySelector('[type="file"]').files = capturedFiles.files;
  const capturedSummary = defaultsLocal.querySelector("em");
  const defaultRenders = [];
  const defaultsForm = bindForm(defaultsLocal, { parse: { amount: Number }, render: { summary(value, context) {
    defaultRenders.push(context.values.amount); return `${value}:${context.values.amount}`;
  } } });
  const defaultsRowRoot = defaultsRoot.querySelector("[data-defaults-rows]"), capturedNote = defaultsRowRoot.querySelector("em");
  const defaultsRows = createRows([{ name: "Loaded", note: "Loaded note" }]);
  const defaultsBindings = [];
  const defaultsRowForm = bindForm(defaultsRowRoot, { rows: defaultsRows, onBind: ({ row }) => { defaultsBindings.push(row.id); } });
  defaultsRowForm.bind(defaultsRows.entries()[0].id);
  state.formDefaults = { root: defaultsRoot, local: defaultsLocal, form: defaultsForm, renders: defaultRenders, capturedSummary,
    rowRoot: defaultsRowRoot, rows: defaultsRows, rowForm: defaultsRowForm, bindings: defaultsBindings, capturedNote };
  const discoveryRoot = document.createElement("section");
  discoveryRoot.innerHTML = `<h2>Form field rediscovery</h2>
    <form data-discovery-local><label>Amount <input data-field="amount" value="1200" data-format='[["commas"]]'></label></form>
    <form data-discovery-rows><label>Name <input data-field="name" value="Initial name" required></label><output data-error-for="name"></output></form>`;
  document.querySelector("main").append(discoveryRoot);
  const discoveryLocal = discoveryRoot.querySelector("[data-discovery-local]");
  const discoveryForm = bindForm(discoveryLocal, { parse: { amount: Number } });
  const discoveryRowRoot = discoveryRoot.querySelector("[data-discovery-rows]");
  const discoveryRows = createRows([{ name: "Loaded name", profile: { code: "Stored code" }, choice: 1, options: [{ label: "One", code: 1 }] }]);
  const discoveryCalls = [];
  const discoveryRowForm = bindForm(discoveryRowRoot, { rows: discoveryRows,
    beforeBind: () => { discoveryCalls.push("before"); }, onBind: () => { discoveryCalls.push("after"); } });
  discoveryRowForm.bind(discoveryRows.entries()[0].id);
  state.formDiscovery = { root: discoveryRoot, local: discoveryLocal, form: discoveryForm,
    rowRoot: discoveryRowRoot, rows: discoveryRows, rowForm: discoveryRowForm, calls: discoveryCalls };
  const localContainer = document.createElement("section");
  localContainer.innerHTML = `<h2>Local Form</h2><form><div data-local-root>
    <label>Amount <input data-field="amount" value="1200" data-format='[["commas"]]' pattern="[0-9]+"></label>
    <output data-error-for="amount"></output><label>Note <input data-field="note" value="Base"></label>
    <p>Summary <span data-field="summary"><b>Original</b></span></p>
    </div><button type="reset">Reset local fields</button></form>`;
  document.querySelector("main").append(localContainer);
  const localRoot = localContainer.querySelector("[data-local-root]");
  const localSummary = localRoot.querySelector("span").firstChild;
  const localForm = bindForm(localRoot, { parse: { amount: Number },
    render: { summary(value, context) { return `${value}:${context.values.amount}:${context.values.note}`; } }
  });
  state.localForm = { container: localContainer, root: localRoot, owner: localContainer.querySelector("form"),
    form: localForm, originalSummary: localSummary };
  {
    const valuesRoot = document.createElement("section");
    valuesRoot.innerHTML = `<h2>Shared collection value callbacks</h2>
      <form><span data-field="name" data-format='[["upper"]]'></span><span data-field="active"></span>
        <label>Form choice <select data-field="chosen" data-options="choices" data-option-label="label" data-option-value="value"></select></label></form>
      <table><caption>Shared values</caption><thead><tr><th scope="col">Name</th><th scope="col">Active</th><th scope="col">Choice</th></tr></thead>
        <tbody><tr data-row-template><td data-field="name" data-format='[["upper"]]'></td><td data-field="active"></td>
          <td><label>Grid choice <select data-field="chosen" data-options="choices" data-option-label="label" data-option-value="value"></select></label></td></tr></tbody></table>
      <ul><li data-row-template><span data-field="name" data-format='[["upper"]]'></span><span data-field="active"></span>
        <label>List choice <select data-field="chosen" data-options="choices" data-option-label="label" data-option-value="value"></select></label></li></ul>`;
    document.querySelector("main").append(valuesRoot);
    const valueRows = createRows([{ name: " Ada ", active: true, chosen: 1,
      choices: [{ label: "One", value: 1 }, { label: "Two", value: 2 }] }]);
    const valuePolicy = { prefix: "", choice: undefined }, valueCalls = [];
    const valueCallbacks = {
      beforeBindValue(value, context) {
        valueCalls.push({ callback: "before", value, context, plain: this === undefined });
        if (context.field === "name") return valuePolicy.prefix + value.trim();
        if (context.field === "active") return value ? "Active" : "Inactive";
        if (context.field === "chosen") return valuePolicy.choice;
      },
      onBindValue(value, context) {
        valueCalls.push({ callback: "after", value, context, plain: this === undefined });
      }
    };
    const valueFormRoot = valuesRoot.querySelector("form"), valueGridRoot = valuesRoot.querySelector("table"), valueListRoot = valuesRoot.querySelector("ul");
    const valueForm = bindForm(valueFormRoot, { rows: valueRows, ...valueCallbacks });
    valueForm.bind(valueRows.entries()[0].id);
    const valueGrid = bindGrid(valueGridRoot, { rows: valueRows, ...valueCallbacks });
    const valueList = bindList(valueListRoot, { rows: valueRows, ...valueCallbacks });
    state.collectionValues = { root: valuesRoot, roots: [valueFormRoot, valueGridRoot, valueListRoot],
      handles: [valueForm, valueGrid, valueList], rows: valueRows, policy: valuePolicy, calls: valueCalls };
  }
  {
    const root = document.createElement("input"); root.type = "number";
    root.setAttribute("data-field", "amount"); root.setAttribute("aria-label", "Installed native number");
    root.setAttribute("data-packed-native-number", ""); document.querySelector("main").append(root);
    const rows = createRows([{ amount: 5 }]), id = rows.entries()[0].id;
    const form = bindForm(root, { rows, parse: { amount: Number } });
    form.bind(id); form.unbind();
    state.nativeNumber = { root, rows, id, form };
  }
  state.incoming = createRows();
  for (const [slot, name] of [["a", "Ada"], ["b", "Bea"]]) {
    const host = document.querySelector(`[data-host="${slot}"]`);
    const page = mountPage(host, definition, { slot, name });
    page.onOutput(value => state.outputs.push(value));
    state.handles[slot] = page;
    await page.ready;
  }
  state.ready = true;
} catch (cause) {
  state.error = cause?.stack ?? String(cause);
}

state.checkSourceCallbacks = () => {
  const root = document.createElement("section");
  root.innerHTML = '<form data-source-owner="form"><label>Name <input data-field="profile.name"></label><label>Choice <select data-field="chosen" data-options="choices" data-option-label="label" data-option-value="code"><option value="">Choose</option></select></label></form><table data-source-owner="grid"><caption>Installed source</caption><thead><tr><th scope="col">Name</th><th scope="col">Choice</th></tr></thead><tbody><tr data-row-template><td data-field="profile.name"></td><td><select aria-label="Choice" data-field="chosen" data-options="choices" data-option-label="label" data-option-value="code"><option value="">Choose</option></select></td></tr></tbody></table><ul data-source-owner="list"><li data-row-template><span data-field="profile.name"></span><select aria-label="Choice" data-field="chosen" data-options="choices" data-option-label="label" data-option-value="code"><option value="">Choose</option></select></li></ul>';
  document.body.append(root);
  const rows = createRows([{ audit: { token: "A" }, choices: [{ label: "False", code: false }, { label: "Zero", code: 0 }], profile: { name: "Ada" }, chosen: false }]), id = rows.entries()[0].id;
  const trace = [], pending = new Map(); let contextValid = true, plain = true;
  function before(value, context) {
    plain &&= this === undefined;
    const key = context.root.dataset.sourceOwner + ":" + context.key; pending.set(key, context);
    contextValid &&= Object.isFrozen(context) && Object.isFrozen(context.elements) && context.row === rows.get(id) && Object.is(value, context.row.value[context.key]) && context.elements.every(element => context.root.contains(element));
    trace.push([context.root.dataset.sourceOwner, "before", context.key, context.phase, context.elements.length]); return false;
  }
  function after(value, context) {
    plain &&= this === undefined;
    const key = context.root.dataset.sourceOwner + ":" + context.key;
    contextValid &&= pending.get(key) === context && Object.is(value, context.row.value[context.key]); pending.delete(key);
    trace.push([context.root.dataset.sourceOwner, "after", context.key, context.phase, context.elements.length]);
  }
  const options = { rows, beforeSourceBind: before, onSourceBind: after };
  const formRoot = root.querySelector("form"), table = root.querySelector("table"), listRoot = root.querySelector("ul");
  const form = bindForm(formRoot, options), grid = bindGrid(table, options), list = bindList(listRoot, options); form.bind(id);
  const grouped = () => Object.fromEntries(["form", "grid", "list"].map(owner => [owner, trace.filter(event => event[0] === owner).map(event => event.slice(1))]));
  const display = () => [formRoot, table, listRoot].map(owner => {
    const name = owner.querySelector('[data-field="profile.name"]'), choice = owner.querySelector("select");
    return { name: name instanceof HTMLInputElement ? name.value : name.textContent, choice: choice.selectedOptions[0]?.textContent };
  });
  const full = grouped(), initial = display(); trace.length = 0;
  rows.set(id, "choices", [{ label: "Updated false", code: false }, { label: "Zero", code: 0 }]);
  const catalog = grouped(), catalogDisplay = display(); trace.length = 0;
  rows.restore(id, { audit: { token: "B" }, choices: rows.get(id).value.choices, profile: { name: "Grace" } });
  const missing = grouped(), missingDisplay = display(); trace.length = 0;
  const missingSelection = [formRoot, table, listRoot].map(owner => {
    const choice = owner.querySelector("select");
    return { index: choice.selectedIndex, authored: choice.options[0].textContent };
  });
  const snapshot = rows.get(id); form.read(); form.defaults(); form.prepare(); grid.rowIds("visible"); list.selected();
  const quiet = trace.length === 0 && rows.get(id) === snapshot;
  const raw = { ownChosen: Object.hasOwn(rows.get(id).value, "chosen"), originalChosen: rows.original(id).chosen };
  form.dispose(); grid.dispose(); list.dispose(); rows.dispose(); root.remove();
  const captureRoot = document.createElement("section"); captureRoot.innerHTML = '<table><caption>Capture</caption><thead><tr><th scope="col">Name</th></tr></thead><tbody><tr data-row-template><td><button type="button" data-select-row><span data-field="name"></span></button></td></tr></tbody></table><ul><li data-row-template><button type="button" data-select-row><span data-field="name"></span></button></li></ul>'; document.body.append(captureRoot);
  const selectionRows = createRows([{ name: "One" }, { name: "Two" }]), ids = selectionRows.entries().map(row => row.id);
  let gridReads = 0, listReads = 0, gridCalls = 0, listCalls = 0, capturePlain = true;
  const gridOptions = { rows: selectionRows, multiple: false, get onSelect() { gridReads++; return function() { capturePlain &&= this === undefined; gridCalls++; }; } };
  const listOptions = { rows: selectionRows, get onSelect() { listReads++; return function() { capturePlain &&= this === undefined; listCalls++; }; } };
  const captureTable = captureRoot.querySelector("table"), capturedGrid = bindGrid(captureTable, gridOptions), capturedList = bindList(captureRoot.querySelector("ul"), listOptions), aria = captureTable.getAttribute("aria-multiselectable");
  Object.defineProperty(gridOptions, "onSelect", { value: () => { throw new Error("Late Grid callback"); } });
  Object.defineProperty(listOptions, "onSelect", { value: () => { throw new Error("Late List callback"); } }); gridOptions.multiple = true;
  const buttons = [...captureTable.querySelectorAll("tbody [data-select-row]")]; buttons[0].click(); buttons[1].click();
  const native = { active: capturedGrid.selected(), members: [...capturedGrid.selectedIds()], pressed: buttons.map(button => button.getAttribute("aria-pressed")) };
  capturedList.select(ids[1]); selectionRows.remove(ids[1]);
  const capture = { gridReads, listReads, gridCalls, listCalls, plain: capturePlain, native, aria: captureTable.getAttribute("aria-multiselectable") === aria, selected: capturedGrid.selected(), listSelected: capturedList.selected() };
  capturedGrid.dispose(); capturedList.dispose(); selectionRows.dispose(); captureRoot.remove();
  return { full, initial, catalog, catalogDisplay, missing, missingDisplay, missingSelection, contextValid, plain, quiet, raw, capture };
};

state.checkRuleMasks = async () => {
  const screens = [], hosts = [];
  const definition = {
    view() {
      const root = document.createElement("section");
      root.innerHTML = '<label>Manual amount <input data-manual></label><form><label>Name <input data-field="name" value="Capture"></label><output data-error-for="name"></output></form><table><caption>Installed rules</caption><thead><tr><th scope="col">Name</th></tr></thead><tbody><tr data-row-template><td><label>Name <input data-field="name"></label></td></tr></tbody></table><ul><li data-row-template><span data-field="name"></span></li></ul>';
      return root;
    },
    controller({ root, input, signal, own }) {
      const rows = createRows([{ name: "Ada" }, { name: "Bea" }]), id = rows.entries()[0].id;
      own(() => rows.dispose());
      const fields = { name: { validate: [["required"], ["minlength", 5]] } };
      const form = bindForm(root.querySelector("form"), { rows, rules: { fields } }); own(() => form.dispose());
      const grid = bindGrid(root.querySelector("table"), { rows, rules: { fields },
        pasteValidation: input === 1 ? "integrity" : undefined }); own(() => grid.dispose());
      const list = bindList(root.querySelector("ul"), { rows, rules: { fields } }); own(() => list.dispose());
      const manual = root.querySelector("[data-manual]"), mask = createInputMask({ kind: "numeric", pattern: "$#,##0.00", partial: true });
      const screen = { root, rows, id, fields, form, grid, list, manual, events: 0 };
      manual.addEventListener("input", () => { screen.events++; manual.value = mask.apply(manual.value).value; }, { signal });
      return { async init() { form.bind(id); await grid.whenBound(); screens[input] = screen; } };
    }
  };
  const pages = [0, 1].map(index => { const host = document.createElement("div"); document.body.append(host); hosts.push(host); return mountPage(host, definition, index); });
  await Promise.all(pages.map(page => page.ready));
  const first = screens[0], second = screens[1], input = first.root.querySelector("form input"), cell = first.root.querySelector("tbody input");
  for (const control of [input, cell]) { control.value = ""; control.dispatchEvent(new Event("input", { bubbles: true })); }
  const beforeIssues = first.root.querySelector("output").textContent;
  first.fields.name = { validate: [["required"], ["minlength", 8], ["minlength", 8]] };
  first.form.rescan(); first.grid.refresh(); first.list.refresh(); await first.grid.whenBound();
  const retained = input.value === "" && first.root.querySelector("tbody input").value === "" && first.root.querySelector("output").textContent === beforeIssues && first.rows.get(first.id).value.name === "Ada";
  const issues = [first.form, first.grid, first.list].map(owner => owner.validate(first.id).issues.map(issue => issue.rule));
  const beforePaste = first.rows.get(first.id);
  const shortName = "Tiny";
  const rejectedPaste = first.grid.paste(shortName, { id: first.id, field: "name" });
  const paste = { valid: rejectedPaste.valid, rules: rejectedPaste.issues.map(issue => issue.rule), unchanged: first.rows.get(first.id) === beforePaste,
    draft: first.root.querySelector("tbody input").value === "" };
  first.grid.setPage({ page: 2, size: 1 }); await first.grid.whenBound();
  const hidden = first.grid.validate(first.id);
  const offscreen = { rules: hidden.issues.map(issue => issue.rule), elements: hidden.issues.some(issue => issue.element !== undefined) };
  const separate = second.root.querySelector("form input").value === "Ada" && second.fields.name.validate[1][1] === 5;
  const standalone = createRules({ fields: { total: { format: [["commas"]] }, amount: { validate: [["required"], ["minvalue", 100], ["minvalue", 200]] } } });
  const report = standalone.validate("50", { field: "amount", values: { amount: 50 }, rowId: null });
  let width = 2, widthCalls = 0;
  const bytes = createRules({ byteWidth: () => { widthCalls++; return width; }, fields: { text: { validate: [["maxbyte", 2]] } } });
  const byteResults = [bytes.validate("한", { field: "text", values: {}, rowId: null }).valid]; width = 3;
  byteResults.push(bytes.validate("한", { field: "text", values: {}, rowId: null }).valid);
  const numeric = createInputMask({ kind: "numeric", pattern: "$#,##0.00" }), formatted = numeric.apply("-1234.5");
  const numericRoundtrip = numeric.apply(formatted.value).value;
  first.manual.value = "1234.5"; first.manual.dispatchEvent(new Event("input", { bubbles: true }));
  const nativeMasked = first.manual.value;
  await pages[0].dispose(); first.manual.value = "9"; first.manual.dispatchEvent(new Event("input", { bubbles: true }));
  const disposed = first.events === 1 && first.manual.value === "9";
  const secondAlive = second.root.querySelector("form input").value === "Ada";
  const acceptedPaste = second.grid.paste(shortName, { id: second.id, field: "name" });
  const committed = second.rows.get(second.id);
  const displayed = second.root.querySelector("tbody input").value;
  const validation = second.grid.validate("changed");
  const integrity = { accepted: acceptedPaste.valid, raw: committed.value.name, displayed,
    updated: second.rows.changes().map(({ id, status }) => [id, status]),
    valid: validation.valid, issues: validation.issues.map(({ rowId, field, rule }) => [rowId, field, rule]),
    unchangedByValidation: second.rows.get(second.id) === committed };
  await pages[1].dispose(); for (const host of hosts) host.remove();
  return { retained, issues, separate, paste, integrity, offscreen, checks: report.checks.map(check => [check.rule, check.valid]), total: standalone.format(1234, { field: "total", values: {}, rowId: null }),
    byteResults, widthCalls, numeric: formatted.value, numericRoundtrip, nativeMasked, disposed, secondAlive };
};

state.checkSharedControls = async () => {
  const host = document.createElement("section"); document.body.append(host);
  let result;
  const controls = '<label>Active <input type="checkbox" data-field="active" value="Y" data-unchecked-value="N" checked></label>' +
    '<fieldset data-field="channels" data-options="codes.channels" data-option-label="label" data-option-value="code"><legend>Channels</legend>' +
    '<template data-choice-template><label><input type="checkbox"><span data-choice-label></span></label></template></fieldset>' +
    '<label>Team <select data-field="team" data-options="codes.teams" data-option-label="label" data-option-value="code"><option value="">Choose team</option></select></label>' +
    '<span data-field="summary"></span>';
  const page = mountPage(host, {
    view() {
      const root = document.createElement("section");
      root.innerHTML = '<section data-shared-detail>' + controls + '</section><table><caption>Shared installed controls</caption>' +
        '<thead><tr><th scope="col" data-column="record">Record</th></tr></thead><tbody><tr data-row-template><td data-column="record">' + controls +
        '</td></tr></tbody></table><ul><li data-row-template>' + controls + '</li></ul>';
      return root;
    },
    controller({ root, own }) {
      const rows = createRows([{ active: "Y", channels: ["email"], team: false, summary: "Raw summary",
        codes: { channels: [{ code: "email", label: "Email" }], teams: [{ code: false, label: "No team" }, { code: 0, label: "Zero" }] } }]);
      own(() => rows.dispose());
      const detail = root.querySelector("[data-shared-detail]"), table = root.querySelector("table"), listRoot = root.querySelector("ul");
      const common = [detail, table, listRoot].map(element => bindSelect(element.querySelector("select"), {
        choices: [{ value: 1, label: "One" }, { value: "1", label: "String one" }]
      }));
      for (const select of common) own(() => select.dispose());
      common[0].setIndexes([2]);
      if (common[0].value() !== "1") throw new Error("Installed Select lost typed positional choice.");
      common[0].reset("clear");
      const group = bindChoiceGroup(detail.querySelector("fieldset"), { choices: [] });
      own(() => group.dispose());
      const form = bindForm(detail, { rows }); own(() => form.dispose());
      const grid = bindGrid(table, { rows }); own(() => grid.dispose());
      const list = bindList(listRoot, { rows, render: { summary(value) {
        const strong = document.createElement("strong"); strong.textContent = String(value); return strong;
      } } }); own(() => list.dispose());
      return { init() {
        const id = rows.entries()[0].id; form.bind(id);
        common[0].appendChoices([{ value: true, label: "Added" }]);
        common[0].removeChoices(true);
        if (common[0].indexes().length !== 1 || common[0].value() !== false) throw new Error("Installed Select did not preserve the row-local choice.");
        group.appendChoices([{ value: "web", label: "Web" }]); group.removeChoices("web");
        if (group.indexes()[0] !== 0 || group.value()[0] !== "email") throw new Error("Installed choice group lost its selected row choice.");
        const initial = { typed: common[0].value(), choices: [detail, table, listRoot].map(element => element.querySelectorAll('fieldset input').length),
          shown: listRoot.querySelector("strong").textContent, readOnly: listRoot.querySelector('input[data-field="active"]').disabled };
        let changes = 0; const stop = rows.subscribe(event => { if (event.type === "set") changes++; });
        detail.querySelector('input[data-field="active"]').click(); stop();
        const coded = { raw: rows.get(id).value.active, updates: changes,
          checked: [detail, table, listRoot].map(element => element.querySelector('input[data-field="active"]').checked) };
        rows.set(id, "codes", { ...rows.get(id).value.codes, channels: [] });
        const empty = { inputs: [detail, table, listRoot].map(element => element.querySelectorAll('fieldset input').length),
          valid: [form.validate().valid, grid.validate().valid, list.validate().valid], raw: rows.get(id).value.channels };
        rows.set(id, "codes", { ...rows.get(id).value.codes, channels: [{ code: "email", label: "Email" }] });
        const restored = [detail, table, listRoot].map(element => ({ count: element.querySelectorAll('fieldset input').length,
          selected: element.querySelector('fieldset input').checked }));
        result = { initial, coded, empty, restored, defaultCode: form.defaults().active };
      } };
    }
  });
  try { await page.ready; }
  finally { await page.dispose(); }
  result.closed = host.childElementCount === 0; host.remove(); return result;
};
