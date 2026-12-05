---
type: UI Component
title: bindSelect
description: Bind typed choices and change events to a native Select while retaining authored options.
tags: [ui, select, binding, accessibility]
status: draft
symbols: [bindSelect]
sources:
  - id: entry
    resource: ../../src/ui/index.ts
    title: Public Select types and export
    git_blob: 9b5ac17dce9f917d3e161e47c4e9c81760292635
  - id: select
    resource: ../../src/ui/select.ts
    title: Select binding runtime
    git_blob: 3095205132717d2ef9b009beb92c24936fe0b342
  - id: owner
    resource: ../../src/ui/select-owner.ts
    title: Shared Select ownership
    git_blob: 6b9135e96024196f17106a458a458f0ce8b1f070
  - id: group
    resource: ../../src/ui/choice-group.ts
    title: Separate generated-group catalog and direct-write ownership
    git_blob: 2f65c599f8c186007a559504b1e253f101ea65d9
  - id: form
    resource: ../../src/ui/form.ts
    title: Persistent native Select catalog adoption, defaults and release
    git_blob: 455b508e4c7fbd16a9f4a54806c07593566d69ba
  - id: grid
    resource: ../../src/ui/grid.ts
    title: Typed common template capture and row-local option maps
    git_blob: 7695c48de32234f8975d902dfd214adf20ca5801
  - id: list
    resource: ../../src/ui/list.ts
    title: Read-only native template capture and physical record lifetime
    git_blob: e4f70c1617e61d86e0064bdd25a244e35d5933d8
  - id: options
    resource: ../../src/ui/row-options.ts
    title: Typed prefix and row-local option occurrence mapping
    git_blob: a1cab5d41a24f0dde5604d2863c3531bc69cc947
  - id: mutations
    resource: ../../tests/browser/choice-mutation.spec.ts
    title: Indexed selection, catalog edits, reset and native change witnesses
    git_blob: b58fb0a549ad9728e557bc973fba62f8d1208c78
generated: { by: codex/gpt-6.2-sol, at: 2026-11-22T00:51:00Z }
verified:
  - { by: codex/gpt-6-sol, at: 2026-09-24T14:08:17Z }
  - { by: codex/gpt-6, at: 2026-11-15T15:00:41Z }
  - { by: codex/gpt-6.2-sol, at: 2026-11-22T00:51:00Z }
---

bindSelect initializes a native Select with typed choices and reads raw selected values. Initialize it before Form to retain its common catalog/handle, or before Grid/List capture their authored template; an already owned/provisional root still rejects another binder. Authored A precedes common C and per-row data-options R; duplicates remain distinct occurrences. The original adopted handle reads current R scalars too, so the existing SelectSelection<V> is V | SelectValue; SelectChoice<V>/setChoices remain generic V. Native label, keyboard, required and CSS behavior stay browser-owned.[^select][^owner][^entry][^form][^grid][^list][^options]

# Quick start

```html
<label>Priority
  <select data-role="priority">
    <option value="">Choose</option>
  </select>
</label>
```

```ts
import { bindSelect } from "@bbalganjjm/natural_js/ui";

const select = bindSelect<number>(document.querySelector<HTMLSelectElement>('[data-role="priority"]')!, {
  choices: [{ label: "High", value: 2 }, { label: "Low", value: 1 }],
  value: 2,
  onChange(value) { console.log(value); }
});
select.setChoices([{ label: "Normal", value: 3 }]);
select.dispose();
```

# Constructor

`bindSelect<V extends SelectValue>(root: HTMLSelectElement, options: { choices: readonly SelectChoice<V>[]; retainAuthored?: boolean; value?: SelectSelection<V> | readonly SelectSelection<V>[]; onChange?: (this: void, value: SelectSelection<V> | readonly SelectSelection<V>[], event: Event) => void }): SelectHandle<V>` requires a native Select and a choice array. Each choice needs a string label and a string, finite number, boolean, or `null` value. `disabled` is optional. Invalid roots, choices, callbacks, or values raise `SELECT_ROOT`, `SELECT_CHOICES`, `SELECT_CALLBACK`, or `SELECT_VALUE`.[^entry][^select]

By default the component keeps authored child nodes and appends generated `<option>` elements. Use `retainAuthored: false` for a generated-only catalog. Without an explicit `value`, that mode starts with the native default selection described under `reset()`. Authored nonempty option values remain strings and an authored empty value maps to `null`. Generated choices retain their raw scalar type even though DOM `option.value` is a string.[^select][^mutations]

# Methods

| Method | Behavior |
|---|---|
| `value()` | Returns the raw selected value, `null` when a single Select has no selection, or an array for `multiple`. |
| `setValue(value)` | Selects matching raw values. A single Select accepts one scalar or `null`; `multiple` requires an array. Unmatched values leave no matching option selected. |
| `indexes(): readonly number[]` | Returns the selected zero-based positions in current DOM order, including authored and disabled options. Returns `[]` when no option is selected. |
| `setIndexes(indexes: readonly number[])` | Selects exact occurrences. Positions must be distinct integers in range. A single Select accepts at most one index. `SELECT_INDEX` leaves selection intact. |
| `reset(mode?: "default" \| "first" \| "clear")` | Defaults to current `defaultSelected` flags. `first` selects slot zero even if disabled, when it exists. `clear` selects nothing. |
| `setChoices(choices: readonly SelectChoice<V>[])` | Rebuilds generated options after remaining authored options and tries to keep the previous raw selection. |
| `appendChoices(choices: readonly SelectChoice<V>[])` | Appends generated choices. In standalone use, existing options and exact selected occurrences survive. Duplicate raw values are allowed. |
| `removeChoices(value: SelectSelection<V>)` | Removes every authored or common occurrence with the matching raw value under `Object.is`. A missing common value is a no-op. In standalone use, surviving selected occurrences keep their selection at their new indexes. |
| `dispose()` | Removes the listener and generated options, restores original authored nodes and their selection/default flags, and releases ownership. Repeated disposal is safe. |

For a single Select, `reset()` uses the last default-selected option. With no default flag in a drop-down, it uses the first enabled option, or clears if none is enabled. With no default flag and `size > 1`, it clears. For `multiple`, it uses all default-selected options. `value()` is `null` both for a cleared single Select and for a selected option whose raw value is `null`. Use `indexes()` to distinguish them.[^entry][^select][^options][^mutations]

After disposal, other methods raise `SELECT_DISPOSED`. A selected option inserted outside the binder can raise `SELECT_OPTION` when read.[^select]

# Events

| Event | Handler | Behavior |
|---|---|---|
| Native `change` | `onChange(value, event)` | The binder captures the callback at construction and calls it as a plain function with the current raw selection and original event. Programmatic selection, reset and catalog edits dispatch no `change`. |

# Behavior

While adopted, `value()` and `indexes()` read the live control. `setValue`, `setIndexes`, `reset` and `dispose` fail with `SELECT_OWNED`. Form mediates `setChoices`, `appendChoices` and matching `removeChoices` through the same catalog transaction. These calls edit authored/common membership. The row suffix stays under `data-options` ownership, even when it contains a matching raw value. Form validates before publication, rolls back a failed update under the same owner, and keeps Rows, drafts and captured defaults. Catalog edits emit no synthetic Rows event, `change` or source/value hook. Standalone native publication prevents new claims and other public mutations until it settles.[^owner][^select][^form][^options]

Original authored restoration, Form creation capture and current `defaultSelected` flags have separate owners. Form unbind/release restores the surviving creation selection against the latest catalog. Release removes the row suffix and unlocks the handle. Grid and List capture the template catalog at bind time and lock writes to the original template handle until disposal. Mutate the template before capture or after release. Edit the `data-options` source in Rows to change an individual repeated row. Dispose the field owner before its standalone handle.[^owner][^select][^form][^grid][^list][^options]

# Pitfalls

The DOM string `value` is not enough to distinguish a generated numeric choice from an authored string choice. Use the handle's `value()`. On a `multiple` Select, the result is always an array and `setValue` needs an array. If later catalog edits use values outside the initial inferred literals, declare a type such as `bindSelect<number>` or use a typed choice array.[^entry][^select]

# Related

[Form](form.md) owns field Selects. [Grid](grid.md) and [List](list.md) bind nested row-local choices. [UI contracts](ui.md) defines `SelectChoice` and `SelectHandle`.

# Radio and checkbox templates

Use [bindChoiceGroup](choice-group.md) for authored native radio/checkbox item templates. It reuses `SelectChoice<string>` and returns a `ChoiceGroupHandle` with the same index, reset and catalog methods. A radio value is a string or null. A checkbox value is a string array at every catalog size. Prebind a common catalog when needed, or use an automatic row-backed fieldset declaration.[^entry][^select][^group]

[^entry]: Public Select types and export
[^select]: Select binding runtime
[^owner]: Shared Select ownership
[^group]: Separate generated-group catalog and direct-write ownership
[^form]: Persistent native Select catalog adoption, defaults and release
[^grid]: Typed common template capture and row-local option maps
[^list]: Read-only native template capture and physical record lifetime
[^options]: Typed prefix and row-local option occurrence mapping
[^mutations]: Indexed selection, catalog edits, reset and native change witnesses
