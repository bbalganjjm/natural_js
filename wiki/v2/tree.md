---
type: UI Component
title: bindTree
description: Bind authored Trees to Rows with typed identity, expansion, keyboard selection and cascaded checks.
tags: [ui, tree, binding, accessibility]
status: draft
symbols: [bindTree, TreeHandle]
sources:
  - id: focus-browser
    resource: ../../tests/browser/tree.spec.ts
    title: Home and End reveal the focused Tree row
    git_blob: 9a023d92d7b492b3c20548022de90c7d9c4f58b5
  - id: tree
    resource: ../../src/ui/tree.ts
    title: Tree hierarchy, field binding, keyboard, and disposal implementation
    git_blob: b6ff754288a3106bb159fd80708d10fced99748e
  - id: rows
    resource: ../../src/data/index.ts
    title: Caller-owned Rows and stable row identity
    git_blob: 8d7cc62921aa8d312595035aa37ba9555a437f30
  - id: paths
    resource: ../../src/ui/field-path.ts
    title: Private safe nested field paths
    git_blob: dfac85c3d4cc2c0a61cb2e4ee210b01583ecc5b2
  - id: selection-browser
    resource: ../../tests/browser/tree-selection.spec.ts
    title: Tree identity folder activation bulk focus and reentrancy
    git_blob: 5844fe98538488f57b4e55c4890c1b716f58b36f
  - id: checks
    resource: ../../src/ui/tree-checks.ts
    title: Private check intents and preorder projections over RowId
    git_blob: 0da5ab4d3b168a8f3b368f3296c89dc84c1cdbd0
  - id: checks-browser
    resource: ../../tests/browser/tree-checks.spec.ts
    title: Tree native mixed state, updates, keyboard, and disposal
    git_blob: e6a64ebb3a4a9a0153f8f668e423788c6df278fb
  - id: apg
    resource: https://www.w3.org/WAI/ARIA/apg/patterns/treeview/
    title: WAI-ARIA treeview pattern
generated: { by: codex/gpt-6.2-sol, at: 2026-12-04T09:14:31Z }
verified:
  - { by: codex/gpt-6.2-sol, at: 2026-12-04T09:14:31Z }
---

`bindTree` turns an authored list template into a single-selection hierarchy over caller-owned `Rows`. Tree controls display, focus, expansion and selection. An optional authored checkbox gives each node an independent checked state. Edit the selected record through a Form.[^tree]

# Quick start

```html
<ul data-people aria-label="People">
  <li data-row-template>
    <button type="button" data-tree-toggle aria-label="Toggle children"></button>
    <span data-tree-label data-field="profile.name"></span>
    <ul data-tree-children></ul>
  </li>
  <li data-empty hidden>No people</li>
</ul>
```

```ts
import { createRows } from "@bbalganjjm/natural_js/data";
import { bindTree } from "@bbalganjjm/natural_js/ui";

const rows = createRows([
  { key: "team", parent: null, profile: { name: "Platform" } },
  { key: "ada", parent: "team", profile: { name: "Ada" } }
]);
const tree = bindTree(document.querySelector<HTMLUListElement>("[data-people]")!, {
  rows,
  key: row => row.key,
  parent: row => row.parent,
  onSelect({ id, row }) { console.log(id, row?.value.profile.name); }
});
tree.selectKey("ada");
tree.dispose();
rows.dispose();
```

Selecting a collapsed descendant expands its ancestors. The typed domain key identifies an item within a Tree. RowId identifies the record in Rows. Each repeated label receives a separate DOM ID for its accessible name.[^tree][^rows]

# Constructor

`bindTree<T extends object>(root: HTMLUListElement | HTMLOListElement, options): TreeHandle` requires a connected, named `<ul>` or `<ol>`. Name it with nonempty `aria-label` or valid `aria-labelledby` references. Tree supplies `role="tree"`; a different authored role is rejected. One direct `li[data-row-template]` and at most one direct `li[data-empty]` are allowed. A second live binding raises `TREE_IN_USE`.[^tree]

# Options

| Option | Type | Default | Behavior |
|---|---|---|---|
| `rows` | `Rows<T>` | — | Caller-owned store; Tree subscribes without disposing it. |
| `key` | `(row: Snapshot<T>) => string \| number` | — | Unique, nonempty string or finite numeric domain key. |
| `parent` | `(row: Snapshot<T>) => string \| number \| null` | — | Existing parent domain key; `null` means a root. |
| `rules` | `RuleSet` | None | Component-local display formatters, messages, locale and field declarations; see [shared rules](rules.md). Nonempty effective validators on bound Tree fields remain unsupported. |
| `folderSelectable` | `boolean` | `true` | `false` enables leaf-only selection. Label activation toggles a folder. |
| `onActivate` | `({ id, row, element, index, event }) => void` | None | Runs before each selectable pointer, keyboard or key-based activation, including repeats. `index` is the live Rows entry index. `event` is null for a key-based call. |
| `onSelect` | `({ id, row, event }) => void` | None | Changed selection with `RowId \| null`, `RowSnapshot<T> \| null`, and `Event \| null`. |
| `checkDisabled` | `(row: Snapshot<T>) => boolean` | None | Marks a node and its descendants ineligible for checking. Requires the authored checkbox. |
| `onCheck` | `({ id, row, element, index, checked, event, checkedLeafIds }) => void` | None | Runs after a check changes the visible state. `checkedLeafIds` covers the node's parent branch or the whole Tree for a root. Requires the authored checkbox. |

Rows insertion order determines sibling order. String and numeric keys remain distinct. Missing parents, duplicate keys, and cycles raise `TREE_PARENT`, `TREE_KEY`, or `TREE_CYCLE`. Map roots to `null` in the parent callback. For older depth fields use `row.level === 1 ? null : row.parentId`. ARIA levels come from the resulting hierarchy.[^tree]

bindTree captures its Rows once. Graph construction, rendering, subscription, selection and node queries use that same store; replacing options.rows cannot redirect an existing binding. Update the captured Rows normally, or dispose and bind a new owner for another store. No store is cloned or frozen.[^tree]

# Declarative options

| Marker | Element | Behavior |
|---|---|---|
| `data-row-template` | One direct `li` | Defines repeated authored node markup. |
| `data-tree-label` | One accessible descendant | Names the node; may contain text-only field elements. |
| `data-tree-children` | One direct empty `ul` or `ol` in the template | Receives child nodes; whitespace is allowed, elements or non-whitespace text are not. |
| `data-tree-toggle` | Optional named `button[type="button"]` | Pointer expansion control, excluded from the Tab sequence. |
| `data-tree-check` | Optional `input[type="checkbox"]` beside the node label | Enables checks. Supply an accessible checkbox name for the application action or use the generated node label association. |
| `data-field="path"` | Text-only descendant | Reads a safe object path and writes text. |
| `data-format='[["name",...args]]'` | Text field | Uses retained UI formatters or `rules.format` overrides. |
| `data-empty` | Optional direct `li` | Appears when Rows has no nodes. |

Use no fixed IDs in the repeated template. The optional toggle and checkbox are the allowed interactive controls. A field cannot be the node root, child group, toggle, checkbox, or an element containing children. Tree rejects nonempty effective validators; [] can clear an authored declaration through RuleSet.fields. Use Form validation for edits. Safe field paths reject prototype keys, numeric array indexes, and expressions.[^tree][^paths]

# Methods

| Method | Behavior |
|---|---|
| `select(id: RowId \| null)` | Selects an existing row and reveals its ancestors, or clears selection. Programmatic selection does not move browser focus. |
| `selected()` | Returns the selected `RowId` or `null`. |
| `selectKey(key)` | Activates an item by its string or numeric domain key. Each selectable activation runs `onActivate`. In leaf-only mode an ineligible folder toggles expansion. `null` clears selection. |
| `selectedKey()` | Returns the domain key from the current Tree or `null`. Changes to a selected row key preserve its RowId selection. |
| `setExpanded(id: RowId, expanded: boolean)` | Opens or closes a branch. A leaf has no expansion state. Collapsing a focused descendant moves focus to its ancestor. |
| `expanded()` | Returns a readonly snapshot of expanded branch IDs. |
| `expandAll()` | Opens all branches. |
| `collapseAll({ openFirstRoot? }?)` | Closes all branches and optionally opens the first root. If a focused descendant becomes hidden, focus moves to its nearest visible ancestor. |
| `setChecked(id, checked)` | Checks or clears an eligible subtree and updates mixed ancestors. |
| `checkState(id)` | Returns the current `{ checked, indeterminate, disabled }` for that row. |
| `checkedIds(scope?)` | In `"all"` mode (default), returns fully checked and mixed nodes. In `"leaves"` mode, returns checked leaf IDs. Both are readonly and in rendered tree order. |
| `dispose()` | Unsubscribes, removes generated nodes and listeners, restores the original template/root attributes/empty state, and releases ownership. Repeated calls are safe. |

Unavailable RowIds and domain keys raise `TREE_ROW` and `TREE_KEY` respectively. `select(id)` raises `TREE_FOLDER` for a branch in leaf-only mode. Invalid expansion values raise `TREE_EXPANDED`. Check methods require the authored checkbox and valid arguments, otherwise they raise `TREE_CHECK`. Use after disposal raises `TREE_DISPOSED`.[^tree]

# Events

| Event | Handler | Behavior |
|---|---|---|
| Node pointer click, Enter, or Space without check controls | `onSelect({ id, row, event })` | Fires only when selection changes; `this` is not rebound. |
| Programmatic selection or selected-row removal | `onSelect({ id, row, event: null })` | Reports changed selection. Removing the selected row clears it. Turning a selected leaf into an ineligible folder also clears it. |
| Checkbox pointer action or Space on a focused item | `onCheck({ id, row, element, index, checked, event, checkedLeafIds })` | Does not change the selected row. Programmatic changes report a null event. |

Focus and expansion do not select a node. Data edits to a selected row do not emit a new selection event; use a `Rows.subscribe` callback when the application also displays that changing data.[^tree]

Source regressions cover repeated activation context, nested Rows updates, two layouts, focus restoration and selection when a leaf becomes a folder.[^selection-browser]

# Behavior

Tree supports vertical navigation and single selection. Horizontal `aria-orientation` and true `aria-multiselectable` are rejected. Tree uses one roving Tab stop on visible `role="treeitem"` nodes. Up/Down move through visible nodes; Right opens a branch or enters its first child; Left closes it or moves to its parent. Home/End move to the first/last visible node. Typing a prefix searches visible labels. Enter activates a node. Space activates a node without check controls and checks a node in a checkbox Tree. In leaf-only mode, activation toggles a focused folder. Branches carry `aria-expanded` and selectable nodes carry `aria-selected`. All nodes expose level, sibling position and sibling count. Generated label IDs are document-unique. With no rows, the named root becomes a focusable `role="group"` and the optional empty item has `role="none"`; this avoids a tree without required treeitem children.[^tree][^apg]

Tree builds a hierarchy map from the Rows snapshot, parses field paths once, caches each record's authored field elements, and reuses existing clones. It updates changed display values without resolving field selectors for every update. Hierarchy changes preserve surviving RowIds; removal or replacement discards unavailable selection/expansion. A selected descendant can remain selected while its branch is closed. Moving the selected row to a new parent reveals its new ancestors; unrelated edits keep a manually collapsed branch closed. A focused, unselected node moved into a collapsed branch falls back to the first visible node. Adding the first row to a focused empty root focuses its new item.[^tree][^rows]

Binding failure restores authored DOM and releases ownership. A later invalid hierarchy or failing formatter leaves the previously rendered hierarchy intact. If a synchronous mapper or formatter changes Rows again, Tree prepares the latest snapshot before committing. Rows updates themselves have already committed when Tree validates their graph. Repair or revert rejected data in Rows.[^tree][^rows][^selection-browser]

On row removal, Tree leaves focus on an external element if authored code moved it there. If an authored element's disconnection callback disposes Tree during a Rows update, Tree stops the update and keeps the restored template.[^tree][^selection-browser]

Each check updates the eligible descendants and their ancestors. Disabled branches keep their leaf choices for later reactivation and are excluded from queries and ancestor totals while disabled. Tree retains surviving choices by RowId through row changes. A new leaf with no saved choice inherits the nearest explicit branch check or the authored default. Tree restores the most recent saved choice if a branch loses its last child. Only an explicit check updates a saved leaf choice. Native checkboxes show checked and mixed state, and Tree items expose that state with `aria-checked`. A mixed branch is included in the all-node projection and has native checked state false. A disabled ancestor fieldset blocks native and keyboard checking while the RowId-owned projection stays intact. Native form reset preserves the widget's check state.[^tree][^checks][^checks-browser]

When a Tree uses both selection and checking, expose distinct actions in the authored HTML. For example, select a department to show details and check departments for an export. Enter is the item action and Space is the check action. A check does not move the active detail row.[^tree][^apg]

Keyboard traversal reveals the focused item within a scroll container, including Home and End. Focus restoration during reconciliation uses `preventScroll`.[^tree][^focus-browser]

# Pitfalls

Tree uses flat Rows with explicit parent keys. Applications flatten nested domain trees when needed; no separate tree store or general hierarchy utility is exported. Parent callbacks read immutable row values. Removing a parent while leaving its children produces a missing-parent error; remove its children first or reparent them before removing their parent.[^tree][^rows]

Use `data-field` for values. Keep fixed IDs outside repeated templates and ensure authored ARIA references are unique across simultaneous pages. The formatter contract remains display-only; editing, validation, filtering, and business ordering belong to application Forms and callbacks.[^tree]

# Examples

[Tree and DatePicker in two CVC layouts](tree-date-example.md) connects Tree selection to an editable Form and shows independent MDI instances.

# Related

[Rows](data.md) owns snapshots and identity. [Form](form.md) edits selected records. [UI contracts](ui.md) defines formatter overrides. [The page runtime](page.md) owns component disposal.

[^focus-browser]: Keyboard focus and scroll viewport regression.
[^tree]: Tree hierarchy, field binding, keyboard, and disposal implementation
[^selection-browser]: Tree identity folder activation bulk focus and reentrancy
[^checks]: Private Tree check data keyed by RowId
[^checks-browser]: Native checks, fieldset, reset, topology and authored lifetime cases
[^rows]: Caller-owned Rows and stable row identity
[^paths]: Private safe nested field paths
[^apg]: WAI-ARIA treeview pattern
