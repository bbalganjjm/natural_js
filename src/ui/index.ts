// SPDX-License-Identifier: Apache-2.0
import type { RowId, RowSnapshot, RowStatus, Snapshot, Rows, RowsEvent } from "../data/index.js";
import type { DateEditorOptions } from "./date-editor.js";

export interface RuleContext {
  readonly field: string;
  readonly values: Snapshot<Record<string, unknown>>;
  readonly rowId: RowId | null;
  readonly element?: HTMLElement;
}

export interface ValueBindContext extends RuleContext {
  readonly rowId: RowId;
  readonly element: HTMLElement;
  readonly phase: "bind" | "val";
}

export interface FormBindContext<T extends object> {
  readonly root: HTMLElement;
  readonly row: RowSnapshot<T>;
  readonly event: RowsEvent | null;
}

export interface SourceBindContext<T extends object> {
  readonly root: HTMLElement;
  readonly row: RowSnapshot<T>;
  readonly key: string;
  readonly elements: readonly HTMLElement[];
  readonly phase: "bind" | "val";
}

export type FormatRule = (
  value: string,
  args: readonly unknown[],
  context: RuleContext
) => string;

export type ValidateRule = (
  value: string,
  args: readonly unknown[],
  context: RuleContext
) => boolean | string;

export type ParseInput = (input: string, context: RuleContext) => unknown;

export interface FieldRules {
  readonly format?: readonly (readonly [name: string, ...args: unknown[]])[];
  readonly validate?: readonly (readonly [name: string, ...args: unknown[]])[];
}

export interface RuleSet {
  format?: Record<string, FormatRule>;
  validate?: Record<string, ValidateRule>;
  messages?: Record<string, string> | (() => Record<string, string>);
  locale?: string | (() => string);
  fields?: Record<string, FieldRules>;
  byteWidth?: number | (() => number);
}

export interface ValidationIssue {
  rowId: RowId | null;
  field: string;
  rule: string;
  message: string;
  element?: HTMLElement;
}

export interface ValidationResult {
  valid: boolean;
  issues: readonly ValidationIssue[];
}

export interface PageRequest {
  readonly page: number;
  readonly size: number;
}

export interface PageInput extends PageRequest {
  readonly total: number;
}

export interface PageState extends PageInput {
  readonly pages: number;
}

export type SelectValue = string | number | boolean | null;

export interface SelectChoice<V extends SelectValue> {
  readonly label: string;
  readonly value: V;
  readonly disabled?: boolean;
}

export type SelectSelection<V extends SelectValue> = V | SelectValue;

export interface SelectHandle<V extends SelectValue> {
  setChoices(choices: readonly SelectChoice<V>[]): void;
  appendChoices(choices: readonly SelectChoice<V>[]): void;
  removeChoices(value: SelectSelection<V>): void;
  setValue(value: SelectSelection<V> | readonly SelectSelection<V>[]): void;
  value(): SelectSelection<V> | readonly SelectSelection<V>[];
  indexes(): readonly number[];
  setIndexes(indexes: readonly number[]): void;
  reset(mode?: "default" | "first" | "clear"): void;
  dispose(): void;
}

export interface PaginationHandle {
  set(state: PageInput, options?: { windowSize?: number }): void;
  state(): PageState;
  navigation(): {
    readonly windowSize: number;
    readonly set: number;
    readonly sets: number;
    readonly firstPage: number;
    readonly lastPage: number;
    readonly startIndex: number;
    readonly endIndex: number;
  };
  dispose(): void;
}

export interface FormHandle<T extends object> {
  bind(id: RowId | null): void;
  refresh(fields?: readonly string[]): void;
  rescan(): void;
  defaults(): Record<string, unknown>;
  unbind(): void;
  read(): Record<string, unknown>;
  prepare(): ValidationResult & { readonly values: Record<string, unknown> | null };
  validate(id?: RowId): ValidationResult;
  dispose(): void;
}

export interface FormOptions<T extends object = Record<string, unknown>> {
  rows?: Rows<T>;
  rules?: RuleSet;
  parse?: Record<string, ParseInput>;
  autoValidate?: boolean;
  dateEditor?: DateEditorOptions;
  beforeBind?: (context: FormBindContext<T>) => unknown;
  onBind?: (context: FormBindContext<T>) => unknown;
  beforeBindValue?: (value: unknown, context: ValueBindContext) => unknown;
  onBindValue?: (value: unknown, context: ValueBindContext) => unknown;
  beforeSourceBind?: (value: unknown, context: SourceBindContext<T>) => unknown;
  onSourceBind?: (value: unknown, context: SourceBindContext<T>) => unknown;
  render?: Record<string, (value: unknown, context: RuleContext) => Node | string | null>;
}

export interface SortIndicator {
  readonly column: HTMLTableCellElement;
  readonly direction: "ascending" | "descending";
}

export interface GridColumn {
  readonly key: string;
  readonly width?: number;
  readonly hidden?: boolean;
  readonly pinned?: boolean;
}

export type GridRowScope = "visible" | "filtered" | "store";

export interface GridIdsChange {
  readonly ids: readonly RowId[];
  readonly previous: readonly RowId[];
  readonly event: Event | null;
}

export interface GridCheckState {
  readonly checked: boolean;
  readonly indeterminate: boolean;
  readonly total: number;
  readonly count: number;
}

export interface GridFilterChoice {
  readonly value: SelectValue;
  readonly label: string;
  readonly count: number;
}

export interface ListHandle<T extends object> {
  defaults(): Record<string, unknown>;
  add(value: T, before?: RowId | null): RowId;
  refresh(): void;
  whenBound(): Promise<GridBindResult>;
  renderMore(): Promise<GridBindResult>;
  cancelBinding(): GridBindResult;
  rowForm(id: RowId): Pick<FormHandle<T>, "read" | "prepare"> & { validate(): ValidationResult } | null;
  value(id: RowId): Snapshot<T>;
  update(id?: RowId, fields?: readonly string[]): void;
  reveal(id: RowId, options?: { block?: ScrollLogicalPosition }): boolean;
  select(id: RowId | null): void;
  selected(): RowId | null;
  rowIds(scope: GridRowScope): readonly RowId[];
  selectedIds(): readonly RowId[];
  setSelected(ids: readonly RowId[]): void;
  checkedIds(): readonly RowId[];
  setChecked(ids: readonly RowId[]): void;
  checkAll(checked: boolean, scope: GridRowScope): void;
  checkState(scope: GridRowScope): GridCheckState;
  setSort(compare: ((a: Snapshot<T>, b: Snapshot<T>) => number) | null): void;
  setFilter(predicate: ((row: Snapshot<T>) => boolean) | null): void;
  setPage(request: PageRequest | null): void;
  page(): PageState | null;
  validate(id?: RowId): ValidationResult;
  dispose(): void;
}

export interface GridBindResult {
  readonly total: number;
  readonly filtered: number;
  readonly visible: number;
  readonly mounted: number;
  readonly event: RowsEvent | null;
  readonly available: number;
  readonly first: boolean;
  readonly last: boolean;
}

export interface GridHandle<T extends object> {
  rowIds(scope: GridRowScope): readonly RowId[];
  defaults(): Record<string, unknown>;
  refresh(): void;
  whenBound(): Promise<GridBindResult>;
  renderMore(): Promise<GridBindResult>;
  cancelBinding(): GridBindResult;
  statusFilter(): readonly RowStatus[];
  setStatusFilter(statuses: readonly RowStatus[]): void;
  reveal(id: RowId, options?: { block?: ScrollLogicalPosition }): void;
  paste(text: string, start: { readonly id: RowId; readonly field: string }): ValidationResult;
  columns(): readonly GridColumn[];
  setColumns(columns: readonly GridColumn[]): void;
  select(id: RowId | null): void;
  selected(): RowId | null;
  selectedIds(): readonly RowId[];
  setSelected(ids: readonly RowId[]): void;
  checkedIds(): readonly RowId[];
  setChecked(ids: readonly RowId[]): void;
  checkAll(checked: boolean, scope: GridRowScope): void;
  checkState(scope: GridRowScope): GridCheckState;
  columnFilter(key: string): readonly SelectValue[] | null;
  setColumnFilter(key: string, values: readonly SelectValue[] | null): void;
  filterChoices(key: string, search?: string): readonly GridFilterChoice[];
  setSort(compare: ((a: Snapshot<T>, b: Snapshot<T>) => number) | null,
    indicator?: SortIndicator): void;
  setFilter(predicate: ((row: Snapshot<T>) => boolean) | null): void;
  setPage(request: PageRequest | null): void;
  page(): PageState | null;
  validate(target?: RowId | "changed"): ValidationResult;
  dispose(): void;
}

export { bindForm } from "./form.js";
export { createRules } from "./rules.js";
export { createInputMask } from "./input-mask.js";
export { bindGrid } from "./grid.js";
export { bindList } from "./list.js";
export { bindSelect } from "./select.js";
export { bindChoiceGroup } from "./choice-group.js";
export type { ChoiceGroupHandle } from "./choice-group.js";
export { bindPagination } from "./pagination.js";
export { bindButton } from "./button.js";
export type { ButtonHandle } from "./button.js";
export { openPopup } from "./popup.js";
export type { PopupHandle } from "./popup.js";
export { bindPopup } from "./popup-lifetime.js";
export type { PopupBinding, PopupOpening } from "./popup-lifetime.js";
export { openAlert } from "./alert.js";
export type { AlertHandle } from "./alert.js";
export { bindMessage } from "./message.js";
export type { MessageHandle } from "./message.js";
export { bindDialog } from "./dialog.js";
export type { DialogHandle } from "./dialog.js";
export { bindTabs } from "./tabs.js";
export type { TabHandle } from "./tabs.js";

export { bindTree } from "./tree.js";
export type { TreeHandle } from "./tree.js";
export { bindDatePicker } from "./datepicker.js";
export type { DatePickerHandle } from "./datepicker.js";

export { bindNotify } from "./notify.js";
export type { NotifyHandle } from "./notify.js";
export { bindDocuments } from "./documents.js";
export type { DocumentHandle } from "./documents.js";
