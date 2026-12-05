---
type: UI Component
title: bindDatePicker
description: Bind an authored day or month calendar for standalone use or attach it to Form, Grid, and editable List date inputs.
tags: [ui, datepicker, binding, accessibility]
status: draft
symbols: [bindDatePicker, DatePickerHandle]
sources:
  - id: datepicker
    resource: ../../src/ui/datepicker.ts
    title: DatePicker ISO values, authored calendar rendering, keyboard, and disposal
    git_blob: 7c0351da18358ef7396bc3c25a7ebf7eadadf7cb
  - id: date-editor
    resource: ../../src/ui/date-editor.ts
    title: Shared dialog attachment and scoped date-field lifecycle
    git_blob: d52ca643adf72878c7573b8d04a061ce683454be
  - id: editor-owners
    resource: ../../src/ui/form.ts
    title: Form date target, raw edit path and retained drafts
    symbol: bindForm
    git_blob: 0406bb75c20985d1ffc008fcd39b7d0ee2412442
    symbol_sha1: 4b4af3ec98ff
  - id: attachment-browser
    resource: ../../tests/browser/date-editors.spec.ts
    title: Form, Grid, editable List, keyboard and CVC date editor cases
    git_blob: 90309f727420d7e67f0fbe3861b92d74efa16142
  - id: gestures
    resource: ../../src/ui/date-gestures.ts
    title: Scoped day-grid wheel and touch navigation
    git_blob: 5ee8b5785f53bec8d89758703e094a3ae909f0f5
  - id: period-browser
    resource: ../../tests/browser/date-period.spec.ts
    title: Authored period controls, named holidays and gestures
    git_blob: b8e0fa5a96192f91ce0104bb736cdd6c9b43c6e0
  - id: month-editor-browser
    resource: ../../tests/browser/date-month-editors.spec.ts
    title: Attached month values, vetoes and period updates
    git_blob: c12cf868c161ccc64e73c27ee0f388bac5d58fe6
  - id: apg
    resource: https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/
    title: WAI-ARIA date picker dialog example
generated: { by: codex/gpt-6.2-sol, at: 2026-12-04T00:44:45Z }
verified:
  - { by: codex/gpt-6, at: 2026-10-05T07:43:44Z }
  - { by: codex/gpt-6.2-sol, at: 2026-12-04T00:44:45Z }
---

`bindDatePicker` adds day or month selection and keyboard navigation to an authored calendar. Use it for standalone Gregorian ISO values or attach it to Form, Grid, and editable List through a shared native dialog.[^datepicker][^date-editor]

# Quick start

```html
<div data-datepicker>
  <h3 data-date-title>Choose date</h3>
  <table data-date-grid>
    <thead><tr>
      <th scope="col" abbr="Sunday">Su</th><th scope="col" abbr="Monday">Mo</th>
      <th scope="col" abbr="Tuesday">Tu</th><th scope="col" abbr="Wednesday">We</th>
      <th scope="col" abbr="Thursday">Th</th><th scope="col" abbr="Friday">Fr</th>
      <th scope="col" abbr="Saturday">Sa</th>
    </tr></thead>
    <tbody><tr data-date-week-template>
      <td><button type="button" data-date-day></button></td>
      <td><button type="button" data-date-day></button></td>
      <td><button type="button" data-date-day></button></td>
      <td><button type="button" data-date-day></button></td>
      <td><button type="button" data-date-day></button></td>
      <td><button type="button" data-date-day></button></td>
      <td><button type="button" data-date-day></button></td>
    </tr></tbody>
  </table>
</div>
```

```ts
import { bindDatePicker } from "@bbalganjjm/natural_js/ui";

const picker = bindDatePicker(document.querySelector<HTMLElement>("[data-datepicker]")!, {
  value: "2026-10-05",
  min: "2026-01-01",
  max: "2027-12-31",
  onChange(value) { console.log(value); }
});
picker.setValue("2026-11-03");
picker.dispose();
```

# Constructor

`bindDatePicker(root: HTMLElement, options?): DatePickerHandle` requires a connected authored `[data-datepicker]` root and one separate `[data-date-title]`. Day mode uses a native `table[data-date-grid]`. The table needs a single seven-header `<thead>` row and one `<tbody>` containing a seven-cell `tr[data-date-week-template]`. Each `td` contains one `button[type="button"][data-date-day]`; header and day cells have no row/column spans. A repeated week cannot contain fixed IDs or additional interactive controls. A second live binding raises `DATE_OWNED`.[^datepicker]

# Options

| Option | Type | Default | Behavior |
|---|---|---|---|
| `mode` | `"day" \| "month"` | `"day"` | Selects the panel and ISO precision. |
| `value` | `string \| null` | `null` | Selected ISO day or month. |
| `min`, `max` | `string` | First and last supported period | Inclusive bounds in the selected precision. |
| `locale` | `string` | Host Intl locale | Localizes period titles, full-date button names and the joining of holiday names. |
| `weekStartsOn` | `0 \| 1` | `0` | Sunday (`0`) or Monday (`1`); authored headers must match. |
| `onChange` | `(value: string, event: Event) => void` | None | Reports a changed user selection. |
| `onPeriodChange` | `({ previous, current, event }) => void` | None | Reports an actual browse transition with both ISO positions and the original event. |
| `holidays` | `{ once?, recurring? }` | None | Adds named days to the day calendar. |
| `wheel`, `swipe` | `boolean` | `false` | Lets those inputs browse the day grid. |

Day mode accepts real Gregorian `YYYY-MM-DD` values from `0001-01-01` through `9999-12-31`. Month mode accepts `YYYY-MM` from `0001-01` through `9999-12`. Invalid values raise `DATE_VALUE`. Reversed bounds or an out-of-range selection raise `DATE_RANGE`. An invalid locale raises `DATE_LOCALE`. Rebind a standalone picker to change its mode or bounds.[^datepicker]

# Declarative options

| Marker | Element | Behavior |
|---|---|---|
| `data-datepicker` | Connected root | Defines the calendar's scope. |
| `data-date-title` | One element outside the panels | Announces the localized year and month in day mode or year in month mode. |
| `data-date-grid` | Native table | Becomes an ARIA grid labelled by the title. |
| `data-date-week-template` | One seven-cell `tr` in the sole `tbody` | Repeated into six calendar weeks. |
| `data-date-day` | One `button[type="button"]` per `td` | Receives a date, accessible full-date name, availability, and roving Tab state. |
| `data-date-number` | Optional descendant of a day button | Receives the day number, preserving the rest of that button's authored markup. |
| `data-date-months` | Month region | Groups the authored buttons for the focused year. |
| `data-date-month-value` | Twelve named `button[type="button"]` controls | Identifies each month by number. The picker supplies availability, `aria-pressed` and `data-date-value="YYYY-MM"`. |
| `data-date-year` | Optional named number input or single select outside the panels | Browses on change. The number input also browses on Enter. The picker derives year limits from the date range. |
| `data-date-month` | Optional named single select outside the panels | Browses on change. Author 12 labelled options with distinct values from 1 to 12. |
| `data-date-prev`, `data-date-next` | Optional distinct `button[type="button"]` controls outside the panels | Browse months in day mode or years in month mode. |
| `data-date-today` | Optional `button[type="button"]` outside the panels | Chooses today's local date or month when available. |

Author seven named `th[scope="col"]` headings in the configured weekday order. Full weekday `abbr` text supplies expanded names while keeping short visual labels. Locale does not rewrite those headers or action text. Generated day buttons expose `data-date-value="YYYY-MM-DD"`; `data-date-outside` identifies adjacent-month days for application CSS. These adjacent dates remain selectable within bounds.[^datepicker]

# Methods

| Method | Behavior |
|---|---|
| `value()` | Returns the selected ISO string or `null`. |
| `setValue(value: string \| null)` | Validates and changes the selected value without `onChange`. Shows the selected month or year. `null` clears selection and focuses the current day or month clamped to bounds. Keeps focus inside the calendar if it was there. |
| `focus()` | Focuses the current enabled day or month. Call after opening an authored dialog. |
| `dispose()` | Removes generated weeks and listeners, restores the original week/title nodes and changed attributes, and releases ownership. Repeated disposal is safe. |

Calls after disposal raise `DATE_DISPOSED`. Constructor errors restore the authored calendar so it can be corrected and rebound.[^datepicker]

# Events

| Event | Handler | Behavior |
|---|---|---|
| Day or month click, native Enter/Space activation, or Today | `onChange(value, event)` | Fires only when the chosen value differs. `this` is not rebound. |
| An actual period browse | `onPeriodChange({ previous, current, event })` | Reports ISO positions in the active precision. Selection stays in place. |

Arrow focus, period browsing, `setValue` and confirming the selected value leave `onChange` quiet. A throwing application callback leaves the newly chosen internal value in place.[^datepicker]

# Behavior

The day calendar puts one day in the Tab sequence. Left/Right move one day; Up/Down one week; Home/End move to the configured week boundaries. Page Up/Page Down change month while preserving the day number when possible; Shift adds year movement. Movement clamps to bounds. Native button activation selects. The selected `td` has `aria-selected="true"`; today's button has `aria-current="date"`. The title obtains a document-unique ID if needed.[^datepicker][^apg]

Calendar arithmetic uses UTC day values to avoid daylight-saving transitions; Today comes from the host's local calendar date. Six week rows are cloned once from the authored template and their day buttons are reused during movement, including adjacent-month days; dates outside supported years are hidden. The component supplies behavior and ARIA state, while application HTML/CSS owns structure and appearance.[^datepicker]

## Month panel and period controls

Pass `mode: "month"` for a standalone month picker. Author a separate `[data-date-months]` region with exactly 12 named month buttons and give each a distinct `data-date-month-value` from 1 to 12. Use the month buttons as the interactive controls in that region. A dialog can contain both the day grid and month region. The picker shows its active panel. Author labels for each control and set panel positions with CSS.[^datepicker][^period-browser]

```ts
const picker = bindDatePicker(monthCalendar, { mode: "month", value: "2026-04", min: "2026-02", max: "2027-05" });
```

Month arrows move one month. Home and End move to the first and last available month in the displayed year. Page Up and Page Down browse one year. Native button activation selects the focused month. In day mode, the first month or year move starts from the visible day. Later moves remember the month browsing day or the year browsing day in the current month. Shorter months and non-leap years clamp the visible date. Direct period controls and gestures browse without changing standalone selection.[^datepicker][^period-browser]

For a year dropdown, author one or more named options with distinct decimal year values from `1` to `9999`. Use one to four digits. Leading zeros are allowed. Use separate elements for the year and month controls. Keep all years the dropdown should offer in its HTML. The picker disables options outside the active range when it binds or opens for another field and preserves authored disabled states. If a period button reaches a year absent from the dropdown, the calendar title still shows that year and the dropdown shows no selection. Disposal restores the original choice and option states.[^datepicker][^period-browser][^month-editor-browser]

## Named holidays and gestures

Set `holidays.once` with `YYYY-MM-DD` keys or `holidays.recurring` with `MM-DD` keys. Each value is a name or a nonempty list of names. Recurring `02-29` appears on leap days. The picker adds `data-date-holiday` and names in the matching day's title and accessible name. Names render as text and date bounds govern availability. Invalid dates, blank names, empty lists and missing list entries raise `DATE_HOLIDAY` before binding.[^datepicker][^period-browser]

Set `wheel: true` or `swipe: true` to browse the day grid with that input. Wheel down advances a month. Zoom gestures and wheel input at a reached boundary stay with the browser. Swipe left to advance or right to go back. Vertical gestures and multiple touches keep their native handling. A horizontal swipe browses once and suppresses the related click. Period buttons and Page Up/Page Down provide equivalent navigation.[^gestures][^period-browser]

# Attached date editor

Pass `dateEditor: { dialog }` to [Form](form.md), [Grid](grid.md), or [editable List](list.md). Each binding owns one connected, closed, named native `<dialog>` containing the matching day or month panel. Include both panels to edit both precisions in the same dialog. Fields and their optional open buttons stay in the bound component. Repeated Grid and List rows share the component's dialog. A dialog can serve only one live binding at a time.[^date-editor]

```html
<form aria-label="Appointment">
  <label>Start date <input type="date" data-field="appointment.start" data-date-input></label>
  <button type="button" data-date-open="appointment.start">Choose start date</button>
</form>
<dialog aria-label="Choose appointment date">
  <!-- Insert the data-datepicker calendar from Quick start here. -->
  <button type="button" data-date-cancel>Cancel</button>
</dialog>
```

```ts
import { bindForm } from "@bbalganjjm/natural_js/ui";

const form = bindForm(root, {
  rows,
  dateEditor: {
    dialog,
    beforeSelect({ value }) { return value !== unavailableDate; }
  }
});
form.bind(id);
```

| Marker | Contract |
|---|---|
| `input[data-field][data-date-input]` | A live enabled, writable input identified by its existing field path. Set this marker on a native date or month input. Use `data-date-input="month"` for a text month field and blank or `day` for a text day field. |
| `button[type=button][data-date-open="field.path"]` | Optional named opener targeting that exact path in its own Form or mounted row. |
| `data-date-raw="compact"` | Text field with raw `YYYYMMDD` for days or `YYYYMM` for months. Otherwise use ISO precision. An authored native month input keeps ISO values if the browser displays it as text. |
| `data-date-min`, `data-date-max` | Inclusive bounds in the field's ISO precision. Each overrides the corresponding native `min` or `max` on a date or month input. |
| `button[type=button][data-date-cancel]` | Optional named Cancel button in the dialog. |

Activate the authored button or press Alt+Down on the field. `openOnFocus: true` also opens on focus. Focus restoration keeps the calendar closed. Pass `locale`, `weekStartsOn`, `holidays`, `wheel` or `swipe` through `dateEditor` to configure its calendar. Each opening uses current raw data or the field's retained draft and reads its bounds again. An empty, invalid, or out-of-range value opens without a selection. The component continues to own raw parsing, display formatting and validation. A calendar choice follows the same edit path as manual input, including any retained invalid draft and its validation message. A formatter declaration alone attaches no behavior.[^date-editor][^datepicker][^editor-owners]

Callbacks receive `{ input, field, rowId, event }`. `rowId` is null only for a local Form without Rows. Selection adds an ISO `value` even in compact mode. Closing adds `reason` with `"select"`, `"cancel"`, `"request"` for native Escape or a close request, or `"external"` for direct native close.[^date-editor]

| Hook | When it runs |
|---|---|
| `beforeShow`, `onShow` | Before showing the dialog, then after focus moves to its date. |
| `beforeSelect`, `onSelect` | Before entering the chosen day or month, then after the editor receives the candidate. Choosing the same value still counts as confirmation. |
| `onPeriodChange` | After a browse. Adds `previous` and `current` ISO positions to the field and event context. |
| `beforeHide`, `onHide` | Before an ordinary close, then after the dialog hides and returns focus to its available opener. Direct native close bypasses the veto. |

Return `false` from a `before*` hook to veto that phase. Use `beforeSelect` to veto entry. Use `beforeHide` to keep the calendar open after a selection enters the input. Row removal, recycling, Form rescan/rebind and disposal can retire a stale opening without running close hooks. A late choice cannot edit another row. Offscreen List validation creates no additional calendar. Disposing the component restores authored calendar markup and releases its dialog for rebind.[^date-editor][^editor-owners][^attachment-browser]

The date editor browses without entering a value by default. Set `updateOnPeriod` to `"year"`, `"month"` or `"both"` to enter a value when the corresponding ISO year or month number changes. The period observer runs first. Then the editor applies `beforeSelect`, enters the candidate through the existing input path and calls `onSelect`. A selection veto keeps the browsed period visible and preserves the previous selection. An accepted period entry keeps the dialog open and skips the close hooks.[^date-editor][^month-editor-browser]

A completed native reset retires an open local Form editor. A canceled reset keeps the session open. When Grid or List removes the active editor row, the view restores focus to an available control or its root. Grid keeps the calendar closed during that focus repair.[^date-editor][^editor-owners][^attachment-browser]

# Pitfalls

Standalone `bindDatePicker` owns only its calendar. For a manual dialog integration, bind its `onChange` to application data, call `picker.focus()` after opening, and restore focus when the dialog closes. Form, Grid, and editable List use `dateEditor` for owned input binding and close phases.[^datepicker][^date-editor]

Generated day buttons are reused and their date/disabled state can change during a calendar click. A dialog controller that closes on confirmation should capture enabled-day eligibility before the calendar handles that click, then close after the selection handler completes. It must also handle reselecting the unchanged date, which emits no `onChange`. [The CVC example](tree-date-example.md) shows this without another framework callback.[^datepicker]

Keep fixed IDs outside repeated week markup. A different locale or week-start order also needs matching authored header/action translations. Automated browser/axe checks do not establish manual screen-reader conformance.[^datepicker][^apg]

# Examples

[Tree and DatePicker in two CVC layouts](tree-date-example.md) wires a native dialog calendar to a row-bound Form without a framework modal wrapper.

# Related

[Form](form.md) owns entered values and validation. [The page runtime](page.md) owns disposal. [Popup](popup.md) runs complete CVC pages inside a dialog when page loading is needed.

[^datepicker]: DatePicker ISO values, authored calendar rendering, keyboard, and disposal
[^date-editor]: Shared dialog attachment, field identity, callbacks and cleanup
[^editor-owners]: Form date target, raw edit path and retained drafts
[^attachment-browser]: Form, Grid, editable List, keyboard and CVC date editor cases
[^gestures]: Day-grid gesture ownership, range admission and cleanup
[^period-browser]: Standalone month and day panels, named holidays and navigation
[^month-editor-browser]: Attached month values, immediate period entry and vetoes
[^apg]: WAI-ARIA date picker dialog example
