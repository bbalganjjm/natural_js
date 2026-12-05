---
type: Example
title: Tree and DatePicker in two CVC layouts
description: Connect authored hierarchy selection and ISO calendar input to a shared Form in independent CVC screens.
tags: [ui, cvc, example, accessibility]
status: draft
sources:
  - id: controller
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m11/main.ts
    title: Shared CVC definition, Tree selection, Form input, and calendar ownership
    git_blob: e857700952f0c5f18082658d95639068607d4004
  - id: side
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m11/side.html
    title: Authored tree-first side-by-side view
    git_blob: 2486c5e7b250e3d0011dc212165242492a754b47
  - id: stack
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m11/stack.html
    title: Authored Form-first stacked view
    git_blob: 122ae0f1e67989bdd4ba4b251a9eccd305c05893
  - id: css
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m11/base.css
    title: Application-owned tree, calendar, and dialog styles
    git_blob: 5136d62071911c44fe17c781ca4c88cc2f22895c
  - id: side-css
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m11/side.css
    title: Application-owned side-by-side layout
    git_blob: dabb3744ab77c57b2672fa894087e475ebd11b28
  - id: stack-css
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m11/stack.css
    title: Application-owned stacked layout
    git_blob: e6349021ad661f6b019a794e96573ee0fdaa3e3b
  - id: browser
    resource: ../../tests/browser/tree-date-screen.spec.ts
    title: Authored-screen keyboard, MDI, Form, calendar, disposal, and axe checks
    git_blob: 0a8e63480c60e58c2574d4a1b796c2cb16c01694
generated: { by: codex/gpt-6, at: 2026-12-05T10:33:35Z }
---

The M11 example connects one caller-owned Rows store to a Tree and editable Form inside each CVC page. A controlled DatePicker in an authored native dialog changes the Form's ISO date; two independent pages reuse the same controller and scoped markers.[^controller][^side][^stack]

# Scenario

In the [archived example checkout](https://github.com/bbalganjjm/natural_js/tree/7a3be74487a53a98124739790d4d8ab395c62703), run `npm run build` and `npm run example`, then open `/m11/side.html` or `/m11/stack.html`. Two workspaces start with Ada selected. Use Tree arrows and Enter to select a person, edit their name or review date, validate the form and inspect or revert raw `Rows.changes()`. Open the calendar and choose 2027 in the named Year control to browse another year. Escape returns focus to the opener. Reopening shows the stored date's year. A date choice commits through the existing Form input.[^controller][^side][^stack][^browser]

# Components used

| Component | Responsibility |
|---|---|
| `mountPage` | Creates one controller per workspace and owns reverse-order cleanup. |
| `createRows` | Owns the workspace's person records, stable RowIds, and raw changes. |
| `bindTree` | Displays domain `key`/`parent` hierarchy and selects RowIds. |
| `bindForm` | Edits and validates the selected person using native controls and retained rules. |
| `bindDatePicker` | Controls calendar selection and keyboard movement as ISO dates. |
| Native `<dialog>` | Opens, closes on Escape, and confines modal focus. Application code restores the opener. |

# View

`side.html` puts a tree-first two-column layout before the detail Form. `stack.html` puts the Form first and stacks the hierarchy below it. Both contain one authored list node template, wrapping input labels, authored error outputs, raw change text and a native dialog calendar. The calendar uses Monday-first headings matching `weekStartsOn: 1`, seven authored day buttons per week and a named `select[data-date-year]` with 2026 and 2027. Each workspace has its own Year control, and repeated templates use scoped markers. The CSS owns layout, selected-node appearance and calendar presentation.[^side][^stack][^css][^side-css][^stack-css]

# Controller

`main.ts` defines one `PageDefinition<WorkspaceInput>` whose factory clones the current layout's authored template. Each controller creates its own Rows store, shares it with Form and Tree, and connects DatePicker to the Form's native date input. `Tree.onSelect` binds the Form to the same RowId and updates the calendar from the raw row date. A separate Rows subscription refreshes visible change text and the calendar when a valid direct input edit or revert changes that date.[^controller]

```ts
const tree = bindTree(treeRoot, {
  rows,
  key: row => row.key,
  parent: row => row.parent,
  onSelect({ id, row }) {
    form.bind(id);
    picker.setValue(row?.value.date ?? null);
  }
});
```

The DatePicker callback uses the Form's existing input contract:

```ts
onChange(value) {
  dateInput.value = value;
  dateInput.dispatchEvent(new Event("input", { bubbles: true }));
  dateInput.dispatchEvent(new Event("change", { bubbles: true }));
}
```

This leaves native date constraints and Rows commits with Form. DatePicker's `setValue` does not call `onChange`, so refreshing its controlled value cannot create a feedback loop. Before opening, `picker.setValue(picker.value())` resets a canceled navigation to the stored selection. The opener then calls native `showModal()` and `picker.focus()`; the native dialog's close event restores opener focus.[^controller]

An application capture-phase click handler checks whether the activated day or Today button is enabled before the calendar updates its reused cells, and queues closing until selection completes. This also handles reselecting the unchanged date, which produces no `onChange`. Native Enter/Space activate the same button. The queued close checks the CVC signal so removed screens cannot receive late dialog work. A canceled calendar leaves stored data unchanged.[^controller]

# How it works

The application registers Rows, Form, DatePicker, Tree, its subscription, and dialog cleanup with `context.own`; CVC frees them in reverse order. CVC's signal owns listeners on the workspace. Explicit removal also removes its window unload listener before disposing the page, and returns focus to the external Open another workspace button. Removing an open modal closes it before its calendar and Rows are released.[^controller]

Each screen has independent Rows, selection, Form drafts, calendar value, and generated label/error/title IDs. Both screens reuse the same data markers and application controller without document-wide ID lookup for binding. The integration tests cover both authored orders, keyboard focus versus selection, Form edits, calendar choice/cancel/reopen, unchanged-date confirmation, an adjacent-month selection, raw changes/revert, MDI independence, modal removal, narrow text-spacing layout, and axe A/AA-tagged states.[^controller][^browser]

# Variations

DatePicker can stay inline by removing the native dialog wrapper and application open/close handlers; its binding contract is unchanged. For a server-authored page, replace the CVC factory view with a URL while keeping this controller and field markers. Business holidays or application date display belong to the application; this example uses ISO raw values and native date constraints without a general date utility.[^controller]

# Pitfalls

An invalid Form date draft is not the stored row value. The calendar opens on its controlled stored date and can replace that draft with a valid choice; it does not parse arbitrary entered text. Validation is a local save gate; this example deliberately has no backend save request. Shared Rows means Tree and Form within a workspace, not all MDI workspaces.[^controller]

Use a short read path when changing this screen:

| Task | Read first | Edit |
|---|---|---|
| Change hierarchy or fields | [Tree](tree.md), [Rows](data.md) | `main.ts`, both authored HTML views |
| Change calendar behavior | [DatePicker](datepicker.md), [Form](form.md) | `main.ts`, both calendar views |
| Change layout | One authored HTML view and its CSS | `side.html`/`side.css` or `stack.html`/`stack.css` |
| Change lifecycle | [Page runtime](page.md) | `main.ts` and the screen browser test |

The `find` helper is local example code, not a framework selector utility. Automated accessibility results cover tested states and do not replace manual assistive-technology testing.[^controller][^browser]

# Related

[Tree](tree.md), [DatePicker](datepicker.md), [Form](form.md), [Rows](data.md), and [the page runtime](page.md) define the contracts used here. [The Grid demo](grid-demo.md) covers the existing Grid features.

[^controller]: Shared CVC definition, Tree selection, Form input, and calendar ownership
[^side]: Authored tree-first side-by-side view
[^stack]: Authored Form-first stacked view
[^css]: Application-owned tree, calendar, and dialog styles
[^side-css]: Application-owned side-by-side layout
[^stack-css]: Application-owned stacked layout
[^browser]: Authored-screen keyboard, MDI, Form, calendar, disposal, and axe checks
