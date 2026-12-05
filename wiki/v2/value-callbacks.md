---
type: API Reference
title: SourceBindContext and ValueBindContext
description: Observe own source keys and project mounted Form, Grid and List values without changing raw Rows or validation.
tags: [ui, binding, callbacks]
status: draft
symbols: [ValueBindContext, SourceBindContext]
sources:
  - id: row-options
    resource: ../../src/ui/row-options.ts
    title: Missing, malformed and unavailable typed option sources
    git_blob: a1cab5d41a24f0dde5604d2863c3531bc69cc947
  - id: source-hooks-browser
    resource: ../../tests/browser/source-bindings.spec.ts
    title: Source-key ordering, dependencies, acceptance and lifetime regressions
    git_blob: 08d29b89f929fdc8a0d82e29b787f33cb6764b8c
  - id: ui
    resource: ../../src/ui/index.ts
    title: Common public field value context
    git_blob: 9b5ac17dce9f917d3e161e47c4e9c81760292635
  - id: binding
    resource: ../../src/ui/value-binding.ts
    title: Shared checked invocation, native replacements and write order
    git_blob: 9ef1b89f8971d95981f5d71bc74583de4847dcdc
  - id: form
    resource: ../../src/ui/form.ts
    title: Form cache, input and lifetime owner
    git_blob: 455b508e4c7fbd16a9f4a54806c07593566d69ba
  - id: grid
    resource: ../../src/ui/grid.ts
    title: Grid mounted-field, draft, focus and projection owner
    git_blob: 7695c48de32234f8975d902dfd214adf20ca5801
  - id: list
    resource: ../../src/ui/list.ts
    title: List projection, editing and refresh owner
    git_blob: e4f70c1617e61d86e0064bdd25a244e35d5933d8
  - id: browser
    resource: ../../tests/browser/collection-values.spec.ts
    title: Shared callback, raw-value and lifecycle witnesses
    git_blob: 5c2576a91c9b69b41f1e192db56ad3ec3635d678
generated: { by: codex/gpt-6.2-sol, at: 2026-11-22T02:58:50Z }
verified:
  - { by: codex/gpt-6, at: 2026-11-15T15:00:41Z }
  - { by: codex/gpt-6.2-sol, at: 2026-11-22T02:58:50Z }
---

beforeBindValue(value, context) and onBindValue(value, context) are synchronous optional callbacks on Rows-backed Form, Grid and List. ValueBindContext replaces the pre-release FormValueContext name without an alias. Pass the same application-owned functions explicitly to each binder; no global registry or implicit FormOptions inheritance is involved.[^ui][^binding]

# Source-key observers

beforeSourceBind(raw, context) and onSourceBind(raw, context) observe present own raw keys on Rows-backed Form, Grid and List. They do not require a marked field and ignore ordinary return values, including false, null and objects. They never normalize Rows or replace presentation. Use the separate value pair below for native-compatible display replacements.[^ui][^binding]

`SourceBindContext<T extends object>` has readonly root: HTMLElement, row: RowSnapshot<T>, key: string, elements: readonly HTMLElement[] and phase: "bind" | "val". The row contains the complete immutable raw record, including hidden and nested business data. The frozen pair context and deduplicated elements array are shared by before and after. elements contains only actual fields assigned to this key in this pass; it can be empty, including an empty generated group. Only the separate ValueBindContext.element falls back to the real fieldset. key is a literal top-level own key, not a parsed field path.[^ui][^form][^grid][^list]

The binders iterate Object.keys(row.value), preserving native integer-key and own-string-key order. Each key runs before, its assigned existing field writers, then after. Nested profile.name belongs to the profile key; a separate own key named "profile.name" remains literal source metadata. A selected value key takes priority over its data-options dependency when both participate. A catalog-only change can own that Select's one native pass. A missing or null data-options source is an empty catalog; a non-null non-array raises the binder's OPTIONS error. Unavailable chosen raw values remain in Rows and select-option validation reports them.[^row-options] Unassigned fields, including fields whose source key was removed, use the existing clearing/cache path outside invented source pairs. A value callback still needs its real named field and retains its own cache/focus rules.[^form][^grid][^list][^source-hooks-browser]

| Owner | Source pass and acceptance |
|---|---|
| Form | Full bind/refresh uses bind; automatic committed changes use val. With source hooks, selected refresh also accepts exact present own keys, resolves a compiled field path first and keeps only the selected native work. It does not accept a partial row as a full checkpoint. |
| Grid | New/remounted/reset records use bind; retained accepted changes use val. Source acceptance follows the successful current operation/completion tail, or the current viewport-window tail. |
| Read-only List | Initial/re-entered visible records and explicit refresh use bind; retained accepted changes use val. Source acceptance follows placement, row callbacks and cleanup success. |
| Editable List | Each bound row uses Form's source phase and acceptance rules. The context root is the List root. The Form accepts its complete source pass during row binding before List finishes its row callback. |

A changed pass compares own-key presence and the existing structural JSON equality against the accepted raw snapshot; cloning an unchanged nested value does not create a new source cycle. Equal writes do not notify. Movement and status changes on retained unchanged records do not by themselves invent source pairs; read-only queries, validation without a data commit, native defaults and catalog-only publication add none. Hidden records and detached validation probes do not execute source observers. Failed work cannot advance its full-row acceptance checkpoint. Correct the callback and refresh to retry complete source work; later automatic changes still compare against the valid accepted checkpoint or reset record. Earlier DOM writes and committed application data remain.[^form][^grid][^list][^source-hooks-browser]

Source-enabled repeated records are attached in full beneath their owning table/list before observers run, including every physical TR of a Grid block. The root itself may be detached. This does not promise final merge geometry before the row/completion tail or require document connection for ordinary binding.[^grid][^list][^source-hooks-browser]

Both source functions are captured once, including inherited getters and captured absence, and invoked plainly. Ordinary unbound strict/ESM functions receive undefined this; explicitly bound functions keep their bound receiver. Replacing/deleting/adding original option properties cannot change an existing instance; use a captured forwarding closure for intentional live policy. Invalid captured functions, or source hooks on a local Form, raise the binder's SOURCE_OPTIONS code. Current callback failures/unsupported thenables raise SOURCE with key, rowId, phase, callback and cause; rejected asynchronous results are drained even when work became stale. Existing same-owner errors and lifetime checks keep their priority. Same-key Form recursion raises FORM_SOURCE; recursive Grid/List binding raises their BIND_REENTRANT code. Newer source/view/disposal work prevents stale framework writes and old cleanup from releasing a newer successful owner.[^binding][^form][^grid][^list]

Whole Form callbacks and Rows subscriptions remain separate: they report a full Form pass or committed data event, not this per-key before/write/after sequence. A source observer is neither a precommit setter nor an equal-attempt notification. Put receive normalization, inherited-property materialization and attempted old/new write policy in ordinary application functions before calling Rows.[^binding][^form]

# Context and order

The frozen context extends RuleContext with nonnull rowId, primary bound HTMLElement and phase: "bind" | "val". values is the immutable source-raw snapshot, including fields not displayed in this element. Populated grouped controls use their first element; an empty generated group uses its actual fieldset. Without source hooks, a prepared clone may be detached while it is being bound for placement; pure offscreen validation/probing never invents an element or runs value hooks. `revealInvalid` in Grid or editable List may subsequently mount a real invalid row. That projection uses the normal binding callbacks.[^ui][^form][^grid][^list]

Before receives source raw; its effective result uses the existing native/formatter/explicit renderer, then after observes that view and may replace it once. Undefined preserves the value; false/null/zero/empty string are real replacements. Ordinary replacements remain finite native scalars or scalar arrays for array controls. Unmarked single checkboxes require boolean, coded single checkboxes require one captured pair string, and generated checkbox groups require available distinct strings in an array at every cardinality. Native Selects use typed available occurrences when adopted/row-backed; ordinary unmarked Selects retain native string conversion. Form/Grid/List explicit render maps handle structured display. List disables editing by default. Generated catalog membership is admitted and maps retargeted before creating the one frozen source before/write/after context; it cannot change within that pair. Catalog-only work preserves raw/drafts/captures and emits no observer replay; a real Rows event still follows normal source scheduling and acceptance.[^binding][^form][^grid][^list]

Callbacks are captured once and called as plain functions, with the same context for the before/after pair. Errors retain API-specific VALUE_OPTIONS/VALUE codes, callback, field, row and phase where available, and the cause. Thenables fail the synchronous contract and their rejection is drained; stale/disposed value work may suppress that failure. One application-composed function remains one callback unit: framework checks follow its return, not each application subcall.[^binding][^form]

# Raw ownership, cache and refresh

Projection does not write Rows, originals, changed fields, business validation or save data. Validation and parsers receive raw data; invalid input drafts retain their entered raw. An available display choice does not make an unavailable stored choice valid. Options-only Select fields have no named value callback.[^form][^grid][^list]

| Owner | Execution boundary |
|---|---|
| Form | Retains its existing explicit bind/full or selected refresh, raw-change cache, focused input deferral, drafts and row lifetime. Local Forms still reject value hooks. |
| Grid | New/remounted fields and explicit refresh use bind; committed raw changes on retained fields use val. Editable text reveals raw on focus and restores cached projection on blur. |
| List | Initial/newly shown records and explicit visible refresh use bind; retained committed raw changes use val. Editable rows use Form's focus and draft rules. Hidden retained records do not execute hooks. |

Successful unchanged projections remain cached. Corrected policy does not implicitly invalidate that cache. Explicit refresh or raw change retries a failed projection; choice-source changes recheck cached replacement availability. Native defaults, received-source reversion and component disposal retain their existing owners.[^form][^grid][^list]

# Application-owned live policy

```ts
import type { ValueBindContext } from "@bbalganjjm/natural_js/ui";

const policy = { prefix: "Employee: " };
const shared = {
  beforeBindValue(value: unknown, context: ValueBindContext) {
    if (context.field === "name" && context.element.tagName === "SPAN") {
      return policy.prefix + String(value);
    }
  }
};
// Pass { rows, ...shared } to each binder, keeping each Rows/lifetime explicit.
policy.prefix = "Person: ";
form.refresh(); grid.refresh(); list.refresh();
```

The stable callback deliberately reads the current application policy. Value callback references stay captured; changing the original options object does not install new value callbacks. Other component options retain their own contracts. The [Grid demo](grid-demo.md#shared-value-policy-preview) provides the executed three-owner example. [Form presets](form.md#shared-options-and-callback-composition) specifies shallow composition and optional local/shared pipelines.[^binding][^form]

# Failure and lifetime

Generation, source and disposal checks prevent stale framework writes and placement after callback work. Grid/List reject recursive binding with their BIND_REENTRANT codes; source changes may already have committed before a subscription reports that failure. Correct the callback and refresh. Earlier application/DOM side effects are not rolled back. Callback failures during construction release owned resources so the same authored root can retry.[^form][^grid][^list][^browser]

Whole Form observers, Grid row/completion hooks and selection retain their own lifecycle and ordering. No-hook operation uses the existing binding paths without value contexts or extra callback checkpoints. Local Forms reject source/value hooks. Broader implicit defaults and full legacy parity remain outside this selected contract; source-key observation is the separate contract above.[^form][^grid][^list]

# Generated group replacements

For an initialized choice group adopted by Form, radio replacements accept a string or null; checkbox replacements require a string array at zero, one or many choices. Duplicate, unavailable or nonstring entries fail before writing the view. Null is a valid unselected radio value even without a null catalog entry. A zero-choice group uses its actual fieldset as `context.element`; populated groups use their first input. Projection never normalizes Rows or originals. Unmarked single checkboxes keep boolean replacement semantics; coded single checkboxes require one of their captured checked/unchecked strings. [Choice groups](choice-group.md) defines the generation/adoption boundary.[^binding][^form]

Calling the adopted group's setChoices does not rerun before/after hooks. Without a current draft, an applicable applied explicit projection must be valid in the proposed catalog; otherwise FORM_VALUE rejects before native mutation. A current draft takes precedence over that cache, while raw unavailable source and all hidden drafts stay unchanged. Catalog replacement keeps pending/failed projections' surviving native display without retrying them; ordinary refresh/raw-change retry rules remain in force. Later callbacks use the new first input or real empty fieldset as their context element. External Rows events raised during native publication remain ordinary source updates and may run their normal projections after catalog rollback; the no-replay rule does not suppress them.[^form]

[^ui]: Common public field value context
[^binding]: Shared checked invocation, native replacements and write order
[^form]: Form cache, input and lifetime owner
[^grid]: Grid mounted-field, draft, focus and projection owner
[^list]: List projection, editing and refresh owner
[^browser]: Shared callback, raw-value and lifecycle witnesses

[^source-hooks-browser]: Source-key ordering, dependencies, acceptance and lifetime regressions

[^row-options]: Missing, malformed and unavailable typed option sources
