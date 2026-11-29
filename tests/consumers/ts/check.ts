import { FrameworkError } from "@bbalganjjm/natural_js";
import { createHtmlInspector, mountPage } from "@bbalganjjm/natural_js/page";
import type { PageAdvice, PageContext, PageDefinition, PageHandle } from "@bbalganjjm/natural_js/page";
import { createRows } from "@bbalganjjm/natural_js/data";
import type { RowId, RowSnapshot, RowState, Rows, RowStatus, RowsEvent, Snapshot } from "@bbalganjjm/natural_js/data";
import { createCommunicator } from "@bbalganjjm/natural_js/comm";
import type { Communicator, RequestOptions } from "@bbalganjjm/natural_js/comm";
import { createRules, createInputMask, bindButton, bindForm, bindGrid, bindList, bindSelect, bindChoiceGroup, bindPagination, bindMessage, bindDialog, bindPopup, openAlert, openPopup, bindTabs, bindTree, bindDatePicker, bindNotify, bindDocuments } from "@bbalganjjm/natural_js/ui";
import type { AlertHandle, ButtonHandle, ChoiceGroupHandle, DialogHandle, MessageHandle } from "@bbalganjjm/natural_js/ui";
import type { FormHandle, GridColumn, GridHandle, GridBindResult, GridIdsChange, GridRowScope, GridCheckState, GridFilterChoice, ListHandle, PageRequest, PageState, SelectValue, SelectChoice, PopupHandle, TabHandle, TreeHandle, DatePickerHandle, NotifyHandle, DocumentHandle, ValidationResult } from "@bbalganjjm/natural_js/ui";
import type { FieldRules, FormBindContext, ValueBindContext, SourceBindContext, FormOptions, RuleContext, RuleSet } from "@bbalganjjm/natural_js/ui";
// @ts-expect-error Use the common ValueBindContext; the Form-only name was removed.
import type { FormValueContext } from "@bbalganjjm/natural_js/ui";

interface Employee {
  name: string;
  options?: { value: string }[];
}

export function connectReceivedSource(root: HTMLFormElement, received: readonly {
  name: string; hidden: { amount: string; enabled: string; details: readonly { count: string }[] };
}[]) {
  const rows = createRows(received.map(row => ({ ...row, hidden: { ...row.hidden,
    amount: Number(row.hidden.amount), enabled: row.hidden.enabled === "true",
    details: row.hidden.details.map(detail => ({ ...detail, count: Number(detail.count) }))
  } })));
  const whole: [string, unknown][][] = [];
  const form = bindForm(root, { rows,
    beforeBind({ row }) { whole.push(Object.entries(row.value)); },
    onBind({ row }) { whole.push(Object.entries(row.value)); }
  });
  const stop = rows.subscribe(event => {
    const amount: number | undefined = rows.entries()[0]?.value.hidden.amount;
    const enabled: boolean | undefined = rows.entries()[0]?.value.hidden.enabled;
    void [event, amount, enabled];
  });
  const first = rows.entries()[0];
  if (first) form.bind(first.id);
  return { rows, form, whole, dispose() { stop(); form.dispose(); rows.dispose(); } };
}

export function connectValueBindings(formRoot: HTMLElement, gridRoot: HTMLTableElement,
  listRoot: HTMLUListElement, rows: Rows<Employee>) {
  const shared = {
    beforeBindValue(value: unknown, context: ValueBindContext) {
      const id: RowId = context.rowId;
      const phase: "bind" | "val" = context.phase;
      void [id, phase];
      if (context.field === "name") return String(value).toUpperCase();
    },
    onBindValue(value: unknown, context: ValueBindContext) { void [value, context.element]; }
  };
  const form = bindForm(formRoot, { rows, ...shared });
  const grid = bindGrid(gridRoot, { rows, ...shared });
  const list = bindList(listRoot, { rows, ...shared });
  const refreshed: void = list.refresh();
  void refreshed;
  return { form, grid, list };
}

export function connectPresetForm(root: HTMLElement, rows: Rows<Employee>): FormHandle<Employee> {
  const shared = Object.freeze<FormOptions<Employee>>({
    autoValidate: false,
    rules: { fields: { name: { validate: [["required"]] } } }
  });
  const local: FormOptions<Employee> = {
    ...shared,
    rows,
    autoValidate: true,
    onBind({ row }) { const name: string = row.value.name; void name; }
  };
  return bindForm(root, local);
}

export function receiveEmployees(rows: Rows<Employee>, states: readonly RowState<Employee>[]) {
  const replaced: void = rows.replaceState(states);
  const appended: readonly RowId[] = rows.appendState(states);
  const payload: { name: string; rowStatus: Exclude<RowStatus, "clean"> }[] = rows.changes().map(change => ({
    name: change.value.name, rowStatus: change.status
  }));
  void replaced;
  return { appended, payload };
}

class EmployeePageController {
  constructor(readonly context: PageContext<Employee, string>) {}
  init() { this.context.output(this.context.input.name); }
}

interface EmployeePageInput extends Employee {
  caller: { accept(value: string): void };
  opener: HTMLButtonElement;
  parent: { key: string; signal: AbortSignal };
  request: { method: "GET"; zero: 0; enabled: false; empty: null };
  context: { locale: string; scope: string };
}

const htmlCommunicator = createCommunicator();
const inspectEmployee = createHtmlInspector({
  rules: ["unscoped-query", { name: "employee-marker", run({ html, url, signal, exclude }, report) {
    const marker = "data-employee";
    const offset = html.indexOf(marker);
    if (offset >= 0 && url !== undefined && !signal?.aborted && !exclude.includes(marker)) {
      report({ severity: "Minor", message: "Employee markup", offset, length: marker.length });
    }
  } }],
  onFinding({ severity, line, text, url }) {
    if (severity === "Blocker") throw new Error(`${url ?? "view"}:${line} ${text}`);
  }
});
export const definition = {
  view: new URL("./employee.html", import.meta.url),
  loadHtml: (url: URL, signal: AbortSignal): Promise<string> =>
    htmlCommunicator.request<string>({ url, signal, decode: response => response.text() }),
  inspectHtml: inspectEmployee,
  controller(context) { return new EmployeePageController(context); }
} satisfies PageDefinition<Employee, string>;

export const invalidHtmlDefinition = {
  ...definition,
  // @ts-expect-error An HTML loader must return text, not a native Response.
  loadHtml: async () => new Response("")
} satisfies PageDefinition<Employee, string>;

export function mountEmployees(host: HTMLElement) {
  const input: EmployeePageInput = { name: "Kim", caller: { accept(value) { value.toUpperCase(); } },
    opener: document.createElement("button"), parent: { key: "employees", signal: new AbortController().signal },
    request: { method: "GET", zero: 0, enabled: false, empty: null }, context: { locale: "en_US", scope: "employees" } };
  const childDefinition = { ...definition, controller(context: PageContext<EmployeePageInput, string>) {
    if (!context.input.parent.signal.aborted) context.input.caller.accept(context.input.context.scope);
    context.own(() => context.input.opener.removeAttribute("aria-busy"));
    return new EmployeePageController(context);
  } } satisfies PageDefinition<EmployeePageInput, string>;
  const page = mountPage(host, childDefinition, input);
  page.onOutput(value => input.caller.accept(value.toUpperCase()));
  return page;
}

export function editEmployees(): Rows<Employee> {
  const rows = createRows<Employee>([{ name: "Kim", options: [{ value: "A" }] }]);
  const id = rows.entries()[0].id;
  rows.set(id, "options", [{ value: "B" }]);
  const applied: void = rows.setMany([{ id, values: { name: "Lee", options: [{ value: "C" }] } }]);
  void applied;
  return rows;
}

export function namesOfValidRows(rows: Rows<Employee>, form: FormHandle<Employee>): string[] {
  const names: string[] = [];
  for (const row of rows.entries()) {
    const result = form.validate(row.id);
    if (!result.valid) {
      throw new FrameworkError({
        code: "INVALID_EMPLOYEE",
        api: "namesOfValidRows",
        message: "The employee form is invalid.",
        detail: { id: row.id }
      });
    }
    names.push(row.value.name);
  }
  return names;
}

export function orderEmployees(rows: Rows<Employee>, source: RowId, before?: RowId): RowId {
  const inserted: RowId = rows.add({ name: "Inserted" }, before);
  const moved: void = rows.move(source, inserted);
  const copied: RowId = rows.copy(source, before);
  void moved;
  return copied;
}

export function loadEmployees(comm: Communicator = createCommunicator({
  baseURL: new URL("https://example.test/api/"),
  prepare: request => request,
  after: response => response
})): Promise<Employee[]> {
  return comm.request<Employee[]>({ url: "employees", method: "GET" });
}

export async function searchEmployees(comm: Communicator, query: string,
  lifecycle: { pending: number; completed: number }): Promise<Employee[]> {
  lifecycle.pending++;
  try {
    const options: RequestOptions<Employee[]> = {
      url: "employees", method: "POST", json: { query: query.trim() },
      decode: async response => await response.json() as Employee[]
    };
    return await comm.request(options);
  } catch (cause) {
    if (cause instanceof FrameworkError && cause.code === "REQUEST_HTTP" && cause.detail?.status === 503) return [];
    throw cause;
  } finally { lifecycle.pending--; lifecycle.completed++; }
}

export async function loadEmployeeWithSender(send: (request: Request) => Promise<Response>): Promise<Employee[]> {
  const comm: Communicator = createCommunicator({ send });
  const options: RequestOptions<Employee[]> = { url: "https://example.test/employees" };
  return await comm.request(options);
}
// @ts-expect-error A custom sender must return a Promise of a Response.
createCommunicator({ send: () => new Response("[]") });

export function connectEditor(root: HTMLFormElement, table: HTMLTableElement, rows: Rows<Employee>, scrollRoot?: HTMLElement) {
  const nameRules: FieldRules = { validate: [["minlength", 2]] };
  const policy = { locale: "en_US", messages: { minlength: "At least {0}." } };
  const rules = { fields: { name: nameRules }, locale: () => policy.locale, messages: () => policy.messages } satisfies RuleSet;
  const fixedRules: RuleSet = { locale: policy.locale, messages: policy.messages }; void fixedRules;
  const invalidPolicy = {
    // @ts-expect-error Locale providers are synchronous primitive-string functions.
    locale: async () => "en_US",
    // @ts-expect-error Message providers are synchronous whole-map functions.
    messages: async () => ({ required: "Async" })
  } satisfies RuleSet; void invalidPolicy;
  const bindings: FormBindContext<Employee>[] = [];
  const form = bindForm(root, { rows, rules, autoValidate: false,
    beforeBind(context) {
      const row: RowSnapshot<Employee> = context.row;
      const event: RowsEvent | null = context.event;
      const element: HTMLElement = context.root;
      void row; void event; void element;
    },
    onBind: context => { bindings.push(context); }
  });
  const refreshed: void = form.refresh(["name"]);
  form.refresh();
  const defaults: Record<string, unknown> = form.defaults();
  const unbound: void = form.unbind();
  const rescanned: void = form.rescan();
  void defaults; void unbound; void rescanned;
  void refreshed;
  const columns: readonly GridColumn[] = [{ key: "person", width: 180, pinned: true }, { key: "choice", width: 120 }];
  const columnChanges: { columns: readonly GridColumn[]; event: Event | null }[] = [];
  const selectionChanges: GridIdsChange[] = [];
  const checkChanges: GridIdsChange[] = [];
  const pastes: ValidationResult[] = [];
  const grid: GridHandle<Employee> = bindGrid(table, {
    rows, rules, autoValidate: false, columns, initialPage: { page: 1, size: 5 }, onSelect: ({ id }) => form.bind(id),
    viewport: scrollRoot ? { root: scrollRoot, estimate: 48, overscan: 3 } : undefined,
    paste: true, onPaste: result => pastes.push(result),
    multiple: true, toggleSelection: true, selectOnRowClick: true,
    canSelect: row => row.status !== "delete",
    canCheck: row => row.status !== "delete",
    beforeSelect: ({ id, row, event }) => {
      const selected: RowId | null = id;
      const snapshot: RowSnapshot<Employee> | null = row;
      const source: Event | null = event;
      void source;
      return selected === null || snapshot !== null;
    },
    beforeSelectionChange: change => { const input: GridIdsChange = change; return input.ids.length <= rows.entries().length; },
    onSelectionChange: change => { selectionChanges.push(change); },
    beforeCheckChange: change => { const input: GridIdsChange = change; return input.ids.length <= rows.entries().length; },
    onCheckChange: change => { checkChanges.push(change); },
    sorts: { person: (a, b) => a.name.localeCompare(b.name) },
    filters: { name: { value: row => row.name, label: value => String(value ?? "") } },
    onRowAction: ({ action, id, row, element, event }) => {
      const context: [string, RowId, RowSnapshot<Employee>, HTMLButtonElement, Event] =
        [action, id, row, element, event];
      void context;
    },
    onColumnsChange: change => columnChanges.push(change)
  });
  return { form, grid, bindings, columnChanges, selectionChanges, checkChanges, pastes };
}

export function connectNativeControls(root: HTMLFormElement, table: HTMLTableElement, scrollRoot: HTMLElement) {
  const rows = createRows<{
    assignment: { mode: string | null; tags: string[]; selected: SelectValue[];
      options: { label: string; code: SelectValue }[] };
    summary: string;
  }>([{ assignment: { mode: "office", tags: ["alpha"], selected: [11],
    options: [{ label: "Eleven", code: 11 }, { label: "False", code: false }, { label: "Empty", code: null }] }, summary: "Assignment" }]);
  const form = bindForm(root, { rows, render: { summary(value, context) {
    const id: RowId | null = context.rowId;
    void id;
    return context.element!.ownerDocument.createTextNode(String(value ?? ""));
  } } });
  const grid = bindGrid(table, { rows, checkMode: "single", validateOn: "manual", revealInvalid: true,
    viewport: { root: scrollRoot, estimate: 88 }, paste: true,
    render: { summary: value => value === null ? null : String(value) } });
  const id = rows.entries()[0].id;
  const result: ValidationResult = grid.paste('remote\t"[""alpha""]"\t[11,false,null]', { id, field: "assignment.mode" });
  const checkedWrite: void = grid.setChecked([id]);
  const selected: readonly SelectValue[] = rows.get(id)!.value.assignment.selected;
  void checkedWrite;
  return { rows, form, grid, result, selected };
}

export function connectRowLifecycle(table: HTMLTableElement, rows: Rows<Employee>) {
  const first = rows.entries()[0];
  const original: Snapshot<Employee> | undefined = first && rows.original(first.id);
  void original;
  const bindings: { event: RowsEvent | null; counts: readonly number[] }[] = [];
  const grid = bindGrid(table, {
    rows, statusFilter: ["clean", "insert", "update", "delete"],
    beforeRowBind(this: void, context) {
      const receiver: void = this; void receiver;
      const row: RowSnapshot<Employee> = context.row;
      const elements: readonly HTMLTableRowElement[] = context.elements;
      for (const element of elements) element.dataset.consumerRow = String(row.id);
      context.own(() => { for (const element of elements) delete element.dataset.consumerRow; });
    },
    onRowBind(this: void, context) {
      const receiver: void = this; void receiver;
      const element = context.elements[0];
      const onClick = () => { element.dataset.consumerStatus = context.row.status; };
      element.addEventListener("click", onClick);
      context.own(() => element.removeEventListener("click", onClick));
    },
    onBind(this: void, result) {
      const receiver: void = this; void receiver;
      bindings.push({ event: result.event, counts: [result.total, result.filtered, result.visible, result.mounted] });
    }
  });
  const all: readonly RowSnapshot<Employee>[] = rows.entries({ includeDeleted: true });
  const statuses: readonly RowStatus[] = grid.statusFilter();
  grid.setStatusFilter(["insert", "update", "delete"]);
  const defaults: Record<string, unknown> = grid.defaults();
  const employee: Employee = { name: typeof defaults.name === "string" ? defaults.name : "New employee" };
  const inserted: RowId = rows.add(employee);
  const loaded: readonly RowId[] = rows.append([{ name: "Loaded employee" }]);
  const refreshed: void = grid.refresh();
  void refreshed;
  return { grid, all, statuses, defaults, inserted, loaded, bindings };
}

export function pasteEmployees(grid: GridHandle<Employee>, id: RowId, text: string): ValidationResult {
  return grid.paste(text, { id, field: "name" });
}

export function revealEmployee(grid: GridHandle<Employee>, id: RowId): void {
  const applied: void = grid.reveal(id);
  const centered: void = grid.reveal(id, { block: "center" });
  const visible: readonly RowId[] = grid.rowIds("visible");
  const filtered: readonly RowId[] = grid.rowIds("filtered");
  const store: readonly RowId[] = grid.rowIds("store");
  void [applied, centered, visible, filtered, store];
}

export function connectGridGeometry(table: HTMLTableElement, root: HTMLElement,
  handle: HTMLButtonElement, rows: Rows<Employee>): GridHandle<Employee> {
  return bindGrid(table, { rows, viewport: { root, estimate: 48 },
    heightResize: { root, handle, min: 160, max: 800 } });
}

export function configureColumns(grid: GridHandle<Employee>, columns: readonly GridColumn[]): readonly GridColumn[] {
  const applied: void = grid.setColumns(columns);
  void applied;
  return grid.columns();
}

export function configureGridState(grid: GridHandle<Employee>, ids: readonly RowId[], scope: GridRowScope) {
  const selectedWrite: void = grid.setSelected(ids);
  const selected: readonly RowId[] = grid.selectedIds();
  const checkedWrite: void = grid.setChecked(ids);
  const checked: readonly RowId[] = grid.checkedIds();
  const allWrite: void = grid.checkAll(true, scope);
  const checkState: GridCheckState = grid.checkState(scope);
  const visible: GridCheckState = grid.checkState("visible");
  const filtered: GridCheckState = grid.checkState("filtered");
  const store: GridCheckState = grid.checkState("store");
  const filterWrite: void = grid.setColumnFilter("name", ["Kim", 1, false, null]);
  const values: readonly SelectValue[] | null = grid.columnFilter("name");
  const choices: readonly GridFilterChoice[] = grid.filterChoices("name");
  const matching: readonly GridFilterChoice[] = grid.filterChoices("name", "kim");
  const clearFilter: void = grid.setColumnFilter("name", null);
  void [selectedWrite, checkedWrite, allWrite, filterWrite, clearFilter];
  return { selected, checked, checkState, visible, filtered, store, values, choices, matching };
}

type ProjectedEmployee = { id: string; name: string; note: null; profile: { team: string }; choices: { code: number }[] };
export function projectRawEmployeeChanges(rows: Rows<ProjectedEmployee>) {
  const first = rows.entries()[0]; if (!first) return [];
  const original: Snapshot<ProjectedEmployee> | undefined = rows.original(first.id);
  if (false) {
    // @ts-expect-error Nested snapshot fields are readonly.
    first.value.profile.team = "Bypass";
    // @ts-expect-error Snapshot arrays are readonly.
    first.value.choices.push({ code: 2 });
    // @ts-expect-error Original nested items are readonly.
    original!.choices[0].code = 2;
  }
  const requested = ["id", "name", "note", "profile", "choices"], extras = ["operation"];
  return rows.changes().map(({ status, value }) => {
    const record = { ...value, operation: status };
    return Object.fromEntries([...requested, ...extras].flatMap(key => {
      const item: unknown = Reflect.get(record, key); return item === undefined ? [] : [[key, item]];
    }));
  });
}

export function connectDeclaredSelectDefaults(roots: readonly HTMLSelectElement[]) {
  const choices: readonly SelectChoice<SelectValue>[] = Object.freeze([
    Object.freeze({ label: "Zero", value: 0 }), Object.freeze({ label: "False", value: false }),
    Object.freeze({ label: "Empty string", value: "" })
  ]);
  const declarations = Object.freeze([0, false, "", null].map(value => Object.freeze({ choices, value })));
  const handles = declarations.map((declaration, index) => bindSelect(roots[index], declaration));
  return { declarations, handles, values: handles.map(handle => handle.value()) };
}

export function connectListRowActions(root: HTMLUListElement, rows: Rows<Employee>,
  act: (id: RowId, name: string, event: Event) => void) {
  return bindList(root, { rows, onRowBind: function(this: void, context) {
    const id: RowId = context.row.id, name: string = context.row.value.name;
    const elements: readonly HTMLLIElement[] = context.elements;
    const click = (event: Event) => act(id, name, event);
    for (const element of elements) element.addEventListener("click", click);
    context.own(() => { for (const element of elements) element.removeEventListener("click", click); });
  } });
}

export function connectPageAction(element: HTMLButtonElement | HTMLAnchorElement, page: PageContext, click: (event: Event) => void) {
  const action: ButtonHandle = bindButton(element, { disabled: false,
    beforeCreate({ element: target, own }) {
      target.addEventListener("click", click);
      own(() => target.removeEventListener("click", click));
    },
    onCreate({ element: target, handle }) { handle.setDisabled(target.hasAttribute("data-action-disabled")); }
  });
  page.own(() => action.dispose());
  return { action, setAvailable(available: boolean) { action.setDisabled(!available); } };
}

export function connectDataUI(listRoot: HTMLUListElement, sizeRoot: HTMLSelectElement,
  pageRoot: HTMLElement, rows: Rows<Employee>) {
  const list = bindList(listRoot, { rows });
  const choices: SelectChoice<number>[] = [{ label: "Five", value: 5 }];
  const size = bindSelect(sizeRoot, { choices, value: 5 });
  const pagination = bindPagination(pageRoot, {
    state: { page: 1, size: 5, total: rows.entries().length },
    windowSize: 4,
    locale: () => "en-US",
    messages: () => ({ page: number => `Page ${number}`, status: (page, pages) => `${page} of ${pages}` }),
    onPage(request: PageRequest, event, navigation) {
      pageRoot.dataset.request = `${event.type}:${navigation.startIndex}-${navigation.endIndex}`;
      list.setPage(request);
      const state: PageState = list.page()!;
      pagination.set(state);
    }
  });
  return { list, size, pagination, navigation: pagination.navigation(),
    setWindowSize(windowSize: number) { pagination.set(pagination.state(), { windowSize }); } };
}

export function openEmployeePicker(dialog: HTMLDialogElement): PopupHandle<string> {
  return openPopup(dialog, definition, { name: "Kim" });
}

export function openEmployeeRemoval(dialog: HTMLDialogElement, page: PageContext, canRemove: () => boolean) {
  const alert: AlertHandle = openAlert(dialog, { message: "Remove this employee?",
    beforeClose({ action }) { return action !== "ok" || canRemove(); } });
  page.own(alert.dispose);
  return { alert, close: (): Promise<boolean> => alert.close(), confirmed: alert.result.then(result => result.action === "ok") };
}

export function bindEmployeeNotice(region: HTMLElement, block: HTMLFormElement, template: HTMLTemplateElement, page: PageContext) {
  const notice: MessageHandle = bindMessage(region, { block });
  page.own(notice.dispose);
  return { notice, show(account: string): () => void { return notice.show(["Check {0}", "Pending: {1}"], { values: [account, 0] }); },
    showDetails(): () => void { return notice.show(template, { timeout: 0 }); } };
}

export function bindEmployeeDetails(dialog: HTMLDialogElement, page: PageContext): DialogHandle {
  const details: DialogHandle = bindDialog(dialog, { modal: false, escape: true });
  page.own(details.dispose);
  details.show();
  return details;
}

export function bindEmployeePicker(dialog: HTMLDialogElement, opener: HTMLButtonElement, page: PageContext) {
  const picker: PageDefinition<{ department: number }, string> = {
    view: () => document.createElement("section"),
    controller({ root, input }) {
      return { init() { root.dataset.department = String(input.department); } };
    }
  };
  const popup = bindPopup(dialog, picker, {
    input: { department: 10 },
    preload: true,
    lifetime: "retain",
    openData: { query: "" },
    closeData: { source: "dismiss" },
    onLoad(root) { root.dataset.loaded = ""; },
    onOpen({ root, data, opener, signal, output, close }) {
      const query: string | undefined = data?.query;
      root.dataset.query = query ?? "";
      if (opener) root.dataset.opener = opener.tagName;
      root.querySelector("[data-pick]")?.addEventListener("click", () => output(query ?? "Kim"), { signal });
      root.querySelector("[data-dismiss]")?.addEventListener("click", () => { void close({ source: "dialog" }); }, { signal });
    },
    beforeClose({ reason }) { return reason !== "cancel"; },
    onClose({ reason }) { dialog.dataset.closeReason = reason; }
  });
  page.own(popup.dispose);
  const opening = popup.open({ data: { query: "Kim" }, opener });
  const result: Promise<string | undefined> = opening.result;
  return { popup, opening, result, close: () => opening.close({ source: "opener" }) };
}

export function connectTabs(root: HTMLElement): TabHandle {
  return bindTabs(root, {
    initial: "employees",
    pages: {
      employees: host => mountPage(host, definition, { name: "Kim" })
    }
  });
}

export async function connectTeamTabs(root: HTMLElement): Promise<TabHandle<{ team: string }>> {
  const tabs = bindTabs<{ team: string }>(root, {
    pages: {
      employees: { active: true, prepare: mount => mount(definition, { name: "Kim" }) },
      picker: {
        preload: true,
        lifetime: "recreate",
        prepare: mount => mount(definition, { name: "Lee" }),
        onOpen({ panel, data }) { panel.dataset.team = data?.team ?? ""; }
      }
    },
    suppressInitialActivate: true,
    onActivate({ button, data }) { button.dataset.team = data?.team ?? ""; }
  });
  await tabs.ready;
  await tabs.setDisabled("picker", false);
  tabs.reveal("picker");
  await tabs.select("picker", { team: "Engineering" });
  return tabs;
}


export function connectHierarchy(root: HTMLUListElement,
  rows: Rows<{ key: string; parent: string | null; label: string }>): TreeHandle {
  return bindTree(root, { rows, key: row => row.key, parent: row => row.parent });
}

export function connectLegacyHierarchy(root: HTMLOListElement,
  rows: Rows<{ code: string | number; parent: string | number | null; level: number; name: string; locked?: boolean }>): TreeHandle {
  const tree = bindTree(root, {
    rows, key: row => row.code, parent: row => row.level === 1 ? null : row.parent, folderSelectable: false,
    checkDisabled: row => row.locked === true,
    onCheck({ id, row, element, index, checked, event, checkedLeafIds }) {
      const rowId: RowId = id;
      const leaves: readonly RowId[] = checkedLeafIds;
      const item: HTMLLIElement = element;
      const origin: Event | null = event;
      item.dataset.checked = `${rowId}:${index}:${row.value.name}:${checked}:${leaves.length}:${origin?.type ?? "api"}`;
    },
    onActivate({ id, row, element, index, event }) {
      const rowId: RowId = id;
      element.dataset.activation = `${rowId}:${index}:${row.value.name}:${event?.type ?? "api"}`;
    }
  });
  tree.expandAll();
  tree.selectKey("7");
  const key: string | number | null = tree.selectedKey();
  tree.selectKey(key);
  const id = tree.selected();
  if (id !== null) {
    tree.setChecked(id, !tree.checkState(id).checked);
    const state: { checked: boolean; indeterminate: boolean; disabled: boolean } = tree.checkState(id);
    root.dataset.mixed = String(state.indeterminate);
  }
  const all: readonly RowId[] = tree.checkedIds("all");
  const leaves: readonly RowId[] = tree.checkedIds("leaves");
  root.dataset.checkCount = `${all.length}:${leaves.length}`;
  tree.collapseAll({ openFirstRoot: true });
  return tree;
}

export function connectCalendar(root: HTMLElement): DatePickerHandle {
  const picker = bindDatePicker(root, { value: "2026-10-05", min: "2026-01-01", max: "2026-12-31" });
  picker.setValue(null);
  return picker;
}

export function connectMonthCalendar(root: HTMLElement): DatePickerHandle {
  const picker = bindDatePicker(root, {
    mode: "month", value: "2026-10", min: "2026-01", max: "2026-12",
    onPeriodChange({ previous, current, event }) {
      const origin: Event = event;
      const interval: [string, string] = [previous, current];
      root.dataset.period = interval.join("/") + "/" + origin.type;
    }
  });
  picker.setValue("2026-11");
  return picker;
}

export function connectDateEditors(roots: {
  form: HTMLElement; grid: HTMLTableElement; list: HTMLUListElement | HTMLOListElement;
}, dialogs: { form: HTMLDialogElement; grid: HTMLDialogElement; list: HTMLDialogElement },
rows: Rows<{ profile: { date: string } }>) {
  const form = bindForm(roots.form, { rows, dateEditor: {
    dialog: dialogs.form, locale: "en-US", openOnFocus: true, updateOnPeriod: "month",
    onPeriodChange({ input, rowId, previous, current, event }) {
      const id: RowId | null = rowId;
      const range: [string, string] = [previous, current];
      input.dataset.period = range.join("/") + "/" + id + "/" + event.type;
    },
    onSelect({ input, field, rowId, event, value }) {
      const control: HTMLInputElement = input;
      const id: RowId | null = rowId;
      const selected: string = value;
      control.dataset.selection = `${field}:${id}:${event.type}:${selected}`;
    }
  } });
  const grid = bindGrid(roots.grid, { rows, dateEditor: {
    dialog: dialogs.grid, weekStartsOn: 1,
    beforeShow({ input, field, rowId, event }) {
      const origin: Event = event;
      input.dataset.dateTrigger = origin.type;
      return field === "profile.date" && rowId !== null;
    }
  } });
  const list = bindList(roots.list, { rows, editable: true, dateEditor: {
    dialog: dialogs.list,
    onHide({ reason, input }) {
      const cause: "select" | "cancel" | "request" | "external" = reason;
      input.dataset.closed = cause;
    }
  } });
  return { form, grid, list };
}

export function connectShell(notifyRoot: HTMLElement, documentRoot: HTMLElement): {
  notifications: NotifyHandle; documents: DocumentHandle;
} {
  const notifications = bindNotify(notifyRoot);
  const documents = bindDocuments(documentRoot, { beforeClose: async key => key !== "locked" });
  void documents.open("employee", {
    title: "Employee", page: host => mountPage(host, definition, { name: "Kim" })
  });
  const dismiss = notifications.show("Opened employee.");
  dismiss();
  const content = notifyRoot.ownerDocument.createElement("template");
  content.innerHTML = "<strong>Employee details changed.</strong>";
  const dismissRich = notifications.show(content, {
    urgent: true, timeout: 7000,
    action: { run({ element, event, dismiss }) {
      const button: HTMLButtonElement = element;
      const activation: MouseEvent = event;
      button.dataset.activation = activation.type;
      dismiss();
    } }
  });
  const dismissLink: () => void = notifications.show("Open workspace.", { action: { href: "#workspace" } });
  dismissRich();
  dismissLink();
  return { notifications, documents };
}

export function connectProgressive(table: HTMLTableElement, rows: Rows<Employee>) {
  const grid = bindGrid(table, { rows, progressive: { size: 100, delay: 0 },
    onBind(result) { const bound: GridBindResult = result; void bound.available; } });
  const pending: Promise<GridBindResult> = grid.whenBound();
  const continued: Promise<GridBindResult> = grid.renderMore();
  const stopped: GridBindResult = grid.cancelBinding();
  void [pending, continued, stopped.first, stopped.last];
  return grid;
}

export function connectProgressiveList(root: HTMLOListElement, scrollRoot: HTMLElement, resize: HTMLButtonElement, rows: Rows<Employee>) {
  const list: ListHandle<Employee> = bindList(root, { rows, progressive: { size: 40, delay: 0 },
    scroll: { root: scrollRoot, auto: false, contain: true }, heightResize: { root: scrollRoot, handle: resize, min: 160, max: 480 },
    appendScroll: true, addScroll: true, selectScroll: true, checkScroll: true, validateScroll: true,
    onBind(result: GridBindResult) { root.dataset.available = String(result.available); } });
  const pending: Promise<GridBindResult> = list.whenBound();
  const continued: Promise<GridBindResult> = list.renderMore();
  const stopped: GridBindResult = list.cancelBinding();
  const reveal = (id: RowId): boolean => list.reveal(id, { block: "center" });
  return { list, pending, continued, stopped, reveal };
}

export function connectRowChoices(root: HTMLFormElement, rows: Rows<{
  assignment: { choices: { meta: { label: string }; code: string | number | boolean | null }[];
    chosen: string | number | boolean | null; selected: (string | number | boolean | null)[] };
}>) {
  const form = bindForm(root, { rows, autoValidate: false });
  form.bind(rows.entries()[0].id);
  const result: ValidationResult = form.validate();
  return { form, result, raw: form.read() };
}

export function connectFormValues(root: HTMLFormElement, rows: Rows<Employee>) {
  return bindForm(root, { rows,
    beforeBindValue(value, context: ValueBindContext) {
      const rule: RuleContext = context;
      const id: RowId = context.rowId;
      const phase: "bind" | "val" = context.phase;
      const element: HTMLElement = context.element;
      void [rule, id, phase, element];
      if (context.field === "name") return String(value).toUpperCase();
    },
    onBindValue(value, context) {
      const sameContext: ValueBindContext = context;
      void [value, sameContext];
    }
  });
}

export function connectLocalFormats(root: HTMLElement) {
  const form = bindForm(root, { rules: { fields: { amount: { format: [["commas"]] } } }, parse: { amount: Number } });
  form.bind(null);
  const raw: Record<string, unknown> = form.read();
  const validation: ValidationResult = form.validate();
  return { form, raw, validation };
}

export function connectChoiceGroups(root: HTMLFormElement, genderRoot: HTMLFieldSetElement, fruitRoot: HTMLFieldSetElement) {
  const rows = createRows<{ gender: string | null; fruits: readonly string[] }>([{ gender: "female", fruits: ["apple"] }]);
  const gender: ChoiceGroupHandle = bindChoiceGroup(genderRoot, { choices: [{ value: "female", label: "Female" }], value: null });
  const fruit = bindChoiceGroup(fruitRoot, { choices: [{ value: "apple", label: "Apple" }], value: [] });
  const current = fruit.value();
  if (current !== null && typeof current !== "string") {
    const values: readonly string[] = current;
    rows.set(rows.entries()[0].id, "fruits", values);
  }
  if (false) {
    // @ts-expect-error Generated choices require string codes.
    fruit.setChoices([{ value: 1, label: "One" }]);
    // @ts-expect-error Checkbox selections cannot contain null entries.
    fruit.setValue([null]);
  }
  const form = bindForm(root, { rows }); form.bind(rows.entries()[0].id);
  fruit.setChoices([{ value: "apple", label: "Apple again" }]);
  return { rows, form, gender, fruit, dispose() { form.dispose(); fruit.dispose(); gender.dispose(); rows.dispose(); } };
}

export function connectPreparedEmployeePage(host: HTMLElement, view: () => HTMLElement, comm: Communicator) {
  const advice: readonly PageAdvice[] = [{
    match: (path, _owner, page) => /^actions\.(?:search)$/.test(path) && page.root.matches("form"),
    wrap: proceed => (...args) => {
      const query = args[0];
      return proceed(typeof query === "string" ? query.trim() : query, ...args.slice(1));
    }
  }];
  return mountPage(host, {
    view, advice,
    controller({ root, signal, own }) {
      let rows: Rows<{ name: string }> | undefined;
      const actions = { async search(name: string): Promise<boolean> {
        signal.throwIfAborted();
        if (!rows) throw new Error("Employee bindings are not ready.");
        rows.set(rows.entries()[0].id, "name", name);
        return true;
      } };
      return {
        actions,
        async init() {
          const initial = await comm.request<{ name: string }[]>({ url: "https://example.test/employees", signal });
          signal.throwIfAborted();
          rows = createRows(initial); const current = rows; own(() => current.dispose());
          const form = bindForm(root, { rows }); own(() => form.dispose());
          form.bind(rows.entries()[0]?.id ?? null);
          const result: boolean = await actions.search(" Grace ");
          void result;
        }
      };
    }
  });
}

const invalidAsyncMatch: PageAdvice = {
  // @ts-expect-error Advice selection must return a boolean synchronously.
  match: async () => true,
  wrap: proceed => (...args) => proceed(...args)
};
const invalidAsyncWrap: PageAdvice = {
  match: () => true,
  // @ts-expect-error The wrapper factory must return a function synchronously.
  wrap: async proceed => proceed
};
void invalidAsyncMatch; void invalidAsyncWrap;

export function connectPreparedCreation(root: HTMLFormElement) {
  interface EnteredEmployee { name: string; amount: number; detail?: { label: string } }
  const rows = createRows<EnteredEmployee>([{ name: "Received", amount: 1200, detail: { label: "Original" } }]);
  const id = rows.entries()[0].id, checkpoint: Snapshot<EnteredEmployee> = rows.get(id)!.value;
  const form = bindForm(root, { rows, parse: { amount: Number } });
  form.bind(id);
  const candidate = form.prepare();
  const validation: ValidationResult = candidate;
  if (candidate.values !== null) {
    const { name, amount } = candidate.values;
    if (typeof name === "string" && typeof amount === "number" && Number.isFinite(amount)) {
      const complete: EnteredEmployee = { name, amount };
      rows.add(complete);
    }
  }
  rows.restore(id, checkpoint);
  if (false) {
    // @ts-expect-error A restoration requires a complete business value.
    rows.restore(id, { amount: 0 });
  }
  return { rows, form, checkpoint, validation };
}

export function connectSourceObservers(formRoot: HTMLFormElement, tableRoot: HTMLTableElement, listRoot: HTMLUListElement) {
  interface SourceEmployee { audit: { token: string }; profile: { name: string }; chosen: number | null; choices: { label: string; code: number }[] }
  const rows = createRows<SourceEmployee>([{ audit: { token: "A" }, profile: { name: "Ada" }, chosen: 1, choices: [{ label: "One", code: 1 }] }]);
  const seen: SourceBindContext<SourceEmployee>[] = [];
  function beforeSourceBind(value: unknown, context: SourceBindContext<SourceEmployee>) {
    const token: string = context.row.value.audit.token, root: HTMLElement = context.root;
    const elements: readonly HTMLElement[] = context.elements, phase: "bind" | "val" = context.phase, key: string = context.key;
    const source: Snapshot<SourceEmployee> = context.row.value;
    seen.push(context); void value; void token; void root; void elements; void phase; void key; void source;
    if (false) {
      // @ts-expect-error A source-only key has no fabricated primary element.
      context.element;
      // @ts-expect-error Source snapshots stay immutable.
      context.row.value.profile.name = "Changed";
      // @ts-expect-error A context target list is readonly.
      context.elements.push(root);
    }
    return false;
  }
  const shared = { beforeSourceBind, onSourceBind: beforeSourceBind };
  const options: FormOptions<SourceEmployee> = { rows, ...shared };
  const form = bindForm(formRoot, options), grid = bindGrid(tableRoot, { rows, ...shared }), list = bindList(listRoot, { rows, ...shared });
  form.bind(rows.entries()[0].id); form.refresh(["audit"]);
  if (false) {
    const invalid: FormOptions<SourceEmployee> = {
      rows,
      // @ts-expect-error Source callbacks must be functions.
      beforeSourceBind: 42
    };
    void invalid;
  }
  return { rows, form, grid, list, seen };
}

export function connectRuleMasks(root: HTMLFormElement) {
  const fields: NonNullable<RuleSet["fields"]> = { name: { validate: [["required"], ["minlength", 5]] } };
  let width = 2;
  const rules = createRules({ fields: {
    total: { format: [["commas"]] }, name: { validate: [["required"], ["minlength", 5]] }, bytes: { validate: [["maxbyte", 2]] }
  }, byteWidth: () => width });
  const form = bindForm(root, { rules: { fields } });
  fields.name = { validate: [["required"], ["minlength", 8]] }; form.rescan();
  const report = rules.validate("Ada", { field: "name", values: { name: "Ada" }, rowId: null });
  const passing: readonly { readonly rule: string; readonly args: readonly unknown[]; readonly valid: boolean; readonly message: string | null }[] = report.checks;
  const mask = createInputMask({ kind: "numeric", pattern: "$#,##0.00", partial: true, rounding: "round" });
  const masked = mask.apply("1200.5", { deleting: false });
  const next: "#" | "@" | "~" | null = masked.next;
  const problems: readonly { readonly code: 1 | 2; readonly phase: "pattern" | "value"; readonly message: string }[] = masked.issues;
  if (false) {
    // @ts-expect-error Formatters must return synchronous text.
    createRules({ format: { asyncFormat: async value => value } });
    // @ts-expect-error Validators must return synchronous boolean or text.
    createRules({ validate: { asyncValidate: async () => true } });
    // @ts-expect-error Byte width providers return a synchronous number.
    createRules({ byteWidth: async () => 3 });
    // @ts-expect-error A standalone rule context needs the caller's field and values.
    rules.validate("Ada", { rowId: null });
    // @ts-expect-error Passing-check reports are readonly.
    report.checks.push({ rule: "required", args: [], valid: true, message: null });
    // @ts-expect-error Generic masks have no numeric rounding option.
    createInputMask({ kind: "generic", pattern: "#", rounding: "ceil" });
    // @ts-expect-error Mask patterns are required.
    createInputMask({ kind: "numeric" });
  }
  width = 3;
  return { form, passing, next, problems, bytes: rules.validate("한", { field: "bytes", values: {}, rowId: null }),
    total: rules.format(passing.length, { field: "total", values: {}, rowId: null }) };
}

export function connectSharedNativeControls(detail: HTMLElement, gridRoot: HTMLTableElement, listRoot: HTMLUListElement) {
  const rows = createRows([{ active: "Y", channels: ["email"], team: false,
    summary: "Raw", codes: { channels: [{ code: "email", label: "Email" }], teams: [{ code: false, label: "No team" }] } }]);
  const common = bindSelect<number>(detail.querySelector<HTMLSelectElement>("select")!, { choices: [{ value: 1, label: "One" }] });
  common.setIndexes([0]);
  common.reset("clear");
  const form = bindForm(detail, { rows });
  common.appendChoices([{ value: 2, label: "Two" }]);
  common.removeChoices(2);
  const indexes: readonly number[] = common.indexes();
  const grid = bindGrid(gridRoot, { rows });
  const list = bindList(listRoot, { rows, render: { summary(value, context) {
    const field: string = context.field, id: RowId | null = context.rowId;
    const strong = document.createElement("strong"); void [field, id]; strong.textContent = String(value); return strong;
  } } });
  const current: SelectValue | readonly SelectValue[] = common.value();
  const hasBoolean: boolean = common.value() === false;
  const nativeCode: unknown = form.defaults().active;
  const first = rows.entries()[0];
  rows.set(first.id, "codes", { channels: [], teams: first.value.codes.teams.map(team => ({ ...team })) });
  return { current, hasBoolean, nativeCode, indexes, form, grid, list, dispose() { list.dispose(); grid.dispose(); form.dispose(); common.dispose(); rows.dispose(); } };
}

export function connectEditableList(root: HTMLUListElement, master?: HTMLInputElement) {
  const rows = createRows([{ line: { quantity: 1, code: "A" } }]);
  const list: ListHandle<{ line: { quantity: number; code: string } }> = bindList(root, {
    rows, editable: true, revealInvalid: true, parse: { "line.quantity": Number }, multiple: true,
    checkMode: "single", checkAllControls: master ? [master] : [],
    addSelect: true,
    onBind(result: GridBindResult) { root.dataset.bound = String(result.visible); },
    onRowAction({ id, row, element }) { element.dataset.inspected = `${id}:${row.value.line.code}`; },
    canSelect: row => row.value.line.quantity > 0,
    beforeCheckChange: (change: GridIdsChange) => change.ids.length <= 1
  });
  const id = rows.entries()[0].id;
  const quantity: number = list.value(id).line.quantity;
  if (list.reveal(id)) list.update(id, ["line.quantity"]);
  list.select(id);
  const active: RowId | null = list.selected();
  const visible: readonly RowId[] = list.rowIds("visible");
  list.setSelected(visible);
  list.setChecked(list.selectedIds().slice(0, 1));
  list.checkAll(false, "filtered");
  const checked: readonly RowId[] = list.checkedIds();
  const checkState: GridCheckState = list.checkState("store");
  const defaults: Record<string, unknown> = list.defaults();
  const added: RowId = list.add({ line: { quantity, code: "B" } }, null);
  return { list, quantity, active, checked, checkState, defaults, added, prepared: list.rowForm(id)?.prepare(), rowValid: list.rowForm(id)?.validate().valid };
}

type ReportTab = "summary" | "activity";
type ReportMetadata = { reportId: number; tab?: ReportTab };
type ReportInput = { caller: DocumentHandle<ReportMetadata>; reportId: number };

export async function connectSingleReport(root: HTMLElement, definition: PageDefinition<ReportInput, ReportTab>) {
  const shell = bindDocuments<ReportMetadata>(root, { mode: "sdi", beforeActivate({ document, signal }) {
    return !signal.aborted && (document.data?.reportId ?? 0) > 0;
  }, onActivate({ caller, document, reason, source }) {
    root.dataset.route = `${caller.selected()}:${document.key}:${reason}:${source}`;
  } });
  await shell.open("report", { title: "Report", data: { reportId: 7 }, prepare(mount, _host, { caller, document }) {
    const reportId: number = document.data?.reportId ?? 0;
    const page: PageHandle<ReportTab> = mount(definition, { caller, reportId });
    page.onOutput(tab => caller.update(document.key, { data: { reportId, tab } }));
    return page;
  } }, { source: "menu" });
  const selectedTab: ReportTab | undefined = shell.metadata("report").data?.tab;
  return { shell, selectedTab };
}

export async function closeOtherDocuments(shell: DocumentHandle): Promise<readonly string[]> {
  const result = await shell.closeAll({ keepActive: true });
  const closed: readonly string[] = result.closed;
  const refused: readonly string[] = result.refused;
  return [...closed, ...refused];
}

export async function connectDocumentRequests(root: HTMLElement) {
  const comm = createCommunicator({ send: async () => new Response("12") });
  const shell = bindDocuments<{ limit: number }>(root, { mode: "sdi", requestProgress: {
    exclude({ key, url }) { return key === null && url.endsWith("/health"); },
    onChange(progress, event) {
      root.dataset.pending = String(progress.pending);
      if (event.phase === "error") {
        const cause: unknown = event.cause;
        if (cause instanceof Error) root.dataset.failure = cause.message;
      }
    }
  } });
  await shell.open("report", { title: "Report", data: { limit: 20 }, prepare(mount, _host, { document, request }) {
    return mount({ view: () => root.ownerDocument.createElement("article"), controller({ root, signal }) {
      return { async init() {
        const value: number = await request(comm, { url: "https://requests.test/report", signal,
          decode: async response => Number(await response.text()) });
        root.textContent = String(Math.min(document.data?.limit ?? 0, value));
      } };
    } });
  } });
  const health: Promise<string> = shell.request(comm, { url: "https://requests.test/health", decode: response => response.text() });
  return { shell, health };
}

export function connectPastePolicy(table: HTMLTableElement, rows: Rows<Employee>) {
  const grid = bindGrid(table, { rows, paste: true, pasteValidation: "integrity" });
  // @ts-expect-error Paste policy accepts only full or integrity.
  bindGrid(table, { rows, pasteValidation: false });
  return grid.validate("changed");
}
