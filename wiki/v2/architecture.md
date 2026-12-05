---
type: Architecture Pattern
title: Natural-JS 2.0 module boundaries
description: Small role modules, one-way imports, and evidence-based sharing keep 2.0 easy to navigate.
tags: [architecture, modules, maintainability]
status: draft
sources:
  - id: input-mask
    resource: ../../src/ui/input-mask.ts
    title: UI-owned manual mask state and shared full projection
    symbol: createInputMask
    git_blob: 4137932e53cfa89816258652d2f7a5d82f1d73d9
    symbol_sha1: 3b3d788a808a
  - id: row-rules
    resource: ../../src/ui/row-rules.ts
    title: Private shared template and sparse row rule ownership
    symbol: createRowRules
    git_blob: 1f371c36169901ef3f475cbdbd6217f67443f2b9
    symbol_sha1: c6621d992e52
  - id: page-advice
    resource: ../../src/page/advice.ts
    title: Page-local automatic method discovery and lifetime
    git_blob: bca295c532e60202899145fbafc5ad133906480a
  - id: configuration-browser
    resource: ../../tests/browser/configuration.spec.ts
    title: Two CVC scopes, captured data and owned live policy
    git_blob: b44d45dfa8f827bef1467c4cc04a9e44e7449da0
  - id: value-binding
    resource: ../../src/ui/value-binding.ts
    title: Private checked value invocation and native replacement shared by three binders
    git_blob: 9ef1b89f8971d95981f5d71bc74583de4847dcdc
  - id: package
    resource: ../../package.json
    title: Public package boundaries
    git_blob: 54c784ab43f709415f4422dab0172df7c1dc7d73
  - id: root
    resource: ../../src/index.ts
    title: Root entry
    git_blob: d99a783055cf6bea9b6e15ca591c370ff514cec9
  - id: ui
    resource: ../../src/ui/index.ts
    title: Public UI contracts and component exports
    git_blob: 9b5ac17dce9f917d3e161e47c4e9c81760292635
  - id: form
    resource: ../../src/ui/form.ts
    title: Form binding
    git_blob: 455b508e4c7fbd16a9f4a54806c07593566d69ba
  - id: grid
    resource: ../../src/ui/grid.ts
    title: Grid binding
    git_blob: 7695c48de32234f8975d902dfd214adf20ca5801
  - id: grid-height
    resource: ../../src/ui/grid-height.ts
    title: Private authored Grid and List height ownership
    git_blob: 9354a5c48db3ceb06fec521154dc16c9f20b9385
  - id: grid-columns
    resource: ../../src/ui/grid-columns.ts
    title: Private Grid column topology and resize ownership
    git_blob: 00d7e4eaa8d13c634e368148c02ceaa8c7d69b1a
  - id: grid-selection
    resource: ../../src/ui/grid-selection.ts
    title: Private Grid and List active identity, membership and transitions
    git_blob: 41acddeeb5318434808565e8a49e5594f81ff93b
  - id: grid-filters
    resource: ../../src/ui/grid-filters.ts
    title: Private Grid scalar filter state and choice counts
    git_blob: 200a838c58feab205770395035173705243aaf98
  - id: grid-viewport
    resource: ../../src/ui/grid-viewport.ts
    title: Private measured Grid window and scroll lifetime
    git_blob: 272224f6d0d3f3dd9da1185136125f3aac289fa2
  - id: grid-blocks
    resource: ../../src/ui/grid-row-blocks.ts
    title: Private authored record structure and native merge ownership
    git_blob: 71d2218d3cf773d875bb423f8a324d5db70077ab
  - id: grid-hooks
    resource: ../../src/ui/grid-hooks.ts
    title: Private Grid row callbacks and reverse resource cleanup
    git_blob: b3817f2602ecdbc7e4356069ef9266757768dee9
  - id: list
    resource: ../../src/ui/list.ts
    title: List binding
    git_blob: e4f70c1617e61d86e0064bdd25a244e35d5933d8
  - id: select
    resource: ../../src/ui/select.ts
    title: Standalone Select binding
    git_blob: 3095205132717d2ef9b009beb92c24936fe0b342
  - id: pagination
    resource: ../../src/ui/pagination.ts
    title: Pagination binding
    git_blob: 2e630b02b0838894f64e0d08d81c2b97c0cc4e7a
  - id: button
    resource: ../../src/ui/button.ts
    title: Disabled input and owned setup for authored actions
    git_blob: 171e45f5b2828320e854b96fee0318731c15bce8
  - id: popup
    resource: ../../src/ui/popup.ts
    title: Authored dialog and CVC Popup lifetime
    git_blob: 5d5e02151d41323c7073f319886433301abcb97a
  - id: popup-lifetime
    resource: ../../src/ui/popup-lifetime.ts
    title: Binding and opening lifetimes for reusable Popup pages
    git_blob: b810c492e6dcb1c6627bd99932c3f56ba99be837
  - id: page-runtime
    resource: ../../src/page/runtime.ts
    title: Shared page preparation activation and cleanup
    git_blob: de5cbd83c9a663d443beff1ca60fcef8bb2a1247
  - id: html-inspection
    resource: ../../src/page/html-inspection.ts
    symbol: createHtmlInspector
    title: Configured rule and diagnostic ownership
    git_blob: 1800c7e9e5bc4c1e8504af5a439d2089350de55a
    symbol_sha1: 1d87e1e191f3
  - id: alert
    resource: ../../src/ui/alert.ts
    title: Authored modal confirmation and dismissal policy
    git_blob: f3b80c84d1b51990fad90094234846e24d53f72d
  - id: message
    resource: ../../src/ui/message.ts
    title: Contextual presentation, expiry and scoped native blocking
    git_blob: e13f689c35c75f42ae3930e78e9f03e80ce0c7e8
  - id: dialog
    resource: ../../src/ui/dialog.ts
    title: Retained native dialog presentation and movement
    git_blob: 079098bded036f8a11ee5087a90247fc0535a1bf
  - id: dialog-dom
    resource: ../../src/ui/dialog-dom.ts
    title: Shared dialog claims, modal keyboard handling and focus restoration
    git_blob: 9a25a5716adc6e433a295ac750ec3a97b394e298
  - id: tabs
    resource: ../../src/ui/tabs.ts
    title: Authored Tabs and CVC page lifetime
    git_blob: 3602409f2d60d5f1c34e535b27a50223b8608106
  - id: tree
    resource: ../../src/ui/tree.ts
    title: Tree hierarchy and authored-list binding
    git_blob: b6ff754288a3106bb159fd80708d10fced99748e
  - id: datepicker
    resource: ../../src/ui/datepicker.ts
    title: Controlled authored-calendar binding
    git_blob: 7c0351da18358ef7396bc3c25a7ebf7eadadf7cb
  - id: date-editor
    resource: ../../src/ui/date-editor.ts
    title: Shared dialog attachment and scoped date-field lifecycle
    git_blob: d52ca643adf72878c7573b8d04a061ce683454be
  - id: dom-state
    resource: ../../src/ui/dom-state.ts
    title: Private shared DOM state ownership
    git_blob: ee0b3269392b74d429772a53230f19159dd798a9
  - id: row-options
    resource: ../../src/ui/row-options.ts
    title: Private row-local choice extraction
    git_blob: a1cab5d41a24f0dde5604d2863c3531bc69cc947
  - id: select-owner
    resource: ../../src/ui/select-owner.ts
    title: Private Select ownership
    git_blob: 6b9135e96024196f17106a458a458f0ce8b1f070
  - id: path
    resource: ../../src/ui/field-path.ts
    title: Private UI field path semantics
    git_blob: dfac85c3d4cc2c0a61cb2e4ee210b01583ecc5b2
  - id: native
    resource: ../../src/ui/native-control.ts
    title: Private shared native values, display and constraints
    git_blob: 8b6916d7fc47da38e4c2520164766036bf9931aa
  - id: render
    resource: ../../src/ui/field-render.ts
    title: Private explicit render configuration and DOM ownership
    git_blob: 676d0e69a7cfc6eafab93b3abf5cd32c1a5a4a6c
  - id: rules
    resource: ../../src/ui/rules.ts
    title: Private Form/Grid rule runner
    git_blob: e628ab746b5fc09d31b653551c13d207ed3ec58b
  - id: formats
    resource: ../../src/ui/format-rules.ts
    title: Private retained formatter rules
    git_blob: 0c2255f127a472d82a22772d6f25b3809330c008
  - id: validators
    resource: ../../src/ui/validate-rules.ts
    title: Private retained validator rules
    git_blob: 0d445885653b6a21252c01dad27baad3223a4ead
  - id: page
    resource: ../../src/page/index.ts
    title: CVC page runner
    git_blob: efa4076418c64621206648888d3d214d186caec7
  - id: data
    resource: ../../src/data/index.ts
    title: Row store
    git_blob: 8d7cc62921aa8d312595035aa37ba9555a437f30
  - id: comm
    resource: ../../src/comm/index.ts
    title: Communicator
    git_blob: 9fa5534fcaa71e390603e0523e3a415bd564d98c
  - id: error
    resource: ../../src/internal/framework-error.ts
    title: Shared framework error
    git_blob: 6930da1fbcfd71733a45dab22a51aec784cafe7f
  - id: equality
    resource: ../../src/internal/same-json.ts
    title: Private committed JSON equality shared by Rows, Form and Grid
    git_blob: 9468eca7481524f744722eca0c3f4a4dd69111b8
  - id: documents
    resource: ../../src/ui/documents.ts
    title: Dynamic authored document containers
    git_blob: ccfea2223f3969f5c0656eccfd7da860e9949696
  - id: document-requests
    resource: ../../src/ui/document-requests.ts
    title: Private Documents request ownership, progress and lifetime signals
    git_blob: f992edf3b16efa22e5d53257f1b97f6d53bf2c63
  - id: notify
    resource: ../../src/ui/notify.ts
    title: Persistent authored notifications
    git_blob: 4b42e43b3a94589f53865f642b623bcd5a7fa97a
  - id: tab-pages
    resource: ../../src/ui/tab-pages.ts
    title: Private shared page-tab transitions and keyboard helpers
    git_blob: f710e2619d79fbef8028a98f30e2e3610e25d520
  - id: tab-scroll
    resource: ../../src/ui/tab-scroll.ts
    title: Authored Tab strip geometry and interaction
    git_blob: ef451fed3d43de7225f3ac06e9cf8f7c2b6c39e7
  - id: native-defaults
    resource: ../../src/ui/native-defaults.ts
    title: Private native-field creation paths and synchronous parser ownership
    git_blob: 2508aec6236b8e999c2905ccadfde8ad56e3fd69
  - id: choice-groups
    resource: ../../src/ui/choice-group.ts
    title: Shared authored group compilation and mounted native controls
    git_blob: 2f65c599f8c186007a559504b1e253f101ea65d9
  - id: group-ownership
    resource: ../../src/ui/choice-group-owner.ts
    title: Concrete group catalog publication and exact claims
    git_blob: 9fe253cbe789fe5964694f0129d46c40324d7c25
generated: { by: codex/gpt-6.2-sol, at: 2026-12-05T08:53:17Z }

---

The root 2.0 package uses one directory per public role and a narrow private internal area. An agent can start at the package export map, then read one entry and its direct dependencies.

# Intent

Keep one definition of each framework behavior without collecting unrelated helpers in a public utility library. Place types and code beside the feature that owns them, and extract only when the same stable behavior is needed across roles.

# Participants

| Path | Responsibility through M12 |
|---|---|
| `src/index.ts` | Root public entry; currently re-exports the real `FrameworkError`. |
| `src/page/` | `mountPage`, CVC lifecycle, authored HTML roots, optional `createHtmlInspector` and per-instance cancellation. |
| `src/data/` | `createRows`, immutable JSON snapshots and loaded originals, row identity, clean batch append, retained last-committed deletion values and change tracking. |
| `src/ui/` | `bindButton`, `bindForm`, `bindGrid`, `bindList`, `bindSelect`, `bindPagination`, `bindMessage`, `bindDialog`, `openAlert`, `openPopup`, `bindPopup`, `bindTabs`, `bindTree`, `bindDatePicker`, `bindNotify`, `bindDocuments`, `createRules`, `createInputMask`, their types, and UI-owned field-path, rule, mask, row-declaration, row-option, Select-ownership and private Grid state helpers. |
| `src/comm/` | `createCommunicator`, Request/Response hooks, JSON decoding, and cancellation. |
| `src/internal/` | Private cross-role implementation: the common error class and raw JSON equality used by Rows, Form and Grid. |

# Lifecycle

Build `src/` once with `tsc` to `build/`. The package export map resolves public paths to generated JavaScript and declarations. Consumers cannot use an internal package subpath through `exports`. Git history preserves the [1.x source](https://github.com/bbalganjjm/natural_js/tree/7a3be74487a53a98124739790d4d8ab395c62703/v1) and its license. Form, Grid, List, and Tree bind within authored roots, subscribe to a caller-owned row store when supplied, and release their own listeners and subscriptions on disposal. Standalone Select, Pagination, and DatePicker bind authored controls, own no row store, and restore authored markup on disposal. The private date editor composes one authored Dialog and DatePicker for Form, Grid, or editable List. Each field owner resolves the current input and RowId and runs its normal edit path. The dialog and calendar own modality, keyboard navigation and their cleanup.[^date-editor] Popup, Tabs and Documents own private `PageHandle` instances from the same CVC runtime. Tabs retain or recreate successfully visited pages according to their policy and evict failed or canceled pages. Documents also create and remove keyed entries and call an application close predicate. Notifications own cloned message items and stable announcement changes; they own no store or page runtime.[^package][^form][^grid][^list][^select][^pagination][^popup][^tabs]

Editable List keeps one Rows subscription for the entire List. List owns projection and row lifetimes and forwards store notifications to each row Form, which owns native fields, drafts, choices and error presentation. Cached detached rows keep their drafts and ignore native edit events. One detached Form probe checks rows that have no retained clone. List releases it before validation returns. List retires row Forms when their rows leave the live entries, including retained deletions, or when the List is disposed.[^form][^list]

Button owns one element, its disabled input guard and the resources registered in its creation hooks. It reuses private attribute restoration. The application attaches ordinary click handlers and supplies labels and styles. A CVC controller registers Button disposal with the same page lifetime it uses for other authored controls.[^button][^dom-state][^page]

One-shot Popup and Alert share the internal modal starter in `popup.ts` for opening, focus restoration, detachment and CVC cleanup. Popup mounts the caller's page in an authored host. Alert borrows its dialog as the root of a private CVC page and owns its message, Button controls, close policies and typed result. Callers supply the dialog shell.[^popup][^alert][^button][^page]

A reusable Popup holds one Dialog shell and prepares its page through the shared CVC runtime's private init-only entry. Each opening has its own data, cancellation, result and close decision. A retained page deactivates after ordinary closure and activates on reopen. Recreated or failed pages release the controller and its resources. The page runtime owns loading and controller hooks in both paths.[^popup-lifetime][^page-runtime][^dialog]

Tabs use the CVC init-only entry for prepared policies and share keyed transitions with Documents. The shared coordinator stores cached pages, disposes a failed target and recovers an eligible previous page. The Tabs binding owns the authored disabled state, activation data, focus and roving tabindex. A local scroll owner measures and scrolls the authored strip and releases its observers and pointer listeners on disposal.[^tab-pages][^page-runtime][^tab-scroll]

Documents supplies a page-generation or shell signal to the caller-provided Communicator. The Documents owner counts requests and restores authored progress attributes. The communication module owns transport and decoding and has no UI dependency.[^documents][^document-requests][^comm]

Message owns one contextual presentation, a stable live content element, optional expiry and an explicit native inert lease. It uses Button for an authored dismiss action and private DOM state helpers for focus and attribute restoration. Authors place and label the region and declare its field descriptions. Form keeps its independent validation and error state.[^message][^button][^dom-state][^form]

Dialog shares the private shell claim and modal focus handling with Popup and Alert. It retains the same authored DOM on hide. Its opening owns scroll containment, movement listeners, pointer capture and viewport measurement. The containing CVC page owns its existing controls and disposes the binding. Popup continues to own application page mounting and output through the shared CVC runtime.[^dialog][^dialog-dom][^popup][^page][^dom-state]

# Rules

- The shared CVC URL loader passes raw HTML, the original URL and the generation signal to an optional [HTML inspector](html-inspection.md). The inspector owns diagnostic rules and reporting. CVC owns parsing, executable markup checks, unique ID checks and mounting. Application code supplies inspection policy through the page definition.[^page-runtime][^html-inspection]

- Import downward and directly: UI may depend on data and the page runtime/types; data and communication do not import UI. Runtime modules may use private internal code. No internal module imports the package root or another role's public package specifier.
- Start a helper inside its owning feature. Move it to `internal/` only after at least two roles need the same semantics, lifetime, error behavior, and tests. Small operations with different meaning stay local.
- Form, Grid, and List use one UI-owned declaration parser and dispatcher for HTML and typed field lists; Tree reuses its formatter path. Native value/display/constraint operations and Select ownership remain shared. Built-in catalogs stay private; createRules reuses their compiler/executor for scalar calls and createInputMask reuses full generic/numeric projection with only per-mask attempted-input state. Form adopts changed declarations through rescan. Grid and read-only List use refresh and share sparse RowId/descriptor rule metadata without another dataset. Editable List refresh preflights shared and retained row rules before its row Forms adopt their declarations. Grid/List share row-local options; Form/Grid/List share explicit field rendering. Form, Grid and editable List share automatic-versus-explicit validation policy. Application object composition supplies shared/local RuleSet defaults without a registry or deep-merge engine. See [shared rules](rules.md). Do not turn these contracts into a generic utility package.[^rules][^input-mask][^row-rules][^form][^list]
- Keep DOM references and row identity local to their mounted root and row store. Standard browser operations remain direct calls; no selector, event, date, or collection wrapper is added for convenience.
- A shared error code has one implementation. `FrameworkError` is the first cross-role contract, implemented privately and re-exported only at the root.[^root][^error]

# Pitfalls

`grid-columns.ts` owns native cell/colgroup topology, resizing and leading pin geometry only for Grid. Field references are captured before column attachment, and cloned rows release this owner with Select ownership. Layout changes never mutate Rows or rebind data. `GridColumn.pinned` extends the same state and setter; no pin handle or separate compiler is added. One observer and one frame update table-scoped offsets from narrow visible cell representatives, including WebKit and spanning/header-free layouts. Row hooks invalidate geometry; placement flushes it after synchronous or progressive row completion. Defaults allocate no pin observer. Application HTML/CSS supplies controls, backgrounds and stacking. The module reuses `dom-state.ts` restoration and available-control focus, including pending CSSOM serialization before absent-style restoration. No generic drag, layout or persistence package was introduced.[^grid-columns][^grid][^dom-state]

`grid-selection.ts` provides the same private `createRowSelection` owner to Grid and List. It owns active detail identity, independent selected and checked ID sets, eligibility, whole-set validation, scoped checks, range anchors and veto ordering. Each binder supplies its visible and filtered ID scopes and a view revision. The revision detects sort, filter or page changes during a before hook even when the resulting IDs match. Forced pruning commits model state and returns notifications to the binder for delivery after its view work. Both binders use the existing public `GridIdsChange`, `GridRowScope` and `GridCheckState` contracts.[^grid-selection][^grid][^list][^ui]

Grid and List each own their authored controls, delegated gestures, DOM projection and focus. List projects a native selection button, an independent row checkbox and any explicitly passed All checkboxes. The All controls can sit outside the List root and need their own listener and restoration. The existing List Rows subscription drives pruning and projection. Styles for row state and hover stay in the application.[^grid][^list]

`grid-filters.ts` owns raw JSON-scalar column filter state and distinct choice counts under the manual and other-column filters before paging. Its public result is `GridFilterChoice`. Grid connects authored header multiple selects to the existing `bindSelect`, preserving raw number/string identity, search-hidden selections and original control ownership; it adds no second Select implementation. Grid also routes authored sort buttons through its existing sorting path and resolves row actions against current Rows identity. Application eligibility, sort and filter functions stay pure; domain comparators and filter values remain caller-owned.[^grid-filters][^grid][^select][^ui]

`grid-viewport.ts` owns measured logical-record heights, prefix offsets, native spacer placement, authored scroll-root anchoring and observer/frame cleanup. It observes the complete physical tr block for each RowId. `grid-row-blocks.ts` owns template extraction/restoration, finite authored spans and temporary adjacent native merges with measured height floors; it does not own field state. Grid owns projection, mounted bindings, offscreen validation/paste and the single focused-record pin. These are private owners used by one Grid flow; no shared virtual-list/merge engine, loader registry or public type is added. See [Grid](grid.md) for the authored markup and boundary rules.[^grid-viewport][^grid-blocks][^grid][^ui]

`native-control.ts` has concrete Form/Grid/List callers for scalar/group values, image/text display, text-length checks and native value sanitization. Its interactive-content selector is shared by Grid merge and explicit-render preflight. Read-only List validates against authored-template probes because it disables the cloned display controls. Editable List delegates field compilation and validation to Form. Grid compiles one logical group across physical rows, allocates isolated native radio names, and retains its scalar fast path without creating a Form controller per record. `field-render.ts` is shared by Form/Grid/List: it validates explicit display targets and fresh same-document results before replacement. No renderer, native-field or check-mode type is added to the public entry. Form snapshots original custom-render children for disposal, while Grid/List own unchanged template restoration.[^native][^render][^form][^grid][^list]

`grid-hooks.ts` owns synchronous before and after row callbacks and reverse resource cleanup for Grid and List. The private `RowBinding` element parameter preserves TR versus LI inference. List tracks mounted membership separately from its value cache so detached and re-entered rows release and reacquire resources. Both binders own placement, source and view checkpoints, and completion notification with the shared `GridBindResult` shape. List completes its current page synchronously by default. Its opt-in progressive mode owns a single cancelable chunk, the mounted prefix, and the full logical page separately. It resolves authored actions through the attached clone's RowId and Rows. Grid owns its status projection and restores failed view/setter state before delivering forced pruning callbacks, so a callback's later append survives. Rows owns snapshots, creation, ordering and clean append. Application code owns business factories, loaders and counters.[^grid-hooks][^grid][^list][^ui][^data]

Clean append and explicit state append share the existing Rows notification path. Form ignores append for its already-bound row, preserving drafts, rules and focus; default List/Tree enumeration still hides tombstones. RowState separates received metadata from business JSON; replaceState/appendState keep received value/status checkpoints inside the existing store. Revert restores that checkpoint, while ordinary add/copy inserts are discarded. Retained deletions can anchor order but cannot become move/copy/edit sources. A Grid opts into retained last-committed deleted values through its status projection, protects deleted editors and splits merges at differing statuses. Rows.changes() uses the received original for delete payloads. Application code owns legacy metadata mapping, selected business payload keys, scalar/array choice and request method; no serializer or transport policy enters Data. Native defaults are an untyped record for an application factory, not a cast to the complete domain T.[^data][^form][^grid][^grid-blocks]

Rows alone owns loaded baselines. `Rows.original(id)` exposes their immutable references without extending `RowSnapshot` or copying baselines into UI state. Form and Grid compare committed field paths with those originals and own only their `data-field-changed` attributes; drafts and formatted display stay separate. The existing structural comparison moved to private `internal/same-json.ts` because Data and UI now need identical raw-value equality, including `Object.is` scalar semantics. UI still owns path parsing, DOM references, focus preservation and restoration; Data does not import UI. No public comparison utility or new change-tracking engine is added.[^data][^form][^grid][^equality]

A repeated snippet is not automatically a shared abstraction; first check whether it has identical inputs, outputs, cancellation, and ownership. A private helper must not become public merely because applications might find it useful. The private `field-path.ts` exists because Form, Grid, and List need the same safe object-path reading; Form and Grid also need copy-on-write. It is not a package export. The rule runner exists because Form, Grid, and List need the same declarative lookup, overrides, messages, and errors; individual rule operations remain beside their catalog. The row-option and Select-ownership helpers each have two or more concrete UI callers. Tree reuses safe field paths and the formatter runner, and commits the domain-key index and optional RowId check topology with the validated Rows hierarchy. Tree, DatePicker, and Tabs share only attribute restoration and unique-ID allocation in private `dom-state.ts`; hierarchy and calendar calculations stay in their owners. Notify and Documents reuse that DOM-state helper. Static Tabs and dynamic Documents share a private concrete page-tab coordinator, cached page cleanup and manual focus-navigation helpers; mountPage still owns controller execution and cancellation.[^documents][^notify][^tab-pages][^tree][^datepicker][^dom-state][^row-options][^select-owner]

Grid exposes frozen logical row IDs from its existing projection for authored detail navigation. Form, Popup and mountPage keep data editing, dialog lifecycle and page execution. Grid and List share the private `grid-height.ts` owner for an authored handle, three height properties and pointer and keyboard resources. It reuses DOM restoration, unique IDs and focus routines. List owns admission and uses `dom-state.ts` for authored scroll boundaries and native LI alignment. Grid's viewport still owns its measured alignment, correction and sticky edges.[^grid][^grid-height][^grid-viewport][^form][^popup][^list][^dom-state]

Pagination owns the navigation calculation, keyed numbered buttons, focus and status. Its per-instance locale and message providers run when that binding renders. The same `PageRequest` and `PageState` connect Grid, List and Pagination. The controller applies requests, owns data and confirms each accepted state with a quiet `set`.[^pagination][^grid][^list]

## Grid interaction ownership

The private selection owner implements the optional plain-activation toggle through its existing atomic transition. The filter owner computes typed zero-count choices and rejects stale cache publication; Grid connects an explicitly authored Apply button and native Enter. No parallel selection/filter store is introduced. Enter/Space toggles reuse native click rather than an extra activation handler.[^grid]

The demo composes column chooser/recovery and action-driven reveal through existing handles. It derives checkbox/count state from columns(), retains an authored recovery column, and verifies accepted stable-ID state before scrolling. Labels, whole-row predicates and scroll policy remain application code; core column topology and measured viewport behavior keep their owners. No public chooser registry, auto-scroll subsystem or new dependency is needed.[^grid]

## Cooperative Grid ownership

Progressive binding stays in Grid alongside the existing row preparation and commit path. One optional chunk policy, one readonly GridBindResult and three handle operations share Rows/projection/viewport ownership. A job has one Window timer and a handled public Promise; generation checks after user callbacks prevent an older job from writing or completing a replacement. Ordinary bindings keep the direct synchronous path.[^grid]

Logical admission is separate from actual widget materialization. Viewport receives prefix geometry once per chunk, and row hooks own only mounted records. New records use the same preparation logic without repeated whole-prefix placement per row. onBind remains the final notification; update suppression, rollback-before-prune and post-commit errors retain their existing boundaries. Late window errors use the current owned Promise and retry rather than an uncaught scheduled exception.[^grid][^grid-viewport][^grid-hooks]

Controllers compose bottom-scroll, auto-loop and cancellation with native events/Promises. CVC abort happens before asynchronous cleanup, so its standard abort listener disposes Grid immediately and owned cleanup remains idempotent. Normal deactivate/activate cancel/resume is controller policy. This adds no network loader, second Rows store, global scheduler, generic task type or generated UI.[^grid][^page]

Form/Grid/List share row-local extraction plus three small private functions in row-options.ts: option DOM/raw-map creation, Object.is occurrence selection and occurrence availability. Callers still own source caches, drafts, errors, events and cleanup. Form prepares all marked sources before direct bind and guards stale later-field work after callbacks. The detail controller delegates nested shift choices to Form instead of generating options, parsing codes or relying on subscriber order. No option-binding engine, registry, module or public API is added.[^row-options][^form][^grid][^list]

The existing choice-group modules separate immutable authored definitions/common catalogs from each mounted record’s native controls and leases. Form prepares membership before freezing source/value contexts; Grid prepares it before beforeRowBind, and List keeps structural leases with detached cached LI records while releasing view-hook resources. Hidden validation uses definitions/raw catalogs without mounting a row. The existing Select WeakMap owns standalone readiness, one binder claim and committed common catalogs; row-options keeps typed occurrence matching. No parallel scanner, registry, row store, public utility or new runtime module is added.[^choice-groups][^group-ownership][^select-owner][^row-options][^form][^grid][^list]

A coded single checkbox keeps its captured checked/unchecked strings in the existing compiled descriptor. Native reads/writes, raw availability, required checks, defaults and explicit projection validation reuse native-control/value-binding; the marker does not create a formatter or normalization pass. Ordinary fields keep their existing scalar path.[^native][^value-binding][^form][^grid][^list]

## Shared field value ownership

value-binding.ts captures and plain-calls the actual before/after value functions, drains asynchronous rejection, checks native scalar/array/choice replacements and runs one before-write-after sequence. Form, Grid and read-only List retain their compiled field graphs, projection slots, option caches and generation checks. Editable List uses those same Form owners for each materialized row. The helper owns no registry, dataset or component lifecycle. Common ValueBindContext names the existing row/field context. The same helper also captures plain source-key observers and guards an active RowId/key pair; SourceBindContext carries the full immutable row and actual assigned elements, including an empty array for hidden keys. The binders compile key/dependency scheduling beside their field graph, and retain native caches, accepted-row checkpoints, complete attachment and newer-operation cleanup/rollback. Source returns never normalize Rows. No-source paths retain their existing order and avoid source contexts/checkpoints; no-hook paths also avoid value contexts.[^value-binding][^form][^grid][^list]

## Application scopes and captured owners

Use one ordinary typed application object per scope. Explicit object composition supplies creation defaults; locale/message functions and formatter/service forwarding provide deliberate live policy. Resolve services through their owning object, or capture the chosen service before await when an operation needs one snapshot. Framework Rules/Rows are not an application-wide configuration registry.[^configuration-browser]

Grid/List/Tree capture the subscribed Rows once. Grid and List pass that same store to the private selection owner. Communicator captures a copied base URL. Rules capture literal policy or provider references. Locale and message providers affect the next generated validation message, while byteWidth resolves omitted built-in byte widths even for passing checks. Grid and List capture their selection and check callbacks and mode options once for native, model and ARIA work. Use explicit forwarding for live application policy and Form.rescan or Grid/List.refresh to adopt edits to the captured fields map.[^configuration-browser][^rules][^grid-selection][^list]

Use native Map for known-key handle lookup/enumeration. Map.has distinguishes missing from stored undefined. Register each application's disposer through PageContext.own and delete an entry only when it still equals that disposer’s handle. The executed two-page recipe closes an old Form after replacement, removes the current owned Form on page close and leaves the sibling scope active.[^configuration-browser]

## Automatic CVC method ownership

page/advice.ts owns the optional captured match/wrap contract, finite own-method discovery, original-owner proceeds and method claims/restoration. mountPage adopts controllers only after the advice claim succeeds, then runs the same init/activate/cleanup owner in every container. No-advice pages skip discovery. The current PageContext is a runtime owner, not a traversed controller fragment.[^page-advice]

Discovery groups aliases by physical slot; ordered wrappers preserve sync return shape and explicitly composed async behavior. Metadata changes during callbacks are rejected before replacement. Partial installs stay through controller and owned cleanup; release recognizes every owned wrapper, including an earlier layer after a failed later replacement. Blocked weak claims prevent reuse of unrestored context. Framework errors describe phase/path rather than exposing business arguments.[^page-advice]

The employee factory exposes stable public actions before asynchronous preparation. Its private binding implementation appears only after validated setup, and every load reads the public action property. Main supplies optional query policy through PageDefinition.advice; application functions own query policy and preparation, while the common page owner installs and releases interception.[^page-advice]

## Native preparation and complete checkpoints

Form.prepare observes the existing compiled native graph and successful raw/shown projection beside the mutating local read path. It reuses native value/path/rule owners, adding a private prepare-only callback checkpoint to the existing rule runner. Form, Grid and List share private native-defaults operations. Each binder supplies its own captured values and the application completes the business row.[^form][^grid][^list][^native-defaults]

Rows.restore replaces complete business content while retaining identity, order and received checkpoints. Form keeps UI drafts, owned disabled state and the successful shown tokens used for a retained deleted preview. Native reset cleanup reuses the same pending-reset owner and timer; the application owns selection checkpoints and explicitly clears drafts on restore. CVC owns all these resources through its existing page lifetime.[^form][^data]

# Related

[Project goals](../project-goals.md) defines the required migration, AI maintenance and evidence-based simplification outcomes. [Repository workflow](../governance/repository-workflow.md) separates lasting contracts in wiki/ from task plans and evidence in docs/.

[The M1 contract](../governance/release-archive.md#m1-contract) gives behavioral invariants. [Package](package.md) lists what is actually installable. [The employee example](employee-example.md) exercises data UI across two authored layouts. [Popup](popup.md) and [Tabs](tabs.md) document the M7 container contracts; [the page-container example](page-containers-example.md) traces one definition across main content, Popup, and Tabs. [Tree](tree.md) and [DatePicker](datepicker.md) keep source and handle types together; [the authored M11 example](tree-date-example.md) connects them through the same CVC runtime. [Documents](documents.md), [Notify](notify.md) and [the application shell example](shell-example.md) complete the selected shell composition without a public shell engine. [The roadmap](https://github.com/bbalganjjm/natural_js/blob/d57925ae61eee0b3cc0b3968e89607ec8307cd8b/docs/implementation/roadmap.md) sets later implementation gates.

[^package]: Public package boundaries
[^root]: Root entry
[^error]: Shared framework error
[^equality]: Private committed JSON equality shared by Rows, Form and Grid

[^form]: Form binding
[^grid-columns]: Private Grid column topology and resize ownership
[^grid-selection]: Private Grid and List active identity, membership and transitions
[^grid-filters]: Private Grid scalar filter state and choice counts
[^grid-viewport]: Private measured Grid window and scroll lifetime
[^grid-blocks]: Private authored record structure and native merge ownership
[^grid-hooks]: Private Grid row callbacks and reverse resource cleanup
[^grid]: Grid binding
[^grid-height]: Private authored Grid and List height ownership
[^list]: List binding
[^select]: Standalone Select binding
[^pagination]: Pagination binding
[^button]: Disabled input and owned setup for authored actions
[^popup]: Authored dialog and CVC Popup lifetime
[^popup-lifetime]: Binding and opening lifetimes for reusable Popup pages
[^page-runtime]: Shared page preparation activation and cleanup
[^html-inspection]: Configured rule and diagnostic ownership
[^alert]: Authored modal confirmation and dismissal policy
[^message]: Contextual presentation, expiry and scoped native blocking
[^dialog]: Retained native dialog presentation and movement
[^dialog-dom]: Shared dialog claims, modal keyboard handling and focus restoration
[^tabs]: Authored Tabs and CVC page lifetime
[^row-options]: Private row-local choice extraction
[^select-owner]: Private Select ownership
[^native]: Private shared native values, display and constraints
[^render]: Private explicit render configuration and DOM ownership

[^tree]: Tree hierarchy and authored-list binding
[^datepicker]: Controlled authored-calendar binding
[^date-editor]: Shared dialog attachment, field identity, callbacks and cleanup
[^dom-state]: Private shared DOM state ownership

[^documents]: Dynamic authored document containers
[^document-requests]: Private Documents request ownership and progress
[^notify]: Persistent authored notifications
[^tab-pages]: Private shared page-tab transitions and keyboard helpers
[^tab-scroll]: Authored Tab strip geometry and interaction

[^value-binding]: Private checked value invocation and native replacement shared by three binders

[^configuration-browser]: Two CVC scopes, captured data and owned live policy

[^page-advice]: Page-local automatic method discovery and lifetime
[^page]: CVC page runner

[^native-defaults]: Private native-field creation paths and synchronous parser ownership
[^data]: Rows complete content and received checkpoint ownership

[^input-mask]: UI-owned manual mask state and shared full projection
[^row-rules]: Private shared template and sparse row rule ownership

[^choice-groups]: Shared authored group compilation and mounted native controls

[^group-ownership]: Concrete group catalog publication and exact claims
