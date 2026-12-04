// SPDX-License-Identifier: Apache-2.0
import type { RowId, RowSnapshot, RowStatus, Rows, RowsEvent, Snapshot } from "../data/index.js";
import { rowBatchEvents } from "../data/row-batch-events.js";
import { FrameworkError } from "../internal/framework-error.js";
import { sameJson } from "../internal/same-json.js";
import { parsePath, readPath, writePath } from "./field-path.js";
import { createRuleRunner } from "./rules.js";
import { createRowRules } from "./row-rules.js";
import type { RowRuleSource } from "./row-rules.js";
import { renderRowOptions, rowOptionAvailable, rowOptions, selectRowOptions } from "./row-options.js";
import { claimSelect, getSelect } from "./select-owner.js";
import type { SelectCatalog } from "./select-owner.js";
import type { RowOptionValue } from "./row-options.js";
import { captureChoiceGroup, choiceGroupChoices, choiceGroupOptions, choiceGroupRequired, mountChoiceGroup } from "./choice-group.js";
import { checkGroupValue, claimChoiceGroup } from "./choice-group-owner.js";
import type { ChoiceGroupBinding } from "./choice-group-owner.js";
import { bindGridColumns } from "./grid-columns.js";
import { createRowSelection } from "./grid-selection.js";
import { createGridFilters } from "./grid-filters.js";
import { bindSelect } from "./select.js";
import { bindDateEditor } from "./date-editor.js";
import type { DateEditorOptions, DateEditorTarget } from "./date-editor.js";
import { focusVisible, restoreAttributes } from "./dom-state.js";
import { readClipboard } from "./grid-paste.js";
import { createGridViewport, validateGridViewport } from "./grid-viewport.js";
import { compileGridBody } from "./grid-row-blocks.js";
import { captureCheckboxValues, display, displayField, fieldValue, nativeMessage, interactiveContent, disabled as controlDisabled, textLengthControl } from "./native-control.js";
import { fieldRenderers, renderField } from "./field-render.js";
import { createNativeDefaults } from "./native-defaults.js";
import { drainAsyncParse } from "./parse-input.js";
import { createValueBinding } from "./value-binding.js";
import type { ValueProjection } from "./value-binding.js";
import { createRowHooks } from "./grid-hooks.js";
import { bindGridHeight, validateGridHeight } from "./grid-height.js";
import type { RowBinding } from "./grid-hooks.js";
import type { GridHeightOptions } from "./grid-height.js";
import type { RuleCall } from "./rules.js";
import type { FormatRule, GridBindResult, GridColumn, GridFilterChoice, GridHandle, GridIdsChange, GridRowScope, PageRequest, PageState, ParseInput, RuleContext, RuleSet, SelectHandle, SelectValue, SortIndicator, SourceBindContext, ValidateRule, ValidationIssue, ValidationResult, ValueBindContext } from "./index.js";

interface TextField {
  group?: ReturnType<typeof captureChoiceGroup>;
  index: number;
  indexes: number[];
  kind: "single" | "radio" | "checkbox";
  name: string;
  path: readonly string[];
  format: readonly RuleCall<FormatRule>[];
  validate: readonly RuleCall<ValidateRule>[];
  editable: boolean;
  checkbox: boolean;
  checkboxValues?: readonly [string, string];
}

interface SelectField {
  index: number;
  name?: string;
  validate: readonly RuleCall<ValidateRule>[];
  field?: readonly string[];
  options?: readonly string[];
  label?: readonly string[];
  value?: readonly string[];
  authored: readonly RowOptionValue[];
  typed: boolean;
  catalog?: SelectCatalog;
  multiple: boolean;
}

interface BoundText {
  group?: ChoiceGroupBinding;
  groupInvalid?: string | null;
  releaseGroup?: () => void;
  groupSource?: unknown;
  groupBound?: boolean;
  descriptor: TextField;
  element: HTMLElement;
  elements: HTMLElement[];
  invalids: (string | null)[];
  previous?: unknown;
  bound: boolean;
  projection?: ValueProjection;
}

interface BoundSelect {
  descriptor: SelectField;
  element: HTMLSelectElement;
  invalid: string | null;
  authoredNodes: Node[];
  authoredOptions: HTMLOptionElement[];
  rawByOption: Map<HTMLOptionElement, unknown>;
  optionSource?: unknown;
  optionsBound: boolean;
  previous?: unknown;
  selectedBound: boolean;
  projection?: ValueProjection;
  release: () => void;
}

interface RenderedRow<T> {
  id: RowId;
  elements: HTMLTableRowElement[];
  mergeCells: HTMLTableCellElement[];
  errors: Map<string, HTMLElement>;
  hasIssues: boolean;
  snapshot?: RowSnapshot<T>;
  acceptedSource?: RowSnapshot<T>;
  sourceVersion?: number;
  ruleSources: readonly RowRuleSource[];
  texts: BoundText[];
  selects: BoundSelect[];
  buttons: HTMLButtonElement[];
  buttonDisabled: boolean[];
  checks: HTMLInputElement[];
  checkDisabled: boolean[];
  controls: (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[];
  deletedDisabled?: boolean[];
  releaseColumns: () => void;
}

interface FieldDraft {
  entered: unknown;
  baseline: unknown;
  path: readonly string[];
}

interface Candidates {
  values: Readonly<Record<string, unknown>>;
  parsed: Map<string, unknown>;
  parseErrors: Map<string, string>;
}

let nextErrorId = 0;
let nextRadioName = 0;
const boundRoots = new WeakSet<HTMLTableElement>();

function gridError(code: string, message: string, detail?: Record<string, unknown>): FrameworkError {
  return new FrameworkError({ api: "bindGrid", code, message, detail });
}

function checkedPage(request: PageRequest | null): PageRequest | null {
  if (request === null) return null;
  if (!request || !Number.isSafeInteger(request.page) || request.page < 1 ||
      !Number.isSafeInteger(request.size) || request.size < 1) {
    throw gridError("GRID_PAGE", "Page and size must be positive integers.");
  }
  return { page: request.page, size: request.size };
}

const rowStatuses: readonly RowStatus[] = ["clean", "insert", "update", "delete"];
function checkedStatuses(values: readonly RowStatus[]): readonly RowStatus[] {
  if (!Array.isArray(values) || values.some(value => !rowStatuses.includes(value))) {
    throw gridError("GRID_STATUS", "Status filters need an array of clean, insert, update or delete.");
  }
  return Object.freeze(rowStatuses.filter(status => values.includes(status)));
}

function optionValues(value: unknown, descriptor: SelectField, rowId: RowId) {
  if (!descriptor.options) return [];
  return rowOptions(value, descriptor.options, descriptor.label!, descriptor.value!, field => {
    throw gridError("GRID_OPTIONS", "A row-local Select needs an array of options.", { rowId, field });
  });
}

export function bindGrid<T extends object>(root: HTMLTableElement, options: {
  rows: Rows<T>;
  statusFilter?: readonly RowStatus[];
  beforeBindValue?: (value: unknown, context: ValueBindContext) => unknown;
  onBindValue?: (value: unknown, context: ValueBindContext) => unknown;
  beforeSourceBind?: (value: unknown, context: SourceBindContext<T>) => unknown;
  onSourceBind?: (value: unknown, context: SourceBindContext<T>) => unknown;
  beforeRowBind?: (context: RowBinding<T, HTMLTableRowElement>) => void;
  onRowBind?: (context: RowBinding<T, HTMLTableRowElement>) => void;
  onBind?: (result: GridBindResult) => void;
  progressive?: { size: number; delay?: number };
  initialPage?: PageRequest;
  viewport?: { root: HTMLElement; estimate: number; overscan?: number };
  heightResize?: GridHeightOptions;
  rules?: RuleSet;
  parse?: Record<string, ParseInput>;
  dateEditor?: DateEditorOptions;
  paste?: boolean;
  pasteValidation?: "full" | "integrity";
  onPaste?: (result: ValidationResult) => void;
  onSelect?: (selection: { id: RowId | null; row: RowSnapshot<T> | null; event: Event | null }) => void;
  multiple?: boolean;
  toggleSelection?: boolean;
  selectOnRowClick?: boolean;
  checkMode?: "multiple" | "single";
  validateOn?: "change" | "blur" | "manual";
  autoValidate?: boolean;
  revealInvalid?: boolean;
  render?: Record<string, (value: unknown, context: RuleContext) => Node | string | null>;
  canSelect?: (row: RowSnapshot<T>) => boolean;
  canCheck?: (row: RowSnapshot<T>) => boolean;
  beforeSelect?: (selection: { id: RowId | null; row: RowSnapshot<T> | null; event: Event | null }) => boolean | void;
  beforeSelectionChange?: (change: GridIdsChange) => boolean | void;
  onSelectionChange?: (change: GridIdsChange) => void;
  beforeCheckChange?: (change: GridIdsChange) => boolean | void;
  onCheckChange?: (change: GridIdsChange) => void;
  sorts?: Record<string, (a: Snapshot<T>, b: Snapshot<T>) => number>;
  filters?: Record<string, { value: (row: Snapshot<T>) => SelectValue; label?: (value: SelectValue) => string }>;
  onRowAction?: (action: { action: string; id: RowId; row: RowSnapshot<T>; element: HTMLButtonElement; event: Event }) => void;
  columns?: readonly GridColumn[];
  onColumnsChange?: (change: { columns: readonly GridColumn[]; event: Event | null }) => void;
}): GridHandle<T> {
  if (!root || root.tagName !== "TABLE") {
    throw gridError("GRID_ROOT", "The Grid root must be a table element.");
  }
  if (boundRoots.has(root)) throw gridError("GRID_IN_USE", "This table is already bound as a Grid.");
  const sourceRows = options.rows;
  const values = createValueBinding<T>("bindGrid", options);
  const { multiple, toggleSelection, checkMode, canSelect, canCheck, beforeSelect, onSelect,
    beforeSelectionChange, onSelectionChange, beforeCheckChange, onCheckChange } = options;
  const body = compileGridBody(root);
  const { templates, authored } = body;
  const controlIndexes = authored.flatMap((element, index) =>
    element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement ? [index] : []);
  let statuses = checkedStatuses(options.statusFilter === undefined ? ["clean", "insert", "update"] : options.statusFilter);
  const { beforeRowBind, onRowBind, onBind } = options;
  if (onBind !== undefined && typeof onBind !== "function") {
    throw gridError("GRID_BIND", "onBind must be a synchronous function.");
  }
  const progressive = options.progressive;
  if (progressive !== undefined && (!progressive || typeof progressive !== "object" || Array.isArray(progressive) ||
      !Number.isSafeInteger(progressive.size) || progressive.size <= 0 ||
      progressive.delay !== undefined && (typeof progressive.delay !== "number" || !Number.isFinite(progressive.delay) ||
        progressive.delay < 0 || progressive.delay > 2147483647))) {
    throw gridError("GRID_PROGRESSIVE", "progressive needs a positive safe-integer size and a delay from 0 to 2147483647.");
  }
  const bindingWindow = root.ownerDocument.defaultView!;
  const restoreBusyAttribute = restoreAttributes(root, ["aria-busy"]);
  const cleanupErrors: unknown[] = [];
  const failedPrunes: (() => void)[] = [];
  const hooks = createRowHooks("bindGrid", { beforeRowBind, onRowBind }, cause => cleanupErrors.push(cause));
  const emptyMarkers = [...root.querySelectorAll<HTMLElement>("[data-empty]")]
    .filter(element => element.closest("table") === root);
  if (emptyMarkers.length > 1 || emptyMarkers.some(element =>
    !["TR", "TBODY"].includes(element.tagName) || templates.some(template => template.contains(element) || element.contains(template)))) {
    throw gridError("GRID_EMPTY", "Use one static tr or tbody marked data-empty outside the record template.");
  }
  const empty = emptyMarkers[0];
  const restoreEmpty = empty && restoreAttributes(empty, ["hidden"]);
  const viewportOptions = options.viewport;
  if (viewportOptions !== undefined) validateGridViewport(root, templates, viewportOptions);
  if (options.heightResize !== undefined) validateGridHeight(root, options.heightResize, viewportOptions?.root);
  body.validate();
  const validateOn = options.validateOn ?? "change";
  const autoValidate = options.autoValidate ?? true;
  if (!["change", "blur", "manual"].includes(validateOn) ||
      options.autoValidate !== undefined && typeof options.autoValidate !== "boolean" ||
      options.revealInvalid !== undefined && typeof options.revealInvalid !== "boolean") {
    throw gridError("GRID_VALIDATE", "Use change, blur or manual validation and boolean autoValidate/revealInvalid options.");
  }
  const parsers = new Map(Object.entries(options.parse ?? {}));

  const initialPage = checkedPage(options.initialPage ?? null);
  const runner = createRuleRunner("bindGrid", options.rules);
  const textFields: TextField[] = [];
  const selectFields: SelectField[] = [];
  const errorFields = new Map<string, number>();
  const buttonIndexes: number[] = [];
  const checkIndexes: number[] = [];
  if (options.onRowAction !== undefined && typeof options.onRowAction !== "function") {
    throw gridError("GRID_ACTION", "onRowAction must be a function.");
  }
  const { pasteValidation = "full" } = options;
  if (options.paste !== undefined && typeof options.paste !== "boolean" ||
      options.onPaste !== undefined && typeof options.onPaste !== "function" ||
      pasteValidation !== "full" && pasteValidation !== "integrity") {
    throw gridError("GRID_PASTE", "Use a boolean paste option, full or integrity pasteValidation and an optional onPaste function.");
  }
  const fullPasteValidation = pasteValidation === "full";
  const releaseTemplateGroups: (() => void)[] = [];
  try {
  for (const element of authored) if (element.hasAttribute("data-unchecked-value") && !element.hasAttribute("data-field")) {
    throw gridError("GRID_CONTROL", "A coded checkbox needs one marked native checkbox.");
  }
  for (const [index, element] of authored.entries()) {
    const errorFor = element.getAttribute("data-error-for");
    if (errorFor !== null) {
      parsePath(errorFor);
      if (errorFields.has(errorFor)) throw gridError("GRID_ERROR_REGION", "A row field has two error regions.", { field: errorFor });
      errorFields.set(errorFor, index);
    }
    if (element.hasAttribute("data-select-row")) {
      if (element.tagName !== "BUTTON") {
        throw gridError("GRID_SELECT", "A row selection control must be a button.");
      }
      if ((element as HTMLButtonElement).type !== "button") {
        throw gridError("GRID_SELECT", "A row selection button needs type=button to avoid form submission.");
      }
      buttonIndexes.push(index);
    }
    if (element.hasAttribute("data-check-row")) {
      if (!(element instanceof HTMLInputElement) || element.type !== "checkbox" || element.hasAttribute("data-field")) {
        throw gridError("GRID_CHECK", "A row check needs a checkbox separate from data-field.");
      }
      checkIndexes.push(index);
    }
    if (element.hasAttribute("data-row-action") && (!(element instanceof HTMLButtonElement) ||
        element.type !== "button" || !element.getAttribute("data-row-action")?.trim() ||
        element.hasAttribute("data-select-row") || !options.onRowAction)) {
      throw gridError("GRID_ACTION", "A row action needs a named button, type=button and onRowAction.");
    }
    const fieldName = element.getAttribute("data-field");
    const checkboxValues = element instanceof HTMLFieldSetElement && [...element.children].some(child => child.matches("template[data-choice-template]")) ? undefined : captureCheckboxValues(element, () => { throw gridError("GRID_CONTROL", "A coded checkbox needs one marked checkbox and distinct explicit value/data-unchecked-value strings.", { field: fieldName ?? "" }); });
    const optionsName = element.getAttribute("data-options");
    if (element.tagName === "SELECT" && (fieldName !== null || optionsName !== null)) {
      const select = element as HTMLSelectElement;
      const catalog = getSelect(select)?.catalog;
      const labelName = select.getAttribute("data-option-label");
      const valueName = select.getAttribute("data-option-value");
      if (optionsName !== null && (labelName === null || valueName === null)) {
        throw gridError("GRID_OPTIONS", "A row-local Select needs data-option-label and data-option-value.");
      }
      if (runner.formats(select, fieldName ?? "").length) {
        throw gridError("GRID_FORMAT", "A Select cannot display a formatted scalar; format its option labels instead.", { field: fieldName ?? "" });
      }
      selectFields.push({
        index,
        name: fieldName ?? undefined,
        validate: fieldName === null ? [] : runner.validators(select, fieldName),
        field: fieldName === null ? undefined : parsePath(fieldName),
        options: optionsName === null ? undefined : parsePath(optionsName),
        label: labelName === null ? undefined : parsePath(labelName),
        value: valueName === null ? undefined : parsePath(valueName),
        authored: [...catalog?.values ?? [...select.options].map(option => option.value === "" ? null : option.value)],
        typed: catalog !== undefined || optionsName !== null, catalog,
        multiple: select.multiple
      });
    } else if (fieldName !== null) {
      const generated = element instanceof HTMLFieldSetElement && [...element.children].some(child => child.matches("template[data-choice-template]"));
      const group = generated ? captureChoiceGroup(element as HTMLFieldSetElement) : undefined;
      if (group) releaseTemplateGroups.push(group.release);
      const format = runner.formats(element, fieldName);
      if (group && (format.length || parsers.has(fieldName) || Object.hasOwn(options.render ?? {}, fieldName))) throw gridError("GRID_CONTROL", "A generated group cannot own a parser, formatting or renderer.", { field: fieldName });
      if (element instanceof HTMLInputElement) {
        const type = element.getAttribute("type")?.toLowerCase() ?? element.type;
        if (type === "file") {
          throw gridError("GRID_FILE_ROWS", "File inputs cannot bind to JSON Rows.", { field: fieldName });
        }
        if (format.length &&
            !["text", "search", "tel", "url", "email", "password"].includes(type)) {
          throw gridError("GRID_FORMAT", "Only text-like inputs can display formatted text.", { field: fieldName });
        }
        if (!["text", "search", "tel", "url", "email", "password", "checkbox", "radio", "number", "range", "date", "time", "datetime-local", "month", "week", "color", "hidden"].includes(type)) {
          throw gridError("GRID_CONTROL", "Use a native value input; buttons and file inputs cannot edit JSON Rows.", { field: fieldName });
        }
        if (["number", "range"].includes(type) && typeof parsers.get(fieldName) !== "function") {
          throw gridError("GRID_PARSE_FIELD", "A number or range input needs a parser to preserve its raw value type.", { field: fieldName });
        }
      }
      const kind = group?.definition.kind ?? (element instanceof HTMLInputElement && ["radio", "checkbox"].includes(element.type)
        ? element.type as "radio" | "checkbox" : "single");
      const existing = textFields.find(field => field.name === fieldName && field.kind !== "single");
      if (existing) {
        if (checkboxValues || existing.checkboxValues) throw gridError("GRID_CONTROL", "Coded values belong to one checkbox, not a field group.", { field: fieldName });
        if (group || existing.group || kind !== existing.kind) throw gridError("GRID_CONTROL", "One field group needs matching native controls.", { field: fieldName });
        if (kind === "radio" && (authored[existing.index] as HTMLInputElement).form !== (element as HTMLInputElement).form) {
          throw gridError("GRID_CONTROL", "One radio field needs the same native form owner.", { field: fieldName });
        }
        if (existing.indexes.some(member => (authored[member] as HTMLInputElement).value === (element as HTMLInputElement).value)) {
          throw gridError("GRID_CONTROL", "Group choices need distinct values.", { field: fieldName });
        }
        existing.indexes.push(index);
        continue;
      }
      textFields.push({ index, indexes: [index], kind, group, name: fieldName, path: parsePath(fieldName),
        format, validate: runner.validators(element, fieldName),
        editable: group !== undefined || element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement,
        checkbox: group?.definition.kind === "checkbox" || element instanceof HTMLInputElement && element.type === "checkbox", checkboxValues });
    }
  }

  const generatedGroups = textFields.some(field => field.group);
  const guarded = values.sourceEnabled || generatedGroups;
  if (options.selectOnRowClick !== undefined && typeof options.selectOnRowClick !== "boolean" ||
      options.selectOnRowClick && !buttonIndexes.length) {
    throw gridError("GRID_SELECT", "selectOnRowClick needs a boolean and an authored row selection button when enabled.");
  }

  for (const field of textFields) if (field.kind !== "single") {
    if (textFields.some(other => other !== field && other.name === field.name) || selectFields.some(other => other.name === field.name)) {
      throw gridError("GRID_CONTROL", "A group field cannot also bind another control.", { field: field.name });
    }
    for (const attribute of ["data-format", "data-validate"] as const) {
      if (runner.configured(field.name, attribute)) continue;
      const values = field.indexes.map(index => authored[index].getAttribute(attribute)).filter(value => value !== null);
      if (new Set(values).size > 1) throw gridError("GRID_CONTROL", "One group needs one rule declaration.", { field: field.name });
    }
    if (field.format.length) {
      throw gridError("GRID_FORMAT", "A choice group cannot display formatted text.", { field: field.name });
    }
    const validate = runner.configured(field.name, "data-validate") ? field.index
      : field.indexes.find(index => authored[index].hasAttribute("data-validate")) ?? field.index;
    field.validate = runner.validators(authored[validate], field.name);
  }

  const knownFields = new Set([...textFields.map(field => field.name),
    ...selectFields.map(field => field.name).filter((name): name is string => name !== undefined)]);
  for (const [field, parser] of Object.entries(options.parse ?? {})) {
    const editable = textFields.filter(descriptor => descriptor.name === field);
    if (editable.length !== 1 || editable[0].checkbox || typeof parser !== "function") {
      throw gridError("GRID_PARSE_FIELD", "A Grid parser needs one non-checkbox text field.", { field });
    }
  }
  for (const field of errorFields.keys()) {
    if (!knownFields.has(field)) {
      throw gridError("GRID_ERROR_REGION", "An error region needs a matching data-field.", { field });
    }
  }
  const authoredDefaults: { name: string; path: readonly string[]; value: unknown; element: HTMLElement; parse?: ParseInput }[] = [];
  for (const field of textFields) if (field.editable) {
    authoredDefaults.push({ name: field.name, path: field.path, element: authored[field.index],
      ...(parsers.has(field.name) ? { parse: parsers.get(field.name)! } : {}), value: field.group ? field.group.value : fieldValue({
      element: authored[field.index], elements: field.indexes.map(index => authored[index]), kind: field.kind, checkboxValues: field.checkboxValues
    }) });
  }
  for (const field of selectFields) if (field.name && field.field) {
    const select = authored[field.index] as HTMLSelectElement;
    const selected = [...select.selectedOptions].map(option => field.authored[option.index]);
    authoredDefaults.push({ name: field.name, path: field.field, element: select, value: field.multiple ? selected : selected[0] ?? null });
  }
  const renderers = fieldRenderers("bindGrid", [
    ...textFields.map(field => ({ name: field.name, element: authored[field.index], formatted: field.format.length > 0 })),
    ...selectFields.flatMap(field => field.name ? [{ name: field.name, element: authored[field.index] }] : [])
  ], options.render);
  const rowRules = createRowRules<RenderedRow<T>>(runner, [
    ...textFields.map(target => ({ target, elements: target.indexes.map(index => authored[index]) })),
    ...selectFields.map(target => ({ target, elements: [authored[target.index]] }))
  ], (record, position) => position < textFields.length ? record.texts[position].group ? [record.texts[position].group!.root] : record.texts[position].elements :
    [record.selects[position - textFields.length].element], (position, calls, source, declarations) => {
    if (position >= textFields.length) {
      if (calls.format.length) throw gridError("GRID_FORMAT", "A Select cannot display a formatted scalar; format its option labels instead.", { field: selectFields[position - textFields.length].name ?? "" });
      return;
    }
    const field = textFields[position], element = authored[field.index];
    if (field.kind !== "single") {
      for (const kind of ["format", "validate"] as const) if (!declarations.configured(field.name, kind === "format" ? "data-format" : "data-validate") &&
          new Set(source[kind].filter(value => value !== null)).size > 1) throw gridError("GRID_CONTROL", "One group needs one rule declaration.", { field: field.name });
      if (calls.format.length) throw gridError("GRID_FORMAT", "A choice group cannot display formatted text.", { field: field.name });
    }
    if (calls.format.length && element instanceof HTMLInputElement && !["text", "search", "tel", "url", "email", "password"].includes(element.type)) {
      throw gridError("GRID_FORMAT", "Only text-like inputs can display formatted text.", { field: field.name });
    }
    if (calls.format.length && renderers.has(field.name)) throw new FrameworkError({ api: "bindGrid", code: "UI_RENDER",
      message: "A render target cannot own formatting.", detail: { field: field.name } });
  }, () => { throw gridError("GRID_BIND_REENTRANT", "Finish the current rule before changing its declaration."); });
  const sourceFields = values.sourceEnabled ? [
    ...textFields.map((field, index) => ({ key: field.path[0], dependency: field.group?.definition.source?.options[0], index, select: false })),
    ...selectFields.map((field, index) => ({ key: field.field?.[0], dependency: field.options?.[0], index, select: true }))
  ] : undefined;
  const selection = createRowSelection("bindGrid", sourceRows, { multiple, toggleSelection, checkMode, canSelect, canCheck,
    beforeSelect, onSelect, beforeSelectionChange, onSelectionChange, beforeCheckChange, onCheckChange }, {
    visible: () => { active(); return visibleIds; },
    filtered: () => { active(); return filteredIds; },
    revision: () => { active(); return viewRevision; },
    changed: syncSelection
  });
  const columnFilters = createGridFilters(options, () => filter, refreshView, statusEntries);
  if (options.sorts !== undefined && (!options.sorts || typeof options.sorts !== "object" || Array.isArray(options.sorts))) {
    throw gridError("GRID_SORT", "sorts must be an object of column comparators.");
  }
  const sorters = new Map(Object.entries(options.sorts ?? {}));
  for (const [key, compare] of sorters) {
    if (!key.trim() || typeof compare !== "function") throw gridError("GRID_SORT", "Each column sorter needs a function.", { key });
  }
  const sortButtons = [...root.tHead?.querySelectorAll<HTMLElement>("[data-sort-column]") ?? []];
  for (const button of sortButtons) {
    if (!(button instanceof HTMLButtonElement) || button.type !== "button" ||
        !sorters.has(button.getAttribute("data-sort-column")!) || !button.closest("th")) {
      throw gridError("GRID_SORT", "A sort control needs a configured column key and type=button in a th.");
    }
  }
  const headerChecks = [...root.tHead?.querySelectorAll<HTMLInputElement>("[data-check-all]") ?? []].map(element => {
    const scope = element.getAttribute("data-check-all");
    if (!(element instanceof HTMLInputElement) || element.type !== "checkbox" || element.hasAttribute("data-field") ||
        !["visible", "filtered", "store"].includes(scope!)) {
      throw gridError("GRID_CHECK", "A check-all control needs a checkbox and an explicit row scope.");
    }
    return { element, scope: scope as GridRowScope, checked: element.checked,
      mixed: element.indeterminate, disabled: element.disabled,
      projected: { checked: element.checked, indeterminate: element.indeterminate } };
  });
  const filterKeys = new Set(columnFilters.keys());
  const filterElements = [...root.tHead?.querySelectorAll<HTMLElement>("[data-filter-column]") ?? []];
  const filterSearchElements = [...root.tHead?.querySelectorAll<HTMLInputElement>("[data-filter-search]") ?? []];
  for (const element of filterElements) {
    if (!(element instanceof HTMLSelectElement) || !element.multiple ||
        !filterKeys.has(element.getAttribute("data-filter-column")!)) {
      throw gridError("GRID_FILTER", "A filter control needs a configured key and a multiple Select.");
    }
  }
  for (const element of root.tHead?.querySelectorAll<HTMLElement>("[data-filter-search], [data-clear-filter]") ?? []) {
    const search = element.getAttribute("data-filter-search");
    const key = search ?? element.getAttribute("data-clear-filter");
    if (!filterKeys.has(key!) || (search !== null
      ? !(element instanceof HTMLInputElement) || !["text", "search"].includes(element.type)
      : !(element instanceof HTMLButtonElement) || element.type !== "button")) {
      throw gridError("GRID_FILTER", "Filter search/reset controls need a configured column key and native input/button.");
    }
  }
  const filterApplyBindings = [...root.tHead?.querySelectorAll<HTMLElement>("[data-apply-filter]") ?? []].map(element => {
    const key = element.getAttribute("data-apply-filter")!;
    const inputs = filterSearchElements.filter(input => input.getAttribute("data-filter-search") === key);
    if (!(element instanceof HTMLButtonElement) || element.type !== "button" || !filterKeys.has(key) || inputs.length !== 1) {
      throw gridError("GRID_FILTER", "An Apply button needs a configured key and exactly one matching filter search input.");
    }
    return { element, key, input: inputs[0] };
  });
  const filterBindings: { element: HTMLSelectElement; key: string; handle: SelectHandle<SelectValue>;
    source?: readonly GridFilterChoice[]; query?: string; shown: readonly GridFilterChoice[] }[] = [];
  let rootFocusTabIndex = false;
  const authoredHeaders = new Set(root.tHead?.querySelectorAll<HTMLTableCellElement>("th") ?? []);
  let viewport: ReturnType<typeof createGridViewport> | undefined;
  let height: ReturnType<typeof bindGridHeight> | undefined;
  if (options.onColumnsChange !== undefined && typeof options.onColumnsChange !== "function") {
    throw gridError("GRID_COLUMNS", "onColumnsChange must be a function.");
  }
  const columns = bindGridColumns(root, templates, options.columns, change => {
    cancelOperation();
    mergeRows();
    viewport?.invalidate();
    options.onColumnsChange?.(change);
  });
  const templateReleases: (() => void)[] = [];
  try {
    for (const field of selectFields) {
      templateReleases.push(claimSelect(authored[field.index] as HTMLSelectElement, "bindGrid"));
      if (getSelect(authored[field.index] as HTMLSelectElement)?.catalog !== field.catalog) {
        throw gridError("GRID_OPTIONS", "The common Select catalog changed during template capture.", { field: field.name ?? "" });
      }
    }
  } catch (cause) {
    for (const release of templateReleases) try { release(); } catch {}
    for (const release of releaseTemplateGroups) try { release(); } catch {}
    try { columns.dispose(); } catch {}
    throw cause;
  }
  const staticRows = [...root.rows].filter(row => !templates.includes(row));
  const staticRowIndexes = staticRows.map(row => row.rowIndex);
  const templatePosition = templates[0].rowIndex;
  const restoreAria = restoreAttributes(root, ["aria-rowcount"]);
  const restoreChanged = restoreAttributes(root, ["data-changed"]);
  const restoreStaticAria = staticRows.map(row => restoreAttributes(row, ["aria-rowindex"]));
  const anchor = body.mount();
  const records = new Map<RowId, RenderedRow<T>>();
  const drafts = new Map<RowId, Map<string, FieldDraft>>();
  const issueText = new Map<RowId, Map<string, string[]>>();
  const validationControls = new Map<number, HTMLInputElement | HTMLTextAreaElement>();
  let reconciling = false;
  let pasting = false;
  let pasteCommit: { events: Set<RowsEvent>; notified: boolean } | undefined;
  const pasteFields = [
    ...textFields.map((field, text) => ({ name: field.name, path: field.path, index: field.index, text, select: -1 })),
    ...selectFields.flatMap((field, select) => field.name && field.field
      ? [{ name: field.name, path: field.field, index: field.index, text: -1, select }] : [])
  ].sort((a, b) => a.index - b.index);
  const rowIds = new WeakMap<HTMLTableRowElement, RowId>();
  const selects = new WeakMap<HTMLSelectElement, { id: RowId; binding: BoundSelect }>();
  const edits = new WeakMap<HTMLElement, { id: RowId; binding: BoundText }>();
  let sort: ((a: Snapshot<T>, b: Snapshot<T>) => number) | null = null;
  let filter: ((row: Snapshot<T>) => boolean) | null = null;
  let pageRequest: PageRequest | null = initialPage;
  let pageState: PageState | null = null;
  let sortIndicator: SortIndicator | null = null;
  const headerOriginals = new Map<HTMLTableCellElement, string | null>();
  let visibleIds: readonly RowId[] = Object.freeze([]);
  let visibleIndexes = new Map<RowId, number>();
  let mergeKeys = new Map<RowId, readonly unknown[]>();
  let mountedIds: readonly RowId[] = [];
  let filteredIds: readonly RowId[] = Object.freeze([]);
  let viewRevision = 0;
  let sortKey: string | null = null;
  let disposed = false;
  let dateEditor: ReturnType<typeof bindDateEditor> | undefined;
  let available = 0;
  type BindingGoal = { start: number; target: number; event: RowsEvent | null; emit?: boolean };
  type BindingOperation = BindingGoal & {
    promise: Promise<GridBindResult>; resolve: (result: GridBindResult) => void; reject: (cause: unknown) => void;
    timer?: number; completed: boolean; cancelled: boolean; started: boolean; notify?: () => void; ids: readonly RowId[]; cursor: number;
    revision: number; rows: readonly RowSnapshot<T>[]; layout: readonly GridColumn[];
    sources?: Map<RenderedRow<T>, RowSnapshot<T>>;
  };
  let operation: BindingOperation | undefined;
  let unfinished: BindingGoal | undefined;
  let bindingPromise: Promise<GridBindResult> | undefined;
  let lastBinding: GridBindResult | undefined;
  let cachedStatusSource: readonly RowSnapshot<T>[] | undefined;
  let cachedStatusFilter: readonly RowStatus[] | undefined;
  let cachedStatusEntries: readonly RowSnapshot<T>[] = [];

  function statusEntries(): readonly RowSnapshot<T>[] {
    const source = sourceRows.entries({ includeDeleted: statuses.includes("delete") });
    if (statuses.length === 3 && !statuses.includes("delete")) return source;
    if (source !== cachedStatusSource || statuses !== cachedStatusFilter) {
      cachedStatusEntries = Object.freeze(source.filter(row => statuses.includes(row.status)));
      cachedStatusSource = source;
      cachedStatusFilter = statuses;
    }
    return cachedStatusEntries;
  }

  function bindable(): void {
    active();
    if (hooks.running || values.running || values.sourceRunning) throw gridError("GRID_BIND_REENTRANT", "A row callback cannot reenter binding.");
  }

  function cleanupFailure(): void {
    if (!cleanupErrors.length) return;
    const cause = cleanupErrors[0];
    cleanupErrors.length = 0;
    throw cause;
  }

  function failBinding(cause: unknown): never {
    const pending = failedPrunes.splice(0);
    for (const notify of pending) {
      if (disposed) break;
      try { notify(); } catch { /* The failed binding remains the primary error. */ }
    }
    throw cause;
  }

  const defaults = createNativeDefaults("bindGrid", authoredDefaults, active);

  function active(): void {
    if (disposed) throw gridError("GRID_DISPOSED", "This Grid has been disposed.");
  }

  function disabled(element: HTMLElement): boolean {
    return controlDisabled(element, root);
  }

  function createRecord(id: RowId, checkpoint: () => void): RenderedRow<T> {
    const { elements, nodes, mergeCells } = body.clone();
    const texts: BoundText[] = textFields.map(descriptor => ({
      descriptor,
      element: nodes[descriptor.index],
      elements: descriptor.indexes.map(index => nodes[index]),
      invalids: descriptor.indexes.map(index => nodes[index].getAttribute("aria-invalid")),
      bound: false
    }));
    const acquired: (() => void)[] = [];
    try {
    for (const binding of texts) {
      if (binding.descriptor.group) {
        const captured = binding.descriptor.group, snapshot = sourceRows.get(id)!;
        const suffix = choiceGroupOptions(captured.definition, snapshot.value, field => { throw gridError("GRID_OPTIONS", "A generated group needs string row choices.", { field, rowId: id }); }); checkpoint();
        const mounted = mountChoiceGroup(binding.element as HTMLFieldSetElement, captured.definition, captured.catalog,
          { suffix, capturedLabels: captured.capturedLabels, current: checkpoint });
        let release: (() => void) | undefined;
        try { release = claimChoiceGroup(mounted.binding); checkpoint(); }
        catch (cause) { release?.(); mounted.dispose(); throw cause; }
        binding.group = mounted.binding; binding.elements = [...mounted.binding.inputs]; binding.element = mounted.binding.inputs[0] ?? mounted.binding.root;
        binding.groupInvalid = mounted.binding.root.getAttribute("aria-invalid");
        binding.invalids = binding.elements.map(element => element.getAttribute("aria-invalid"));
        binding.groupSource = captured.definition.source ? readPath(snapshot.value, captured.definition.source.options) : undefined;
        binding.groupBound = true; binding.releaseGroup = () => { release!(); mounted.dispose(); }; acquired.push(binding.releaseGroup);
      } else if (binding.descriptor.kind === "radio") {
        let name: string;
        do { name = `natural-grid-radio-${++nextRadioName}`; } while (root.ownerDocument.getElementsByName(name).length);
        for (const element of binding.elements) (element as HTMLInputElement).name = name;
      }
      if (binding.descriptor.editable) {
        for (const element of binding.elements) edits.set(element, { id, binding });
      }
      else if (options.paste && !binding.element.hasAttribute("tabindex") &&
          !binding.element.closest("button, a, input, select, textarea, summary, [contenteditable]")) {
        binding.element.tabIndex = 0;
      }
    }
    const rowSelects = selectFields.map(descriptor => {
      const element = nodes[descriptor.index] as HTMLSelectElement;
      const binding: BoundSelect = {
        descriptor,
        element,
        invalid: element.getAttribute("aria-invalid"),
        authoredNodes: [...element.childNodes],
        authoredOptions: [...element.options],
        rawByOption: new Map(),
        optionsBound: false,
        selectedBound: false,
        release: claimSelect(element, "bindGrid")
      };
      selects.set(element, { id, binding });
      acquired.push(binding.release);
      return binding;
    });
    const buttons = buttonIndexes.map(index => nodes[index] as HTMLButtonElement);
    const errors = new Map([...errorFields].map(([field, index]) =>
      [field, nodes[index]] as const));
    for (const [field, region] of errors) {
      let candidate: string;
      do { candidate = `natural-grid-error-${++nextErrorId}`; }
      while (root.ownerDocument.getElementById(candidate));
      region.id = candidate;
      if (!region.hasAttribute("aria-live")) region.setAttribute("aria-live", "polite");
      region.textContent = "";
      const controls = [
        ...texts.filter(binding => binding.descriptor.name === field).flatMap(binding => binding.group ? [binding.group.root, ...binding.elements] : binding.elements),
        ...rowSelects.filter(binding => binding.descriptor.name === field).map(binding => binding.element)
      ];
      for (const control of controls) {
        const ids = new Set((control.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean));
        ids.add(candidate);
        control.setAttribute("aria-describedby", [...ids].join(" "));
      }
    }
    const checks = checkIndexes.map(index => nodes[index] as HTMLInputElement);
    for (const element of elements) rowIds.set(element, id);
    return { id, elements, mergeCells, errors, hasIssues: false, texts, selects: rowSelects, buttons, ruleSources: rowRules.sources(id),
      controls: [...controlIndexes.map(index => nodes[index] as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).filter(control => elements.some(row => row.contains(control))),
        ...texts.flatMap(binding => binding.group ? [...binding.group.inputs] : [])],
      buttonDisabled: buttons.map(button => button.disabled), checks, checkDisabled: checks.map(check => check.disabled),
      releaseColumns: columns.attach(elements) };
    } catch (cause) { for (const release of acquired.reverse()) try { release(); } catch {} throw cause; }
  }

  function releaseRecord(record: RenderedRow<T>, sourceVersion?: number): void {
    let failed = false, failure: unknown;
    const current = () => { if (sourceVersion === undefined || record.sourceVersion === sourceVersion) return true; if (failed) throw failure; return false; };
    if (!current()) return;
    try { hooks.release(record.id); } catch (cause) { failed = true; failure = cause; }
    if (!current()) return;
    for (const element of record.elements) {
      try { dateEditor?.retire(element); } catch (cause) { if (!failed) { failed = true; failure = cause; } }
      if (!current()) return;
      try { element.remove(); } catch (cause) { if (!failed) { failed = true; failure = cause; } }
      if (!current()) return;
    }
    try { record.releaseColumns(); } catch (cause) { if (!failed) { failed = true; failure = cause; } }
    if (!current()) return;
    for (const select of record.selects) { try { select.release(); } catch (cause) { if (!failed) { failed = true; failure = cause; } } if (!current()) return; }
    for (const binding of record.texts) {
      if (binding.group) for (const element of binding.elements) edits.delete(element);
      try { binding.releaseGroup?.(); } catch (cause) { if (!failed) { failed = true; failure = cause; } }
      if (!current()) return;
    }
    if (failed) throw failure;
  }

  function projection(binding: { projection?: ValueProjection }, raw: unknown, id: RowId): void {
    const previous = binding.projection;
    if (!previous || previous.id !== id || !sameJson(previous.raw, raw)) {
      binding.projection = { id, raw, value: raw, phase: previous?.id === id ? "val" : "bind", state: "pending" };
    }
  }

  function renderSelect(binding: BoundSelect, value: Snapshot<T>, id: RowId, current?: () => boolean): void {
    const { descriptor, element } = binding;
    const source = descriptor.options ? readPath(value, descriptor.options) : null;
    if (!binding.optionsBound || !Object.is(binding.optionSource, source)) {
      binding.rawByOption = renderRowOptions(element, binding.authoredNodes, binding.authoredOptions,
        descriptor.authored, optionValues(value, descriptor, id));
      binding.optionSource = source;
      binding.optionsBound = true;
      binding.selectedBound = false;
    }
    if (descriptor.field) {
      const draft = descriptor.name ? drafts.get(id)?.get(descriptor.name) : undefined;
      const raw = draft ? draft.entered : readPath(value, descriptor.field);
      if (values.enabled && current && !draft) {
        projection(binding, raw, id);
        const context: ValueBindContext = Object.freeze({ field: descriptor.name!,
          values: value as Snapshot<Record<string, unknown>>, rowId: id, element, phase: binding.projection!.phase });
        values.apply(binding, { element, elements: [element], kind: descriptor.multiple ? "multiple" : "single" }, raw, context,
          shown => descriptor.typed ? selectRowOptions(element, binding.rawByOption, shown, current) : display(element, shown),
          current, descriptor.typed ? () => [...binding.rawByOption.values()] : undefined);
        if (!current()) return;
        binding.previous = raw;
        binding.selectedBound = true;
      } else if (!binding.selectedBound || !Object.is(binding.previous, raw)) {
        selectRowOptions(element, binding.rawByOption, raw);
        binding.previous = raw;
        binding.selectedBound = true;
      }
    }
  }

  function writeText(binding: BoundText, snapshot: RowSnapshot<T>, value: unknown, draft: boolean, current?: () => boolean): void {
    const field = binding.descriptor;
    const format = rowRules.formats(snapshot.id, field);
    const renderer = renderers.get(field.name);
    if ((renderer || format.length) && !draft) {
      const context: RuleContext = { field: field.name, values: snapshot.value as Snapshot<Record<string, unknown>>,
        rowId: snapshot.id, element: binding.element };
      if (renderer) renderField("bindGrid", binding.element, value, context, renderer,
        !!binding.element.closest("[data-merge]"), current);
      else {
        const shown = runner.format(format, value, context);
        if (!current || current()) display(binding.element, shown);
      }
    } else if (!current || current()) {
      if (field.kind === "single") display(binding.element, value);
      else displayField({ element: binding.element, elements: binding.elements, kind: field.kind, group: binding.group, checkboxValues: field.checkboxValues }, value, current);
    }
  }

  function renderText(binding: BoundText, snapshot: RowSnapshot<T>, current?: () => boolean, repaint = false): void {
    const field = binding.descriptor;
    const draft = drafts.get(snapshot.id)?.get(field.name);
    const raw = draft ? draft.entered : readPath(snapshot.value, field.path);
    if (values.enabled && current && !draft) {
      projection(binding, raw, snapshot.id);
      const element = binding.element;
      if (!repaint && field.editable && (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) &&
          textLengthControl(element) && !element.readOnly && element === root.ownerDocument.activeElement) return;
      if (!repaint && binding.bound && Object.is(binding.previous, raw) && binding.projection!.state !== "pending") return;
      const context: ValueBindContext = Object.freeze({ field: field.name, values: snapshot.value as Snapshot<Record<string, unknown>>,
        rowId: snapshot.id, element, phase: binding.projection!.phase });
      values.apply(binding, { element, elements: binding.elements, group: binding.group,
        kind: field.checkbox ? "checkbox" : field.kind, checkboxValues: field.checkboxValues }, raw, context,
        value => writeText(binding, snapshot, value, false, current), current);
      if (!current()) return;
    } else {
      if (!repaint && binding.bound && Object.is(binding.previous, raw)) return;
      writeText(binding, snapshot, raw, !!draft, current);
    }
    if (values.sourceEnabled && current && !current()) return;
    binding.previous = raw;
    binding.bound = true;
  }

  function renderStatus(record: RenderedRow<T>, snapshot: RowSnapshot<T>): void {
    for (const element of record.elements) element.setAttribute("data-row-status", snapshot.status);
    if (snapshot.status === "delete") {
      record.deletedDisabled ??= record.controls.map(control => control.disabled);
      for (const control of record.controls) control.disabled = true;
    } else if (record.deletedDisabled) {
      record.controls.forEach((control, index) => { control.disabled = record.deletedDisabled![index]; });
      record.deletedDisabled = undefined;
    }
  }

  function renderBoundText(binding: BoundText, snapshot: RowSnapshot<T>, original: Snapshot<T> | undefined, current?: () => boolean): void {
    const changed = original !== undefined && !sameJson(
      readPath(original, binding.descriptor.path), readPath(snapshot.value, binding.descriptor.path));
    for (const element of binding.elements) element.setAttribute("data-field-changed", String(changed));
    renderText(binding, snapshot, current);
  }

  function renderBoundSelect(binding: BoundSelect, snapshot: RowSnapshot<T>, original: Snapshot<T> | undefined, current?: () => boolean): void {
    if (binding.descriptor.field) binding.element.setAttribute("data-field-changed", String(original !== undefined &&
      !sameJson(readPath(original, binding.descriptor.field), readPath(snapshot.value, binding.descriptor.field))));
    renderSelect(binding, snapshot.value, snapshot.id, current);
  }

  function publishGroups(record: RenderedRow<T>, row: RowSnapshot<T>, current?: () => boolean): void {
    const checkpoint = () => { if (current && !current()) throw gridError("GRID_BIND_STALE", "Newer Grid work superseded group publication.", { rowId: row.id }); };
    for (const binding of record.texts) if (binding.group && binding.descriptor.group) {
      const captured = binding.descriptor.group, source = captured.definition.source ? readPath(row.value, captured.definition.source.options) : undefined;
      if (binding.groupBound && Object.is(binding.groupSource, source)) continue;
      const suffix = choiceGroupOptions(captured.definition, row.value, field => { throw gridError("GRID_OPTIONS", "A generated group needs string row choices.", { field, rowId: row.id }); }); checkpoint();
      const next = binding.group.prepare(suffix, checkpoint), raw = readPath(row.value, binding.descriptor.path), projection = binding.projection;
      if (!drafts.get(row.id)?.has(binding.descriptor.name) && projection?.state === "applied" && projection.id === row.id && sameJson(projection.raw, raw) && projection.callback) {
        const message = checkGroupValue({ kind: binding.group.kind, values: next.values }, projection.value);
        if (message) throw values.error(Object.freeze({ field: binding.descriptor.name, values: row.value as Snapshot<Record<string, unknown>>, rowId: row.id, element: binding.element, phase: projection.phase }), projection.callback, message);
      }
      const previous = { element: binding.element, elements: binding.elements, invalids: binding.invalids, controls: record.controls, disabled: record.deletedDisabled, source: binding.groupSource, bound: binding.bound }, version = record.sourceVersion;
      const originalDisabled = new Map(record.controls.map((control, index) => [control, record.deletedDisabled?.[index] ?? control.disabled]));
      let undo: (() => void) | undefined, failed = false;
      try {
        undo = next.apply(); checkpoint();
        for (const element of previous.elements) edits.delete(element);
        binding.elements = [...next.inputs]; binding.element = next.inputs[0] ?? binding.group.root;
        binding.invalids = next.inputs.map(input => input.getAttribute("aria-invalid"));
        for (const element of next.inputs) edits.set(element, { id: row.id, binding });
        record.controls = [...previous.controls.filter(control => !previous.elements.includes(control)), ...next.inputs];
        if (record.deletedDisabled) record.deletedDisabled = record.controls.map(control => originalDisabled.get(control) ?? control.disabled);
        const region = record.errors.get(binding.descriptor.name), invalid = issueText.get(row.id)?.has(binding.descriptor.name);
        for (const element of [binding.group.root, ...next.inputs]) {
          if (region) { const ids = new Set((element.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean)); ids.add(region.id); element.setAttribute("aria-describedby", [...ids].join(" ")); checkpoint(); }
          if (invalid) element.setAttribute("aria-invalid", "true");
          if (row.status === "delete" && element instanceof HTMLInputElement) { element.disabled = true; checkpoint(); }
        }
        binding.groupSource = source; binding.groupBound = true; binding.bound = false;
      } catch (cause) {
        failed = true;
        if (records.get(record.id) === record && record.sourceVersion === version) {
          for (const element of next.inputs) edits.delete(element);
          binding.element = previous.element; binding.elements = previous.elements; binding.invalids = previous.invalids; binding.groupSource = previous.source; binding.bound = previous.bound;
          record.controls = previous.controls; record.deletedDisabled = previous.disabled;
          for (const element of previous.elements) edits.set(element, { id: row.id, binding });
          try { undo?.(); } catch {}
        }
        throw cause;
      } finally { try { next.finish(); } catch (cause) { if (!failed) throw cause; } }
    }
  }

  function renderRecord(record: RenderedRow<T>, snapshot: RowSnapshot<T>, current?: () => boolean): void {
    if (record.snapshot === snapshot && (!values.sourceEnabled || record.acceptedSource === snapshot || operation?.sources?.get(record) === snapshot)) return;
    const original = snapshot.status === "update" || snapshot.status === "delete"
      ? sourceRows.original(snapshot.id) : undefined;
    if (sourceFields && current) {
      const scheduled = sourceFields, previous = record.acceptedSource;
      const keys = Object.keys(snapshot.value).filter(key => !previous || !Object.hasOwn(previous.value, key) ||
        !sameJson(Reflect.get(previous.value, key), Reflect.get(snapshot.value, key)));
      const selected = new Set(keys), assigned = new Map<string, typeof scheduled>(), remaining: typeof scheduled = [];
      for (const field of scheduled) {
        const key = field.key !== undefined && selected.has(field.key) ? field.key :
          field.dependency !== undefined && selected.has(field.dependency) ? field.dependency : undefined;
        if (key === undefined) remaining.push(field);
        else { const fields = assigned.get(key) ?? []; fields.push(field); assigned.set(key, fields); }
      }
      const write = (field: (typeof scheduled)[number]) => field.select
        ? renderBoundSelect(record.selects[field.index], snapshot, original, current)
        : renderBoundText(record.texts[field.index], snapshot, original, current);
      for (const key of keys) {
        if (!current()) return;
        const fields = assigned.get(key) ?? [];
        const elements = Object.freeze([...new Set(fields.flatMap(field => field.select
          ? [record.selects[field.index].element] : record.texts[field.index].elements))]);
        const context: SourceBindContext<T> = Object.freeze({ root, row: snapshot, key, elements, phase: previous ? "val" : "bind" });
        values.source(context, () => { for (const field of fields) { if (!current()) return; write(field); } }, current);
      }
      for (const field of remaining) { if (!current()) return; write(field); }
    } else {
      for (const binding of record.texts) {
        if (current && !current()) return;
        renderBoundText(binding, snapshot, original, current);
      }
      for (const binding of record.selects) {
        if (current && !current()) return;
        renderBoundSelect(binding, snapshot, original, current);
      }
    }
    if (!current || current()) record.snapshot = snapshot;
  }

  function candidateValues(row: RowSnapshot<T>, pending = drafts.get(row.id)): Candidates {
    let values = row.value as Readonly<Record<string, unknown>>;
    for (const draft of pending?.values() ?? []) values = writePath(values, draft.path, draft.entered);
    const enteredValues = values;
    const parsed = new Map<string, unknown>();
    const parseErrors = new Map<string, string>();
    for (const [field, draft] of pending ?? []) {
      let value = draft.entered;
      const parser = parsers.get(field);
      if (parser) {
        const element = records.get(row.id)?.texts.find(binding => binding.descriptor.name === field)?.element;
        try {
          const result = parser(String(draft.entered ?? ""), ruleContext(row, field, enteredValues, element));
          if (drainAsyncParse(result)) throw new TypeError("Input parsers must finish synchronously.");
          value = result;
        } catch (cause) {
          parseErrors.set(field, cause instanceof Error && cause.message ? cause.message : "Input could not be parsed.");
        }
        if (value === undefined && !parseErrors.has(field)) {
          parseErrors.set(field, "Input could not be parsed.");
        }
      }
      if (!parseErrors.has(field)) {
        parsed.set(field, value);
        values = writePath(values, draft.path, value);
      }
    }
    return { values, parsed, parseErrors };
  }

  function ruleContext(
    row: RowSnapshot<T>, field: string, values: Readonly<Record<string, unknown>>,
    element?: HTMLElement
  ): RuleContext {
    return {
      field, values: values as Snapshot<Record<string, unknown>>, rowId: row.id,
      ...(element?.isConnected ? { element } : {})
    };
  }

  function validateRow(row: RowSnapshot<T>, full = true, candidate = candidateValues(row),
    pending = drafts.get(row.id), publish = true): ValidationIssue[] {
    const record = records.get(row.id);
    const { values, parseErrors } = candidate;
    const issues: ValidationIssue[] = [];
    for (const [index, descriptor] of textFields.entries()) {
      const bound = record?.texts[index];
      const element = bound?.element.isConnected ? bound.element : undefined;
      const value = readPath(values, descriptor.path);
      const parseError = parseErrors.get(descriptor.name);
      if (parseError) {
        issues.push({ rowId: row.id, field: descriptor.name, rule: "parse",
          message: parseError, ...(element ? { element } : {}) });
        continue;
      }
      if (descriptor.checkboxValues && !descriptor.checkboxValues.some(code => code === value)) {
        issues.push({ rowId: row.id, field: descriptor.name, rule: "choice-option", message: "Choose an available checkbox value.", ...(element ? { element } : {}) });
      }
      const context = ruleContext(row, descriptor.name, values, element);
      const original = bound?.element ?? authored[descriptor.index];
      if (descriptor.group) {
        const catalog = choiceGroupChoices(descriptor.group.definition, descriptor.group.catalog, values, field => { throw gridError("GRID_OPTIONS", "A generated group needs string row choices.", { field, rowId: row.id }); });
        const entered = pending?.get(descriptor.name)?.entered ?? value;
        const message = checkGroupValue({ kind: descriptor.group.definition.kind, values: catalog.map(choice => choice.value) }, entered);
        if (message) issues.push({ rowId: row.id, field: descriptor.name, rule: "choice-option", message, ...(element ? { element } : {}) });
        if (full && !disabled(bound?.group?.root ?? authored[descriptor.index]) && choiceGroupRequired(descriptor.group.definition, catalog, entered)) issues.push({ rowId: row.id, field: descriptor.name, rule: "html", message: "Choose an option.", ...(element ? { element } : {}) });
      } else if (descriptor.kind === "radio" || descriptor.checkbox && descriptor.indexes.length > 1) {
        const members = bound?.elements ?? descriptor.indexes.map(index => authored[index]);
        const draft = pending?.get(descriptor.name);
        const entered = draft ? draft.entered : value;
        const selected = descriptor.kind === "radio" ? entered == null ? [] : [String(entered)] : Array.isArray(entered) ? entered : [];
        const available = members.map(member => (member as HTMLInputElement).value);
        const required = members.some(member => (member as HTMLInputElement).required) && members.some(member => !disabled(member));
        if (selected.some(item => !available.includes(String(item))) || descriptor.kind === "checkbox" && !Array.isArray(entered) && entered != null) {
          issues.push({ rowId: row.id, field: descriptor.name, rule: "select-option", message: "Choose available group values.", ...(element ? { element } : {}) });
        }
        if (full && required && !selected.length) issues.push({ rowId: row.id, field: descriptor.name, rule: "html", message: "Select an option.", ...(element ? { element } : {}) });
      } else if (original instanceof HTMLInputElement || original instanceof HTMLTextAreaElement) {
        let source = bound ? original.cloneNode(true) as HTMLInputElement | HTMLTextAreaElement
          : validationControls.get(descriptor.index);
        if (!source) {
          source = original.cloneNode(true) as HTMLInputElement | HTMLTextAreaElement;
          validationControls.set(descriptor.index, source);
        }
        source.disabled = disabled(original);
        display(source, pending?.get(descriptor.name)?.entered ?? value, descriptor.checkboxValues);
        const message = nativeMessage(source, pending?.get(descriptor.name)?.entered ?? value, full);
        if (message) {
          issues.push({
            rowId: row.id, field: descriptor.name, rule: "html",
            message, ...(element ? { element } : {})
          });
        }
      }
      if (full) issues.push(...runner.validate(rowRules.validators(row.id, descriptor), value, context));
    }
    for (const [index, descriptor] of selectFields.entries()) {
      if (!descriptor.field || !descriptor.name) continue;
      const bound = record?.selects[index];
      const element = bound?.element.isConnected ? bound.element : undefined;
      const value = readPath(values, descriptor.field);
      const available = [...descriptor.authored, ...optionValues(values, descriptor, row.id).map(item => item.raw)];
      const selected = descriptor.multiple ? Array.isArray(value) ? value : [] : [value];
      if (!rowOptionAvailable(available, value, descriptor.multiple)) {
        issues.push({
          rowId: row.id, field: descriptor.name, rule: "select-option",
          message: "Choose an available option.", ...(element ? { element } : {})
        });
      }
      if (full && !disabled(bound?.element ?? authored[descriptor.index]) && (authored[descriptor.index] as HTMLSelectElement).required &&
          (descriptor.multiple ? !selected.length : value === null || value === "" || value === undefined)) {
        issues.push({
          rowId: row.id, field: descriptor.name, rule: "html",
          message: "Choose an option.", ...(element ? { element } : {})
        });
      }
      if (full) issues.push(...runner.validate(rowRules.validators(row.id, descriptor), value,
        ruleContext(row, descriptor.name, values, element)));
    }
    const byField = new Map<string, string[]>();
    for (const issue of issues) {
      const messages = byField.get(issue.field) ?? [];
      messages.push(issue.message);
      byField.set(issue.field, messages);
    }
    if (publish) {
      if (issues.length) issueText.set(row.id, byField);
      else issueText.delete(row.id);
      if (record) showIssues(record, byField);
    }
    return issues;
  }

  function showIssues(record: RenderedRow<T>, byField: ReadonlyMap<string, readonly string[]>): void {
    for (const bound of record.texts) {
      const invalid = byField.has(bound.descriptor.name);
      const targets = bound.group ? [bound.group.root, ...bound.elements] : bound.elements;
      const originals = bound.group ? [bound.groupInvalid ?? null, ...bound.invalids] : bound.invalids;
      for (const [index, element] of targets.entries()) {
        if (invalid) element.setAttribute("aria-invalid", "true");
        else if (originals[index] === null) element.removeAttribute("aria-invalid");
        else element.setAttribute("aria-invalid", originals[index]!);
      }
    }
    for (const bound of record.selects) {
      if (!bound.descriptor.name) continue;
      const invalid = byField.has(bound.descriptor.name);
      if (invalid) bound.element.setAttribute("aria-invalid", "true");
      else if (bound.invalid === null) bound.element.removeAttribute("aria-invalid");
      else bound.element.setAttribute("aria-invalid", bound.invalid);
    }
    for (const [field, region] of record.errors) {
      region.textContent = (byField.get(field) ?? []).join(" ");
    }
    record.hasIssues = byField.size > 0;
  }

  function resetRecord(record: RenderedRow<T>): void {
    record.snapshot = undefined;
    for (const binding of record.texts) binding.bound = false;
    for (const binding of record.selects) binding.selectedBound = false;
  }

  function clearIssues(record: RenderedRow<T>): void {
    if (!record.hasIssues) return;
    showIssues(record, new Map());
  }

  function reconcile(id: RowId, full = true): ValidationIssue[] {
    const row = sourceRows.get(id);
    if (!row || row.status === "delete") {
      throw gridError("GRID_ROW", "The row ID is not available in this Grid.", { id });
    }
    const pending = drafts.get(id);
    if (!pending?.size || reconciling) return validateRow(row, full);

    const candidate = candidateValues(row);
    const issues = validateRow(row, full, candidate, pending);
    const failed = new Set(issues.map(issue => issue.field));
    const ready = [...pending.keys()].filter(field => !failed.has(field));
    if (!ready.length) return issues;

    reconciling = true;
    try {
      for (const field of ready) {
        const draft = pending.get(field);
        if (!draft) continue;
        const current = sourceRows.get(id);
        if (!current || current.status === "delete") {
          throw gridError("GRID_ROW", "The row ID is not available in this Grid.", { id });
        }
        const next = writePath(current.value as Readonly<Record<string, unknown>>, draft.path, candidate.parsed.get(field));
        const key = draft.path[0] as keyof T;
        try {
          sourceRows.set(id, key, next[draft.path[0]] as T[keyof T]);
          pending.delete(field);
        } catch (cause) {
          try {
            const stored = sourceRows.get(id);
            if (stored && Object.is(readPath(stored.value, draft.path), candidate.parsed.get(field))) {
              pending.delete(field);
            }
          } catch { /* Keep the original Rows.set error. */ }
          throw cause;
        }
      }
    } finally {
      reconciling = false;
      if (!pending.size) drafts.delete(id);
    }
    const record = records.get(id);
    if (record) resetRecord(record);
    bindRows();
    const updated = sourceRows.get(id);
    if (!updated || updated.status === "delete") {
      throw gridError("GRID_ROW", "The row ID is not available in this Grid.", { id });
    }
    return validateRow(updated, full);
  }

  function onRows(event: RowsEvent): void {
    if (pasteCommit && !pasteCommit.events.has(event)) pasteCommit.notified = true;
    rowRules.prune(event, id => sourceRows.get(id) !== undefined);
    bindable();
    let retiredDate = false;
    if (event.type === "replace" || (event.type === "revert" && event.id === undefined)) {
      retiredDate = dateEditor?.retire() ?? false;
      if (disposed) return;
      drafts.clear();
      issueText.clear();
      for (const record of records.values()) {
        resetRecord(record);
        clearIssues(record);
      }
    } else if (event.type === "remove" || event.type === "revert") {
      if (event.id !== undefined) {
        drafts.delete(event.id);
        issueText.delete(event.id);
        const record = records.get(event.id);
        if (record) {
          if (dateEditor) retiredDate = record.elements.some(element => dateEditor?.retire(element));
          if (disposed) return;
          resetRecord(record);
          clearIssues(record);
        }
      }
    } else if (event.type === "set" || event.type === "setMany") {
      for (const id of event.type === "setMany" ? event.ids : [event.id]) {
        const pending = drafts.get(id);
        const row = pending ? sourceRows.get(id) : undefined;
        if (pending && row && !reconciling) {
          for (const [field, draft] of pending) {
            if (!Object.is(readPath(row.value, draft.path), draft.baseline)) pending.delete(field);
          }
          if (!pending.size) drafts.delete(id);
        }
        const record = records.get(id);
        const clear = !reconciling && (fullPasteValidation || !pasteCommit?.events.has(event));
        if (clear) issueText.delete(id);
        if (record) {
          if (pending) resetRecord(record);
          if (clear) clearIssues(record);
        }
      }
    }
    if (!pasteCommit) bindRows(event.type === "replace" || event.type === "append" ? event : false, retiredDate);
  }
  function syncRecordSelection(id: RowId, record: RenderedRow<T>,
    selectedIds: ReadonlySet<RowId> = selection.membership(selection.selectedIds()),
    checkedIds: ReadonlySet<RowId> = selection.membership(selection.checkedIds())): void {
    const selectable = selection.eligible(id, "selection");
    for (const [index, button] of record.buttons.entries()) {
      button.disabled = record.buttonDisabled[index] || !selectable;
      button.setAttribute("aria-pressed", String(multiple ? selectedIds.has(id) : selection.selected() === id));
      if (multiple) {
        if (selection.selected() === id) button.setAttribute("aria-current", "true");
        else button.removeAttribute("aria-current");
      }
    }
    const checkable = record.checks.length ? selection.eligible(id, "check") : false;
    for (const [index, check] of record.checks.entries()) {
      check.checked = checkedIds.has(id);
      check.disabled = record.checkDisabled[index] || !checkable;
    }
  }

  function syncSelection(): void {
    if (!buttonIndexes.length && !checkIndexes.length && !headerChecks.length) return;
    const selectedIds = selection.membership(selection.selectedIds());
    const checkedIds = selection.membership(selection.checkedIds());
    for (const [id, record] of records) syncRecordSelection(id, record, selectedIds, checkedIds);
    for (const header of headerChecks) {
      const state = selection.checkState(header.scope);
      header.projected = state;
      header.element.checked = state.checked;
      header.element.indeterminate = state.indeterminate;
      header.element.disabled = header.disabled || state.total === 0 || checkMode === "single" && state.total > 1;
    }
  }

  function refreshFilters(): void {
    for (const binding of filterBindings) {
      const source = columnFilters.filterChoices(binding.key);
      const search = filterSearchElements
        .find(input => input.getAttribute("data-filter-search") === binding.key)?.value ?? "";
      if (binding.source !== source || binding.query !== search) {
        binding.shown = search ? columnFilters.filterChoices(binding.key, search) : source;
        binding.handle.setChoices(binding.shown.map(choice => ({ value: choice.value, label: `${choice.label} (${choice.count})` })));
        binding.source = source;
        binding.query = search;
      }
      binding.handle.setValue(columnFilters.columnFilter(binding.key) ?? source.map(choice => choice.value));
    }
  }

  function applyFilter(binding: typeof filterApplyBindings[number]): void {
    const query = binding.input.value;
    const blank = !query.trim();
    setColumnFilter(binding.key, blank ? null : columnFilters.filterChoices(binding.key, query).map(choice => choice.value));
    if (disposed) return;
    if (blank && binding.input.value === query) binding.input.value = "";
    refreshFilters();
  }

  function refreshView(admit?: (current: () => boolean) => void): (() => void) | undefined {
    const previousRequest = pageRequest;
    const previousState = pageState;
    const previousFiltered = filteredIds;
    const previousIds = new Set(records.keys());
    const previousVisible = visibleIds;
    const previousIndexes = visibleIndexes;
    const previousMergeKeys = mergeKeys;
    const scrollRoot = viewport?.root;
    const previousScroll = scrollRoot?.scrollTop;
    const previousAvailable = available;
    const previousGoal = unfinished;
    const restoreEmptyView = empty && restoreAttributes(empty, ["hidden"]);
    let current: (() => boolean) | undefined;
    try { return render(null, values.sourceEnabled ? owner => { current = owner; admit?.(owner); } : undefined); }
    catch (cause) {
      if (disposed || current && !current()) throw cause;
      pageRequest = previousRequest;
      pageState = previousState;
      filteredIds = previousFiltered;
      visibleIds = previousVisible;
      visibleIndexes = previousIndexes;
      mergeKeys = previousMergeKeys;
      available = previousAvailable;
      unfinished = previousGoal;
      viewport?.set(progressive ? previousVisible.slice(0, available) : previousVisible, false);
      if (scrollRoot && previousScroll !== undefined) scrollRoot.scrollTop = previousScroll;
      restoreEmptyView?.();
      syncRowIndexes();
      for (const [id, record] of records) {
        if (previousIds.has(id)) continue;
        if (current && !current()) throw cause;
        const sourceVersion = guarded ? record.sourceVersion : undefined;
        releaseRecord(record, sourceVersion);
        if (!guarded || records.get(id) === record && record.sourceVersion === sourceVersion) records.delete(id);
        if (current && !current()) throw cause;
      }
      mergeRows();
      throw cause;
    }
  }

  function applySort(compare: ((a: Snapshot<T>, b: Snapshot<T>) => number) | null,
    indicator?: SortIndicator, key: string | null = null): void {
    if (compare !== null && typeof compare !== "function") {
      throw gridError("GRID_SORT", "A sort comparator must be a function or null.");
    }
    if (indicator && (compare === null || !(indicator.column instanceof HTMLTableCellElement) ||
        indicator.column.tagName !== "TH" || !authoredHeaders.has(indicator.column) ||
        !["ascending", "descending"].includes(indicator.direction))) {
      throw gridError("GRID_SORT", "A sort indicator needs a table header and ascending or descending direction.");
    }
    const previous = sort;
    sort = compare;
    let notify: (() => void) | undefined;
    let current: (() => boolean) | undefined;
    try { notify = refreshView(owner => { current = owner; }); }
    catch (cause) { if (!current || current()) sort = previous; failBinding(cause); }
    if (sortIndicator) {
      const original = headerOriginals.get(sortIndicator.column) ?? null;
      if (original === null) sortIndicator.column.removeAttribute("aria-sort");
      else sortIndicator.column.setAttribute("aria-sort", original);
    }
    sortIndicator = indicator ?? null;
    sortKey = key;
    if (sortIndicator) {
      const column = sortIndicator.column;
      if (!headerOriginals.has(column)) headerOriginals.set(column, column.getAttribute("aria-sort"));
      column.setAttribute("aria-sort", sortIndicator.direction);
    }
    notify?.();
  }

  function restoreHeader(): void {
    for (const binding of filterBindings) binding.handle.dispose();
    filterBindings.length = 0;
    for (const header of headerChecks) {
      header.element.checked = header.checked;
      header.element.indeterminate = header.mixed;
      header.element.disabled = header.disabled;
    }
  }

  function restoreBusy(): void {
    if (progressive) restoreBusyAttribute();
  }

  function bindingResult(event: RowsEvent | null = lastBinding?.event ?? null,
    first = lastBinding?.first ?? true, complete = !unfinished && !operation): GridBindResult {
    return Object.freeze({ total: sourceRows.entries({ includeDeleted: true }).length,
      filtered: filteredIds.length, visible: visibleIds.length, mounted: records.size, event,
      available: progressive ? available : visibleIds.length, first: progressive ? first : true,
      last: !progressive || complete && available === visibleIds.length });
  }

  function windowIds(): readonly RowId[] {
    if (!viewport) return progressive ? visibleIds.slice(0, available) : visibleIds;
    const focused = root.ownerDocument.activeElement;
    const id = focused instanceof Element ? rowIds.get(focused.closest("tr")!) : undefined;
    return viewport.window(id ?? null);
  }

  function cancelOperation(): void {
    const current = operation;
    if (!current) return;
    operation = undefined;
    current.cancelled = true;
    if (current.timer !== undefined) bindingWindow.clearTimeout(current.timer);
    if (progressive && !current.completed) unfinished = { start: current.start, target: current.target, event: current.event, emit: current.emit };
    if (current.notify) { failedPrunes.push(current.notify); current.notify = undefined; }
    restoreBusy();
    current.reject(new DOMException("Grid binding aborted", "AbortError"));
  }

  function newOperation(goal: BindingGoal, notify?: () => void, admit?: (current: () => boolean) => void): BindingOperation {
    let resolve!: (result: GridBindResult) => void;
    let reject!: (cause: unknown) => void;
    const promise = new Promise<GridBindResult>((accept, fail) => { resolve = accept; reject = fail; });
    void promise.catch(() => {});
    const current: BindingOperation = { ...goal, promise, resolve, reject, completed: false, cancelled: false, started: false,
      notify, ids: [], cursor: 0, revision: viewRevision,
      rows: sourceRows.entries({ includeDeleted: true }), layout: columns.columns() };
    if (values.sourceEnabled) current.sources = new Map();
    operation = current;
    bindingPromise = promise;
    admit?.(() => !disposed && viewRevision === current.revision && bindingPromise === promise);
    return current;
  }

  function checkOperation(current: BindingOperation): void {
    if (operation !== current || disposed) throw new DOMException("Grid binding aborted", "AbortError");
    if (current.revision !== viewRevision || current.rows !== sourceRows.entries({ includeDeleted: true }) ||
        current.layout !== columns.columns()) {
      throw gridError("GRID_BIND_STALE", "The rows or view changed during progressive binding.");
    }
  }

  function notifyPrunes(current: BindingOperation): void {
    const pending = failedPrunes.splice(0);
    if (current.notify) { pending.push(current.notify); current.notify = undefined; }
    for (const notify of pending) {
      if (disposed) break;
      notify();
    }
  }

  function completeOperation(current: BindingOperation, emit: boolean, completeGoal = true): void {
    if (operation !== current || disposed) return;
    current.completed = true;
    if (completeGoal) unfinished = undefined;
    restoreBusy();
    notifyPrunes(current);
    if (operation !== current || disposed) return;
    const result = bindingResult(current.event, current.start === 0, !unfinished);
    if (emit && onBind) {
      try {
        const returned: unknown = onBind(result);
        if (returned !== null && (typeof returned === "object" || typeof returned === "function") &&
            typeof (returned as { then?: unknown }).then === "function") {
          void Promise.resolve(returned).catch(() => {});
          throw new TypeError("onBind must finish synchronously.");
        }
      } catch (cause) {
        if (cause instanceof FrameworkError && cause.api === "bindGrid") throw cause;
        throw new FrameworkError({ api: "bindGrid", code: "GRID_BIND", message: "The bind completion callback failed.",
          detail: { phase: "onBind" }, cause });
      }
    }
    if (operation !== current || disposed) return;
    if (current.sources) {
      checkOperation(current);
      for (const [record, snapshot] of current.sources) if (records.get(record.id) === record && record.snapshot === snapshot) record.acceptedSource = snapshot;
    }
    operation = undefined;
    lastBinding = result;
    current.resolve(result);
  }

  function failOperation(current: BindingOperation, cause: unknown, deferPrunes = false): void {
    if (operation !== current) return;
    if (current.timer !== undefined) bindingWindow.clearTimeout(current.timer);
    if (progressive && !current.completed) unfinished = { start: current.start, target: current.target, event: current.event, emit: current.emit };
    operation = undefined;
    restoreBusy();
    cleanupErrors.length = 0;
    if (deferPrunes) {
      if (current.notify) { failedPrunes.push(current.notify); current.notify = undefined; }
    } else {
      try { notifyPrunes(current); } catch { /* Keep the binding failure primary. */ }
    }
    current.reject(cause);
  }

  function scheduleOperation(current: BindingOperation, delay: number): void {
    if (operation !== current || disposed) return;
    root.setAttribute("aria-busy", "true");
    current.timer = bindingWindow.setTimeout(() => {
      current.timer = undefined;
      continueOperation(current, false);
    }, delay);
  }

  function continueOperation(current: BindingOperation, initial: boolean): (() => void) | undefined {
    if (operation !== current || disposed) return;
    try {
      checkOperation(current);
      if (!current.started) {
        current.started = true;
        renderWindow(false, current.ids.filter(id => records.has(id)), true, false);
        checkOperation(current);
      }
      while (current.cursor < current.ids.length) {
        const id = current.ids[current.cursor++];
        const snapshot = sourceRows.get(id);
        const record = records.get(id);
        const changed = snapshot !== record?.snapshot || values.sourceEnabled && record !== undefined && snapshot !== record.acceptedSource && current.sources?.get(record) !== snapshot;
        if (changed && snapshot) {
          const existed = records.has(id);
          let sourceVersion: number | undefined;
          try {
            renderWindow(false, [id], false, true, guarded ? version => { sourceVersion = version; } : undefined);
            checkOperation(current);
          } catch (cause) {
            if (operation === current) {
              const record = records.get(id);
              if (record && (!guarded || sourceVersion !== undefined && record.sourceVersion === sourceVersion)) {
                if (!existed) {
                  try { releaseRecord(record, sourceVersion); } catch {}
                  if (!guarded || records.get(id) === record && record.sourceVersion === sourceVersion) records.delete(id);
                } else {
                  hooks.release(id);
                  if (sourceVersion === undefined || record.sourceVersion === sourceVersion) {
                    resetRecord(record);
                    if (values.sourceEnabled) record.acceptedSource = undefined;
                  }
                }
              }
            }
            throw cause;
          }
        }
        if (!viewport) available = Math.max(available, (visibleIndexes.get(id) ?? -1) + 1);
        if (changed && current.cursor < current.ids.length && (initial || (progressive?.delay ?? 0) > 0)) {
          scheduleOperation(current, progressive?.delay ?? 0);
          return;
        }
      }
      checkOperation(current);
      if (viewport) {
        const needed = windowIds();
        if (needed.some(id => {
          const record = records.get(id), snapshot = sourceRows.get(id);
          return record?.snapshot !== snapshot || values.sourceEnabled && record !== undefined && record.acceptedSource !== snapshot && current.sources?.get(record) !== snapshot;
        })) {
          current.ids = needed;
          current.cursor = 0;
          scheduleOperation(current, progressive?.delay ?? 0);
          return;
        }
      }
      available = current.target;
      renderWindow(false, windowIds(), true, false);
      checkOperation(current);
      const complete = () => {
        try { completeOperation(current, current.emit !== false); }
        catch (cause) { failOperation(current, cause); throw cause; }
      };
      if (initial) return complete;
      complete();
    } catch (cause) {
      if (operation === current) {
        try { renderWindow(false, windowIds().filter(id => records.has(id)), true, false); }
        catch { /* Preserve the original preparation or completion failure. */ }
        failOperation(current, cause, initial);
      }
      if (initial && !(cause instanceof DOMException && cause.name === "AbortError")) throw cause;
    }
  }

  function startProgressive(goal: BindingGoal, notify?: () => void, initial = true, admit?: (current: () => boolean) => void) {
    unfinished = goal;
    const current = newOperation(goal, notify, admit);
    if (viewport) {
      available = goal.target;
      viewport.set(visibleIds.slice(0, available));
      current.ids = windowIds();
    } else current.ids = visibleIds.slice(0, goal.target);
    if (!initial) scheduleOperation(current, 0);
    return { current, complete: initial ? continueOperation(current, true) : undefined };
  }

  function renderMore(): Promise<GridBindResult> {
    bindable();
    if (operation && !operation.completed) return operation.promise;
    if (!progressive || !unfinished && available >= visibleIds.length) {
      return bindingPromise ?? Promise.resolve(bindingResult(null, true, true));
    }
    cancelOperation();
    const goal = unfinished ?? { start: available, target: Math.min(visibleIds.length, available + progressive.size), event: null };
    goal.target = Math.min(visibleIds.length, Math.max(goal.target, available));
    return startProgressive(goal, undefined, false).current.promise;
  }

  function updateWindow(): void {
    if (!progressive) { renderWindow(); return; }
    try {
      if (operation && !operation.completed) {
        checkOperation(operation);
        operation.ids = windowIds();
        operation.cursor = 0;
        renderWindow(false, operation.ids.filter(id => records.has(id)), true, false);
      } else renderWindow();
    } catch (cause) {
      if (operation) failOperation(operation, cause);
      else {
        const failed = newOperation({ start: available, target: available, event: null, emit: false });
        failOperation(failed, cause);
      }
    }
  }

  function render(bindingEvent: RowsEvent | null | false = false, admit?: (current: () => boolean) => void): (() => void) | undefined {
    if (disposed) return;
    bindable();
    cancelOperation();
    viewRevision++;
    const admittedRevision = viewRevision;
    let admittedBinding = bindingPromise;
    const preflight = values.sourceEnabled ? () => !disposed && viewRevision === admittedRevision && bindingPromise === admittedBinding : undefined;
    if (preflight) admit?.(preflight);
    const previousAvailable = available;
    const priorFocus = root.ownerDocument.activeElement;
    let notify: (() => void) | undefined;
    let current: BindingOperation | undefined;
    try {
      notify = selection.prune();
      if (notify) syncSelection();
      if (preflight && !preflight()) throw gridError("GRID_BIND_STALE", "The view changed during binding preparation.");
      if (disposed) return;
      const entries = statusEntries();
      const filtered = entries.filter(row => (!filter || filter(row.value)) && columnFilters.matches(row.value));
      if (preflight && !preflight()) throw gridError("GRID_BIND_STALE", "The view changed during binding preparation.");
      if (sort) filtered.sort((left, right) => sort!(left.value, right.value));
      if (preflight && !preflight()) throw gridError("GRID_BIND_STALE", "The view changed during binding preparation.");
      for (const binding of filterBindings) {
        columnFilters.filterChoices(binding.key);
        if (preflight && !preflight()) throw gridError("GRID_BIND_STALE", "The view changed during binding preparation.");
      }
      const pages = pageRequest ? Math.ceil(filtered.length / pageRequest.size) : 0;
      const page = pageRequest ? Math.min(pageRequest.page, Math.max(1, pages)) : 0;
      if (pageRequest && page !== pageRequest.page) pageRequest = { page, size: pageRequest.size };
      pageState = pageRequest ? Object.freeze({ page, size: pageRequest.size, total: filtered.length, pages }) : null;
      const displayed = pageRequest ? filtered.slice((page - 1) * pageRequest.size, page * pageRequest.size) : filtered;
      const nextMergeKeys = body.merged ? new Map(displayed.map(row => [row.id, body.keys(row.value)])) : mergeKeys;
      visibleIds = Object.freeze(displayed.map(row => row.id));
      if (viewport || progressive || body.merged || options.revealInvalid) visibleIndexes = new Map(visibleIds.map((id, index) => [id, index]));
      mergeKeys = nextMergeKeys;
      filteredIds = Object.freeze(filtered.map(row => row.id));
      root.setAttribute("data-changed", String(sourceRows.changes().length > 0));
      const emptyFocus = empty?.contains(root.ownerDocument.activeElement) && visibleIds.length > 0;
      if (empty) empty.hidden = visibleIds.length > 0;
      const focusedRow = priorFocus instanceof Element ? rowIds.get(priorFocus.closest("tr")!) : undefined;
      const focusCount = focusedRow === undefined ? 0 : (visibleIndexes.get(focusedRow) ?? -1) + 1;
      const ordinary = bindingEvent === false;
      const append = bindingEvent !== null && bindingEvent !== false && bindingEvent.type === "append";
      if (progressive) {
        if (ordinary || append) available = Math.min(visibleIds.length, Math.max(previousAvailable, focusCount));
        else { available = 0; unfinished = undefined; }
      } else available = visibleIds.length;
      if (progressive && !ordinary) {
        const pending = append && unfinished;
        const target = Math.min(visibleIds.length, Math.max(focusCount,
          pending ? pending.target : append ? available + progressive.size : progressive.size));
        const start = pending ? pending.start : append ? available : 0;
        const pruned = notify;
        notify = undefined;
        const started = startProgressive({ start, target, event: bindingEvent }, pruned, true, admit);
        current = started.current;
        if (disposed || started.current.cancelled || bindingPromise !== started.current.promise || started.current.revision !== viewRevision) return;
        syncRowIndexes();
        focusAfterDisable(priorFocus);
        refreshFilters();
        if (emptyFocus) focusContent();
        return started.complete;
      }
      viewport?.set(progressive ? visibleIds.slice(0, available) : visibleIds);
      current = newOperation({ start: progressive ? unfinished?.start ?? 0 : 0, target: available,
        event: bindingEvent === false ? null : bindingEvent }, notify, admit);
      notify = undefined;
      const afterRows = renderWindow(true);
      focusAfterDisable(priorFocus);
      refreshFilters();
      if (emptyFocus) focusContent();
      const completed = current;
      return () => {
        try {
          afterRows?.();
          completeOperation(completed, bindingEvent !== false, !progressive || !unfinished);
        } catch (cause) { failOperation(completed, cause); throw cause; }
      };
    } catch (cause) {
      if (preflight && !current && !preflight()) throw cause;
      if (current) failOperation(current, cause, true);
      else if (!disposed && notify) { failedPrunes.push(notify); notify = undefined; }
      if (!operation && !current) {
        bindingPromise = Promise.reject(cause);
        if (values.sourceEnabled) admittedBinding = bindingPromise;
        void bindingPromise.catch(() => {});
      }
      throw cause;
    }
  }

  function bindRows(event: RowsEvent | null | false = false, retiredDate = false): void {
    let notify: (() => void) | undefined;
    try {
      if (retiredDate && dateEditor) dateEditor.focusAfterRetire(() => { notify = render(event); });
      else notify = render(event);
    } catch (cause) { failBinding(cause); }
    notify?.();
  }

  function setColumnFilter(key: string, values: readonly SelectValue[] | null): void {
    active();
    try { columnFilters.setColumnFilter(key, values); }
    catch (cause) { failBinding(cause); }
  }

  let valueRenderVersion = 0;
  function renderWindow(deferHooks = false, requested?: readonly RowId[], place = true, prepare = true,
    admitSource?: (version: number) => void): (() => void) | undefined {
    if (disposed) return;
    bindable();
    const valueVersion = values.enabled || guarded || dateEditor ? ++valueRenderVersion : 0;
    if (guarded) admitSource?.(valueVersion);
    const activeOperation = operation;
    const sourcePending = values.sourceEnabled ? new Map<RenderedRow<T>, RowSnapshot<T>>() : undefined;
    if (place) body.resetMerges();
    const dateOpener = dateEditor?.focusedOpener();
    const focused = dateOpener ?? root.ownerDocument.activeElement;
    const focusedRow = focused instanceof Element ? focused.closest("tr") : null;
    const focusedId = focusedRow && rowIds.get(focusedRow);
    const nextIds = requested ?? windowIds();
    const existing = new Set(nextIds.filter(id => records.has(id)));
    const rebound: RenderedRow<T>[] = [];
    let pinLayoutChanged = false;
    const revision = viewRevision;
    const source = sourceRows.entries({ includeDeleted: true });
    const layout = columns.columns();
    const current = values.enabled || guarded ? () => {
      const live = !disposed && valueVersion === valueRenderVersion &&
        (!values.sourceEnabled || operation === activeOperation) &&
        source === sourceRows.entries({ includeDeleted: true }) && revision === viewRevision && layout === columns.columns();
      if (guarded && !live) { active(); throw gridError("GRID_BIND_STALE", "The rows or view changed during a row callback."); }
      return live;
    } : undefined;
    const check = (id?: RowId) => {
      active();
      if (current && !current() || source !== sourceRows.entries({ includeDeleted: true }) || revision !== viewRevision || layout !== columns.columns()) {
        throw gridError("GRID_BIND_STALE", "The rows or view changed during a row callback.", { id });
      }
    };
    try {
      for (const id of prepare ? nextIds : []) {
        const snapshot = sourceRows.get(id);
        if (!snapshot) continue;
        let record = records.get(id);
        if (!record) {
          record = createRecord(id, () => check(id));
          if (guarded) record.sourceVersion = valueVersion;
          records.set(id, record);
          rowRules.attach(record, () => check(id));
          if (beforeRowBind || values.sourceEnabled || !place) for (const element of record.elements) {
            if (current && !current()) return;
            anchor.parentNode!.insertBefore(element, anchor);
            if (current && !current()) return;
          }
        }
        if (guarded) record.sourceVersion = valueVersion;
        if (values.sourceEnabled) for (const element of record.elements) if (element.parentNode !== anchor.parentNode) {
          if (current && !current()) return;
          anchor.parentNode!.insertBefore(element, anchor);
          if (current && !current()) return;
        }
        publishGroups(record, snapshot, current);
        if (current && !current()) return;
        if (record.snapshot !== snapshot) {
          pinLayoutChanged = true;
          renderStatus(record, snapshot);
          if (hooks.enabled) {
            hooks.before(snapshot, record.elements, () => check(id));
            rebound.push(record);
            if (beforeRowBind) rowRules.before(record, () => check(id));
          }
          if (snapshot.status === "delete") for (const control of record.controls) control.disabled = true;
        }
        renderRecord(record, snapshot, current);
        if (values.enabled || guarded) check(id);
        sourcePending?.set(record, snapshot);
        const issues = issueText.get(id);
        if (issues) showIssues(record, issues);
        if (current && !current()) return;
        if (!place) {
          syncRecordSelection(id, record);
          if (progressive || viewport) for (const [physical, element] of record.elements.entries()) {
            element.setAttribute("aria-rowindex", String(templatePosition + visibleIndexes.get(id)! * templates.length + physical + 1));
          }
        }
      }
    } catch (cause) {
      for (const record of rebound) if (!guarded || record.sourceVersion === valueVersion) {
        hooks.release(record.id);
        if (!guarded || record.sourceVersion === valueVersion) {
          resetRecord(record);
          if (values.sourceEnabled) record.acceptedSource = undefined;
        }
      }
      for (const id of nextIds) if (!existing.has(id)) {
        const record = records.get(id);
        if (record && (!guarded || record.sourceVersion === valueVersion)) {
          try { releaseRecord(record, guarded ? valueVersion : undefined); } catch {}
          if (!guarded || records.get(id) === record && record.sourceVersion === valueVersion) records.delete(id);
        }
      }
      throw cause;
    }
    if (pinLayoutChanged) columns.invalidatePinned();
    if (place && (viewport || nextIds.length !== mountedIds.length || nextIds.some((id, index) => id !== mountedIds[index]))) {
      const nextSet = new Set(nextIds);
      const restoreFocus = focused instanceof HTMLElement && focusedId !== undefined &&
        focusedId !== null && nextSet.has(focusedId);
      const moveFocus = focused instanceof HTMLElement && focusedId !== undefined &&
        focusedId !== null && !nextSet.has(focusedId);
      const sameView = () => !disposed && valueVersion === valueRenderVersion && revision === viewRevision &&
        source === sourceRows.entries({ includeDeleted: true }) && layout === columns.columns();
      if (moveFocus && dateOpener && dateEditor?.focusedOpener() === dateOpener) {
        dateEditor.retire();
        if (!sameView()) return;
      }
      const selection = restoreFocus &&
        (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) &&
        focused.selectionStart !== null && focused.selectionEnd !== null
        ? [focused.selectionStart, focused.selectionEnd] as const : null;
      if (viewport) viewport.place(new Map(nextIds.flatMap(id => {
        const record = records.get(id);
        return record ? [[id, record.elements] as const] : [];
      })), columns.columns().filter(column => !column.hidden).length || body.columnCount);
      else {
        for (const id of mountedIds) if (!nextSet.has(id)) {
          for (const element of records.get(id)?.elements ?? []) {
            if (current && !current()) return;
            element.remove();
          }
        }
        if (current && !current()) return;
        let cursor: Node = anchor;
        for (let index = nextIds.length - 1; index >= 0; index--) {
          const elements = records.get(nextIds[index])!.elements;
          for (let physical = elements.length - 1; physical >= 0; physical--) {
            const element = elements[physical];
            if (current && !current()) return;
            if (element !== focusedRow && element.nextSibling !== cursor) anchor.parentNode!.insertBefore(element, cursor);
            if (current && !current()) return;
            cursor = element;
          }
        }
      }
      if (current && !current()) return;
      if (restoreFocus && !dateOpener && root.ownerDocument.activeElement !== focused) {
        focused.focus({ preventScroll: true });
        if (selection && (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement)) {
          focused.setSelectionRange(...selection);
        }
      } else if (moveFocus) {
        if (!dateOpener) focusContent(nextSet);
        else if (root.ownerDocument.activeElement === root.ownerDocument.body) dateEditor?.focusAfterRetire(() => focusContent(nextSet));
      }
      if (dateOpener && !sameView()) return;
      if (current && !current()) return;
      mountedIds = nextIds;
      for (const [id, record] of records) {
        if (nextSet.has(id)) continue;
        if (values.sourceEnabled && current && !current()) return;
        const sourceVersion = guarded ? record.sourceVersion : undefined;
        releaseRecord(record, sourceVersion);
        if (!guarded || records.get(id) === record && record.sourceVersion === sourceVersion) records.delete(id);
        if (values.sourceEnabled && current && !current()) return;
      }
    }
    if (current && !current()) return;
    if (place) { mergeRows(); syncRowIndexes(); syncSelection(); if (!rebound.length) columns.measurePinned(); }
    focusAfterDisable(focused);
    if (!rebound.length && !cleanupErrors.length && !sourcePending?.size) return;
    const complete = () => {
      const priorFocus = root.ownerDocument.activeElement;
      try {
        for (const record of rebound) {
          hooks.after(record.id, () => check(record.id));
          if (sourceRows.get(record.id)?.status === "delete") for (const control of record.controls) control.disabled = true;
          if (!place) syncRecordSelection(record.id, record);
        }
        if (hooks.enabled || values.sourceEnabled) check();
        if (rebound.length) columns.invalidatePinned();
        if (place && rebound.length) { mergeRows(); syncSelection(); viewport?.invalidate(); columns.measurePinned(); }
        focusAfterDisable(priorFocus);
        cleanupFailure();
        if (sourcePending) {
          check();
          if (operation !== activeOperation) throw gridError("GRID_BIND_STALE", "The binding operation changed during source binding.");
          if (activeOperation) checkOperation(activeOperation);
          for (const [record, snapshot] of sourcePending) if (records.get(record.id) === record && record.snapshot === snapshot) {
            if (activeOperation) activeOperation.sources!.set(record, snapshot);
            else record.acceptedSource = snapshot;
          }
        }
      } catch (cause) {
        for (const record of rebound) if (!guarded || record.sourceVersion === valueVersion) {
          hooks.release(record.id);
          if (!guarded || record.sourceVersion === valueVersion) {
            resetRecord(record);
            if (values.sourceEnabled) record.acceptedSource = undefined;
          }
        }
        if (!values.sourceEnabled || valueVersion === valueRenderVersion) cleanupErrors.length = 0;
        throw cause;
      }
    };
    if (deferHooks) return complete;
    complete();
  }

  function focusContent(placed?: ReadonlySet<RowId>): void {
    const candidates = [...root.querySelectorAll<HTMLElement>(
      'tbody button:not(:disabled), tbody input:not(:disabled), tbody textarea:not(:disabled), tbody select:not(:disabled)'
    ), ...root.querySelectorAll<HTMLElement>('thead button:not(:disabled)')];
    if (candidates.some(element => {
      const row = element.closest("tr");
      const id = row ? rowIds.get(row) : undefined;
      return (id === undefined || !placed || placed.has(id)) && focusVisible(element);
    })) return;
    if (!root.hasAttribute("tabindex")) { root.tabIndex = -1; rootFocusTabIndex = true; }
    focusVisible(root);
  }

  function focusAfterDisable(focused: Element | null): void {
    if (!(focused instanceof HTMLElement) || !focused.matches(":disabled")) return;
    const row = focused.closest<HTMLTableRowElement>("tr");
    const active = root.ownerDocument.activeElement;
    if (row && rowIds.has(row) && (active === focused || active === root.ownerDocument.body)) focusContent();
  }

  function mergeRows(): void {
    if (!body.merged) return;
    body.merge(mountedIds.flatMap(id => {
      const record = records.get(id);
      return record ? [{ elements: record.elements, mergeCells: record.mergeCells,
        keys: mergeKeys.get(id)!, index: visibleIndexes.get(id)!, status: sourceRows.get(id)?.status }] : [];
    }), root.ownerDocument.activeElement);
  }

  function syncRowIndexes(): void {
    if (!viewport && !progressive) return;
    root.setAttribute("aria-rowcount", String(staticRows.length + visibleIds.length * templates.length));
    for (const [index, row] of staticRows.entries()) {
      const original = staticRowIndexes[index];
      row.setAttribute("aria-rowindex", String(original + 1 + (original > templatePosition ? (visibleIds.length - 1) * templates.length : 0)));
    }
    for (const [id, record] of records) {
      const index = visibleIndexes.get(id);
      if (index !== undefined) for (const [physical, element] of record.elements.entries()) {
        element.setAttribute("aria-rowindex", String(templatePosition + index * templates.length + physical + 1));
      }
    }
  }

  function onClick(event: MouseEvent): void {
    const target = event.target;
    if (event.defaultPrevented || !(target instanceof Element)) return;
    if (target.closest("table") !== root) return;
    const sortButton = target.closest<HTMLButtonElement>("button[data-sort-column]");
    if (sortButton && sortButtons.includes(sortButton) && !sortButton.matches(":disabled")) {
      const key = sortButton.getAttribute("data-sort-column")!;
      const direction = sortKey !== key ? "ascending" : sortIndicator?.direction === "ascending" ? "descending" : null;
      const compare = sorters.get(key)!;
      applySort(direction === null ? null : direction === "ascending" ? compare : (a, b) => -compare(a, b),
        direction === null ? undefined : { column: sortButton.closest("th")!, direction }, direction === null ? null : key);
      return;
    }
    const apply = target.closest<HTMLButtonElement>("button[data-apply-filter]");
    const filterApply = filterApplyBindings.find(binding => binding.element === apply);
    if (filterApply && !filterApply.element.matches(":disabled") && !disabled(filterApply.input)) {
      event.preventDefault();
      applyFilter(filterApply);
      return;
    }
    const reset = target.closest<HTMLButtonElement>("button[data-clear-filter]");
    if (reset && root.tHead?.contains(reset) && !reset.matches(":disabled")) {
      setColumnFilter(reset.getAttribute("data-clear-filter")!, null);
      return;
    }
    const action = target.closest<HTMLButtonElement>("button[data-row-action]");
    if (action && !action.matches(":disabled")) {
      const id = rowIds.get(action.closest("tr")!);
      const row = id === undefined ? undefined : sourceRows.get(id);
      if (row) options.onRowAction?.({ action: action.getAttribute("data-row-action")!, id: row.id, row, element: action, event });
      return;
    }
    const button = target.closest<HTMLButtonElement>("button[data-select-row]");
    const row = button?.closest<HTMLTableRowElement>("tr");
    const id = row ? rowIds.get(row) : undefined;
    if (button) {
      if (id !== undefined && !button.matches(":disabled")) selection.choose(id, event);
      return;
    }
    if (!options.selectOnRowClick || target.closest("[hidden], [inert]")) return;
    const record = target.closest<HTMLTableRowElement>("tr");
    const interactive = target.closest(`${interactiveContent}, label, [role="button"], [role="link"]`);
    if (interactive && record?.contains(interactive)) return;
    const recordId = record ? rowIds.get(record) : undefined;
    if (recordId !== undefined && records.get(recordId)?.buttons.some(button => button.tabIndex >= 0 && !button.matches(":disabled") &&
        !button.closest("[hidden], [inert]") && button.getClientRects().length > 0 &&
        bindingWindow.getComputedStyle(button).visibility === "visible")) selection.choose(recordId, event);
  }

  function reveal(id: RowId, request?: { block?: ScrollLogicalPosition }): void {
    active();
    if (request !== undefined && (!request || typeof request !== "object" || Array.isArray(request))) {
      throw gridError("GRID_VIEWPORT_ALIGN", "Reveal options need a block of nearest, start, center or end.");
    }
    const requested = request?.block;
    const block = requested === undefined ? "nearest" : requested;
    active();
    if (!["nearest", "start", "center", "end"].includes(block)) {
      throw gridError("GRID_VIEWPORT_ALIGN", "Reveal options need a block of nearest, start, center or end.");
    }
    const row = sourceRows.get(id);
    if (!row || !visibleIds.includes(id)) {
      throw gridError("GRID_VIEWPORT_ROW", "Reveal needs a row in the current logical page.", { id });
    }
    if (progressive && visibleIndexes.get(id)! >= available) {
      const start = unfinished?.start ?? available;
      const target = Math.min(visibleIds.length, Math.max(unfinished?.target ?? available, visibleIndexes.get(id)! + 1));
      cancelOperation();
      available = target;
      unfinished = undefined;
      viewport?.set(visibleIds.slice(0, available));
      const demand = newOperation({ start, target, event: null });
      try {
        renderWindow();
        completeOperation(demand, true);
      } catch (cause) { failOperation(demand, cause); throw cause; }
      if (disposed || demand.cancelled || demand.revision !== viewRevision || operation) return;
    } else if (progressive && operation) {
      cancelOperation();
      renderWindow();
    }
    if (viewport) {
      const previousScroll = viewport.root.scrollTop;
      try { viewport.reveal(id, block); renderWindow(); }
      catch (cause) {
        if (disposed) throw cause;
        viewport.set(progressive ? visibleIds.slice(0, available) : visibleIds, false);
        viewport.root.scrollTop = previousScroll;
        throw cause;
      }
    }
    else records.get(id)?.elements.find(element => element.getClientRects().length)?.scrollIntoView({ block, inline: "nearest" });
  }

  function rowControls(record: RenderedRow<T>): HTMLElement[] {
    return record.elements.flatMap(row => [...row.querySelectorAll<HTMLElement>(
      'button, input, textarea, select, a[href], [tabindex], [contenteditable="true"]'
    )]).filter(element => element.tabIndex >= 0 && !element.matches(":disabled") &&
      !element.closest("[hidden], [inert]") && element.getClientRects().length > 0 &&
      root.ownerDocument.defaultView!.getComputedStyle(element).visibility === "visible");
  }

  function validationResult(issues: readonly ValidationIssue[]): ValidationResult {
    if (!options.revealInvalid || !issues.length) return { valid: issues.length === 0, issues };
    const first = issues.find(issue => issue.rowId !== null && visibleIndexes.has(issue.rowId));
    if (!first || first.rowId === null) return { valid: false, issues };
    const revision = viewRevision;
    reveal(first.rowId);
    if (disposed || revision !== viewRevision) return { valid: false, issues: issues.map(issue => ({ ...issue, element: undefined })) };
    const fields = (id: RowId | null, field: string) => {
      const record = id === null ? undefined : records.get(id);
      return [
        ...record?.texts.filter(binding => binding.descriptor.name === field).flatMap(binding => binding.elements) ?? [],
        ...record?.selects.filter(binding => binding.descriptor.name === field).map(binding => binding.element) ?? []
      ];
    };
    fields(first.rowId, first.field).some(focusVisible);
    return { valid: false, issues: issues.map(issue => ({ ...issue,
      element: fields(issue.rowId, issue.field).find(element => element.isConnected) })) };
  }

  let pointedField: HTMLElement | undefined;
  function onValuePointer(event: PointerEvent): void { pointedField = event.target instanceof HTMLElement ? event.target : undefined; }
  function onValuePointerEnd(): void { pointedField = undefined; }
  function onFocusIn(event: FocusEvent): void {
    const target = event.target;
    const pointed = target === pointedField;
    pointedField = undefined;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) ||
        !textLengthControl(target) || target.readOnly || disabled(target)) return;
    const entry = edits.get(target);
    const row = entry && sourceRows.get(entry.id);
    if (!entry || !row || drafts.get(entry.id)?.has(entry.binding.descriptor.name)) return;
    const raw = readPath(row.value, entry.binding.descriptor.path), before = target.value;
    if (before === (raw == null ? "" : String(raw))) return;
    const { selectionStart: start, selectionEnd: end, selectionDirection: direction } = target;
    display(target, raw);
    if (start !== null && end !== null) {
      const selectAll = start === 0 && (end === before.length || !pointed && end === 0), length = target.value.length;
      target.setSelectionRange(selectAll ? 0 : Math.min(start, length), selectAll ? length : Math.min(end, length), direction ?? undefined);
    }
  }

  let focusCleanup = false;
  function onFocusOut(event: FocusEvent): void {
    if (validateOn === "blur" && event.target instanceof HTMLElement) {
      const entry = edits.get(event.target);
      const next = event.relatedTarget;
      if (entry && !(next instanceof HTMLElement && entry.binding.elements.includes(next)) && drafts.get(entry.id)?.has(entry.binding.descriptor.name)) {
        reconcile(entry.id, autoValidate);
      }
    }
    if (values.enabled && (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) &&
        textLengthControl(event.target) && !event.target.readOnly) {
      const entry = edits.get(event.target);
      const row = entry && sourceRows.get(entry.id), record = entry && records.get(entry.id);
      if (entry && row && record && !drafts.get(entry.id)?.has(entry.binding.descriptor.name)) {
        const current = () => !disposed && sourceRows.get(entry.id) === row && records.get(entry.id) === record;
        renderText(entry.binding, row, current, true);
      }
    }
    if (!viewport || focusCleanup) return;
    focusCleanup = true;
    queueMicrotask(() => {
      focusCleanup = false;
      if (!disposed) updateWindow();
    });
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (!(event.target instanceof Element)) return;
    if (event.key === "Enter" && !event.isComposing && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      const binding = filterApplyBindings.find(binding => binding.input === event.target && !binding.element.matches(":disabled"));
      if (binding && !disabled(binding.input)) {
        event.preventDefault();
        applyFilter(binding);
        return;
      }
    }
    if (event.key === "Enter" && !event.isComposing && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
        validateOn !== "manual" && event.target instanceof HTMLInputElement &&
        ["text", "search", "tel", "url", "email", "password", "number"].includes(event.target.type)) {
      const entry = edits.get(event.target);
      if (entry && !disabled(event.target) && !event.target.readOnly) {
        event.preventDefault();
        draft(entry.id, entry.binding.descriptor.name, entry.binding.descriptor.path, event.target.value, true);
        return;
      }
    }
    if (viewport && event.key === "Tab" && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const id = rowIds.get(event.target.closest("tr")!);
      const record = id === undefined ? undefined : records.get(id);
      if (id !== undefined && record) {
        const controls = rowControls(record);
        if (event.target === (event.shiftKey ? controls[0] : controls.at(-1))) {
          const step = event.shiftKey ? -1 : 1;
          for (let index = visibleIds.indexOf(id) + step; index >= 0 && index < visibleIds.length; index += step) {
            const targetId = visibleIds[index];
            const revision = viewRevision;
            reveal(targetId);
            if (disposed || revision !== viewRevision) return;
            const nextRecord = records.get(targetId);
            if (!nextRecord) return;
            const candidates = rowControls(nextRecord);
            const target = event.shiftKey ? candidates.at(-1) : candidates[0];
            if (!target) continue;
            event.preventDefault();
            focusVisible(target);
            return;
          }
        }
      }
      return;
    }
    if (!multiple) return;
    const button = event.target.closest<HTMLButtonElement>("button[data-select-row]");
    if (!button || button.closest("table") !== root || button.matches(":disabled")) return;
    const origin = rowIds.get(button.closest("tr")!);
    if (origin === undefined || !records.get(origin)?.buttons.includes(button)) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
      event.preventDefault();
      selection.setSelected(visibleIds.filter(id => selection.eligible(id, "selection")), event);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      selection.setSelected([], event);
      return;
    }
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    const focusable = (target: HTMLButtonElement) => target.isConnected && !target.matches(":disabled") &&
      !target.closest("[hidden], [inert]") && target.getClientRects().length > 0 &&
      bindingWindow.getComputedStyle(target).visibility === "visible";
    if (viewport) {
      const revision = viewRevision;
      const step = event.key === "ArrowUp" || event.key === "End" ? -1 : 1;
      const start = event.key === "Home" ? 0 : event.key === "End" ? visibleIds.length - 1
        : (visibleIndexes.get(origin) ?? -1) + step;
      for (let index = start; index >= 0 && index < visibleIds.length; index += step) {
        const id = visibleIds[index];
        const eligible = selection.eligible(id, "selection");
        if (disposed || revision !== viewRevision) return;
        if (!eligible) continue;
        const probe = !records.has(id);
        let staged: RenderedRow<T> | undefined, sourceVersion: number | undefined;
        let failed = false;
        try {
          if (probe) try { renderWindow(false, [id], false); }
          finally {
            if (!disposed && revision === viewRevision) {
              staged = records.get(id);
              sourceVersion = staged?.sourceVersion;
            }
          }
          if (disposed || revision !== viewRevision) return;
          if (!records.get(id)?.buttons.some(focusable)) continue;
          event.preventDefault();
          if (event.shiftKey && !selection.choose(id, event, origin)) return;
          if (disposed || revision !== viewRevision) return;
          reveal(id);
          if (disposed || revision !== viewRevision) return;
          const target = records.get(id)?.buttons.find(focusable);
          if (target) focusVisible(target);
          return;
        } catch (cause) {
          failed = true;
          throw cause;
        } finally {
          if (staged && !disposed && records.get(id) === staged && staged.sourceVersion === sourceVersion && !mountedIds.includes(id)) {
            try { releaseRecord(staged, sourceVersion); cleanupFailure(); }
            catch (cause) { if (!failed) throw cause; }
            finally {
              if (records.get(id) === staged && staged.sourceVersion === sourceVersion && !mountedIds.includes(id)) records.delete(id);
            }
          }
        }
      }
      event.preventDefault();
      return;
    }
    const buttons = visibleIds.flatMap(id => selection.eligible(id, "selection")
      ? (records.get(id)?.buttons ?? []).filter(focusable) : []);
    const index = buttons.indexOf(button);
    const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1
      : index + (event.key === "ArrowDown" ? 1 : -1);
    const target = buttons[Math.max(0, Math.min(buttons.length - 1, next))];
    if (!target) return;
    event.preventDefault();
    const id = rowIds.get(target.closest("tr")!)!;
    if (!event.shiftKey || selection.choose(id, event, origin)) focusVisible(target);
  }

  function draft(id: RowId, field: string, path: readonly string[], entered: unknown, commit: boolean): void {
    const row = sourceRows.get(id);
    if (!row || row.status === "delete") return;
    const pending = drafts.get(id) ?? new Map<string, FieldDraft>();
    const baseline = pending.get(field)?.baseline ?? readPath(row.value, path);
    pending.set(field, { entered, baseline, path });
    drafts.set(id, pending);
    if (commit) reconcile(id, autoValidate);
    else if (validateOn === "change") validateRow(row, autoValidate);
  }

  function dateTarget(source: HTMLElement, field?: string): DateEditorTarget | undefined {
    const rowElement = source.closest("tr");
    const id = rowElement ? rowIds.get(rowElement) : undefined;
    const record = id === undefined ? undefined : records.get(id);
    if (!record || source.closest("table") !== root) return;
    const input = field === undefined ? source : record.texts.find(binding => binding.descriptor.name === field)?.element;
    if (!(input instanceof HTMLInputElement)) return;
    const entry = edits.get(input);
    if (!entry || entry.id !== record.id || entry.binding.descriptor.kind !== "single") return;
    const { name, path } = entry.binding.descriptor;
    const rowId = record.id;
    const current = () => {
      const row = sourceRows.get(rowId);
      return !disposed && records.get(rowId) === record && edits.get(input) === entry &&
        row !== undefined && row.status !== "delete";
    };
    return { input, field: name, rowId, current,
      read() {
        const draft = drafts.get(rowId)?.get(name);
        return draft ? draft.entered : readPath(sourceRows.get(rowId)?.value, path);
      },
      enter(value) {
        if (!current()) return;
        input.value = value;
        draft(rowId, name, path, input.value, validateOn !== "manual");
      }
    };
  }

  function onInput(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement && root.tHead?.contains(target) && target.hasAttribute("data-filter-search")) {
      refreshFilters();
      return;
    }
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    if (target.readOnly || disabled(target) || target instanceof HTMLInputElement && ["checkbox", "radio"].includes(target.type)) return;
    const entry = edits.get(target);
    if (!entry) return;
    draft(entry.id, entry.binding.descriptor.name, entry.binding.descriptor.path, target.value, false);
  }

  function onChange(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement && !target.matches(":disabled")) {
      const rowCheck = target.hasAttribute("data-check-row");
      const check = headerChecks.find(header => header.element === target) ??
        (rowCheck ? rowIds.get(target.closest("tr")!) : undefined);
      if (check !== undefined) {
        try {
          if (typeof check === "number") selection.setRowChecked(check, target.checked, event);
          else selection.checkAll(target.checked, check.scope, event);
          if (!disposed) syncSelection();
        } catch (cause) {
          if (!disposed && root.contains(target)) {
            if (typeof check === "number") target.checked = selection.membership(selection.checkedIds()).has(check);
            else {
              target.checked = check.projected.checked;
              target.indeterminate = check.projected.indeterminate;
            }
          }
          throw cause;
        }
        return;
      }
      if (rowCheck) return;
    }
    if (target instanceof HTMLSelectElement) {
      if (disabled(target)) return;
      const entry = selects.get(target);
      const path = entry?.binding.descriptor.field;
      const field = entry?.binding.descriptor.name;
      if (!entry || !path || !field) return;
      const selected = [...target.selectedOptions];
      const invalid = selected.some(option => !entry.binding.rawByOption.has(option) || option.matches(":disabled"));
      const values = selected.map(option => entry.binding.rawByOption.get(option));
      const value = invalid ? undefined : entry.binding.descriptor.multiple ? values : values[0] ?? null;
      draft(entry.id, field, path, value, validateOn !== "manual");
      return;
    }
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    if (disabled(target) || target.readOnly) return;
    const entry = edits.get(target);
    if (!entry) return;
    const descriptor = entry.binding.descriptor;
    const entered = fieldValue({ element: entry.binding.element, elements: entry.binding.elements, kind: descriptor.kind, group: entry.binding.group, checkboxValues: descriptor.checkboxValues });
    draft(entry.id, descriptor.name, descriptor.path, entered,
      validateOn === "change" || validateOn === "blur" && descriptor.kind !== "single");
  }

  function paste(text: string, start: { readonly id: RowId; readonly field: string }): ValidationResult {
    active();
    if (pasting) throw gridError("GRID_PASTE_BUSY", "A paste is already being prepared.");
    if (typeof text !== "string") throw gridError("GRID_PASTE_TEXT", "Paste needs clipboard text.");
    const rowIndex = visibleIds.indexOf(start?.id);
    const first = records.get(start?.id);
    const offscreen = Boolean(viewport || progressive);
    if (rowIndex < 0 || sourceRows.get(start?.id)?.status === "delete" || !first && !offscreen) throw gridError("GRID_PASTE_TARGET", "Paste needs a visible editable row.", { id: start?.id });
    const binding = (record: RenderedRow<T>, field: typeof pasteFields[number]) =>
      field.text >= 0 ? record.texts[field.text] : record.selects[field.select];
    const layout = columns.columns();
    const source = (field: typeof pasteFields[number]) => authored[field.index];
    const columnKeys = (element: HTMLElement) => {
      const cell = element.closest("td, th");
      return (cell?.getAttribute("data-column") ?? cell?.getAttribute("data-columns") ?? "").trim().split(/\s+/);
    };
    const hidden = (element: HTMLElement) => root.closest("[hidden]") || element.closest("[hidden]") || offscreen && layout.length > 0 &&
      !layout.some(column => columnKeys(element).includes(column.key) && !column.hidden);
    const positions = new Map(pasteFields.flatMap(field => {
      const elements = field.text >= 0
        ? offscreen ? textFields[field.text].indexes.map(index => authored[index]) : first!.texts[field.text].elements
        : [offscreen ? source(field) : binding(first!, field).element];
      const element = elements.find(element => {
        if (element instanceof HTMLInputElement && element.type === "hidden" || hidden(element)) return false;
        return offscreen || element.isConnected;
      });
      return element ? [[field, element] as const] : [];
    }));
    const fields = [...positions.keys()].sort((a, b) => {
      if (offscreen) {
        const physical = (field: typeof pasteFields[number]) => templates.indexOf(positions.get(field)!.closest("tr")!);
        const column = (field: typeof pasteFields[number]) => {
          const keys = columnKeys(positions.get(field)!);
          return layout.findIndex(item => keys.includes(item.key) && !item.hidden);
        };
        return physical(a) - physical(b) || column(a) - column(b) || a.index - b.index;
      }
      const left = positions.get(a)!;
      const right = positions.get(b)!;
      return left === right ? 0 : left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
    const fieldIndex = fields.findIndex(field => field.name === start.field);
    if (fieldIndex < 0 || new Set(fields.map(field => field.name)).size !== fields.length) {
      throw gridError("GRID_PASTE_TARGET", "Paste needs unique visible field names.", { field: start.field });
    }
    const entries = sourceRows.entries();
    const revision = viewRevision;
    const pendingBefore = new Map([...drafts].map(([id, pending]) => [id, new Map(pending)]));
    const issuesBefore = new Map(issueText);
    function current(): void {
      active();
      const sameDrafts = drafts.size === pendingBefore.size && [...pendingBefore].every(([id, pending]) => {
        const actual = drafts.get(id);
        return actual?.size === pending.size && [...pending].every(([field, draft]) => actual.get(field) === draft);
      });
      if (sourceRows.entries() !== entries || viewRevision !== revision || columns.columns() !== layout || !sameDrafts) {
        throw gridError("GRID_PASTE_STALE", "The Grid changed while paste was being prepared. Retry with its current view.");
      }
    }
    const issues: ValidationIssue[] = [];
    function issue(id: RowId, field: string, message: string): void {
      const record = records.get(id);
      const descriptor = fields.find(item => item.name === field);
      const element = record && descriptor ? binding(record, descriptor).element : undefined;
      issues.push({ rowId: id, field, rule: "paste", message, ...(element?.isConnected ? { element } : {}) });
    }
    const staged = new Map<RowId, { pending: Map<string, FieldDraft>; pasted: Set<string>; row: RowSnapshot<T> }>();
    const updates: { id: RowId; values: Partial<T> }[] = [];
    pasting = true;
    try {
      let matrix: string[][] = [];
      try { matrix = readClipboard(text); }
      catch (cause) {
        if (!(cause instanceof FrameworkError) || cause.code !== "GRID_PASTE_TEXT") throw cause;
        issue(start.id, start.field, `${cause.message} Clipboard row ${cause.detail?.row}, column ${cause.detail?.column}.`);
      }
      if (rowIndex + matrix.length > visibleIds.length || matrix.some(row => fieldIndex + row.length > fields.length)) {
        issue(start.id, start.field, "Clipboard data exceeds the visible rows or fields. No values were pasted.");
      }
      if (!issues.length) for (const [offset, cells] of matrix.entries()) {
        const id = visibleIds[rowIndex + offset];
        const row = sourceRows.get(id)!;
        if (row.status === "delete") continue;
        const record = records.get(id);
        const pending = new Map(drafts.get(id));
        const pasted = new Set<string>();
        for (const [column, text] of cells.entries()) {
          const field = fields[fieldIndex + column];
          const element = record ? binding(record, field).element : source(field);
          const members = field.text >= 0 ? record?.texts[field.text].elements ?? textFields[field.text].indexes.map(index => authored[index]) : [element];
          if (members.some(member => disabled(member) || hidden(member) || member.closest('[inert], [aria-readonly="true"]') ||
              (member instanceof HTMLInputElement || member instanceof HTMLTextAreaElement) && member.readOnly) ||
              !record && root.closest('[inert], [aria-readonly="true"]') ||
              (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) && element.readOnly) continue;
          let entered: unknown = text;
          const array = field.select >= 0 ? selectFields[field.select].multiple : textFields[field.text].kind === "checkbox" && (textFields[field.text].group !== undefined || members.length > 1);
          let requested: unknown[] = [];
          if (array) {
            try {
              const value: unknown = JSON.parse(text);
              if (!Array.isArray(value) || value.some(item => item !== null && !["string", "number", "boolean"].includes(typeof item)) ||
                  field.select < 0 && new Set(value).size !== value.length) throw Error();
              requested = value;
            } catch {
              issue(id, field.name, field.select >= 0 ? "Paste a JSON array of option values into this field."
                : "Paste a JSON array of distinct option values into this field.");
              continue;
            }
          }
          if (field.select >= 0) {
            const select = record?.selects[field.select];
            const descriptor = selectFields[field.select];
            const available = select ? [...select.element.options]
              .filter(option => select.rawByOption.has(option) && !option.matches(":disabled"))
              .map(option => select.rawByOption.get(option))
              : [...[...(source(field) as HTMLSelectElement).options]
                .flatMap((option, index) => option.matches(":disabled") ? [] : [descriptor.authored[index]]),
                ...optionValues(row.value, descriptor, id).map(option => option.raw)];
            const values = array ? requested : available.filter(value => String(value ?? "") === text);
            if (array ? !rowOptionAvailable(available, values, true) :
                !values.length || values.some(value => !Object.is(value, values[0]))) {
              issue(id, field.name, "Clipboard text must identify one enabled raw option value.");
              continue;
            }
            entered = array ? values : values[0];
          } else if (textFields[field.text].kind === "radio" || array) {
            const descriptor = textFields[field.text];
            const values = descriptor.group ? [...descriptor.group.catalog.choices, ...choiceGroupOptions(descriptor.group.definition, row.value, key => { throw gridError("GRID_OPTIONS", "A generated group needs string row choices.", { field: key, rowId: id }); })]
              .filter(choice => !descriptor.group!.definition.templateDisabled && !choice.disabled).map(choice => choice.value) : members.map(member => (member as HTMLInputElement).value);
            if (array ? requested.some(value => typeof value !== "string" || !values.includes(value)) : text !== "" && !values.includes(text)) {
              issue(id, field.name, "Choose available group values.");
              continue;
            }
            entered = array ? requested : text || null;
          } else if (textFields[field.text].checkboxValues) {
            if (!textFields[field.text].checkboxValues!.some(code => code === text)) {
              issue(id, field.name, "Paste an available checkbox value.");
              continue;
            }
            entered = text;
          } else if (textFields[field.text].checkbox) {
            if (text !== "true" && text !== "false") {
              issue(id, field.name, "Paste true or false into a checkbox.");
              continue;
            }
            entered = text === "true";
          }
          pending.set(field.name, { entered, baseline: readPath(row.value, field.path), path: field.path });
          pasted.add(field.name);
        }
        if (pasted.size) staged.set(id, { row, pending, pasted });
      }
      if (!issues.length) for (const [id, prepared] of staged) {
        const candidate = candidateValues(prepared.row, prepared.pending);
        issues.push(...validateRow(prepared.row, fullPasteValidation, candidate, prepared.pending, false));
        let values = prepared.row.value as Readonly<Record<string, unknown>>;
        const patch: Record<string, unknown> = {};
        for (const field of prepared.pasted) {
          const path = prepared.pending.get(field)!.path;
          if (candidate.parseErrors.has(field)) continue;
          values = writePath(values, path, candidate.parsed.get(field));
          patch[path[0]] = values[path[0]];
        }
        updates.push({ id, values: patch as Partial<T> });
      }
      current();
      if (issues.length) {
        for (const found of issues) {
          if (found.rowId === null) continue;
          const messages = new Map(issueText.get(found.rowId));
          messages.set(found.field, [...new Set([...(messages.get(found.field) ?? []), found.message])]);
          issueText.set(found.rowId, messages);
          const record = records.get(found.rowId);
          if (record) showIssues(record, messages);
        }
      } else {
        function clearPasted(): void {
          for (const [id, prepared] of staged) {
            const pending = drafts.get(id);
            for (const field of prepared.pasted) {
              if (pending?.get(field) === pendingBefore.get(id)?.get(field)) pending?.delete(field);
            }
            if (!pending?.size) drafts.delete(id);
            if (fullPasteValidation && issueText.get(id) === issuesBefore.get(id)) issueText.delete(id);
            const record = records.get(id);
            if (record) {
              resetRecord(record);
              const messages = issueText.get(id);
              if (messages) showIssues(record, messages);
              else clearIssues(record);
            }
          }
        }
        const commit = { events: new Set<RowsEvent>(), notified: false };
        Object.defineProperty(updates, rowBatchEvents, { value: commit.events });
        pasteCommit = commit;
        try {
          sourceRows.setMany(updates);
          clearPasted();
        } catch (cause) {
          pasteCommit = undefined;
          const committed = commit.events.size !== 0;
          if (committed) {
            try { clearPasted(); } catch { /* Preserve the paste failure. */ }
          }
          if ((committed || commit.notified) && !disposed) {
            try { bindRows(); } catch { /* Preserve the paste failure. */ }
          }
          throw cause;
        } finally { pasteCommit = undefined; }
        if (!disposed && staged.size) bindRows();
      }
    } finally { pasting = false; }
    const result = validationResult(issues);
    options.onPaste?.(result);
    return result;
  }

  function onPaste(event: ClipboardEvent): void {
    if (!options.paste || event.defaultPrevented || !event.clipboardData?.types.includes("text/plain") ||
        !(event.target instanceof HTMLElement)) return;
    const row = event.target.closest("tr");
    const id = row ? rowIds.get(row) : undefined;
    const record = id === undefined ? undefined : records.get(id);
    if (!record) return;
    let target = event.target.closest<HTMLElement>("[data-field]");
    if (!target) {
      const fields = event.target.querySelectorAll<HTMLElement>("[data-field]");
      if (fields.length === 1) target = fields[0];
    }
    const field = target?.getAttribute("data-field");
    if (!target || !field || !root.contains(target) ||
        !record.texts.some(binding => binding.descriptor.name === field &&
          (binding.element === target || binding.elements.includes(target))) &&
        !record.selects.some(binding => binding.descriptor.name === field && binding.element === target)) return;
    event.preventDefault();
    paste(event.clipboardData.getData("text/plain"), { id: record.id, field });
  }

  root.addEventListener("click", onClick);
  root.addEventListener("input", onInput);
  root.addEventListener("change", onChange);
  root.addEventListener("keydown", onKeyDown);
  root.addEventListener("paste", onPaste);
  root.addEventListener("focusout", onFocusOut);
  if (values.enabled) {
    root.addEventListener("focusin", onFocusIn);
    root.addEventListener("pointerdown", onValuePointer);
    root.addEventListener("pointerup", onValuePointerEnd);
    root.addEventListener("pointercancel", onValuePointerEnd);
  }
  let unsubscribe = () => {};
  boundRoots.add(root);
  try {
    if (viewportOptions) viewport = createGridViewport(root, anchor.parentElement as HTMLTableSectionElement,
      anchor, viewportOptions, updateWindow);
    if (options.heightResize) height = bindGridHeight(root, options.heightResize);
    for (const element of filterElements) {
      const select = element as HTMLSelectElement;
      const key = select.getAttribute("data-filter-column")!;
      let binding: typeof filterBindings[number];
      const handle = bindSelect<SelectValue>(select, { choices: [], onChange(values) {
        if (!Array.isArray(values)) return;
        const next = new Set(columnFilters.columnFilter(key) ?? columnFilters.filterChoices(key).map(choice => choice.value));
        for (const choice of binding.shown) next.delete(choice.value);
        for (const value of values) next.add(value);
        try { setColumnFilter(key, [...next]); }
        catch (cause) { refreshFilters(); throw cause; }
      } });
      binding = { element: select, key, handle, shown: [] };
      filterBindings.push(binding);
    }
    unsubscribe = sourceRows.subscribe(onRows);
    render(null)?.();
    if (options.dateEditor !== undefined) dateEditor = bindDateEditor(root, options.dateEditor, dateTarget);
  } catch (cause) {
    try { dateEditor?.dispose(); } catch { /* Preserve the setup failure. */ }
    rowRules.dispose();
    boundRoots.delete(root);
    cancelOperation();
    unsubscribe();
    failedPrunes.length = 0;
    hooks.dispose();
    root.removeEventListener("click", onClick);
    root.removeEventListener("input", onInput);
    root.removeEventListener("change", onChange);
    root.removeEventListener("keydown", onKeyDown);
    root.removeEventListener("paste", onPaste);
    root.removeEventListener("focusout", onFocusOut);
    if (values.enabled) {
      root.removeEventListener("focusin", onFocusIn);
      root.removeEventListener("pointerdown", onValuePointer);
      root.removeEventListener("pointerup", onValuePointerEnd);
      root.removeEventListener("pointercancel", onValuePointerEnd);
    }
    height?.dispose();
    viewport?.dispose();
    if (viewport || progressive) {
      restoreAria();
      for (const restore of restoreStaticAria) restore();
    }
    restoreHeader();
    for (const record of records.values()) try { releaseRecord(record); } catch {}
    for (const release of templateReleases) try { release(); } catch {}
    for (const release of releaseTemplateGroups) try { release(); } catch {}
    columns.dispose();
    restoreBusy();
    restoreChanged();
    restoreEmpty?.();
    body.restore();
    throw cause;
  }

  return {
    rowIds(scope) {
      active();
      if (scope === "visible") return visibleIds;
      if (scope === "filtered") return filteredIds;
      if (scope === "store") return Object.freeze(sourceRows.entries().map(row => row.id));
      throw gridError("GRID_SCOPE", "A Grid row scope must be visible, filtered or store.");
    },
    defaults,
    refresh() {
      bindable();
      dateEditor?.retire();
      bindable();
      const revision = viewRevision, binding = bindingPromise, source = sourceRows.entries({ includeDeleted: true }), layout = columns.columns();
      try {
        rowRules.refresh(Array.from(records.values()).filter(record => sourceRows.get(record.id) !== undefined), cause => {
          active();
          if (revision !== viewRevision || binding !== bindingPromise || source !== sourceRows.entries({ includeDeleted: true }) || layout !== columns.columns()) {
            throw gridError("GRID_BIND_STALE", "The rows or view changed while preparing rules.");
          }
          if (cause instanceof FrameworkError && cause.api === "bindGrid") throw cause;
        });
      } catch (cause) { failBinding(cause); }
      for (const record of records.values()) {
        resetRecord(record);
        if (values.sourceEnabled) record.acceptedSource = undefined;
        if (values.enabled) for (const binding of [...record.texts, ...record.selects]) binding.projection = undefined;
      }
      let notify: (() => void) | undefined;
      try { notify = refreshView(); }
      catch (cause) { failBinding(cause); }
      notify?.();
    },
    whenBound() { active(); return bindingPromise ?? Promise.resolve(bindingResult(null, true, true)); },
    renderMore,
    cancelBinding() {
      bindable();
      const cancelled = operation;
      const first = cancelled ? cancelled.start === 0 : unfinished ? unfinished.start === 0 : lastBinding?.first ?? true;
      cancelOperation();
      if (progressive) renderWindow(false, windowIds().filter(id => records.has(id)), true, false);
      const result = bindingResult(lastBinding?.event ?? null, first);
      lastBinding = result;
      if (cancelled) notifyPrunes(cancelled);
      return result;
    },
    statusFilter() { active(); return statuses; },
    setStatusFilter(values) {
      bindable();
      const next = checkedStatuses(values);
      if (next.length === statuses.length && next.every((status, index) => status === statuses[index])) return;
      const previous = statuses;
      statuses = next;
      let notify: (() => void) | undefined;
      let current: (() => boolean) | undefined;
      try { notify = refreshView(owner => { current = owner; }); }
      catch (cause) { if (!current || current()) statuses = previous; failBinding(cause); }
      notify?.();
    },
    paste,
    reveal,
    columns() {
      active();
      return columns.columns();
    },
    setColumns(state) {
      active();
      columns.setColumns(state);
    },
    select(id) {
      active();
      selection.select(id);
    },
    selected() {
      active();
      return selection.selected();
    },
    selectedIds() { active(); return selection.selectedIds(); },
    setSelected(ids) { active(); selection.setSelected(ids); },
    checkedIds() { active(); return selection.checkedIds(); },
    setChecked(ids) { active(); selection.setChecked(ids); },
    checkAll(checked, scope) { active(); selection.checkAll(checked, scope); },
    checkState(scope) { active(); return selection.checkState(scope); },
    columnFilter(key) { active(); return columnFilters.columnFilter(key); },
    setColumnFilter,
    filterChoices(key, search) { active(); return columnFilters.filterChoices(key, search); },
    setSort(compare, indicator) {
      active();
      applySort(compare, indicator);
    },
    setFilter(predicate) {
      active();
      if (predicate !== null && typeof predicate !== "function") {
        throw gridError("GRID_FILTER", "A row filter must be a function or null.");
      }
      const previous = filter;
      filter = predicate;
      let notify: (() => void) | undefined;
      let current: (() => boolean) | undefined;
      try { notify = refreshView(owner => { current = owner; }); }
      catch (cause) { if (!current || current()) filter = previous; failBinding(cause); }
      notify?.();
    },
    setPage(request) {
      active();
      const next = checkedPage(request);
      const previousRequest = pageRequest;
      pageRequest = next;
      let notify: (() => void) | undefined;
      let current: (() => boolean) | undefined;
      try {
        notify = refreshView(owner => { current = owner; });
      } catch (cause) {
        if (!current || current()) pageRequest = previousRequest;
        failBinding(cause);
      }
      notify?.();
    },
    page() {
      active();
      return pageState;
    },
    validate(target): ValidationResult {
      active();
      if (target !== undefined && target !== "changed") return validationResult(reconcile(target));
      const rows = sourceRows.entries();
      const eligible = target === "changed" ? rows.filter(row =>
        row.status !== "clean" || drafts.has(row.id) || issueText.has(row.id)) : rows;
      return validationResult(eligible.flatMap(row => reconcile(row.id)));
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      let failed = false, failure: unknown;
      try { dateEditor?.dispose(); } catch (cause) { failed = true; failure = cause; }
      rowRules.dispose();
      cancelOperation();
      unsubscribe();
      failedPrunes.length = 0;
      hooks.dispose();
      root.removeEventListener("click", onClick);
      root.removeEventListener("input", onInput);
      root.removeEventListener("change", onChange);
      root.removeEventListener("keydown", onKeyDown);
      root.removeEventListener("paste", onPaste);
      root.removeEventListener("focusout", onFocusOut);
      if (values.enabled) {
        root.removeEventListener("focusin", onFocusIn);
        root.removeEventListener("pointerdown", onValuePointer);
        root.removeEventListener("pointerup", onValuePointerEnd);
        root.removeEventListener("pointercancel", onValuePointerEnd);
      }
      height?.dispose();
      viewport?.dispose();
      if (viewport || progressive) {
        restoreAria();
        for (const restore of restoreStaticAria) restore();
      }
      restoreHeader();
      for (const record of records.values()) try { releaseRecord(record); } catch (cause) { if (!failed) { failed = true; failure = cause; } }
      for (const release of templateReleases) try { release(); } catch (cause) { if (!failed) { failed = true; failure = cause; } }
      for (const release of releaseTemplateGroups) try { release(); } catch (cause) { if (!failed) { failed = true; failure = cause; } }
      records.clear();
      drafts.clear();
      issueText.clear();
      validationControls.clear();
      visibleIds = [];
      visibleIndexes.clear();
      mergeKeys.clear();
      filteredIds = [];
      for (const [column, original] of headerOriginals) {
        if (original === null) column.removeAttribute("aria-sort");
        else column.setAttribute("aria-sort", original);
      }
      headerOriginals.clear();
      authoredHeaders.clear();
      columns.dispose();
      restoreBusy();
      restoreChanged();
      restoreEmpty?.();
      if (rootFocusTabIndex && root.getAttribute("tabindex") === "-1") root.removeAttribute("tabindex");
      boundRoots.delete(root);
      body.restore();
      try { cleanupFailure(); } catch (cause) { if (!failed) { failed = true; failure = cause; } }
      if (failed) throw failure;
    }
  };
  } catch (cause) { for (const release of releaseTemplateGroups) try { release(); } catch {} throw cause; }
}
