---
type: Example
title: Employee screen in two authored layouts
description: One CVC controller shares Rows across Form, Grid, and List, coordinating Select and Pagination in two authored layouts and fetched HTML.
tags: [example, cvc, form, grid, list, select, pagination, accessibility]
status: draft
sources:
  - id: selection-test
    resource: ../../tests/browser/m517-app.spec.ts
    title: Opted current selection, explicit startup policy and request/close races
    git_blob: 714629ae50914506169a249a91cc4f291151cb98
  - id: declarations-test
    resource: ../../tests/browser/m37-declarations.spec.ts
    title: Actual asynchronous declaration order, defaults, row actions and cancellation
    git_blob: f509db9dbdda7be1aeb66b751503ffaf2fbd9f62
  - id: codes
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/employee-codes.json
    title: Application common-code batch asset
    git_blob: b5f54333a06ce1e14e737f0a4f4b3dcf634447eb
  - id: start
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/employee-start.json
    title: Separate application initial-data asset
    git_blob: 24518c957603b95d474e024d858d1a766d884949
  - id: xhr
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/employee-xhr.ts
    title: Application-only finite-body XHR sender
    git_blob: 865d8a4f5f95e0e211a9dd2e33fe90d3569b4662
  - id: controller
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/employees.ts
    title: Shared employee controller
    git_blob: 7bcaab8a919524e3c7d1d11144c7fe69e7df8ddc
  - id: runner
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/main.ts
    title: Page mounting in the example
    git_blob: 91fa62094e7a1906587e5a2e9f7eff34c681b8f2
  - id: vite
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/vite.config.ts
    title: Development-only HTML fragment route
    git_blob: ac3667b45edf705a64863173ca3554c04c18416d
  - id: side
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/side.html
    title: Side-by-side authored view
    git_blob: d7f443973ed642ddc01b31e3aa67e24847440048
  - id: stack
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/stack.html
    title: Stacked authored view
    git_blob: 1a1aefef394075cac0a3fdca58b2766c4794a4ed
  - id: side-css
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/side.css
    title: Side-by-side authored styling
    git_blob: 1e5f5e13116244190b3908b51b62e09ab079e5bd
  - id: stack-css
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/stack.css
    title: Stacked authored styling
    git_blob: e8b54da3d698fe8db9e42110440e84c89c42d13a
  - id: fixture
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/employees.json
    title: Fixed employee rows
    git_blob: 549f537a8051f44d68213bd05f42097c1c3a585c
  - id: expected
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/expected-save.json
    title: Expected raw save payload
    git_blob: fa8f0a3fe67366868c0e69c7464572454cd87a54
  - id: server
    resource: https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/mock-server.ts
    title: Development-only mock API
    git_blob: 71c10c7b63b9291fa1bbcbb64d7515e7887acfc8
  - id: m4-test
    resource: ../../tests/browser/m4-screen.spec.ts
    title: Original screen and server-HTML browser regression
    git_blob: d0e02c5f17b1d9bb17b9e5c9819f676c9a97788a
  - id: m6-test
    resource: ../../tests/browser/m6-screen.spec.ts
    title: List and paging browser regression
    git_blob: 9610ad289f93b7636a27f9c893a2640717caca9a
  - id: workflow-test
    resource: ../../tests/browser/m516-app.spec.ts
    title: Entered versus captured creation, selection restore and retained deletion in both layouts
    git_blob: 829e2c649fb6f99df33fcc6e1235b89555fe03dc
generated: { by: codex/gpt-6, at: 2026-12-05T10:33:35Z }
---

In the [archived example checkout](https://github.com/bbalganjjm/natural_js/tree/7a3be74487a53a98124739790d4d8ab395c62703), run `npm run build` and `npm run example`, then open `/m4/side.html` or `/m4/stack.html`. The paths retain their M4 name, but the same screen now exercises the M6 data UI. `/m4/side.html?view=server` loads its authored side view through `mountPage(URL)`.[^runner][^vite][^controller]

# Scenario

Search employees, select a row in either a native table or compact list, edit its detail Form, and save raw changes. The screen also demonstrates nested row-local choices, client sorting/filtering/paging, add/delete/revert, independent page instances, and request cancellation.[^controller][^m4-test][^m6-test]

# Components used

| Component | Responsibility in this screen |
|---|---|
| `mountPage` | Creates an independent controller for each authored screen and owns cleanup. |
| `createCommunicator` | Sends JSON search/save requests with cancellation. |
| `createRows` | Holds the shared employee records and extracts changed rows. |
| `bindForm` | Reads search input and edits the selected employee with rules and row-keyed drafts. |
| `bindGrid` | Clones the authored table row, edits the row-local Select, selects rows, and displays sort/page state. |
| `bindList` | Clones the authored `<li>` as a read-only compact view of the same rows. |
| `bindSelect` | Supplies numeric page sizes to the standalone authored Select. |
| `bindPagination` | Connects authored page buttons to the Grid/List page request. |

The native action buttons and their event handlers belong to the page controller; there is no Button binder or theme.[^controller][^side][^stack]

The search input declares the built-in upper formatter in both layouts. Its DOM-local Form shows uppercase while unfocused, exposes entered raw on focus and submits raw query text. Reset fields is a native reset button: it restores input defaults without requesting data or changing another CVC screen. Existing results remain until the next Search. Local display/raw state and reset cleanup share the [Form](form.md) owner; the controller adds no formatter or reset helper.[^controller][^side][^stack]

Hide department removes the authored department subtree and calls detail.rescan() to release its field/error ownership. Show department reinserts that same subtree, rescans and refreshes only profile.department from Rows. Committed department edits and other fields' invalid drafts/errors survive the toggle; no search/save request or component reconstruction runs. The native button exposes aria-expanded and stays inside the Form's existing inert request lock. Both layouts use the same controller and signal-owned handler.[^controller][^side][^stack]

# View

The side view places Grid/List beside the detail Form; the stacked view places the Form above them and uses different CSS. At narrow widths, both keep the document within the viewport, wrap search controls under expanded text spacing, and scroll the wide native table inside its list panel. Both keep the same `data-role` and `data-action` application selectors. The framework uses `data-field`, `data-row-template`, and `data-options`; no repeated row or page button template has a fixed DOM `id`.[^side][^stack][^side-css][^stack-css]

```html
<label>Rows per page <select data-role="page-size"><option value="">Choose a size</option></select></label>
<nav data-role="pager" aria-label="Employee pages">
  <button type="button" data-page-prev>Previous</button>
  <button type="button" data-page-template><span data-page-number></span></button>
  <button type="button" data-page-next>Next</button>
  <output data-page-status></output>
</nav>
<ul data-role="list">
  <li data-row-template>
    <button type="button" data-select-row><span data-field="name"></span></button>
    <span data-field="profile.team"></span>
    <label>Choice <select data-field="chosen" data-options="a"
      data-option-label="aa" data-option-value="bb"><option value="">Choose</option></select></label>
  </li>
  <li data-empty hidden>No visible employees</li>
</ul>
```

The table has native headers, including a name header with `aria-sort`; its repeated row contains a selection button and an editable Select with the same nested `a` options. The compact List Select is disabled because List is a read-only view. Native labels, `aria-pressed` row selection, `aria-current="page"` page state, `aria-live` status, and authored `data-error-for` regions retain browser semantics. Two live pages have no duplicate DOM IDs.[^side][^stack][^controller][^m6-test]

# Controller

`createEmployees` receives one PageContext and an application preparation function per screen. Its synchronous factory exposes stable public actions before init; those actions reject before private bindings exist and check the page signal. Async init awaits validated page-size setup before constructing the existing bindings. The private binding owner registers every handle, subscription and store with own. The controller owns the business-specific `companyEmail` validator, salary parser, name comparator/filter, API endpoints, and save conversion. The module-scoped sharedFormOptions: FormOptions<Employee> contains that existing rule and parser; each controller spreads it into its own detail Form with its own Rows and onBind callback. No shared row store or global Form registry is created. UI rules `email`, `integer`, `minvalue`, and `commas` remain framework-reachable through Form.[^controller]

One local typed request function wraps search/save. Its pending counter sets the screen's aria-busy on the first request and restores the captured authored value after the last. It joins caller/page cancellation once; the URL is not a resource key. Page-owned cleanup restores the captured attribute after abort even if request finally blocks have already drained the counter. Aborted requests do not write to a closed page or another instance. The communication API supplies transport and captured hooks; the application owns this request presentation.[^controller][^m4-test]

Add ?transport=xhr to either layout to run the same search/edit/save controller with the application-only [native sender](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/examples/vite/m4/employee-xhr.ts). The communicator's send callback joins the existing response/error/cancellation pipeline; the page still owns busy state and teardown. Ordinary views use Fetch. The sender preserves finite prepared body bytes and multipart boundaries, supports scoped native progress/authentication, and explicitly rejects Fetch policies it cannot reproduce. It adds no framework library, visual theme or transport registry.[^controller][^xhr][^m4-test]

Both search views offer native Reset fields and explicit Restore captured fields. Native reset uses native default properties. Restore calls search.unbind() to restore the construction-time values, then search.refresh() to resume automatic formatting/validation. It sends no request, changes no shared employee row and does not recreate the CVC controller. The action listener uses the same page signal as other authored controls.[^controller][^side][^stack]

Grid and List use one `Rows<Employee>` instance. A List selection calls `grid.select(id)`; Grid's selection callback selects the same ID in List and binds the detail Form. The detail's local onBind updates the live selected-name output after binding; null selection explicitly clears it. The standalone Select offers typed sizes 2 and 5. Page requests go through the controller, which sets Grid and List to the same slice, reads Grid's normalized state, and calls `pagination.set(state)`. Filtering and sorting apply to both views before page slicing. The application resets to page 1 on a new search, filter, or sort; `Rows` subscriptions recalculate totals after edits.[^controller]

For an invalid changed row hidden by a filter or page, save validation clears the filter, computes that row's page under the current name sort, and selects it. It rechecks detail Form issues or an unavailable Grid Select choice, then focuses the connected field when one is available. The browser regression covers the off-page Grid choice. Editing controls become inert during save while Close stays available; settled saves restore focus when the prior target still exists.[^controller][^m4-test][^m6-test]

## Optional first current result

Add ?selection=first to either layout to opt into the application's first-current-result policy. Ordinary mode keeps its existing no-selection default. The controller constructs its Grid before a search waits for grid.whenBound(), then rechecks the page signal, request identity and exact binding Promise. The normal search resets the page to one. The selection step chooses the first current logical visible RowId directly, preserving the resulting filter/sort/page state and using the existing one detail/List onSelect route. Empty results keep no selection. Do not read an unassigned Grid handle inside its constructor completion callback.[^controller][^runner][^selection-test]

With ?declarations=async, the explicit selectedEmployee business ID or null wins during startup even when selection=first is present. Later opted searches use the first-current policy. A newer search or page cleanup triggered between DOM publication and the awaited continuation prevents the older selection; a reopened page owns its own state. This is ordinary typed application policy, not a new Grid option, implicit first-row default or selection registry.[^controller][^runner][^selection-test]

## Creation and selection restoration

New uses detail.defaults() and the application completeEmployee factory. New from entered uses detail.prepare(), reports/focuses its returned issue without validating or committing the old row, then passes the native record to that same typed factory. The factory supplies a new business ID and checks required Employee fields without casting Record to Employee. Captured salary defaults to the authored 0. Entered creation copies the selected source's unmarked a/chosen business context; captured creation supplies empty choices and null. Neither path copies invalid old-row drafts into Rows.[^controller][^side][^stack][^workflow-test]

Restore selection saves one immutable live-row value at selection time and calls rows.restore on that identity. It removes newly added optional keys and discards the detail draft through unbind before one bind, whether Grid selection changes or stays unchanged. The existing Revert still restores received values/statuses for all rows. A loaded deletion keeps the detail preview and its native controls locked while Save, Close and Restore selection remain available; removal of an insert is physical and restores captured detail. Successful reload clears the local checkpoint/preview. Both layouts and independent declaration-mode siblings use the same CVC cleanup.[^controller][^workflow-test]

# Server contract

The Vite-only mock responds to `POST /api/employees/search?session=...` with employee JSON and to `POST /api/employees/save?session=...` with 204. Search body is `{ "query": string }`; save body is `Rows.changes()` mapped to `{ status, value }`, without the internal `RowId`. Each controller uses its own session. The mock's `empty`, `error`, and `slow` search terms exercise zero rows, HTTP 503, and late responses.[^server][^controller]

The fixture includes `a: [{ aa: 11, bb: 22 }, {}]`: the incomplete option is skipped, and the first generated option retains raw number `22`. `expected-save.json` shows a salary change to `125000` and nested department change to `Infrastructure` as raw JSON.[^fixture][^expected][^m4-test]

# How it works

1. `main.ts` clones the requested HTML template into each page host. With `?view=server`, the Vite middleware extracts the current side-view template and supplies it as an HTML fragment to the same page runtime and controller.[^runner][^vite]
2. Search aborts its preceding request; `rows.replace` updates both views and resets the detail selection. Closing a screen aborts outstanding work and disposes its bindings, listeners, and store. The M4 caller then removes the host and returns keyboard focus to the external Open control.[^controller][^m4-test]
3. Table and list selection use store-local `RowId`, not a DOM `id` or display index. Form edits and the Grid choice write to `Rows`, so both visible views update. Page navigation only changes the rendered slice, not the stored rows or change status.[^controller][^m6-test]
4. Save validates the detail Form and Grid, including changed rows outside the visible slice. A successful save reloads server state; if only that refresh fails, the example marks local rows clean so an inserted row is not sent again. A failed save retains the edits and reports the response error.[^controller][^m4-test]

# Variations

Open `/m4/side.html` and `/m4/stack.html` to compare independent authored layout and CSS. Use `/m4/side.html?view=server` for fetched HTML, or Open another screen to inspect simultaneous state and unique IDs. The two-screen browser case closes with Enter, checks that focus returns to Open, and reopens with Enter. The M6 browser spec checks both layouts for keyboard page/row activation, synchronized List/Grid slices, typed page size, empty state, and independent two-screen paging.[^runner][^m6-test]

For an optional nested employee field, edit the two detail HTML inputs, the Employee shapes and new-row default in `employees.ts` and `mock-server.ts`, the fixture and expected-save JSON, and the matching browser case. Form follows `data-field` paths automatically; a data-only field needs no runtime or controller event-handler change. Start with those files rather than reading `main.ts` and CSS. The first save case in `tests/browser/m4-screen.spec.ts` is the narrowest payload regression; page-control changes start with the first case in `tests/browser/m6-screen.spec.ts`. After editing source-linked examples, check whether `m6-plan.md` needs a source-fingerprint refresh. Read only the recent entries of `docs/log.md` for a same-task update.[^controller][^side][^stack][^fixture][^expected][^server]

# Preparation and automatic advice

The shell loads employee-setup.json through createCommunicator using an import.meta.url asset reference. Its application decoder checks positive unique choices and an included default before binding; ordinary defaults remain 2/5 with size 5. The status announces Preparing while Close is already available. A signal-owned capture submit handler prevents default navigation while bindings do not exist; normal submitted search resumes through the existing handler after construction.[^runner][^controller]

Add ?policy=trim-search to either layout for the real PageDefinition.advice example. Native path/root/owner predicates select actions.search, and its ordinary wrapper checks unknown arguments before trimming only a string query. Default mode supplies no advice and preserves raw request behavior. Initial load, native Search and save-refresh all read the same public action property, so they cannot bypass interception. The framework handles discovery and release; application code owns query policy, setup and the existing request/error UI.[^runner][^controller]

The [automatic advice tests](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/tests/browser/m36-advice.spec.ts) cover awaited setup, early native submit, a premature actual action, canceled preparation, a surviving sibling, invalid setup/retry and matching/nonmatching raw POST behavior. The [common page contract](page.md#automatic-controller-advice) defines sync/async wrapper and cleanup rules. No application advice engine or controller registry is added.

# Asynchronous typed declarations

Open either layout with ?declarations=async. The ordinary mode keeps its existing setup, initial selection and status. Declaration mode awaits setup, one common-code batch requested with groups=page-size and a separate initial-data record through the same Page signal. Application decoders check unknown replies, filter unrelated/over-limit codes and require the selected positive page size to remain available. The supplied records retain empty query, select size 5 and resolve business ID E-102 to Grace through current RowId. 0/false/empty/null are valid raw Select defaults where the domain permits them; they are not positive page sizes.[^runner][^codes][^start][^declarations-test]

Typed request/component/event/action declarations remain ordinary objects and functions; returned handles are stored separately. Preparation sets received native query/default before Form capture, constructs components and awaits the first public search. It then connects declared events, selects the requested employee and publishes ready status in order before Page activation. null deliberately selects nothing. An unknown employee or failed request stops later actions. The early submit guard prevents navigation before event connection, and Close aborts preparation and owned resources.[^runner][^controller][^declarations-test]

Search and save read current input/changes for each call and retain the existing busy/request owner and public advice path. Grid/List row callbacks register physical elements in a per-page WeakMap keyed to RowId; cleanup removes only that registration. Delegated native button/change and employee-inspect events read a fresh nondeleted Rows snapshot. Repeated selected-row actions still run. Grid change observes its accepted Select commit; disabled List Selects remain read-only, with button/custom actions and later programmatic source values demonstrated. Sort retains unchanged registrations; filtering, paging, replacement and closure silence old detached nodes. Two screens keep independent maps, counters, raw rows and cancellation.[^controller][^declarations-test]

The declaration tests cover both layouts, request batching/filtering, normal setup overrides, pending native submit/Close, malformed data, retry, null/unknown initial IDs, current search/save payloads and row action isolation. No framework scanner, string dispatcher, code-cache library or new controls/theme are introduced.[^declarations-test]

# Pitfalls

`data-role` and `data-action` are application selectors, not framework markers. The Vite mock and HTML-fragment middleware are development examples, not transport or rendering services supplied by the package. The pagination here is client-side over the filtered rows; it does not fetch a server page. List displays disabled row-local Selects, so edits belong in Form or Grid. The native name header is the only sortable column in this example.[^controller][^server][^vite][^side]

# Related

[Form](form.md) handles detail drafts and rules; [Grid](grid.md) and [List](list.md) share the rows. [Select](select.md) explains typed standalone choices, [Pagination](pagination.md) explains controlled page state, and [UI contracts](ui.md) lists public types. [The M4 plan](../governance/release-archive.md#m4-plan) records the original screen gate; [the M6 plan](../governance/release-archive.md#m6-plan) records the data UI gate.

[^xhr]: Application-only finite-body XHR sender
[^controller]: Shared employee controller
[^runner]: Page mounting in the example
[^vite]: Development-only HTML fragment route
[^side]: Side-by-side authored view
[^stack]: Stacked authored view
[^side-css]: Side-by-side authored styling
[^stack-css]: Stacked authored styling
[^fixture]: Fixed employee rows
[^expected]: Expected raw save payload
[^server]: Development-only mock API
[^m4-test]: Original screen and server-HTML browser regression
[^m6-test]: List and paging browser regression

[^declarations-test]: Actual asynchronous declaration order, defaults, row actions and cancellation
[^codes]: Application common-code batch asset
[^start]: Separate application initial-data asset

[^workflow-test]: Entered versus captured creation, selection restore and retained deletion in both layouts

[^selection-test]: Opted current selection, explicit startup policy and request/close races
