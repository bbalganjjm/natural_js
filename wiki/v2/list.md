---
type: UI Component
title: bindList
description: Bind an authored native list to Rows with editing, selection, checks, paging, progressive rendering, and scoped scrolling.
tags: [ui, list, binding, accessibility]
status: draft
symbols: [bindList]
sources:
  - id: legacy-control-browser
    resource: ../../tests/browser/legacy-control-workflows.spec.ts
    title: Scoped save validation with changed rows and hidden drafts
    git_blob: d6bb6898f7646dc1779e7147898b996ed76222b2
  - id: rows
    resource: ../../src/data/index.ts
    title: Ordered Rows insertion, copying, reversion, and notifications
    git_blob: 8d7cc62921aa8d312595035aa37ba9555a437f30
  - id: defaults
    resource: ../../src/ui/native-defaults.ts
    title: Detached native creation defaults and parser context
    git_blob: 2508aec6236b8e999c2905ccadfde8ad56e3fd69
  - id: lifecycle-browser
    resource: ../../tests/browser/list-lifecycle.spec.ts
    title: List creation, binding completion, row resources, and action regressions
    git_blob: 7bcacad8efafab5e52c253fb09210cc060e9b0b7
  - id: progressive-browser
    resource: ../../tests/browser/list-progressive.spec.ts
    title: Progressive List completion, scroll alignment, containment, and height regressions
    git_blob: a58ea2ef251aeabe3be9ae94fa0380e3eb1b543f
  - id: dom-state
    resource: ../../src/ui/dom-state.ts
    title: Scoped DOM scrolling and wheel containment
    git_blob: ee0b3269392b74d429772a53230f19159dd798a9
  - id: height
    resource: ../../src/ui/grid-height.ts
    title: Shared authored Grid and List height controls
    git_blob: 9354a5c48db3ceb06fec521154dc16c9f20b9385
  - id: render
    resource: ../../src/ui/field-render.ts
    title: Shared explicit renderer target and result ownership
    git_blob: 676d0e69a7cfc6eafab93b3abf5cd32c1a5a4a6c
  - id: row-rules
    resource: ../../src/ui/row-rules.ts
    title: Shared private accepted template and sparse row declarations
    symbol: createRowRules
    git_blob: 1f371c36169901ef3f475cbdbd6217f67443f2b9
    symbol_sha1: c6621d992e52
  - id: rule-adoption-browser
    resource: ../../tests/browser/row-rule-adoption.spec.ts
    title: Template row and offscreen rule adoption lifetime regressions
    git_blob: 3931ab5729254fe76a26f4df759936307e5c3ca4
  - id: capture-browser
    resource: ../../tests/browser/selection-capture.spec.ts
    title: Captured native, model and pruning selection regressions
    git_blob: 376fa701845437fef1760c71bbeaa8ebbd1c65fb
  - id: selection-owner
    resource: ../../src/ui/grid-selection.ts
    title: Shared RowId selection and check transitions
    symbol: createRowSelection
    git_blob: 41acddeeb5318434808565e8a49e5594f81ff93b
    symbol_sha1: 0eac766c32cd
  - id: selection-browser
    resource: ../../tests/browser/list-selection.spec.ts
    title: List pointer, keyboard, scope, veto, and restoration cases
    git_blob: 727f7dde8a68a647e4984a91cdd159078d9ea1fc
  - id: source-hooks-browser
    resource: ../../tests/browser/source-bindings.spec.ts
    title: List source-key order, deferred acceptance and newer Select ownership regressions
    git_blob: 08d29b89f929fdc8a0d82e29b787f33cb6764b8c
  - id: row-hooks
    resource: ../../src/ui/grid-hooks.ts
    title: Shared Grid and List row resource lifetime
    git_blob: b3817f2602ecdbc7e4356069ef9266757768dee9
  - id: row-browser
    resource: ../../tests/browser/list-row-bindings.spec.ts
    title: List row resource capture, placement, reentry and cleanup regressions
    git_blob: 1bb534f10b2abd961fd271b4f8eabd3593418d79
  - id: values-browser
    resource: ../../tests/browser/collection-values.spec.ts
    title: Shared mounted value projection, cache, refresh and lifetime regressions
    git_blob: 5c2576a91c9b69b41f1e192db56ad3ec3635d678
  - id: entry
    resource: ../../src/ui/index.ts
    title: Public List handle and export
    git_blob: 9b5ac17dce9f917d3e161e47c4e9c81760292635
  - id: list
    resource: ../../src/ui/list.ts
    title: List binding runtime
    git_blob: e4f70c1617e61d86e0064bdd25a244e35d5933d8
  - id: form
    resource: ../../src/ui/form.ts
    title: Shared Form fields, input, drafts and row-scoped validation
    git_blob: 455b508e4c7fbd16a9f4a54806c07593566d69ba
  - id: editable-browser
    resource: ../../tests/browser/editable-list.spec.ts
    title: Editable List rows, typed controls, drafts and focus
    git_blob: c40406e7fae287151a82fe1d09fa4313af3b1ccb
  - id: options
    resource: ../../src/ui/row-options.ts
    title: Shared private row-local options
    git_blob: a1cab5d41a24f0dde5604d2863c3531bc69cc947
  - id: path
    resource: ../../src/ui/field-path.ts
    title: Safe nested field paths
    git_blob: dfac85c3d4cc2c0a61cb2e4ee210b01583ecc5b2
  - id: rules
    resource: ../../src/ui/rules.ts
    title: Private UI rule runner
    git_blob: e628ab746b5fc09d31b653551c13d207ed3ec58b
  - id: native
    resource: ../../src/ui/native-control.ts
    title: Shared native field values, display and constraints
    git_blob: 8b6916d7fc47da38e4c2520164766036bf9931aa
  - id: controls-browser
    resource: ../../tests/browser/grid-controls.spec.ts
    title: Shared native display and authored-template constraint regressions
    git_blob: 6df9b6e36371f8547a3366ea60e1afc9f70e5d56
generated: { by: codex/gpt-6.2-sol, at: 2026-12-04T09:36:23Z }
verified:
  - { by: codex/gpt-6.2-sol, at: 2026-12-04T09:36:23Z }
---

`bindList` renders a caller-owned `Rows` store inside an authored `<ul>` or `<ol>`. Rows are read-only by default. Set `editable: true` to edit bound native fields in place, or connect a selected row to a separate Form or Grid.[^list][^form]

# Quick start

```html
<ul data-role="employees">
  <li data-row-template>
    <button type="button" data-select-row>
      <span data-field="profile.name"></span>
    </button>
    <label>Team
      <select data-field="team" data-options="teams"
        data-option-label="name" data-option-value="id">
        <option value="">Choose</option>
      </select>
    </label>
    <output data-error-for="team"></output>
  </li>
  <li data-empty hidden>No employees</li>
</ul>
```

```ts
import { createRows } from "@bbalganjjm/natural_js/data";
import { bindList } from "@bbalganjjm/natural_js/ui";

const rows = createRows([{
  profile: { name: "Ada" },
  team: 2,
  teams: [{ id: 2, name: "Platform" }]
}]);
const list = bindList(document.querySelector<HTMLUListElement>('[data-role="employees"]')!, {
  rows,
  onSelect({ id }) { console.log(id); }
});
list.setPage({ page: 1, size: 20 });
if (list.validate().valid) console.log(rows.changes());
list.dispose();
rows.dispose();
```

# Constructor

`bindList(root, options)` accepts an `HTMLUListElement` or `HTMLOListElement` and returns a `ListHandle<T>` inferred from `rows: Rows<T>`. The markup requires exactly one direct `li[data-row-template]` and at most one direct `li[data-empty]`. The template and descendants cannot have fixed DOM IDs. The component replaces the template temporarily, creates row elements from it, and restores the original on disposal. A second live binding of the root raises `LIST_IN_USE`.[^entry][^list]

| Option | Behavior |
|---|---|
| `rows` | Required caller-owned Rows store. List never disposes it. |
| `editable` | `false` by default. `true` gives each materialized row a Form field binding. |
| `dateEditor` | Optional [attached date editor](datepicker.md#attached-date-editor) for day and month fields with `editable: true`. Mounted rows share one dialog, which is available only to live editors. |
| `parse` | In editable mode, a `Record<string, ParseInput>` keyed by exact field paths. See [Form input](form.md#input-and-accessibility). |
| `autoValidate` | In editable mode, Form's automatic validation policy. Defaults to `true`. Explicit List validation still checks constraints and rules when this option is `false`. |
| `revealInvalid` | `false` by default. In editable mode, `true` lets `list.validate()` bring the first reachable issue into view and attempt to focus its control. |
| `rules` | Optional RuleSet catalogs, messages, locale, byteWidth and captured field declarations; see [shared rules](rules.md). Retained built-ins use the same runner. |
| `render` | Optional exact paths mapped to `(value: unknown, context: RuleContext) => Node \| string \| null`. The target must be display content, separate from native fields and error regions. |
| `beforeSourceBind`, `onSourceBind` | Captured synchronous own-key observers with SourceBindContext<T>; keys without HTML are included and ordinary returns are ignored. |
| `beforeBindValue`, `onBindValue` | Captured synchronous value functions for named rendered fields; see [shared value callbacks](value-callbacks.md). |
| `addTop`, `addSelect` | Boolean insertion policies. `addTop` defaults to `true` for an omitted anchor. `addSelect` defaults to `false`. See [row creation](#row-creation-and-order). |
| `beforeRowBind`, `onRowBind` | Captured synchronous callbacks before projection and after placement, sharing the row, one LI and its owned cleanup. See [row resources](#row-binding-and-owned-resources). |
| `onBind` | Captured synchronous completion callback receiving an immutable `GridBindResult`. See [binding completion](#binding-completion). |
| `progressive` | Optional `{ size, delay? }` for mounting the current page in chunks. `size` is a positive safe integer. `delay` is a finite millisecond value from 0 through 2,147,483,647 and defaults to 0. |
| `scroll` | Optional `{ root, auto?, contain? }`. The root is an authored ancestor in the same document. Both switches default to `true`. Automatic continuation requires progressive binding. |
| `heightResize` | Optional `{ root, handle, min, max }` for an authored scroll area and its labeled native resize button. Use the same root as `scroll` when passing both. |
| `appendScroll`, `addScroll`, `selectScroll`, `checkScroll`, `validateScroll` | Optional row alignment policies. Each defaults to `false`. See [scroll and height](#scroll-and-height). |
| `onRowAction` | Captured handler receiving `{ action, id, row, element, event }` from an owned `data-row-action` button. See [row actions](#row-actions). |
| `multiple`, `toggleSelection` | Boolean options for selection gestures. `multiple` defaults to `false`. `toggleSelection` defaults to the value of `multiple`; a repeated plain activation can clear active selection. |
| `selectOnRowClick`, `hover` | Boolean options for pointer activation on noninteractive row content and an application CSS marker on the List root. Both are opt-in. |
| `checkMode` | `"multiple"` by default. `"single"` allows only one checked ID at a time. |
| `canSelect`, `canCheck` | Captured synchronous `(row: RowSnapshot<T>) => boolean` predicates for the respective row operation. |
| `checkAllControls` | A readonly array of authored native checkboxes with explicit scopes. See [scoped checks](#scoped-checks). |
| `beforeSelect`, `onSelect` | Before and after an active ID change. Callbacks receive `{ id, row, event }` with `id: RowId \| null`, `row: RowSnapshot<T> \| null` and `event: Event \| null`. |
| `beforeSelectionChange`, `onSelectionChange`, `beforeCheckChange`, `onCheckChange` | Before and after selection or check membership changes. Callbacks receive the existing `GridIdsChange` shape. |

`bindList` captures its Rows once. Rendering, selection and validation use that store. List owns one Rows subscription and forwards changes to its row Forms in editable mode. Replacing `options.rows` cannot redirect a live List. Set `editable: true` before supplying `parse` or `autoValidate`, or enabling `revealInvalid`. Invalid combinations raise `LIST_EDIT`.[^list][^form]

# Source-key observers

List shares the source pair and `SourceBindContext<T>` described in [source and value callbacks](value-callbacks.md). It visits participating own raw keys in `Object.keys` order around assigned field writers, including keys without a target. Ordinary returns do not change Rows or display. List attaches source-enabled rows beneath its root before observers run. An editable row uses Form dispatch with the List root as the source context root. The List root may itself be detached.[^list][^form][^source-hooks-browser]

Read-only List uses the `bind` phase for initial or re-entered rows and refresh, and `val` for retained accepted own-value changes. Its source acceptance waits for final placement, `onRowBind` and cleanup success. Failed rows or later-row cleanup do not publish an earlier partial acceptance. Refresh or real later source work retries. Current-owner checks protect newer cached records and Select claims during native reentry. Hidden rows, pure movement and equal raw work do not invent pairs.[^list][^source-hooks-browser]

onSelect is captured once, including inherited getters and absence, then called plainly for native, model and pruning transitions. Changing the original options cannot install another function; use a stable forwarding closure for a live application policy. Strict/ESM ordinary functions receive undefined this and explicitly bound functions retain their receiver. A nonfunction fails LIST_SELECT before a live binding is installed.[^list][^capture-browser]

# Value callbacks and refresh

List shares `beforeBindValue`, `onBindValue` and `ValueBindContext` with Form/Grid. Read-only List uses its own display and typed-choice writers. Editable rows pass these callbacks to Form. Projected display stays separate from raw Rows and originals. Hidden retained rows and detached validation probes do not run display or source hooks. A clone being prepared for placement can receive callbacks before document connection.[^list][^form][^values-browser]

In read-only mode, initial or newly shown rows and explicit refresh use `bind`. A retained committed raw change uses `val`. Successful projections stay cached until raw source changes or List refreshes. Choice-source-only updates recheck cached replacement availability. Reentrant List binding raises `LIST_BIND_REENTRANT`. A Rows mutation can already have committed, so correct the callback and refresh from the current source.[^list][^values-browser]

In read-only mode, `refresh()` first preflights declarations from the captured `RuleSet.fields`, authored template and retained real rows, then reprojects visible records. Retain the original template reference before binding for later template edits. Refresh keeps accepted field identities, selection, sort/filter/page state and known issues/raw data. Malformed candidates keep the old accepted policy and resources for retry. Function catalogs and the outer fields reference stay captured. Ordinary Rows/input/validation/view work does not adopt edits. See [shared rules](rules.md) for precedence and byte width. Hidden rows receive no refresh hook.[^list][^row-rules][^rule-adoption-browser]

Read-only List shares template calls across rows. Each real override retains only text and calls by RowId and descriptor. Hidden validation and remount use those accepted calls. Unchanged explicit overrides survive template convergence, while an observed template edit clears that override. Retained deletion preserves it, while missing IDs and disposal prune it. Declaration edits made by `onRowBind` adopt at a later refresh. List-changing adoption during rule execution raises `LIST_BIND_REENTRANT`. In editable mode, `refresh()` preflights shared and retained row rule declarations before adopting them, rescans retained row Forms and rebinds visible rows. `update(id, fields?)` repaints one mounted editor using its accepted declarations.[^list][^form][^row-rules][^rule-adoption-browser][^editable-browser]

# Row binding and owned resources

`beforeRowBind` receives the inferred `{ row, elements, own }` context after the LI attaches to the List root and before field projection. `onRowBind` receives the same context after values and final LI placement, in displayed order. List captures both functions once and invokes them plainly and synchronously. The row retains its store-local RowId and the one-element array is frozen. Connect the List root before measuring document layout.[^list][^row-hooks][^row-browser][^lifecycle-browser]

Use own(() => void) for each resource created for this binding. Cleanup runs in reverse registration order before changed or forced value writes, source pruning, disposal, and normal view exit. A proposed page can keep outgoing bindings until it commits, so a failed placement can restore them. Pure sorting of retained unchanged rows preserves their resources. A filtered or paged row gets a fresh binding when it re-enters, even if its cached LI and snapshot are unchanged. Hidden rows get no callback. A late own call immediately disposes its new resource and rejects the released binding.[^row-hooks][^list][^row-browser]

```ts
const list = bindList(root, {
  rows,
  onRowBind({ row, elements, own }) {
    const element = elements[0];
    const inspect = () => showEmployee(rows.get(row.id));
    element.addEventListener("employee-inspect", inspect);
    own(() => element.removeEventListener("employee-inspect", inspect));
  }
});
```

`root`, `rows` and `showEmployee` are application values. Read `Rows.get(row.id)` in a later custom handler to observe current source data. `onSelect` remains a changed-selection notification. A row action button can run again on the selected row. The employee example demonstrates delegated custom events with one WeakMap of physical elements and owned registrations.[^list][^row-browser][^lifecycle-browser]

Asynchronous callback/cleanup results are drained and rejected. Reentrant refresh, sort, filter or page binding raises `LIST_BIND_REENTRANT` before changing those view options. A post-callback source/view checkpoint raises `LIST_BIND_STALE` when it detects changed work. An uncaught subscriber reentry can instead propagate `LIST_BIND_REENTRANT` first. The source mutation may already have committed. Correct the callback and refresh. A callback or checkpoint failure closes prepared bindings, while initial setup failure restores template and Select ownership. Cleanup continues across resources and reports the first `LIST_BIND` error after restoration. An earlier setup failure stays primary.[^list][^row-hooks][^row-browser]

# Declarative options

| Marker | Element | Behavior |
|---|---|---|
| `data-row-template` | One direct `li` | Defines the repeated authored markup. |
| `data-empty` | Optional direct `li` | Shown when the visible slice is empty; prior hidden state returns on disposal. |
| `data-field="path"` | Row descendant | Binds a safe dot-separated object path. In editable mode, native fields can write through Form. Ordinary display uses text, and images receive native `src`. |
| `data-format='[["name",...args]]'` | Text-like input, textarea, or text element | Formats display only; non-text inputs and Selects reject nonempty effective formatters. |
| `data-validate='[["name",...args]]'` | Field | Checks raw source or the editable row's parsed candidate and retained drafts. |
| `data-error-for="path"` | Row descendant | Displays issues as text and associates with a matching field. |
| `data-select-row` | Button with `type="button"` | Activates the row. `aria-pressed` follows the active ID in single selection mode and membership in multiple selection mode. Multiple mode also marks the active row's button with `aria-current="true"`. |
| `data-row-action="name"` | Button with `type="button"` and no field or selection marker | With `onRowAction`, dispatches the named action for the live row. Without the option, the application continues to own the marker. |
| `data-check-row` | Checkbox without `data-field` | Checks the row independently of selection and business fields in either editing mode. |
| `data-check-all="visible"`, `"filtered"`, `"store"` | Same-document checkbox outside the row template, passed in `checkAllControls` | Changes eligible checks in one scope and reflects checked, unchecked, or mixed state. |
| `data-list-hover` | List root | `hover` controls its presence when supplied. Use CSS on this marker and `li:hover`. |
| `data-row-active`, `data-row-selected`, `data-row-checked` | Mounted `li` | Attributes are present when the corresponding state is true. Applications supply styles. |
| `data-options="path"` | Select or generated fieldset | Reads a row-local array; generated groups require string codes. |
| `data-option-label="path"`, `data-option-value="path"` | Select or generated fieldset with `data-options` | Read a text label and raw scalar/native-group string value. |
| `data-unchecked-value="N"` | One checkbox with explicit `value="Y"` | Uses the captured string pair for checked and unchecked states. |

Nested field and option paths reject array indices, expressions, prototype keys and empty segments. For `{ teams: [{ id: 2, name: "Platform" }] }`, `data-options="teams"` binds the array directly into that row's Select. The selected `data-field` may be a different nested scalar. Authored options remain, and generated choices preserve raw strings, finite numbers, booleans or `null`. A row-local `<select multiple>` binds an array of raw choices. Repeated equal raw values consume one matching option per array item. Validation counts available occurrences, so `[1, 1]` needs two raw `1` options. An excess occurrence reports `select-option` without rewriting the stored value.[^list][^options][^path]

# Methods

| Method | Behavior |
|---|---|
| `defaults()` | Returns a detached `Record<string, unknown>` of captured native field values. |
| `add(value, before?)` | Inserts a complete `T` into Rows, then applies the optional selection policy. Returns the new RowId. |
| `select(id)` | Sets the active detail row or clears it with `null`. The row must be live and eligible. This leaves selected membership and checks intact. |
| `selected()` | Returns the active store-local ID or `null`. |
| `rowIds(scope)` | Returns frozen live IDs in the order of the `"visible"`, `"filtered"`, or `"store"` scope. |
| `selectedIds()`, `checkedIds()` | Return the respective frozen membership in live store order. |
| `setSelected(ids)`, `setChecked(ids)` | Replace one complete membership. Duplicate, unavailable or ineligible IDs reject the proposal. `setSelected` leaves the active detail row intact. |
| `checkAll(checked, scope)` | Adds or removes eligible IDs within a scope. Single mode rejects a true proposal with more than one eligible row. |
| `checkState(scope)` | Returns frozen `{ checked, indeterminate, total, count }`. `total` counts eligible rows and `count` counts their checked IDs. An empty scope has both flags false. |
| `setSort(compare)` | Applies an application comparator to immutable row values, or clears with `null`. Other input types raise `LIST_SORT` before replacing the current comparison. |
| `setFilter(predicate)` | Applies an application predicate to immutable row values, or clears with `null`. Other input types raise `LIST_FILTER` before replacing the current predicate. |
| `setPage(request)` | Uses a one-based positive page and size after filtering and sorting; `null` disables local paging. |
| `page()` | Returns the normalized `PageState` or `null` when paging is off. An empty result has page 1 and 0 pages. |
| `refresh()` | Refreshes visible records and adopts declarations through the current mode's field owner. Preserves row identities and view state and emits `onBind`. |
| `whenBound()` | Returns the current binding promise or the latest result when idle. |
| `renderMore()` | Starts or resumes one progressive chunk and returns its binding promise. With a chunk in flight, returns that promise. |
| `cancelBinding()` | Stops pending chunk work and returns a snapshot of the committed prefix. |
| `rowForm(id)` | Returns a mounted editable row's restricted handle with `read()`, `prepare()` and `validate()`. Returns `null` for unmounted or unavailable rows and in read-only mode. A previously returned handle raises `LIST_ROW` while its row Form is outside the current view or retired. |
| `value(id)` | Returns the full immutable committed `Snapshot<T>` for a live RowId, including a hidden row. Unavailable IDs raise `LIST_ROW`. |
| `update(id?, fields?)` | Without arguments, repaints and readopts declarations like `refresh()` without `onBind`. With an ID, repaints that visible editable Form using [Form's field selection](form.md#whole-row-binding-and-refresh). Raises `LIST_EDIT` for a row update in read-only mode or `LIST_ROW` for an unavailable editor. |
| `reveal(id, { block }?)` | Shows a live row on its current filtered and sorted page and mounts its progressive prefix through the target when needed. Scrolls the connected row with `"nearest"` by default or `"start"`, `"center"` or `"end"`. Returns `false` for missing, deleted or filtered-out rows. Keeps selection and does not itself focus a control. |
| `validate(id?)` | Validates one live row or every live row. Includes hidden drafts in edit mode and returns issues without changing Rows. An unavailable explicit ID raises `LIST_ROW`. |
| `dispose()` | Stops pending binding and releases listeners, subscriptions, clones, and generated options. Restores the template, hover marker, external All controls, and owned scroll and height state. Repeated disposal is safe. |

An unavailable ID raises `LIST_ROW`. Invalid selection/check proposals use `LIST_SELECTION`, `LIST_CHECK` or `LIST_CHECK_MODE`. An invalid page request raises `LIST_PAGE`. Use after disposal raises `LIST_DISPOSED`.[^list][^selection-owner]

# Row creation and order

`defaults()` starts from the original template's live marked native values captured during construction. It keeps native checkbox and radio values, coded checkboxes, generated groups and typed Select values. Its result contains the marked native fields, including a selected value but excluding its option catalog. Captured parsers for compatible native fields run on every call with `rowId: null` and the same unparsed defaults record. The result is detached and can be changed by the caller. Reading defaults does not render rows or write Rows. Duplicate or overlapping native paths, parser failures and noncloneable values raise `LIST_DEFAULTS`.[^list][^defaults][^lifecycle-browser]

Give `list.add(value, before?)` the complete application row. Pass a RowId to insert before it, `null` to insert at the tail, or omit the anchor to use `addTop`. The call uses `Rows.add` and the new row has status `insert`. `addSelect: true` requests active selection after projection. In multiple mode it also replaces the selected membership with that single RowId. A veto, ineligible row or superseding view or selection preserves the current selection and the inserted row. Checks stay independent. An eligible row may become selected while filtered out or off-page. Selection does not reveal it.[^list][^rows][^selection-owner][^lifecycle-browser]

Use `rows.move(id, before?)`, `rows.copy(id, before?)`, `rows.remove(id)`, and `rows.revert(id?)` for ordering, copying, removal and reversion. Moving changes store order without creating a business edit. Copying makes a new inserted row with an independent value. Use `rows.append(values)` for a clean batch that preserves existing row identities, drafts and unchanged visible bindings. Sort, filter and page still decide display order. Retained deleted rows leave the live List and can return on revert. See [Rows](data.md) for anchor, status and reversion rules.[^rows][^list][^lifecycle-browser]

# Binding completion

`onBind` runs after initial binding, explicit sort, filter and page changes, `refresh()`, Rows replace or nonempty append, and successful progressive continuations. It runs after field writes, final placement, row hooks and pruning notifications for the completed chunk, including an empty result. An earlier callback can start a newer render, which supersedes the old completion. `update`, internally revealed pages, canceled or failed projections, and ordinary Rows mutations do not emit `onBind`.[^list][^lifecycle-browser][^progressive-browser]

The frozen `GridBindResult` reports `total` store rows including retained deletions, `filtered` live rows after filtering, and `visible` logical rows on the current page. `mounted` and `available` count the admitted prefix. `first` indicates the initial chunk and `last` indicates that the current page is fully admitted. Without progressive binding, all three page counts match and both flags are `true`. `event` carries the triggering replace or append event, when one applies. A completion exception or asynchronous return raises `LIST_BIND`, while errors from framework operations retain their codes. A Rows write that caused the callback can already be committed.[^entry][^list][^rows][^lifecycle-browser][^progressive-browser]

# Progressive binding

Opt in with `progressive: { size: 50 }`. List mounts real rows in sorted and filtered page order. Paging, `rowIds("visible")` and scoped checks still use the full logical page. Rows keep the same RowIds as they are admitted. Scroll-triggered and explicit continuation use the same operation, with no requests for more data. List keeps the admitted rows in the DOM until they leave its view.[^list][^progressive-browser]

The first chunk can complete synchronously at the default zero delay. Later explicit chunks yield to the browser. A positive delay separates individual row admissions in pending chunks. Use `await list.whenBound()` to observe the current completion, or `await list.renderMore()` to admit the next chunk. An authored More button works even when the current prefix is too short to scroll. While a chunk is pending, List sets `aria-busy` on the authored list. Superseding, canceling or disposing rejects the pending promise with `AbortError` and releases its timer. A failed chunk keeps its committed prefix and reports the failure through the promise. Call `renderMore()` to resume after a failure or cancellation.[^list][^progressive-browser]

# Scroll and height

Use an authored scroll area with CSS for its height and overflow. The List uses `scroll.root` or the same root supplied via `heightResize`. By default, scrolling that overflowing area to the bottom admits another chunk. Set `auto: false` for explicit continuation only. The default vertical wheel containment lets scrollable descendants consume a vertical gesture and prevents it from chaining at the area's boundary. Horizontal gestures follow browser behavior. Set `contain: false` to leave scrolling behavior to the application. With a bound scroll area, row alignment changes its scroll position. Without one, `reveal` uses native scrolling.[^list][^dom-state][^progressive-browser]

`appendScroll` admits through the current page's tail and aligns it to the end when a nonempty Rows append contributes to the page. `addScroll` centers the inserted row when it belongs to the current page. `selectScroll` and `checkScroll` center the target of a completed `select`, `setSelected` or `setChecked` change within the current page. The membership setters use the last supplied ID. An explicit `reveal(id)` can change the page. `validateScroll` centers the last invalid row in projected order without requesting focus. In editable mode, `revealInvalid: true` takes precedence and attempts to focus the first reachable issue. Filtered issues remain in the validation result.[^list][^progressive-browser]

```html
<div class="list-scroll" style="height: 20rem; overflow: auto">
  <ul><li data-row-template><span data-field="name"></span></li></ul>
</div>
<button type="button" aria-label="Resize employee list">Resize</button>
```

```ts
const list = bindList(root, {
  rows,
  progressive: { size: 50 },
  scroll: { root: scrollArea },
  heightResize: { root: scrollArea, handle: resizeButton, min: 120, max: 600 }
});
await list.whenBound();
```

The resize button sits outside the List and has an authored `aria-label` or `aria-labelledby`. Supply positive finite pixel bounds with `min <= max`. Drag the button or use Arrow Up/Down to change height by 10 px, Shift with either arrow for 1 px, and Home/End for the bounds. The shared height owner announces current size and identifies its controlled area with a document-unique ID. List restores its owned height, accessibility and scroll properties on disposal. Invalid progressive, scroll and height settings raise `LIST_PROGRESSIVE`, `LIST_SCROLL` and `LIST_HEIGHT` respectively.[^list][^height][^dom-state][^progressive-browser]

# Row actions

With `onRowAction`, an authored `button[type=button][data-row-action]` invokes the handler with the trimmed name, live RowId and fresh row snapshot, button and native click event. Native keyboard activation follows the same path. A disabled control or one under `hidden`, `inert` or `aria-disabled="true"` does not dispatch. Retired rows and nested List actions cannot dispatch through the outer List. An invalid owned marker raises `LIST_ACTION`. The action stays separate from selection, checks and data fields. For example, use `rows.copy(id)` in a Duplicate button's handler.[^list][^lifecycle-browser]

Page metadata commits with the successful projection. If `beforeRowBind` or `onRowBind` fails while the proposed page still owns the render, List restores the surviving prior page rows and their focus where possible. Rows changes already committed by the callback still take effect, including deletion. A post-commit row cleanup or `onBind` error leaves the new page in place. A Rows write during an outgoing row cleanup cannot skip other outgoing bindings. In read-only validation, an authored disabled Select or disabled fieldset exempts the field from native `required` checks, even off-page. The option catalog and application validators still apply.[^list][^lifecycle-browser][^progressive-browser]

# Selection and keyboard

Use `selected()` to drive a detail Form and `selectedIds()` for bulk actions. For instance, `list.selectedIds().map(id => list.value(id))` reads full committed snapshots. `checkedIds()` supports the same projection for checks. Membership follows live store order across view sorting, filtering and paging. List prunes removed, deleted or newly ineligible rows before preparing the new view. Pruning survives a failed sort, filter or bind. List refreshes the surviving controls where possible and preserves the original binding error.[^list][^entry][^selection-owner][^selection-browser]

Native Enter and Space activate an enabled `data-select-row` button. `selectOnRowClick: true` also accepts clicks on noninteractive row content when its row offers an enabled, visible, tabbable selection button. Inputs, labels, links, and other actions retain their own interaction. Disabled or unavailable controls do not handle these gestures.[^list][^selection-browser]

In multiple mode, a plain activation toggles membership by default. With `toggleSelection: false`, it replaces membership with the activated row. Ctrl or Meta toggles one member. Shift selects an inclusive range of eligible rows on the current page, in display order. Ctrl or Meta with Shift adds that range. On selection buttons, Arrow Up/Down and Home/End move focus across available buttons and can admit a progressive prefix to reach a target. Holding Shift extends the range, Ctrl/Meta+A replaces membership with eligible rows on the current page, and Escape clears membership. Selection and checks keep independent eligibility and state.[^list][^selection-owner][^selection-browser][^progressive-browser]

Callbacks are captured once and called synchronously as plain functions. Before hooks can return `false` to veto the entire proposal, `true` to allow it, or `undefined` to allow it. The active before hook runs before the membership before hook when both change. A vetoed Shift move keeps its focus. A before hook that changes Rows, row state, or the view invalidates its outer proposal. After hooks observe changed state and its native projection. Programmatic transitions and forced pruning pass `event: null`; gestures keep the native event.[^list][^selection-owner][^capture-browser][^selection-browser]

If a synchronous veto or eligibility callback returns a rejected promise, List reports `LIST_SELECTION` or `LIST_CHECK` and handles the rejection so it produces no separate unhandled event.[^selection-owner][^capture-browser]

After a failed native check gesture, List restores the row checkbox from current membership. The All checkbox returns to its last projected checked and mixed state. The original error propagates, and recovery does not call the failing policy again.[^list][^capture-browser]

# Scoped checks

`visible` is the current page in display order. `filtered` is the complete sorted matching view before paging. `store` is every live row in source order. These scopes return row IDs regardless of operation eligibility. `canCheck` controls check eligibility, and an authored disabled checkbox also blocks its own UI gesture. Empty scopes disable their All checkbox. Single mode disables a native All checkbox with multiple eligible rows. Checking an eligible row in that mode replaces the previous check atomically.[^list][^entry][^selection-owner][^selection-browser]

```html
<label><input type="checkbox" data-check-all="visible"> Check this page</label>
<ul data-people>
  <li data-row-template>
    <button type="button" data-select-row data-field="name"></button>
    <label><input type="checkbox" data-check-row> Check row</label>
  </li>
</ul>
```

```ts
const list = bindList(people, { rows, multiple: true, selectOnRowClick: true,
  hover: true, checkAllControls: [checkPage] });
const checkedRows = list.checkedIds().map(id => list.value(id));
```

`people` and `checkPage` refer to the authored elements. List claims each passed All checkbox for its lifetime. On disposal it removes its listener and restores the checkbox's checked, indeterminate and disabled values and the authored root hover marker.[^list][^selection-browser]

# Behavior

Read-only List disables its bound input, textarea and Select controls. Both modes keep authored HTML and CSS. Invalid fields receive `aria-invalid` and associated error text through `data-error-for`, `aria-describedby` and document-unique error IDs. When a focused row leaves the visible slice, List moves focus to another available selection button or the List root.[^list][^form]

Read-only validation probes use the authored template's constraints and effective disabled state despite the clone's forced disabled state. Programmatic text lengths and invalid native value sanitization report the same failures as Form/Grid, including off-page rows. An image clears `src` for `null` or empty text and preserves `alt`. Explicit `render` callbacks receive `RuleContext` and return literal text, `null` or fresh same-document nodes. A render target cannot also own formatting, native controls, another field or an error region. Returned output is display content. Invalid targets, async or foreign results and recursive rendering report `UI_RENDER`.[^native][^list][^controls-browser][^render]

Row clones are reused across sort/filter/page changes and updated when their row snapshot changes. The store's RowId never becomes a DOM ID. Generated fieldsets retain string/null radio values or string-array checkbox values, even when empty. Typed Selects retain the common catalog and typed row-local suffix. A prebound template catalog stays claimed for the component lifetime. Page and filter exit release view hooks but keep the cached LI and its field ownership. Retirement and disposal release both.[^list][^native][^options]

## Editable rows

Set `editable: true` on the same authored List. Its row Form owns native events, parsing, cross-field rules, typed choices and RowId drafts. A Select with `data-options` and no `data-field` stays a disabled display control. List owns selection, sort, filter, paging and view resources. Native edits use the displayed row's identity. Valid edits update the caller's Rows and reach other Forms and Grids using that store. Rejected input remains a draft, including when the row leaves the page or filter. Revert, replacement, retirement or disposal clears the affected drafts. Detached, removed or disposed editors cannot commit late native events.[^list][^form][^editable-browser]

```ts
const list = bindList(root, { rows, editable: true, revealInvalid: true,
  parse: { "order.quantity": text => Number(text) } });
const committed = list.value(id);
const entered = list.rowForm(id)?.prepare();
list.update(id, ["order.quantity"]);
```

The scoped `rowForm(id).read()` reads committed marked fields. `prepare()` reads, parses and validates current native fields without writing Rows or publishing issues. Parser and validator contexts receive the actual RowId and the complete source row with the current input applied. The result contains only marked native fields. `rowForm(id).validate()` checks that row's source and drafts and reports its issues without committing them. Use `Rows.set` or `Rows.setMany` for programmatic writes. List `update` repaints fields.[^entry][^list][^form]

`list.validate()` checks the requested source rows, including filtered and off-page drafts. It can use a detached Form probe for a row that has never been shown. Validation writes no Rows values. With `revealInvalid: true`, List then reveals the first issue whose RowId is still in the filtered projection, shows that row's errors and attempts to focus the field. A filtered-out issue remains in the result. Hidden validation itself does not mount rows.[^list][^form][^editable-browser]

For a save that checks only pending work, build a set of changed RowIds and any invalid or drafted RowIds the application tracks. Keep that set in the page so it survives filtering and paging. Exclude deleted rows from edit validation, then call `list.validate(id)` for each remaining ID. Use `list.validate()` when the application needs a check of the entire source.[^list][^rows][^legacy-control-browser]

# Pitfalls

A read-only List does not commit edits from its disabled display controls. Keep application sort/filter functions outside the framework. List controls the lifetime of its row Forms and Selects. Use the restricted `rowForm(id)` handle rather than binding the same cloned elements again. A fixed ID in the repeated template raises `DUPLICATE_ID`. Keep IDs outside repeated markup and use `data-field` for binding.[^list][^form]

When an insertion or append reports a binding error, inspect the Rows store before retrying. The data operation can already have succeeded. Correct the failing callback and call `refresh()` to rebuild the List from the committed rows.[^list][^rows][^lifecycle-browser]

Keep the scroll area's geometry unscaled when exact row alignment is required. Scoped reveal combines measured row rectangles with CSS-pixel scroll offsets. A transform that scales the scroll area changes the rectangle units.[^dom-state]

# Related

[Rows](data.md) owns row identity and changes. [Form](form.md) edits a selected row. [Grid](grid.md) offers inline cell editing. [Pagination](pagination.md) can use `list.page()`. [UI contracts](ui.md) defines `ListHandle`.

[^entry]: Public List handle and export

[^render]: Shared explicit renderer target and result ownership
[^list]: List binding runtime
[^progressive-browser]: Progressive List completion, scroll alignment, containment, and height regressions
[^dom-state]: Scoped DOM scrolling and wheel containment
[^height]: Shared authored Grid and List height controls
[^selection-owner]: Shared RowId selection and check transitions
[^selection-browser]: List pointer, keyboard, scope, veto, and restoration cases
[^form]: Shared Form field, native input and validation implementation
[^editable-browser]: Editable List identity, typed choice, validation and lifetime regressions
[^options]: Shared private row-local options
[^path]: Safe nested field paths
[^rules]: Private UI rule runner
[^native]: Shared native field values, display and constraints
[^controls-browser]: Shared native display and authored-template constraint regressions

[^values-browser]: Shared mounted value projection, cache, refresh and lifetime regressions

[^row-hooks]: Shared Grid and List row resource lifetime
[^row-browser]: List row resource capture, placement, reentry and cleanup regressions

[^source-hooks-browser]: List source-key order, deferred acceptance and newer Select ownership regressions

[^capture-browser]: Captured native, model and pruning selection regressions

[^row-rules]: Shared private accepted template and sparse row declarations
[^rule-adoption-browser]: Template row and offscreen rule adoption lifetime regressions
[^rows]: Ordered source data, row statuses, identity and notifications
[^defaults]: Shared capture, native defaults paths and parser context
[^lifecycle-browser]: List creation, completion, resource, action and failure cases
[^legacy-control-browser]: Changed and hidden invalid rows gate a real save without checking unrelated clean records
