---
type: Example
title: Authored choice groups in two CVC layouts
description: Join Form, editable Grid and read-only List through authored choices and nested raw data in two independent CVC screens.
tags: [ui, form, cvc, example, accessibility]
status: draft
sources:
  - id: view
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m5/choices.html
    title: Authored fieldsets, two CSS layouts and live/standalone catalog controls
    git_blob: 08597857eecaece5699b0aeb52600ce2d5bca32e
  - id: controller
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m5/choices.ts
    title: Choices before Form, live adopted replacement and reverse CVC cleanup
    git_blob: fc9af55870f1438b622b8017d70c668f0eda1853
  - id: group
    resource: ../../src/ui/choice-group.ts
    title: Standalone native generation, selection and replacement
    git_blob: 2f65c599f8c186007a559504b1e253f101ea65d9
  - id: owner
    resource: ../../src/ui/choice-group-owner.ts
    title: Form claim, catalog handoff and direct value/dispose exclusion
    git_blob: 9fe253cbe789fe5964694f0129d46c40324d7c25
  - id: form
    resource: ../../src/ui/form.ts
    title: Captured defaults, Rows binding, validation and unbind
    git_blob: 455b508e4c7fbd16a9f4a54806c07593566d69ba
  - id: page
    resource: ../../src/page/index.ts
    title: CVC page creation and cleanup
    git_blob: efa4076418c64621206648888d3d214d186caec7
  - id: browser
    resource: ../../tests/browser/m513-choice-demo.spec.ts
    title: Authored-screen browser contract witnesses
    git_blob: 357040b39327e01dec15589c10c4912f9a746fb9
  - id: legacy
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/v1/docs/examples/template/search-grid-detail-horizontal.md
    title: Actual historical gender and favorite-fruit generation-before-Form caller
    git_blob: add6d13e3001ac86ea246e330a0287a3fc057d1f
  - id: shared-browser
    resource: ../../tests/browser/m519-shared-controls-demo.spec.ts
    title: Joined controls and cleanup in both real CVC layouts
    git_blob: b97c20887ba79533da9299bf43dd952da7b35897
  - id: shared-grid
    resource: ../../src/ui/grid.ts
    title: Editable Grid shared controls
    git_blob: 7695c48de32234f8975d902dfd214adf20ca5801
  - id: shared-list
    resource: ../../src/ui/list.ts
    title: Read-only List controls and explicit rendering
    git_blob: e4f70c1617e61d86e0064bdd25a244e35d5933d8
  - id: shared-select
    resource: ../../src/ui/select.ts
    title: Typed common native Select catalogs
    git_blob: 3095205132717d2ef9b009beb92c24936fe0b342
generated: { by: codex/gpt-6, at: 2026-12-05T10:33:35Z }
---

This example loads gender and fruit choices before constructing Form, matching the actual legacy caller's useful workflow. One CVC definition creates two independent screens; authored CSS changes their layouts. Each screen replaces its adopted Fruit catalog through the same group handle. A separate standalone group demonstrates native replacement and reset. Each screen also has a joined Form/editable Grid/read-only List panel over one nested SharedPerson store, with typed common Selects, generated row choices, Y/N checkboxes, images and explicit rich output.[^controller][^view][^legacy]

# Scenario

In the [archived example checkout](https://github.com/bbalganjjm/natural_js/tree/7a3be74487a53a98124739790d4d8ab395c62703), run `npm run build` and `npm run example`, then open /m5/choices.html. The stacked editor starts with Ada and the chip editor with Bea. Each controller owns its original Person store and a separate SharedPerson store. The joined Form/Grid/List share the latter; the original Form/group panel retains its own record. The two screens do not share record state.[^controller][^view]

The committed record starts with gender female and favoriteFruit ["banana"]. Before Form construction, the group handles select male and ["apple"]. Form.defaults therefore records those creation values; the later form.bind displays the received record. This difference is deliberate.[^controller][^form]

# Components used

| Owner | Responsibility |
|---|---|
| mountPage | Runs one controller and cleanup lifetime per screen. |
| createRows | Keeps that screen's complete person, original values and committed changes. |
| bindChoiceGroup | Generates native radio/checkbox members from the authored templates. |
| bindForm | Adopts each group field, mediates catalog membership and owns binding, validation and captures. |
| Application HTML/CSS | Supplies legends, wrapping labels, controls, stacked layout and chip layout. |

Both fieldsets put data-field on the root. Their item templates contain an input and a data-choice-label span inside a label. The gender template uses native required; the fruit root uses data-validate='[["required"]]' for the existing logical rule. Pear is a disabled choice. No per-item IDs, generated form wrapper or theme is needed.[^view][^controller]

# Controller and lifetime

The controller creates Rows, then both group handles, then Form. Each resource registers with CVC in that order. Cleanup runs in reverse: the source observer stops, Form releases its claims, the groups restore authored nodes, and Rows is disposed. Controller event listeners use the CVC signal; each component removes its own listeners through its handle's dispose.[^controller][^page][^owner]

```ts
const rows = createRows<Person>([{ name: "Ada", gender: "female", favoriteFruit: ["banana"] }]);
own(() => rows.dispose());
const gender = bindChoiceGroup(genderRoot, { choices: genders, value: "male" });
own(() => gender.dispose());
const fruit = bindChoiceGroup(fruitRoot, { choices: fruits, value: ["apple"] });
own(() => fruit.dispose());
const form = bindForm<Person>(formRoot, { rows });
own(() => form.dispose());
```

In the actual controller, init calls form.bind only after cleanup is registered. The complete Rows snapshot feeds the Committed source panel; Form.defaults feeds Captured defaults. Application status text reports validation and editing state.[^controller]

# Try the Form screen

1. Choose a radio, check fruit and edit Name. Native input reaches the current Rows record; the committed source panel follows that store.
2. Change Fruit choices to No choices, Only Apple, All fruits or Disabled fruits. The controller calls fruit.setChoices through Form ownership. The source and captured-default panels stay unchanged; restored catalog codes display the corresponding source again.
3. Use Validate record to evaluate the current catalog, display issues and focus a returned real field element. Catalog replacement does not itself rerun validation or clear old issues.
4. Use Revert received values to restore the original person. Received reversion does not replace the captured creation defaults.
5. Use Restore captured fields to call form.unbind. Available captured fields return and automatic editing pauses; Rows remains unchanged. Catalog replacement still works while paused. Bind record resumes display and editing of the current source.
6. Close either screen, then reopen its layout. The other screen retains its own record, catalog and controller.[^controller][^view][^form]

Fruit choices uses the native select marked data-live-catalog in each authored screen. Its change listener supplies a complete new catalog; it does not write Rows, dispatch a synthetic choice change or recapture creation defaults. A zero-choice checkbox field remains an array-valued Form field with its real fieldset/error context. The other screen's catalog stays independent.[^controller][^view][^form]

Adopted value reads and setChoices remain available; direct setValue and dispose stay locked. Source changes go through native Form edits or Rows. Closing disposes the owning Form before group cleanup. Captured Apple creation values and surviving defaultChecked values remain separate: removing and reintroducing Apple does not recreate a lost native default, while a later unbind can restore its captured value.[^controller][^owner][^form]

# Try the joined views

1. Select either shared record in Grid or List. Application code synchronizes the RowId with Form; the other CVC screen stays independent.
2. Edit Form or an editable Grid control. The same store updates all three views; List’s native data controls remain read-only.
3. Change the selected record’s permission catalog to zero, one or all choices. Nested options bind to each row without overwriting raw selected codes or captured defaults.
4. Inspect the raw source panel: numeric/boolean Select values remain typed, active remains Y/N, the image removes src for null, and summary uses a fresh strong node from the application renderer.
5. Close/reopen a screen and verify independent stores, event cleanup and fresh CVC lifetimes.[^controller][^view][^shared-browser]

The controller captures each common Select before constructing its owner, registers component cleanup after those handles, and disposes the UI before stores. Ordinary Rows subscriptions and a selected-RowId guard compose the views; no framework synchronization service is added.[^controller][^shared-grid][^shared-list][^shared-select]

# Try standalone replacement

The top form binds a checkbox group with Apple selected. Choose Apple and Clear selection use setValue. Native changes update the selection output through onChange; Read selection explicitly reads the handle.[^view][^controller]

Choice list selects all fruits, one fruit, no choices or disabled fruits through setChoices. The binder preserves surviving current and native-default selections separately and leaves new choices unchecked. Empty groups still return []; disabled existing choices remain programmatically selectable. Replacement uses the native focus policy defined by the component.[^controller][^group]

Restore native defaults is an authored browser reset button. It resets checkedness to surviving defaultChecked values; use Read selection to refresh the JSON output afterward. It does not load a record, revert Rows or emit a synthetic choice change.[^view][^controller][^group]

# Accessibility and limits

The fieldsets have visible legends and native wrapping labels. The binder isolates generated native names, while Form owns group error associations and change markers. Tab, radio arrows and Space remain native; disabled choices retain their browser interaction. Layout CSS belongs to the example.[^view][^group][^form]

This example demonstrates generation before Form, live Form-owned catalogs and standalone replacement. The joined panel covers generated row declarations and common native Select catalogs. The [Select contract](select.md) covers index, append, removal and reset methods and the native change callback. The example uses the default read-only List. The [List contract](list.md#editable-rows) shows how to enable editing. Final joined acceptance and manual assistive-technology verification remain pending. Browser witnesses are recorded separately.[^owner][^browser][^legacy][^shared-list]

# Related

[bindChoiceGroup](choice-group.md), [Form](form.md), [CVC pages](page.md), [source ownership](form-source.md) and [migration](migration.md).

[^view]: Authored fieldsets, two CSS layouts and live/standalone catalog controls
[^controller]: Choices before Form, live adopted replacement and reverse CVC cleanup
[^group]: Standalone native generation, selection and replacement
[^owner]: Form claim, catalog handoff and direct value/dispose exclusion
[^form]: Captured defaults, Rows binding, validation and unbind
[^page]: CVC page creation and cleanup
[^browser]: Authored-screen browser contract witnesses
[^legacy]: Actual historical gender and favorite-fruit generation-before-Form caller

[^shared-browser]: Joined controls and cleanup in both real CVC layouts

[^shared-grid]: Editable Grid shared controls

[^shared-list]: Read-only List controls and explicit rendering

[^shared-select]: Typed common native Select catalogs
