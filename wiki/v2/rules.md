---
type: API Reference
title: Shared field rules and automatic validation
description: Run field and standalone rules, apply manual input masks, and adopt declarations through existing UI owners.
tags: [ui, form, validation]
status: draft
symbols: [createRules, createInputMask]
sources:
  - id: types
    resource: ../../src/ui/index.ts
    title: RuleSet, FieldRules and rule callback types
    git_blob: 9b5ac17dce9f917d3e161e47c4e9c81760292635
  - id: rules
    resource: ../../src/ui/rules.ts
    title: Shared per-binder declaration compiler and execution
    git_blob: e628ab746b5fc09d31b653551c13d207ed3ec58b
  - id: native
    resource: ../../src/ui/native-control.ts
    title: Native value integrity and optional constraints
    git_blob: 8b6916d7fc47da38e4c2520164766036bf9931aa
  - id: form
    resource: ../../src/ui/form.ts
    title: Form automatic and explicit validation
    git_blob: 455b508e4c7fbd16a9f4a54806c07593566d69ba
  - id: grid
    resource: ../../src/ui/grid.ts
    title: Grid timing, typed options and atomic paste
    git_blob: 7695c48de32234f8975d902dfd214adf20ca5801
  - id: list
    resource: ../../src/ui/list.ts
    title: Display List rules and explicit validation
    git_blob: e4f70c1617e61d86e0064bdd25a244e35d5933d8
  - id: tree
    resource: ../../src/ui/tree.ts
    title: Tree formatter caller and effective validation restriction
    git_blob: b6ff754288a3106bb159fd80708d10fced99748e
  - id: browser
    resource: ../../tests/browser/shared-rules.spec.ts
    title: Shared declarations, overrides and ownership regressions
    git_blob: 161995ca8a9ef53b749fe810e66740493240c15e
  - id: automatic
    resource: ../../tests/browser/auto-validation.spec.ts
    title: Automatic policy, integrity and explicit-check regressions
    git_blob: 09f4fa7c192a1181a662ecb9f4f1cec082eeb78e
  - id: formats
    resource: ../../src/ui/format-rules.ts
    title: Retained formatters and shared full generic numeric projection
    git_blob: 0c2255f127a472d82a22772d6f25b3809330c008
  - id: dataset
    resource: ../../tests/browser/core-legacy-outcomes.spec.ts
    title: Standalone dataset projection, raw editing commands and scoped error delivery
    git_blob: 90ebaa09b581e161efbaa78194d0efb76609aacf
  - id: date-scope
    resource: ../../tests/browser/core-date-outcomes.spec.ts
    title: Scoped date and time separators and explicit native timestamp projection
    git_blob: cbd0a2b3614431461f1ae7010c5e874bc9ccbdb3
  - id: validators
    resource: ../../src/ui/validate-rules.ts
    title: Retained validators and byte calculation
    git_blob: 0d445885653b6a21252c01dad27baad3223a4ead
  - id: mask
    resource: ../../src/ui/input-mask.ts
    title: Captured manual mask state and diagnostics
    git_blob: 4137932e53cfa89816258652d2f7a5d82f1d73d9
  - id: standalone
    resource: ../../tests/rules-standalone.test.ts
    title: Standalone reports capture policies and guarded execution
    git_blob: e86616d2041de1f34ee2fa05e124ba24a243780a
  - id: mask-tests
    resource: ../../tests/input-mask.test.ts
    title: Manual mask state and shared full projection regressions
    git_blob: f1d176bc6694b17b2726933f07a1f169261041bd
  - id: adoption
    resource: ../../tests/browser/form-rule-adoption.spec.ts
    title: Retained Form rule adoption native identities and retry
    git_blob: 046d5e2cd3f87f46a98531dcf9fde9dc9ca9e2c3
  - id: row-adoption
    resource: ../../tests/browser/row-rule-adoption.spec.ts
    title: Repeated row rule provenance and offscreen ownership
    git_blob: 3931ab5729254fe76a26f4df759936307e5c3ca4
  - id: example
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m5/rules.ts
    title: Independent CVC rules and native mask event owners
    git_blob: 92b516640534369985bc7c0ef252efb261a85ab4
  - id: view
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m5/rules.html
    title: Authored independent rule screen layouts
    git_blob: f0fc62f1960a08f8ec24ce5ef27b6325726fc031
generated: { by: codex/gpt-6.2-sol, at: 2026-12-04T09:14:30Z }

verified:
  - { by: codex/gpt-6, at: 2026-11-15T10:22:00Z }
  - { by: codex/gpt-6.2-sol, at: 2026-12-04T09:14:30Z }
---

# Contract

Pass a RuleSet through the existing rules option. Its format and validate maps associate rule names with functions; fields associates safe data-field paths with ordered rule calls. messages and locale control failed-rule text; byteWidth supplies omitted built-in byte widths. The framework neither discovers nor globally registers application rules.[^types][^rules]

~~~ts
import { bindForm } from "@bbalganjjm/natural_js/ui";
import type { RuleSet } from "@bbalganjjm/natural_js/ui";

const shared = {
  fields: { salary: { format: [["numeric", "#,##0"]] } }
} satisfies RuleSet;
const rules = {
  ...shared,
  validate: { salaryLimit: value => Number(value) <= 1_000_000 },
  fields: {
    ...shared.fields,
    salary: { ...shared.fields.salary, validate: [["minvalue", 0], ["salaryLimit"]] }
  }
} satisfies RuleSet;
const form = bindForm(root, {
  rows, rules, parse: { salary: value => Number(value.replaceAll(",", "")) }
});
~~~

~~~html
<label>Salary <input data-field="salary" inputmode="decimal" required></label>
<output data-error-for="salary"></output>
~~~

FieldRules has two optional properties, format and validate. Each is a readonly list of readonly [name: string, ...args: unknown[]] tuples. Use existing built-ins or explicitly supplied rule functions. FormatRule receives display text; ValidateRule receives the parsed value as text. Both receive arguments and RuleContext containing field, raw candidate values, rowId and an element only when available.[^types][^rules]

# Declaration precedence

| Per-field property | Effective source |
|---|---|
| A supplied list | Replaces that kind's HTML data-format or data-validate declaration. |
| [] | Removes that kind's rule list, including an ignored malformed HTML declaration. |
| Undefined or omitted | Uses the authored HTML declaration. |

The two kinds resolve independently. Clearing validators does not remove native required, minlength, range or other HTML constraints. Overridden HTML declarations are ignored, including group conflicts for that kind; a fallback kind still enforces existing group consistency. No data attribute is written or removed by typed rule compilation.[^rules][^form][^grid]

All supplied field entries are checked before UI ownership, including unbound entries. Safe paths use the same object-property grammar as data-field; prototype keys, numeric indices and expressions are rejected. Invalid maps/tuples raise RULE_DECLARATION, unavailable names raise RULE_UNKNOWN and invalid built-in arguments raise RULE_ARGUMENT with the binder API and field. Valid unbound entries do nothing, allowing full and reduced templates to share a bundle.[^rules][^browser]

Compilation snapshots list and argument-array containers. Referenced custom argument objects and closures remain application-owned. Ordinary calls do not re-read declaration lists; explicit adoption uses the existing owners below. No automatic DOM observer or global registration is added.[^rules]

# Explicit bound declaration adoption

At creation, each owner captures the `rules.fields` object reference and snapshots its own ordered lists. Mutate entries of that captured map, then explicitly adopt them through the existing owner. Replacing the outer `rules.fields` property or a custom function catalog does not retarget it. Start with `fields: {}` when later typed changes are needed. Referenced custom argument objects and forwarding closures remain application-owned.[^rules][^form][^grid][^list]

~~~ts
const fields: NonNullable<RuleSet["fields"]> = {};
const form = bindForm(root, { rows, rules: { fields } });
fields.salary = { format: [["commas"]], validate: [["required"], ["minvalue", 0]] };
form.rescan();                  // Adopt only; keep current and other-row drafts.
form.validate();                // Evaluate accepted rules explicitly.
form.refresh(["salary"]);     // Reproject through the normal field owner.
~~~

| Owner | Existing adoption method |
|---|---|
| Form | `rescan()` preflights rule-only changes on the same Field without formatting, parsing, validation, hook calls, display writes or automatic resume. Keep issues until explicit validation, and keep association, all-row drafts, focus, raw/display caches and creation/default captures. Structural path/type/group/option changes retain the existing release/re-adopt rules. |
| Grid and read-only List | `refresh()` preflights typed, authored-template and retained-row rule changes before its normal display refresh. Preserve drafts, RowIds, selection/checks, view state and creation defaults. |
| Editable List | `refresh()` preflights shared and retained row rule declarations before adoption, rescans the retained row Forms and rebinds the visible rows. `update(id, fields?)` repaints a mounted editor with its accepted rules. |

Malformed lists, unavailable names, bad built-in arguments, inconsistent groups and formatter/renderer conflicts leave the previous compiled policy available for corrected retry. Application declaration edits are not rolled back. Capture the actual owner before declaration getters; a getter or native write that starts newer work cannot publish older rule state. Existing active-work/reset/reentry restrictions still apply. A Form-owned generated choice group still rejects setChoices across an unadopted HTML rule change; call rescan first, then replace its catalog. The rule-only exception belongs to rescan, not other ownership guards.[^rules][^form][^grid][^list][^adoption]

Grid and read-only List inherit template calls until an observed rule-attribute change establishes a row-local override. An unchanged override stays local even if the template later converges on its text. Only an observed row edit to the current template text clears that override; removing a row attribute while the template has one means an empty local HTML list. Typed per-kind precedence wins, including ignored malformed HTML. Editable List adopts each retained clone's Form declarations. Fresh rows and detached validation probes start with the authored template.[^grid][^list][^form][^row-adoption]

Accepted row rules follow the RowId through paging, filtering, virtual release/remount and retained deletion/revival. Mounted/offscreen validation, editing and paste use the same original rule names and ordered occurrences. A truly removed RowId or disposal releases its rule metadata. Grid `beforeRowBind` may change a row declaration before that row's value write; List's after-bind callback requires a later explicit refresh. Accepting rules does not accept a full source snapshot or make all later DOM work transactional.[^grid][^list][^row-adoption]

Ordinary validation, input, Rows changes and view operations retain already compiled declarations. `Form.refresh()` alone does not rescan. `prepare()` uses the accepted rules and retains its native/reset/deleted-preview policy. Tree retains its creation-time formatter lists.[^form][^list][^tree]

# Shared and local configuration

Use ordinary object spreads. Merge format/validate catalogs and literal message maps explicitly when both shared and local entries must survive. Compose message providers with ordinary functions; spreading a function does not resolve its returned map. Merge fields at the map level and then merge an individual field entry when retaining one kind while replacing the other, as salary above does. A replaced tuple list is a complete ordered replacement; there is no implicit deep merge or callback composition. Use consistent catalog spelling when overriding a name: duplicate aliases after case/combined-name normalization are rejected.[^rules]

Form, Grid and List use the same field declaration contract. Effective nonempty formatters retain each component's control restrictions and cannot coexist with a Form/Grid renderer. An explicit empty formatter list can clear an authored format before those checks. Tree supports the same formatter declarations and rejects nonempty effective validation on its bound fields; empty overrides can clear an authored validator declaration. This does not add editable List or general Tree validation.[^form][^grid][^list][^tree][^browser]

# Standalone rules

Import `createRules` from the existing UI entry. It uses the same captured compiler and executor as bound fields, without an Element, UI ownership, automatic HTML constraints or Rows writes. `format(value, context)` returns text; `validate(value, context)` returns the existing `valid`/`issues` result plus ordered `checks`.[^types][^rules][^standalone]

~~~ts
import { createRules } from "@bbalganjjm/natural_js/ui";

const rules = createRules({ fields: {
  total: { format: [["commas"]] },
  salary: { validate: [["required"], ["minvalue", 0], ["minvalue", 100]] }
}});
total.textContent = rules.format(rows.entries().length, {
  field: "total", values: {}, rowId: null
});
const reports = rows.entries().map(row => ({ id: row.id,
  result: rules.validate(row.value.salary, {
    field: "salary", values: row.value, rowId: row.id
  })
}));
~~~

Supply the existing RuleContext: safe object-property `field`, complete raw `values`, `rowId` or null and an optional real `element`. Array-index expressions remain invalid. An unconfigured standalone kind has no calls; a supplied empty list is also empty. Native array/object mapping selects application rows/fields without changing the original records, order or RowIds.[^types][^rules]

For legacy dataset formatting, map the selected snapshots through the same rule owner. Use `rows.get(id)` for one row and `rows.entries().map(project)` for all rows. Put `trimtoempty` first when reproducing the old automatic trim. Keep raw values available for saves and put formatted text in the display. `lpad` and `rpad` repeat the complete fill until the minimum length is reached. For example, `["lpad", 4, "ab"]` formats `"x"` as `"ababx"`.[^formats][^dataset]

Use the bound Form for ordinary focus and blur behavior. For a separately authored manual input, an application can show the stored raw text without moving focus and run `createRules(ruleSet).validate(value, context)` on that field alone. It owns the native listener, error text and `aria-invalid`. An application using `limit` can retain the full raw text as an authored title when it displays the formatted preview.[^form][^rules][^dataset]

Choose date and time separators per authored screen. Use a date output pattern or a scoped named formatter and parser, then retain the compact raw value in Rows. For an explicit timestamp, start with `new Date(milliseconds)` and project its components into the compact rule input. `%%` represents a literal percent. Remove a dangling final escape when the old format relied on it being discarded.[^formats][^date-scope]

Each check is `{ rule, args, valid, message }`. Keep every occurrence in declaration order, including duplicate names, passing rules and skipped optional-blank rules. `rule` preserves its original spelling; passing/skipped `message` is null. A failed check has the same text as its matching issue. A blank value skips the whole optional list; a list containing normalized required executes together, so `[required, minlength]` can return both failures. Only the actual built-in required has the existing raw-false failure. Fatal errors throw rather than return a partial report.[^rules][^standalone]

Each validate call returns new report and argument-array containers; nested custom argument objects remain referenced. Bound components keep their issue-only path and allocate no passing reports. A standalone owner snapshots lists once. To replace its policy, construct another owner and assign it to an application variable used by native listeners. That replacement does not reconfigure a Form/Grid/List.[^rules][^standalone]

Rule functions are captured and invoked plainly; explicitly bound functions retain their receiver. A formatter returns a primitive string. A validator returns true, false or a primitive string: nonempty-after-trim text is a direct failure message, retaining its original whitespace; false or blank text requests message fallback. Other returns raise RULE_FAILED. Preserve thrown causes, including null/undefined; unsupported Promise/thenable results are rejected synchronously and their rejection is drained. During Form preparation, the existing checkpoints preserve FORM_DISPOSED, FORM_RESCAN and FORM_PREPARE and stop later rule/provider work after supersession.[^rules][^form][^standalone]

# Literal and live message policy

RuleSet.locale accepts a string or () => string. RuleSet.messages accepts a Record<string, string> or () => Record<string, string>. The runner reads each option once at construction. Literal locale and copied own enumerable message entries stay fixed; replacing an option does not reconfigure that runner. Captured functions may deliberately read current application state.[^types][^rules]

~~~ts
const scope = { locale: "en_US", messages: {} as Record<string, string> };
const rules: RuleSet = {
  locale: () => scope.locale,
  messages: () => scope.messages
};
// Existing Forms using these functions observe the next generated message.
scope.locale = "ko_KR";
scope.messages.required = "Enter an employee name.";
~~~

For each generated failed-rule message, call locale first and then messages, once each, plainly with no arguments. Passing validation, skipped optional blank values and a validator's own nonempty message do not call them. Bound functions retain their explicit receiver. A case-insensitive ko prefix selects Korean; every other primitive string selects English. Resolve normalized supplied-specific message, selected built-in specific, supplied global, selected built-in global, then nonempty field/rule text. Substitute placeholders after selection, preserving 0/false and replacing absent arguments with empty text. Messages remain inert text.[^rules]

Providers must synchronously return the declared value. Invalid literals fail creation with RULE_DECLARATION; provider throws or invalid outputs fail with RULE_FAILED and the current API, field, rule and cause. Promise/thenable outputs are rejected and their rejection is drained. Message results must be non-null, non-array objects with own enumerable nonempty string values and no duplicate normalized keys. Empty maps use the existing fallback. The whole map is checked per generated issue; keep component message maps small. There is no automatic repaint, subscription or whole-validation snapshot.[^rules]

The [configuration test](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/configuration.test.ts) specifies 1000 passing validations without provider/map reads and two generated issues with two scans of a 102-entry map. These operation counts describe this path; they are not timing results. Preparation checkpoints guard provider return inspection and valid-map getters before later user work can run.[^rules]

# Omitted byte widths

RuleSet.byteWidth accepts a positive integer or a captured zero-argument function returning one; default3. An explicit width in a built-in maxbyte/minbyte/rangebyte tuple wins. An omitted or explicit-undefined width resolves the captured policy once per executed occurrence. Use that same private effective argument list for calculation, message placeholders and standalone check.args. A custom override with the same rule name receives its original arguments and bypasses the built-in width policy.[^types][^rules][^validators]

~~~ts
const scope = { width: 2 };
const rules: RuleSet = { byteWidth: () => scope.width,
  fields: { name: { validate: [["maxbyte", 12]] } }
};
const form = bindForm(root, { rows, rules });
scope.width = 3; // Next executed omitted-width byte rule reads this scope.
~~~

An executed byte rule resolves its omitted width even when the check passes; a skipped optional-blank list does not. Explicit-width/custom rules do not call the provider. Invalid literals fail creation with RULE_DECLARATION; invalid/thrown provider output raises contextual RULE_FAILED, with the existing prepare checkpoint and rejected-result drain. Caller tuples remain unchanged.[^rules][^standalone]

Byte length retains UTF-16-code-unit semantics: ASCII costs1, U+0080–U+07FF costs2, and each remaining code unit uses the configured width. A surrogate pair counts twice that width. This is the retained rule calculation, not TextEncoder's UTF-8 byte length.[^validators]

# Automatic versus explicit validation

Form, Grid and editable List accept `autoValidate?: boolean`, default `true`. `false` skips automatic HTML constraints and business validators at their existing edit commit points. It preserves parser failures, JSON storage boundaries, native control sanitization and identity checks, and disabled/readOnly edit guards. Form keeps its existing application-owned scalar choice conversion contract for standalone and editable List fields.[^form][^grid][^list][^native]

| Operation | autoValidate: false |
|---|---|
| Normal Form or editable List edit | Commits parsed values passing integrity checks without automatic native/business constraints. |
| Grid edit | Keeps the existing validateOn timing. change/blur/Enter still reach their normal commit points; manual keeps drafts deferred. |
| Automatic error display | Discards prior constraint results for the affected row and shows current integrity errors. |
| `validate()` | Runs full native/business checks in the owner's scope. Standalone Form can reconcile eligible drafts. List validation checks source and drafts without writing Rows. |
| Grid paste() or enabled native paste | Uses full validation by default. Set `pasteValidation: "integrity"` to defer optional native constraints and business rules. Both policies keep parser and typed/native value integrity and atomic batch rejection. |

HTML control types follow the effective browser-native implementation. An unsupported authored date type can fall back to text; this policy adds no control polyfill. Automatic bypass does not rewrite invalid stored values into browser-sanitized values. Enable List editing before setting `autoValidate` on a List.[^native][^list][^automatic]

# Manual masks and full pattern formatting

`createInputMask` is the second ordinary UI factory. Pass `{ kind: "generic" | "numeric", pattern: string, partial?: boolean }`; only numeric accepts `rounding?: "round" | "ceil" | "floor"` (default round). Capture options once. `apply(input: string, { deleting?: boolean; displayed?: boolean }?)` returns `{ value, stripped, complete, next, issues }` in fresh containers. There is no DOM ownership, public catalog, named result type or dispose method.[^types][^mask]

~~~ts
import { createInputMask } from "@bbalganjjm/natural_js/ui";

const mask = createInputMask({ kind: "generic", pattern: "##-##", partial: true });
mask.apply("12");                    // value "12-", stripped "12", next "#"
mask.apply("12", { deleting: true }); // value/stripped "1", incomplete
~~~

`value` is display text; `stripped` is the current sanitized attempted text. `complete` describes the current projection. Generic `next` is `#`, `@`, `~` or null; numeric next is always null. A string failure retains the original input as value and reports current issues only. Wrong option/input types throw MASK_DECLARATION or MASK_VALUE with API createInputMask.[^mask][^mask-tests]

| Issue | Meaning |
|---|---|
| code1 / pattern | Invalid numeric string pattern. Construction accepts it so apply can report it. |
| code1 / value | Full generic input has no complete matching run. |
| code2 / value | Invalid numeric text other than the admitted partial pending values. |

Generic sanitizes to Unicode letters/numbers/whitespace. `#` accepts ASCII digits, `@` letters/whitespace and `~` letters/numbers/whitespace. `!` escapes the next code point; a terminal `!` is literal. Full mode takes the first consecutive run matching all placeholder slots, ignoring pattern literals: `##`/`a12b` becomes12, `##`/123 becomes12 with stripped123, and `##`/`1a2` retains original input on mismatch. Partial mode fills successive compatible slots, skips unmatched source and emits literals after a filled slot until the next unavailable slot. With no filled slot it emits empty text. Empty/literal-only full patterns emit their literals; partial emits empty text; both are complete.[^formats][^mask][^mask-tests]

Numeric shares the existing precise scaled-integer rounding. Sanitize numeric text, keep the first decimal point and reject invalid sign sequences. Decode that pattern's own rendered negative parentheses before cleaning; this is not a locale parser. The fixed display order is sign, currency, then outer negative parentheses: `-$1,234.50`, `+$1,234.50`, `($1,234.50)` or explicit-inner-minus `(-$1,234.50)`. Integer padding starts at the first required zero; fractional padding ends at the last: `0##`/7 becomes007 and `0.#0#`/1.2 becomes1.20.[^formats][^mask-tests]

An explicit empty numeric pattern returns valid cleaned numeric text without padding; `$-001,234.50` becomes `-001234.50`. Missing/non-string pattern remains invalid. Partial numeric preserves empty/minus/dot/minus-dot and trailing decimal as pending text without issues, retains entered fractional zeros without unentered padding, and uses the same rounding for excess precision. Partial editing retains signed zero; full numeric projection suppresses a negative zero. Generic/numeric built-in formatters use the **same full** projection and cleanup as manual full masks, including explicit empty patterns. These prerelease corrections replace the former extra-input generic behavior and currency-before-sign/parentheses display; raw data stays application-owned.[^formats][^mask][^mask-tests]

Each manual owner keeps its previous attempted sanitized text, including failures and pending input. Partial generic masks also retain the previous display. `deleting: true` removes one final source code point only when the new sanitized candidate exactly equals that previous attempt, then records the adjusted attempt. It represents an application-observed end-literal backward deletion. Already-shortened input and same-length replacements are not deleted again. It is not a caret map, range-edit algorithm or universal backspace policy.[^mask][^mask-tests]

The application owns native focus/blur/beforeinput/input/composition listeners through its CVC signal. Keep raw separately, write raw on focus, and render rule/mask errors with textContent. Skip work during composition; apply once on compositionend and suppress its corresponding duplicate input without suppressing a later unrelated edit. Use deleting only for the admitted terminal-literal condition; the numeric example's pattern has no terminal formatting literal and keeps native deletion/ranges unchanged. Do not attach a competing mask owner to a Form-owned field. The [two-screen example](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m5/rules.html) keeps separate Form/Grid/List and manual controls; dispatched composition tests do not establish real OS IME coverage.[^example][^view]

For a partial generic mask, pass `displayed: true` when handling a native edit of the previous rendered value at its end. Applying `1` to `#0#` produces `10`. Applying `mask.apply("102", { displayed: true })` after that first projection returns `102` and strips to `12`. The mode recognizes that display or an end append or deletion against its exact prefix. Enter raw text through the default mode and handle arbitrary caret edits in application code.[^mask][^mask-tests]

# Migration boundary

Use RuleSet.fields for legacy field-rule map intent and RuleSet.format/validate for named custom functions. This does not reproduce the old List/Grid fRules/vRules forwarding defects. Standalone createRules replaces scalar/manual rule calls; createInputMask owns the previous attempted input and partial generic display. Raw-on-focus is application-owned unformat, not an inverse parser. Legacy validate:false's normal-edit bypass maps to autoValidate:false, independently of Grid's manual timing. Use Grid `pasteValidation: "integrity"` for the legacy deferred-constraint paste and `validate("changed")` for explicit full validation of changed, drafted and previously invalid rows. Remaining global/default/control workflows retain their owning stages.

See [Form](form.md), [Grid](grid.md), [List](list.md) and [Tree](tree.md) for their native control, lifecycle and error-result rules. Existing [Form rule catalogs](form.md#1x-migration-notes) retain mask, format, validation, date and byte behavior.

[^types]: RuleSet, FieldRules and rule callback types
[^rules]: Shared per-binder declaration compiler and execution
[^native]: Native value integrity and optional constraints
[^form]: Form automatic and explicit validation
[^grid]: Grid timing, typed options and atomic paste
[^list]: Display List rules and explicit validation
[^tree]: Tree formatter caller and effective validation restriction
[^browser]: Shared declarations, overrides and ownership regressions
[^automatic]: Automatic policy, integrity and explicit-check regressions
[^formats]: Retained formatters and shared full generic numeric projection
[^dataset]: Row projection and native manual field commands
[^date-scope]: Per-screen separator and timestamp execution with preserved raw values
[^validators]: Retained validators and byte calculation
[^mask]: Captured manual mask state and diagnostics
[^standalone]: Standalone reports capture policies and guarded execution
[^mask-tests]: Manual mask state and shared full projection regressions
[^adoption]: Retained Form rule adoption native identities and retry
[^row-adoption]: Repeated row rule provenance and offscreen ownership
[^example]: Independent CVC rules and native mask event owners
[^view]: Authored independent rule screen layouts
