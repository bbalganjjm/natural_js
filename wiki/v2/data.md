---
type: API Reference
title: Natural-JS 2.0 rows
description: Immutable JSON rows with explicit received state, checkpoint reversion, stable identity, ordered edits and subscriptions.
tags: [data, rows, typescript]
status: draft
symbols: [RowId, Snapshot, RowStatus, RowState, RowSnapshot, RowChange, RowsEvent, Rows, createRows]
sources:
  - id: values-test
    resource: ../../tests/rows-values.test.ts
    title: Exact object and array traversal and explicit application normalization
    git_blob: 7a34ec97e261e151b7246cb09e6336840f4f043e
  - id: projection-browser
    resource: ../../tests/browser/data-projections.spec.ts
    title: Connected shared binding and configured wire projection workflows
    git_blob: 40c77d54ede4430e8b8f9a460a34758cc8ca1ba8
  - id: data
    resource: ../../src/data/index.ts
    title: Row store runtime and types
    git_blob: 8d7cc62921aa8d312595035aa37ba9555a437f30
  - id: restore-test
    resource: ../../tests/rows-restore.test.ts
    title: Complete value restoration, received status, identity and notification regressions
    git_blob: beca78dbedc7a23b7525647e2b54582cb11bb348
generated: { by: codex/gpt-6.2-sol, at: 2026-12-04T09:14:29Z }
verified:
  - { by: codex/gpt-6, at: 2026-11-15T03:00:21Z }
  - { by: codex/gpt-6.2-sol, at: 2026-12-04T09:14:29Z }
---

The `./data` entry exports `createRows` and row types. It stores JSON-compatible rows without adding framework fields to business values, and uses store-local numeric IDs for identity.[^data]

# Summary

| Symbol | Signature | Returns |
|---|---|---|
| `createRows<T>` | `createRows(initial?)` | `Rows<T>` |
| `RowId` | `number` | Store-local row identity |
| `Snapshot<T>` | Deep readonly mapping | Immutable JSON view |
| `RowStatus` | `clean`, `insert`, `update`, `delete` | Change state |
| `RowState<T>` | readonly `value: T`, `status: RowStatus` | Explicit received state without store IDs |
| `RowSnapshot<T>` | `id`, `value`, `status` | Identified row |
| `RowChange<T>` | `id`, changed `status`, `value` | Save change |
| `RowsEvent` | `type`, target `id` or batch `ids` when applicable, `changed` | Synchronous store notification |
| `Rows<T>` | Row operations below | Store interface |

# Functions

## `createRows(initial?)`

Accepts an optional array of plain, acyclic JSON-compatible row objects. It clones and deeply freezes rows and nested arrays/objects. Stored values such as `Date`, `undefined`, `NaN`, functions and cycles fail with `ROW_VALUE`. Object symbol keys also fail; named and symbol metadata on nested arrays is ignored as described below. An invalid outer replacement does not commit; application side effects during value evaluation are not rolled back.[^data]

# Source values and application conversion

An accepted object contributes its own enumerable string keys. Inherited and nonenumerable object fields are not copied; read any required business fields explicitly before construction. Own object symbols are rejected even when nonenumerable. Null-prototype sources produce ordinary frozen object copies. Nested arrays read indexed positions, including inherited indexed values, and ignore named/symbol metadata. An empty position without a value is undefined and fails the JSON boundary. Repeated acyclic aliases are cloned independently; changing an external alias does not update Rows.[^data][^values-test]

Convert application classes, Date/BigInt values, methods and cyclic references before supplying Rows. Choose domain representations explicitly, such as ISO dates, decimal strings and manager business IDs. Preserve null deliberately and omit an absent optional property; storing undefined is invalid. Rows does not add a converter or alter the rich source graph. Use set/setMany for later source updates and dispose each consumer before disposing its caller-owned store.[^data][^values-test][^projection-browser]

The connected projection fixture shares one Rows among Form, Grid and List and keeps an equal-valued second store independent. It demonstrates native committed edits, explicit external writes, original/revert, consumer disposal and observer unsubscription. Full business source is rows.get(id).value; a Rows-backed Form.read returns committed marked paths and is not an entered-draft extractor. The broader entered-creation/selection-checkpoint workflow retains its own Form milestone.[^projection-browser]

Literal business keys are distinct from UI paths. Rows and explicit wire projections can retain id/status/value/rowStatus, dotted literal keys and own prototype-sensitive keys without treating them as framework metadata. Form/Grid/List data-field paths still enforce their separate safe nested-path grammar. RowSnapshot.id always remains a local identity.[^data][^values-test][^projection-browser]

# Application wire projection

Resolve active, selected, checked, visible, filtered or full-store membership when creating the payload; choose the intended intersection explicitly through existing component APIs and RowId. Project requested keys plus configured extra keys with ordinary application operations. Read literal keys directly, omit only missing/undefined values and retain 0/false/empty text/null/nested values. Capture an extra-key list with a copy at declaration time or read current application policy in the request function; neither requires a framework projection service.[^values-test][^projection-browser]

Keep business metadata separate from the wire operation. If the domain uses rowStatus or status, choose a distinct reserved wire key or envelope instead of overwriting it. A deletion from rows.changes() carries the received original; rows.get(id).value retains its last committed display. Pick the one the server expects. Send the projected business value through the existing communicator and omit local RowId and UI drafts. The actual Request JSON and installed consumers verify these boundaries.[^data][^projection-browser]

# Methods

| Store member | Behavior |
|---|---|
| `replace(values)` | Replaces all rows with clean copies and new IDs; existing IDs are never reused. |
| `replaceState(states)` | Replaces all rows from explicit value/status records with fresh IDs and received checkpoints. |
| `entries(options?)` | Returns non-deleted rows by default; `{ includeDeleted: true }` includes retained deletion snapshots in store order. Each frozen projection has its own cache. |
| `get(id)` | Returns a row snapshot, including a row marked for deletion, or `undefined`. |
| `original(id)` | Returns the deeply immutable loaded value, or `undefined` for an inserted, copied or missing row; repeated reads share the same reference. |
| `append(values)` | Loads a validated batch of clean rows at the end; returns frozen new IDs and preserves existing identities, values and pending changes. |
| `appendState(states)` | Appends explicit received value/status records; returns frozen IDs including retained deletions. |
| `add(value, before?)` | Adds an inserted row before a retained RowId, or appends when omitted; returns a new ID. |
| `move(id, before?)` | Moves a live row before a retained RowId, or to the end when omitted. |
| `copy(id, before?)` | Deeply copies the committed source value into a new inserted row at the requested position; returns its new ID. |
| `set(id, field, value)` | Replaces one top-level field. Nested arrays/objects are cloned and frozen as one value. Returning a field to its original value clears its dirty state. |
| `setMany(updates)` | Validates ordered `{ id, values: Partial<T> }` patches, then applies all effective top-level field changes in one batch. |
| `remove(id)` | Marks a loaded row deleted while retaining its last committed value; removes an inserted row immediately. |
| `restore(id, value)` | Replaces complete row content from `T | Snapshot<T>`, preserving RowId, order and received checkpoint. |
| `revert(id?)` | Restores received values/statuses; discards ordinary add/copy inserts, retaining current store order. |
| `changes()` | Returns cached frozen `insert`, `update`, and `delete` changes. A deleted row carries its original value. |
| `subscribe(listener)` | Calls `listener(event)` after a mutation or `revert` attempt and returns an unsubscribe function. An existing no-argument listener remains valid. Disposal during notification stops delivery to remaining listeners. |
| `dispose()` | Clears rows and listeners; later operations fail with `ROWS_DISPOSED`. Repeated disposal is safe. |

A no-op `set`, net no-op `setMany`, empty `append`, unchanged `move`, and repeated `remove` of a deleted row do not notify. A clean-row `revert(id)` or an all-clean `revert()` sends an event with `changed: false` so subscribers can clear local drafts without invalidating the cached entry projections and `changes()` arrays. Row snapshots remain stable until that row changes.[^data]

## `entries(options?)` and `append(values)`

`entries({ includeDeleted: true })` returns all retained snapshots in Map order. It shares row snapshot objects with the live projection but uses a separate frozen-array cache. Omission or `false` preserves the existing live-only contract. Invalid option objects or a nonboolean `includeDeleted` raise `ROW_VALUE` under `Rows.entries`.[^data]

`append(values: readonly T[]): readonly RowId[]` loads clean records, unlike `add` and `copy`, which create inserted records. It validates and clones the complete batch before allocating IDs or changing state. An invalid later value leaves the batch unapplied; successful append assigns new monotonic IDs, preserves all prior snapshots/order/edits/tombstones, and emits one frozen `append` event carrying those IDs. An empty array returns frozen empty IDs without invalidating caches or notifying. Appended values do not enter `changes()` until edited or removed.[^data]

Application getter side effects follow the same revision/disposal checks as `replace`; a stale outer append fails without undoing the application's inner write. Subscriber failures propagate after the batch commits and later live subscribers receive it. A caught subscriber error is not permission to append the same batch again. CVC/controller code owns requests, cancellation and the decision to append while its page remains active.[^data]

Removing a loaded row retains its last committed value with `delete` status through `get` and inclusive `entries`, including edits made since loading. Invalid UI drafts are outside that value. `changes()` still carries the original loaded value for a deleted row, so a displayed deletion and its save payload can differ. For clean-loaded rows, `revert(id)` restores the original value and clean status; explicit state loads restore their received status. Inserted-row removal remains physical. [Grid](grid.md) can explicitly show these retained records without allowing edits.[^data]

## `original(id)`

`original(id: RowId): Snapshot<T> | undefined` reads the deeply frozen received value established by construction or loading. It returns the same reference through edits, movement, deletion and reversion; it does not clone, notify subscribers or change projection caches. Every inserted row returns undefined, including a received pending insert with a private reset checkpoint. A missing ID also returns undefined; after disposal the call raises `ROWS_DISPOSED` under `Rows.original`. `RowSnapshot` remains exactly `{ id, value, status }`.[^data]

```ts
const rows = createRows([{ name: "Ada" }]);
const id = rows.entries()[0].id;
const original = rows.original(id)!;
rows.set(id, "name", "Ada Lovelace");
rows.remove(id);
console.log(rows.get(id)!.value.name); // "Ada Lovelace": retained display value.
console.log(rows.changes()[0].value === original); // true: original delete payload.
rows.revert(id);
console.log(rows.get(id)!.value === original); // true: restored loaded value.
rows.dispose();
```

## `add(value, before?)`, `move(id, before?)`, `copy(id, before?)`

A before target is any retained RowId in the same store, including a deleted row. Omit it to append or move to the end. Missing IDs raise `ROW_MISSING`; deleted move/copy sources raise `ROW_DELETED`. Validate the source/target and clone all supplied JSON before mutation or ID allocation; preparation failure preserves the current order, snapshots and cached arrays. Getter side effects follow the existing revision/disposal guards and are not rolled back. Use `entries({ includeDeleted: true })[0]?.id` for the full store's first position; live entries can omit a leading deletion.[^data]

`move` preserves every row snapshot, value, status and dirty field. Moving before itself, before its current immediate stored successor, or the last stored row to the end is a silent no-op. Successful movement emits one `move` event and invalidates order-dependent arrays. Store order includes retained deleted rows; their positions are kept for later reversion. `revert(id?)` restores received values/status and removes ordinary add/copy inserts while keeping the current order. Applications persist order through their own payload or fields, including an ordered array from `entries()`; movement adds no save-payload status.[^data]

`copy` deeply detaches the committed source JSON, creates a new ID with `insert` status and emits the existing `add` event. It does not copy local UI drafts or source dirty/deletion metadata. Nested snapshots are independent even when the values are equal. A throwing subscriber sees the committed insertion/move; catching its exception does not imply rollback.[^data]

## `restore(id, value)`

restore(id: RowId, value: T | Snapshot<T>): void clones and validates the complete supplied business object before one commit. Unlike set/setMany, it removes keys absent from the supplied value. It preserves the framework RowId, position, received original and reset checkpoint, while copying every supplied business field, including a business id, exactly. Applications can retain row.value as an immutable selection checkpoint. Revert continues to mean the received checkpoint rather than an arbitrary selection point.[^data][^restore-test]

Dirty fields compare own-key presence and JSON values against the received original. A clean-loaded owner becomes clean when equal to its original, otherwise update; a received update remains update. Ordinary and received inserts remain insert without inventing an original. A locally deleted loaded row revives to the status derived from its original. A received deletion stays delete, even if its retained display changes; its original delete payload remains unchanged. Missing or physically removed insert IDs raise ROW_MISSING.[^data][^restore-test]

An effective value/status change emits one existing set event. A no-op preserves snapshots and projection caches without notifying. Clone/getter/reentry/disposal failures occur before the outer commit; application side effects are not rolled back. Subscriber errors occur after the complete restore commits, so catching one does not imply rollback. UI-local drafts remain owned by their component; explicitly unbind/rebind when a selection-restoration command should discard them.[^data][^restore-test]

Literal field equality includes own-property presence. Writing an empty object to an absent field creates that field and tracks the change. A top-level field name such as `__proto__` stays a literal key in `set`, `setMany` and change payloads.[^data]

## `setMany(updates)`

Accepts `readonly { readonly id: RowId; readonly values: Partial<T> }[]`. Every ID must belong to a nondeleted row, including an empty patch. Each `values` must be a plain JSON-compatible object. All patches are cloned and checked before any stored value changes; an invalid later patch or ID leaves the entire batch unapplied. Duplicate IDs merge in input order, with the last value for a field winning. A patch replaces top-level fields; it does not interpret dot paths or merge a nested object.[^data]

Only rows with a final effective change receive a new snapshot. IDs, store order and unchanged row snapshots stay intact. Returning original fields to their original JSON values clears their dirty state; inserted rows remain inserted. An empty batch or duplicate patches that cancel out preserve cached arrays and do not notify. One `setMany` event lists only changed IDs, uniquely and in their first input-occurrence order. Subscribers see all committed rows together. This operation does not add or remove rows.[^data]

Scalar equality uses `Object.is`, including distinct `0` and `-0`; nested arrays and objects compare structurally. If evaluating supplied values reenters and changes the store, the stale outer `set`, `setMany`, `add` or `replace` fails before its own write (`ROW_VALUE`, or the first target/disposal error encountered). The application's inner side effects remain; they are not rolled back.[^data]

## `replaceState(states)` and `appendState(states)`

Use `readonly RowState<T>[]` when the server supplies pending work. Each descriptor is a plain object with exactly the own keys `value` and `status`; canonical statuses are `clean`, `insert`, `update` and `delete`. Extra keys, symbols, missing keys, sparse arrays and invalid statuses fail with `ROW_VALUE`. Business values follow the existing JSON clone/freeze rules. A business property named `id`, `status`, `value` or `rowStatus` is ordinary data; clean loaders never infer status from it.[^data]

Both state loaders validate the entire batch before committing IDs, order, caches or events. Full replacement emits one existing `replace` event, even for an empty array. Append returns frozen new IDs, preserves existing records and emits one existing `append` event; an empty append is silent. Fresh IDs are monotonic and store-local. Getter reentry/disposal and post-commit subscriber failures follow the clean loaders' rules.[^data]

The checkpoint is the received value AND received status. A received update remains update when local fields return to their received values. Its initial field-change flags are false because earlier history was not supplied. Revert restores that update, an imported deletion stays deleted, and an imported insert resets its received value while remaining inserted. Removing any insert physically drops it; revert cannot resurrect a missing ID. Ordinary add/copy inserts still disappear on revert, including copies of received rows. Reverting an unchanged checkpoint sends `changed: false` and preserves snapshot/projection caches. `original()` remains undefined for all inserts.[^data]

```ts
const rows = createRows<{ employeeNo: string; name: string }>();
rows.replaceState([
  { value: { employeeNo: "A", name: "Received revision" }, status: "update" },
  { value: { employeeNo: "B", name: "Pending removal" }, status: "delete" }
]);
const [id] = rows.appendState([{ value: { employeeNo: "C", name: "Pending" }, status: "insert" }]);
rows.set(id, "name", "Local edit");
rows.revert(id); // Pending, insert.
rows.dispose();
```

No pre-receive original can be reconstructed from a status flag. `changes()` uses the received original for deletions; `get(id).value` exposes their last committed display. Application code chooses which one its server expects and explicitly projects business keys. See [migration](migration.md) for legacy rowStatus and wire recipes.[^data]

# Events

`RowsEvent` has `type: "replace" | "append" | "add" | "move" | "set" | "setMany" | "remove" | "revert"` and `changed: boolean`. `replace` has no target; `add`, `move`, `set`, and `remove` carry their target `id`; `append` and `setMany` carry frozen `ids: readonly RowId[]` instead of `id`. Append lists all newly loaded IDs; setMany lists only effective updates. `revert(id)` carries that `id`, while `revert()` omits it. Actual value/order mutations have `changed: true`; only a checkpoint-unchanged `revert` has `changed: false`. Events are frozen and delivered synchronously. If a subscriber throws, later live subscribers still receive the same event, then the first thrown value is propagated to the caller. The data mutation has already happened and is not rolled back. Unsubscription and disposal still stop delivery to affected listeners.[^data]

# Pitfalls

`RowId` is neither a business key, an array index, nor a DOM `id`. Do not mutate a snapshot or infer its ID from sorted/filtered position. The store accepts nested JSON as an atomic top-level field; Form copies a nested object path before calling `Rows.set`, and Grid prepares copied top-level paths before calling `Rows.setMany` for paste. Form and Grid own their row-keyed drafts and rules; Rows does not parse or validate business rules. A throwing subscriber cannot block later live subscribers; its error propagates after delivery. Do not retry a throwing batch assuming its values were rolled back.[^data]

`copy` preserves application business keys. A keyed component such as Tree may reject a duplicate key from its subscription after the copy commits. When a workflow needs a new business key, construct the application-owned value first and call `add(value, before?)`; RowId allocation does not rewrite domain fields. Copying a record is not a subtree-copy operation.[^data]

Invalid values use `ROW_VALUE`; missing IDs use `ROW_MISSING`; editing a deleted row uses `ROW_DELETED`; a non-string runtime field uses `ROW_FIELD`. These are `FrameworkError` codes with the failing `Rows.*` API.[^data]

# Examples

```ts
import { createRows } from "@bbalganjjm/natural_js/data";

const rows = createRows([
  { name: "Ada", options: [{ label: "First", value: 1 }] }
]);
const id = rows.entries()[0].id;
rows.append([{ name: "Grace", options: [{ label: "First", value: 1 }] }]); // Clean loaded record.
const unsubscribe = rows.subscribe(event => {
  if (event.changed) console.log(rows.entries().length);
});
rows.set(id, "options", [{ label: "Second", value: 2 }]);
const pending = rows.changes();
unsubscribe();
rows.dispose();
```

```ts
const rows = createRows([{ name: "Ada", active: false }, { name: "Grace", active: false }]);
const [ada, grace] = rows.entries();
rows.setMany([
  { id: ada.id, values: { name: "Ada Lovelace", active: true } },
  { id: grace.id, values: { active: true } }
]); // One notification; row IDs stay unchanged.
rows.dispose();
```

# Related

[The M1 contract](../governance/release-archive.md#m1-contract) defines row identity and nested data goals. [Form](form.md) and [Grid](grid.md) describe their binding contracts.

[^data]: Row store runtime and types

[^values-test]: Exact object and array traversal and explicit application normalization
[^projection-browser]: Connected shared binding and configured wire projection workflows

[^restore-test]: Complete value restoration, received status, identity and notification regressions
