---
type: UI Component
title: bindChoiceGroup
description: Generate native radio or checkbox choices from an authored fieldset and replace catalogs through its Form owner.
tags: [ui, select, form, binding, accessibility]
status: draft
symbols: [bindChoiceGroup, ChoiceGroupHandle]
sources:
  - id: entry
    resource: ../../src/ui/index.ts
    title: Public choice-group function, handle and shared choice type
    git_blob: 9b5ac17dce9f917d3e161e47c4e9c81760292635
  - id: group
    resource: ../../src/ui/choice-group.ts
    title: Authored generation, native selection, defaults and focus
    git_blob: 2f65c599f8c186007a559504b1e253f101ea65d9
  - id: owner
    resource: ../../src/ui/choice-group-owner.ts
    title: Private registration, Form claim and source-value checks
    git_blob: 9fe253cbe789fe5964694f0129d46c40324d7c25
  - id: form
    resource: ../../src/ui/form.ts
    title: Form adoption, validation, captures, reset and retirement
    git_blob: 455b508e4c7fbd16a9f4a54806c07593566d69ba
  - id: native
    resource: ../../src/ui/native-control.ts
    title: Shared native group readers and writers
    git_blob: 8b6916d7fc47da38e4c2520164766036bf9931aa
  - id: values
    resource: ../../src/ui/value-binding.ts
    title: Strict group value-callback replacement checks
    git_blob: 9ef1b89f8971d95981f5d71bc74583de4847dcdc
  - id: required
    resource: ../../src/ui/validate-rules.ts
    title: Existing required text semantics
    git_blob: 0d445885653b6a21252c01dad27baad3223a4ead
  - id: browser
    resource: ../../tests/browser/choice-group.spec.ts
    title: Standalone authored-group contract witnesses
    git_blob: de9815d26828e9a3a781f68240a61c0cbd8e283a
  - id: form-browser
    resource: ../../tests/browser/form-choice-groups.spec.ts
    title: Form adoption and native-value contract witnesses
    git_blob: a22a68832ef3337cc45656a7c6d7f08d51d70d78
  - id: live-browser
    resource: ../../tests/browser/form-live-choice-groups.spec.ts
    title: Live Form catalog ownership, drafts, defaults, rollback and focus witnesses
    git_blob: 590f938e05ebfb2e2bb0fcab877c4501f16b9c50
  - id: grid
    resource: ../../src/ui/grid.ts
    title: Generated catalog prepublication, row hooks and destroyed record cleanup
    git_blob: 7695c48de32234f8975d902dfd214adf20ca5801
  - id: list
    resource: ../../src/ui/list.ts
    title: Cached generated controls and independent row-hook lifetime
    git_blob: e4f70c1617e61d86e0064bdd25a244e35d5933d8
  - id: mutations
    resource: ../../tests/browser/choice-mutation.spec.ts
    title: Standalone catalog mutations, position selection and native change
    git_blob: b58fb0a549ad9728e557bc973fba62f8d1208c78
  - id: mutation-owners
    resource: ../../tests/browser/choice-mutation-owners.spec.ts
    title: Form-mediated mutations and repeated template lock and release
    git_blob: 0cbb1d188a4b96b242ed62ca349d5d66fdc53953
generated: { by: codex/gpt-6.2-sol, at: 2026-11-22T02:58:50Z }

verified:
  - { by: codex/gpt-6, at: 2026-11-15T15:00:41Z }
  - { by: codex/gpt-6.2-sol, at: 2026-11-22T02:58:50Z }
---

bindChoiceGroup fills an authored fieldset with native radio or checkbox inputs. The authored input type determines the mode once. Radio values are string or null; checkbox values are string arrays even with zero or one choice. The binder supplies behavior and native names; HTML and CSS supply the layout.[^group][^native]

# Quick start

```html
<form data-person>
  <fieldset data-field="favoriteFruit">
    <legend>Favorite fruit</legend>
    <template data-choice-template>
      <label><input type="checkbox"><span data-choice-label></span></label>
    </template>
  </fieldset>
</form>
```

```ts
import { bindChoiceGroup } from "@bbalganjjm/natural_js/ui";

const root = document.querySelector<HTMLFieldSetElement>('[data-field="favoriteFruit"]')!;
const fruit = bindChoiceGroup(root, {
  choices: [{ value: "apple", label: "Apple" }, { value: "banana", label: "Banana" }],
  value: ["apple"]
});
fruit.setValue(["banana"]);
console.log(fruit.value()); // ["banana"]
```

This handle is standalone until Form adopts the marked root. Use input type radio and a scalar string or null for a radio group.[^group][^form]

# Constructor

```ts
bindChoiceGroup(root: HTMLFieldSetElement, options: {
  choices: readonly SelectChoice<string>[];
  value?: string | null | readonly string[];
  onChange?: (this: void, value: string | null | readonly string[], event: Event) => void;
}): ChoiceGroupHandle
```

Each choice has a distinct string value, a nonempty string label and optional boolean disabled. Labels are written with textContent. Numbers, booleans and null choice codes are not silently converted. Initial value omission means null for radio or [] for checkbox; a supplied value must have the matching mode and contain no null array entries.[^entry][^group]

The fieldset needs a nonempty legend, aria-label or resolvable aria-labelledby. It must contain one direct template[data-choice-template] with one wrapping label, one radio or checkbox input and one noninteractive data-choice-label target outside that input. The item cannot contain IDs, explicit label-for, nested labels, data-field, other interactive content or checked defaults. Put data-field and Form rules on the fieldset, not generated inputs. Other authored root children remain in place.[^group][^form]

# Methods

| Method | Behavior |
|---|---|
| value() | Returns string/null for radio or a fresh string array in catalog order for checkbox. Available while Form owns the group. |
| setValue(value) | Standalone only. Rejects wrong shapes before changing checkedness; unknown string codes clear/drop from selection and duplicate array entries collapse to native choices. Existing disabled choices can be selected programmatically. |
| `indexes(): readonly number[]` | Returns checked zero-based positions in current member order. An unchecked or empty group returns `[]`. |
| `setIndexes(indexes: readonly number[])` | Selects distinct integer positions in range, including disabled members. A radio group accepts at most one position. Invalid input raises `CHOICE_INDEX` before changing checkedness. |
| `reset(mode?: "default" \| "first" \| "clear")` | Defaults to current `defaultChecked` flags. `first` checks the first member if present, even if disabled. `clear` unchecks every member. |
| `setChoices(choices: readonly SelectChoice<string>[])` | Validates and prepares a replacement common catalog. Standalone replacement retains surviving checked and default-checked codes separately. |
| `appendChoices(choices: readonly SelectChoice<string>[])` | Adds choices after existing common codes. Repeated codes in the result, including collisions with a current row suffix, reject the mutation. |
| `removeChoices(value: string)` | Removes the matching common code. Missing common codes leave the current controls intact. Row-local codes stay under `data-options` ownership. |
| dispose() | Standalone only. Removes the listener/generated controls, restores exact authored child nodes and owned tabindex, then releases registration. Repeated completed disposal is safe. |

Initial selection sets both `checked` and `defaultChecked`. Programmatic selection and handle reset change current checkedness only. Native form reset restores `defaultChecked`. Catalog mutations retain native defaults only for surviving codes. These native defaults and Form's captured creation values have separate owners.[^group][^form][^mutations]

Replacement preserves focus outside the group. If an item owned focus, it focuses a surviving enabled item or an enabled neighbor; otherwise the real fieldset is the fallback, with an owned tabindex when needed. A disabled fieldset does not force focus. Native labels, radio arrows, Space, Tab and disabled input behavior remain browser-owned.[^group]

Setter preparation rechecks lifetime and exact ownership before publication. A newer write or a changed registration/Form claim supersedes the outer setter with CHOICE_STALE, including a temporary claim released during preparation. Form can adopt a group only after its constructor has published successful initialization, not a provisional descriptor.[^group][^owner]

# Form adoption

Form, Grid and both List modes can compile a named `fieldset[data-field]` with one direct native template automatically. Add `data-options`, `data-option-label` and `data-option-value` for row choices. Prebind `bindChoiceGroup` only for an explicit common catalog/handle. The common C prefix and row R suffix require distinct string codes, with fixed radio string/null or checkbox string[] kind at every member count. Current membership is prepared before source/value contexts and Grid beforeRowBind. The real empty fieldset supplies value/error context. D0 creation capture, native defaults and original A0 restoration remain separate. Form release retires R and restores surviving D0 against latest C before unlocking an external handle. Automatic private groups restore authored nodes on retirement. Both List modes retain control claims in detached cached rows and release view hooks. With `editable: true`, each row Form handles native edits and generated controls. Destroyed Grid records release their own controls.[^group][^owner][^form][^native][^grid][^list] No proxy input or nullable value-context element is created.[^native]

```ts
import { createRows } from "@bbalganjjm/natural_js/data";
import { bindForm } from "@bbalganjjm/natural_js/ui";

const rows = createRows([{ favoriteFruit: ["banana"] }]);
const form = bindForm(document.querySelector<HTMLFormElement>("[data-person]")!, { rows });
form.bind(rows.entries()[0].id);

// Replace the catalog without changing the stored ["banana"] value.
fruit.setChoices([{ value: "apple", label: "Apple" }]);
// Change the adopted source through Rows; direct setValue/dispose stay locked.
rows.set(rows.entries()[0].id, "favoriteFruit", ["apple"]);
form.dispose();
fruit.dispose();
rows.dispose();
```

While adopted, `value()` and `indexes()` read current members. `setValue`, `setIndexes`, `reset` and `dispose` raise `CHOICE_OWNED`. Form mediates `setChoices`, `appendChoices` and matching `removeChoices` through the catalog replacement owner. Form disposal or successful field retirement through `rescan` releases the claim, and `unbind` keeps it. Rejected rescan retains old claims, and failed constructor/rescan acquisition releases provisional new claims. Register group cleanup before Form cleanup in CVC so reverse disposal releases Form first.[^owner][^form][^mutation-owners]

Grid and List hold a snapshot of the common template catalog and reject writes to the captured handle until disposal. Update individual rows through their `data-options` source in Rows. Edit the common template before binding the repeated component or after releasing it.[^grid][^list][^mutation-owners]

Rows values stay raw. Form displays exact matching string codes and reports invalid shapes, duplicate or unavailable codes through its existing validation path without rewriting source or originals. Disabled existing choices remain available. Value-callback replacements are stricter: their shape and every code must be valid for the group, otherwise the checked callback path raises an error. Normalize business values before loading Rows. Group parsers, formatting and display renderers are rejected.[^form][^owner][^values]

# Live catalogs in Form

Form keeps the same compiled field, path, rules, captured creation value and RowId-keyed drafts when a catalog mutation replaces members. It retargets native input lookup, error/ARIA/change attributes and local reset ownership to the new controls. An empty group uses its real fieldset as the field/error context. Retired controls no longer commit through Form.[^form][^live-browser][^mutation-owners]

| View before replacement | Selection after replacement |
|---|---|
| Committed Rows source without a draft | Displays matching raw codes; removing a code leaves source, originals and changes untouched. Reintroducing it displays that stored value again. |
| Current or hidden row draft | Retains the draft under the same field and RowId. The current view shows available draft codes; switching back to a hidden row still finds its draft. |
| Applied explicit value-callback projection without a current draft | Checks its cached replacement against the proposed codes before mutation. An unavailable replacement raises FORM_VALUE and leaves the catalog unchanged. |
| Pending or failed projection | Keeps the current surviving native selection without replaying hooks. The existing explicit refresh path retries the projection. |
| Local, unbound or paused Form | Retains surviving native checkedness. Removed selections drop from local reads; no hidden local raw store is added and paused editing stays paused. |

A current draft takes precedence over an older applied projection. Replacement itself runs no validator, whole/value hook, reconciliation, native change or onChange and does not update Rows. Existing issues retain their messages and point to a current real element; native editing or explicit validate evaluates availability against the new catalog.[^form][^values][^live-browser]

Mutate catalogs outside active Form bind/render/value/rule work, restoration, reconciliation, rescan or pending local native reset. Release a binding through the normal detach/rescan workflow before changing its structural declarations, then reattach/rescan to adopt it; incompatible in-place binding annotations are rejected. For rule-only HTML changes, call Form.rescan before changing the catalog. Catalog replacement rejects an unadopted HTML rule edit. Generated groups still reject formatters. See [explicit bound declaration adoption](rules.md#explicit-bound-declaration-adoption). Stale Form generation, binding or source snapshots reject publication. During publication, an active automatic local Form cancels a trusted native reset and invalidates the replacement. Rows-backed, paused or synthetic reset notifications do not use that interception.[^form][^live-browser]

Under unchanged ownership, an ordinary publication failure restores old node identity, checkedness, field maps, issues, attributes, reset listeners and focus. Native publication failures keep their original error; cleanup failures do not replace it. Disposal or newer ownership prevents old DOM from being restored. If application code writes Rows during native insertion, that write remains committed: Form rolls back the catalog and processes the queued external event through its ordinary update path, which may run the normal projections/hooks.[^group][^owner][^form][^live-browser]

# Validation and reset

A template-required radio needs a selection. For required checkboxes, each enabled generated input keeps its native per-control constraint. An empty template-required group receives a Form issue unless effectively disabled, including template disabling; a fieldset alone does not participate in native browser constraint validation.[^form]

Use the root's ordinary required rule for nonempty text semantics. It is not an array-cardinality validator: [""] still fails. Supply an application validator when an empty string is a valid selected code and only cardinality matters. Source shape/availability and native-required constraints remain separate checks.[^form][^required]

Form.defaults retains captured group values even when their codes are absent from the current catalog. unbind restores the captured codes available now, including an empty group; reintroduced codes can be restored by a later unbind. Catalog changes retain only surviving defaultChecked values, so native reset and captured creation values remain separate. Root/member ARIA and change markers follow Form capture/restore.[^form][^live-browser]

Local Form follows the real native form owners, including an explicit fieldset form attribute when the group is empty. Rows-backed reset never writes the store. A live row keeps its existing native reset policy; while showing a retained deleted row, Form observes the reset and restores current shown choices without replaying callbacks. Browser checkedness, captured defaults, current Rows data and received reversion remain separate. Use Form.refresh to display the current source again or Rows.revert to restore received values.[^form][^live-browser]

# Events and errors

onChange is captured once and called plainly for native changes from generated members. It observes native state, without promising that Form has committed. Programmatic setters do not dispatch change. Ordinary unbound strict/ESM callbacks receive no implicit component receiver.[^group]

| Error | Cause |
|---|---|
| CHOICE_ROOT / CHOICE_TEMPLATE | Invalid or unnamed fieldset, or invalid authored item structure. |
| CHOICE_OPTIONS / CHOICE_VALUE | Invalid choices/callback, standalone selection shape, removal code or reset mode. |
| CHOICE_INDEX | Invalid, repeated or out-of-range position, or more than one position for a radio group. |
| CHOICE_OWNED | Duplicate binding, direct selection write or disposal while adopted, or a captured template that cannot mediate catalog edits. |
| CHOICE_DISPOSED | A non-dispose method is used after disposal. |
| CHOICE_STALE | A newer operation, registration or claim supersedes catalog preparation. |
| FORM_CHOICE_GROUP | Invalid adoption, a group parser/renderer, active/pending Form work, changed annotations or stale Form/source work during replacement. |
| FORM_RESCAN | Form is already reconciling or publishing field membership. This existing guard runs before replacement preflight. |
| FORM_VALUE | The proposed catalog cannot represent an applicable cached explicit callback replacement. |
| FORM_FORMAT_CONTROL | A formatter is assigned to a generated group. |

Keep the template and generated control structure stable during ownership. Use the catalog methods for standalone or Form-mediated changes. Release and re-create the component for a different authored mode. Existing static checkbox groups and native bindSelect keep their own contracts.[^group][^form][^native]

# Related

[Choice groups in two CVC layouts](choice-groups-example.md), [Form](form.md), [source ownership](form-source.md), [value callbacks](value-callbacks.md), [Select](select.md) and [UI contracts](ui.md).

[^grid]: Generated catalog prepublication, row hooks and destroyed record cleanup
[^list]: Cached generated controls and independent row-hook lifetime
[^entry]: Public choice-group function, handle and shared choice type
[^group]: Authored generation, native selection, defaults and focus
[^owner]: Private registration, Form claim and source-value checks
[^form]: Form adoption, validation, captures, reset and retirement
[^native]: Shared native group readers and writers
[^values]: Strict group value-callback replacement checks
[^required]: Existing required text semantics
[^browser]: Standalone authored-group contract witnesses
[^form-browser]: Form adoption and native-value contract witnesses
[^live-browser]: Live Form catalog ownership, drafts, defaults, rollback and focus witnesses
[^mutations]: Standalone catalog mutations, position selection and native change
[^mutation-owners]: Form-mediated mutations and repeated template lock and release
