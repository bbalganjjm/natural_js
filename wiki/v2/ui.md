---
type: API Reference
title: Natural-JS 2.0 UI contracts
description: Find each authored UI binder and the shared types for rules, validation, selection and paging.
tags: [ui, typescript, binding]
status: draft
symbols: [FormOptions, RuleContext, FormBindContext, SourceBindContext, ValueBindContext, FormatRule, ValidateRule, ParseInput, FieldRules, RuleSet, ValidationIssue, ValidationResult, PageRequest, PageInput, PageState, SelectValue, SelectChoice, SelectSelection, SelectHandle, PaginationHandle, FormHandle, SortIndicator, GridColumn, GridIdsChange, GridRowScope, GridCheckState, GridFilterChoice, ListHandle, GridHandle, GridBindResult]
sources:
  - id: entry
    resource: ../../src/ui/index.ts
    title: Public UI function and type exports
    git_blob: 9b5ac17dce9f917d3e161e47c4e9c81760292635
generated: { by: codex/gpt-6.2-sol, at: 2026-12-04T02:11:26Z }
verified:
  - { by: codex-demo/gpt-6.2-sol, at: 2026-12-04T02:11:26Z }
---

Import these functions from `@bbalganjjm/natural_js/ui`. Give each DOM binder its authored element or template and register cleanup with the screen owner. Use standalone field rules and mask sessions through their own contracts. Each owner documents its options, callbacks and error codes.[^entry]

# Summary

| Function or type | Owning contract |
|---|---|
| `bindForm` | [Form](form.md) |
| `createRules`, `createInputMask` | [Field rules and mask sessions](rules.md) |
| `bindGrid` | [Grid](grid.md) |
| `bindList` | [List](list.md) |
| `bindSelect` | [Select](select.md) |
| `bindChoiceGroup` | [Choice groups](choice-group.md) |
| `bindPagination` | [Pagination](pagination.md) |
| `bindButton`, `ButtonHandle` | [Button](button.md) |
| `openAlert`, `AlertHandle` | [Alert](alert.md) |
| `bindMessage`, `MessageHandle` | [Message](message.md) |
| `bindDialog`, `DialogHandle` | [Dialog](dialog.md) |
| `openPopup`, `bindPopup`, `PopupHandle`, `PopupBinding`, `PopupOpening` | [Popup](popup.md) |
| `bindTabs`, `TabHandle` | [Tabs](tabs.md) |
| `bindTree`, `TreeHandle` | [Tree](tree.md) |
| `bindDatePicker`, `DatePickerHandle` | [DatePicker](datepicker.md) |
| `bindNotify`, `NotifyHandle` | [Notify](notify.md) |
| `bindDocuments`, `DocumentHandle` | [Documents](documents.md) |

# Shared types

Import type names with `import type`. Infer the handle from its binder in a controller. Name the exported type when the handle crosses an application boundary.[^entry]

| Type names | Contract |
|---|---|
| `FormOptions<T>`, `FormHandle<T>`, `FormBindContext<T>` | [Form options and whole-row hooks](form.md) |
| `ValueBindContext`, `SourceBindContext<T>` | [Value and source-key callbacks](value-callbacks.md) |
| `RuleContext`, `FormatRule`, `ValidateRule`, `ParseInput`, `FieldRules`, `RuleSet`, `ValidationIssue`, `ValidationResult` | [Field rules](rules.md) and [Form input and validation](form.md) |
| `PageRequest`, `PageInput`, `PageState`, `PaginationHandle` | [Page requests, committed state and request windows](pagination.md) |
| `SelectValue`, `SelectChoice<V>`, `SelectSelection<V>`, `SelectHandle<V>`, `ChoiceGroupHandle` | [Native Select](select.md) and [authored checkbox and radio catalogs](choice-group.md) |
| `SortIndicator`, `GridColumn`, `GridFilterChoice`, `GridHandle<T>` | [Grid columns, filters and sorting](grid.md) |
| `GridIdsChange`, `GridRowScope`, `GridCheckState`, `GridBindResult`, `ListHandle<T>` | [Grid](grid.md) and [List](list.md) share logical row scopes, membership changes and binding results. |

The report from Grid or List `whenBound()` uses `visible` for the logical page, `available` for admitted records and `mounted` for records in the DOM. The [Grid](grid.md#progressive-binding-and-operation-lifetime) and [List](list.md#progressive-binding) contracts cover continuations and cancellation.

A `RowId` identifies a record inside its [Rows store](data.md). Give DOM IDs to accessibility relationships and keep business keys in the row data. Form, Grid and editable List share the [attached date editor](datepicker.md#attached-date-editor) and the private field owners for [callback projection](value-callbacks.md) and [rules](rules.md).

# Related

Use [FrameworkError](framework-error.md) to diagnose coded failures. The [package guide](package.md) lists the import entries, and the [migration guide](migration.md) connects 1.x workflows to these contracts.

[^entry]: Explicit runtime and type exports for the UI entry
