// SPDX-License-Identifier: Apache-2.0
import type { RowId } from "../data/index.js";

interface Entry {
  readonly id: RowId;
  readonly parent: Entry | null;
  readonly index: number;
  readonly leaf: boolean;
  readonly ownDisabled: boolean;
  readonly blocked: boolean;
  leafChoice?: boolean;
  end: number;
  eligible: number;
  checked: number;
}

interface CheckTopology {
  readonly order: Entry[];
  readonly entries: Map<RowId, Entry>;
  readonly intents: Map<RowId, boolean>;
}

function visual(entry: Entry): 0 | 1 | 2 {
  return entry.checked === 0 ? 0 : entry.checked === entry.eligible ? 1 : 2;
}

function topology(): CheckTopology {
  return { order: [], entries: new Map(), intents: new Map() };
}

export function createTreeChecks(initiallyChecked = false) {
  let current = topology();

  function prepare(
    nodes: ReadonlyMap<RowId, { readonly children: readonly RowId[] }>, roots: readonly RowId[],
    disabled: ReadonlySet<RowId>
  ): () => void {
    const next = topology();
    const pending: Array<{ id: RowId; parent: Entry | null; intent?: boolean }> = [];
    for (let index = roots.length - 1; index >= 0; index--) pending.push({ id: roots[index], parent: null });
    while (pending.length) {
      const { id, parent, intent: inherited } = pending.pop()!;
      const node = nodes.get(id)!;
      const ownDisabled = disabled.has(id), leaf = node.children.length === 0;
      const ownIntent = current.intents.get(id);
      const intent = ownIntent ?? (ownDisabled ? undefined : inherited);
      const previous = current.entries.get(id);
      const leafChoice = previous?.leafChoice ?? (leaf ? intent ?? initiallyChecked : undefined);
      if (ownIntent !== undefined) next.intents.set(id, ownIntent);
      const index = next.order.length;
      const entry: Entry = {
        id, parent, index, ownDisabled, leaf, leafChoice, blocked: ownDisabled || Boolean(parent?.blocked),
        end: index + 1, eligible: leaf ? 1 : 0, checked: leaf && leafChoice ? 1 : 0
      };
      next.order.push(entry);
      next.entries.set(id, entry);
      for (let index = node.children.length - 1; index >= 0; index--) {
        pending.push({ id: node.children[index], parent: entry, intent });
      }
    }
    for (let index = next.order.length - 1; index >= 0; index--) {
      const entry = next.order[index], parent = entry.parent;
      if (!parent) continue;
      parent.end = Math.max(parent.end, entry.end);
      if (entry.ownDisabled) continue;
      parent.eligible += entry.eligible;
      parent.checked += entry.checked;
    }
    return () => { current = next; };
  }

  function checkState(id: RowId) {
    const entry = current.entries.get(id);
    if (!entry) return undefined;
    const state = visual(entry);
    return { checked: state === 1, indeterminate: state === 2, disabled: entry.blocked || !entry.eligible };
  }

  function setChecked(id: RowId, checked: boolean): RowId[] {
    const root = current.entries.get(id);
    if (!root || root.blocked || !root.eligible) return [];
    const changed: RowId[] = [], before = root.checked;
    for (let index = root.index; index < root.end;) {
      const entry = current.order[index];
      if (entry.blocked) { index = entry.end; continue; }
      if (entry.leaf || entry.leafChoice !== undefined) entry.leafChoice = checked;
      if (entry === root && !entry.leaf) current.intents.set(entry.id, checked);
      else current.intents.delete(entry.id);
      const old = visual(entry);
      entry.checked = checked ? entry.eligible : 0;
      if (visual(entry) !== old) changed.push(entry.id);
      index++;
    }
    const delta = root.checked - before;
    for (let parent = root.parent; parent && delta; parent = parent.parent) {
      const old = visual(parent);
      parent.checked += delta;
      if (visual(parent) !== old) changed.push(parent.id);
    }
    return changed;
  }

  function checkedIds(mode: "all" | "leaves", scope: RowId | null = null): readonly RowId[] {
    const root = scope === null ? undefined : current.entries.get(scope);
    const ids: RowId[] = [];
    if (scope !== null && !root) return Object.freeze(ids);
    const end = root?.end ?? current.order.length;
    for (let index = root?.index ?? 0; index < end;) {
      const entry = current.order[index];
      if (entry.blocked || !entry.checked) { index = entry.end; continue; }
      if (entry.leaf || mode === "all") ids.push(entry.id);
      index++;
    }
    return Object.freeze(ids);
  }

  return { prepare, checkState, setChecked, checkedIds, clear() { current = topology(); } };
}
