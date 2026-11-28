// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { createRows } from "../../src/data/index.js";
import type { mountPage } from "../../src/page/index.js";
import type { bindTree } from "../../src/ui/index.js";

declare global {
  interface Window {
    makeSelectionTree: (label: string, ordered?: boolean) => HTMLUListElement | HTMLOListElement;
    treeSelection?: { handle: ReturnType<typeof bindTree>; calls: string[] };
  }
}

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const modules = { ui: source("../../src/ui/index.ts"), page: source("../../src/page/index.ts"), data: source("../../src/data/index.ts") };

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
  await page.evaluate(() => {
    window.makeSelectionTree = (name, ordered = false) => {
      const tag = ordered ? "ol" : "ul", root = document.createElement(tag);
      root.setAttribute("aria-label", name);
      const toggle = '<button type="button" data-tree-toggle aria-label="Toggle branch">+</button>';
      const label = '<span data-tree-label><span data-field="profile.label"></span></span>';
      root.innerHTML = `<li data-row-template class="author-row">${ordered ? label + toggle : toggle + label}
        <${tag} data-tree-children></${tag}></li><li data-empty hidden>Empty</li>`;
      return root;
    };
  });
});

test("Tree maps legacy roots and keeps numeric and string identities distinct from duplicate labels in two CVC layouts", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui, data, page }) => {
    const { bindTree: bind }: { bindTree: typeof bindTree } = await import(ui);
    const { createRows: create }: { createRows: typeof createRows } = await import(data);
    const { mountPage: mount }: { mountPage: typeof mountPage } = await import(page);
    type Node = { code: string | number; up: string | number; level: number; profile: { label: string } };
    const hosts = [document.createElement("section"), document.createElement("article")];
    document.body.append(...hosts);
    function start(host: HTMLElement, ordered: boolean) {
      const root = window.makeSelectionTree(ordered ? "Ordered departments" : "Unordered departments", ordered);
      const rows = create<Node>([
        { code: "child.2 [odd]", up: 1, level: 9, profile: { label: "Child" } },
        { code: 1, up: "legacy root", level: 1, profile: { label: "Duplicate label" } },
        { code: "1", up: 0, level: 1, profile: { label: "Duplicate label" } }
      ]);
      let handle!: ReturnType<typeof bindTree>;
      const owner = mount(host, { view: () => root, controller({ own }) { return { init() {
        handle = bind(root, { rows, key: row => row.code, parent: row => row.level === 1 ? null : row.up });
        own(rows.dispose);
        own(handle.dispose);
      } }; } });
      return { root, rows, owner, handle: () => handle };
    }
    const a = start(hosts[0], false), b = start(hosts[1], true);
    await Promise.all([a.owner.ready, b.owner.ready]);
    const first = a.handle(), sibling = b.handle();
    const [child, numeric, string] = a.rows.entries().map(row => row.id);
    const roots = [...a.root.children].filter(element => element.getAttribute("role") === "treeitem");
    const equalLabels = roots.map(root => root.querySelector("[data-tree-label]")?.textContent);
    const top = roots.map(root => root.getAttribute("aria-level"));
    first.selectKey(1);
    const number = first.selected() === numeric && first.selectedKey() === 1;
    first.selectKey("1");
    const text = first.selected() === string && first.selectedKey() === "1";
    const untouched = sibling.selectedKey() === null;
    const projected = a.rows.get(first.selected()!)?.value.profile.label;
    a.rows.set(string, "code", "renamed");
    const renamed = first.selected() === string && first.selectedKey() === "renamed";
    first.selectKey("child.2 [odd]");
    const childNode = a.root.querySelector('[aria-level="2"]')!;
    const nested = first.selected() === child && childNode.getAttribute("aria-selected") === "true" &&
      childNode.closest("[hidden]") === null && childNode.parentElement?.parentElement === roots[0];
    let missing = "";
    try { first.selectKey("1"); } catch (cause) { missing = (cause as { code: string }).code; }
    const allLabels = [...a.root.querySelectorAll<HTMLElement>("[data-tree-label]"), ...b.root.querySelectorAll<HTMLElement>("[data-tree-label]")];
    const unique = new Set(allLabels.map(label => label.id)).size === 6 &&
      allLabels.every(label => label.id && document.getElementById(label.id) === label);
    await a.owner.dispose();
    sibling.selectKey("1");
    const independent = b.root.isConnected && sibling.selectedKey() === "1";
    await b.owner.dispose();
    return { equalLabels, top, number, text, untouched, projected, renamed, nested, missing, unique, independent };
  }, modules);
  expect(actual).toEqual({ equalLabels: ["Duplicate label", "Duplicate label"], top: ["1", "1"], number: true, text: true,
    untouched: true, projected: "Duplicate label", renamed: true, nested: true, missing: "TREE_KEY", unique: true, independent: true });
});

test("Tree toggles a leaf-only folder through label, icon, keyboard and key without selecting it", async ({ page }) => {
  await page.evaluate(async ({ ui, data }) => {
    const { bindTree: bind }: { bindTree: typeof bindTree } = await import(ui);
    const { createRows: create }: { createRows: typeof createRows } = await import(data);
    const root = window.makeSelectionTree("Leaf-only files");
    document.body.append(root);
    const rows = create([
      { key: "folder", parent: null, profile: { label: "Folder" } },
      { key: "budget", parent: "folder", profile: { label: "Budget" } },
      { key: "external", parent: null, profile: { label: "External leaf" } }
    ]);
    const calls: string[] = [];
    const handle = bind(root, { rows, key: row => row.key, parent: row => row.parent, folderSelectable: false,
      onActivate({ row, event }) { calls.push(`activate:${row.value.key}:${event?.type}`); },
      onSelect({ row }) { calls.push("select:" + row?.value.key); }
    });
    window.treeSelection = { handle, calls };
    let code = "";
    try { handle.select(rows.entries()[0].id); } catch (cause) { code = (cause as { code: string }).code; }
    root.dataset.folderSelectError = code;
    const selectable = window.makeSelectionTree("Selectable folder toggle", true);
    document.body.append(selectable);
    bind(selectable, { rows, key: row => row.key, parent: row => row.parent, folderSelectable: true });
  }, modules);
  const root = page.getByRole("tree", { name: "Leaf-only files" });
  const folder = root.getByRole("treeitem", { name: "Folder", exact: true });
  await expect(root).toHaveAttribute("data-folder-select-error", "TREE_FOLDER");
  await expect(folder).toHaveAttribute("aria-expanded", "false");
  await folder.locator("[data-tree-label]").first().click();
  await expect(folder).toHaveAttribute("aria-expanded", "true");
  await folder.getByRole("button", { name: "Toggle branch" }).click();
  await expect(folder).toHaveAttribute("aria-expanded", "false");
  await folder.focus();
  await page.keyboard.press("Enter");
  await expect(folder).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Space");
  await expect(folder).toHaveAttribute("aria-expanded", "false");
  const prior = await page.evaluate(() => {
    const { handle, calls } = window.treeSelection!;
    handle.selectKey("folder");
    return { selected: handle.selectedKey(), calls };
  });
  expect(prior).toEqual({ selected: null, calls: [] });
  await expect(folder).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("ArrowRight");
  await expect(root.getByRole("treeitem", { name: "Budget" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("e");
  await expect(root.getByRole("treeitem", { name: "External leaf" })).toBeFocused();
  expect(await page.evaluate(() => ({
    key: window.treeSelection!.handle.selectedKey(), calls: window.treeSelection!.calls
  }))).toEqual({ key: "budget", calls: ["activate:budget:keydown", "select:budget"] });
  const selectable = page.getByRole("tree", { name: "Selectable folder toggle" }).getByRole("treeitem", { name: "Folder", exact: true });
  const nativeToggle = selectable.getByRole("button", { name: "Toggle branch" });
  await nativeToggle.focus();
  await page.keyboard.press("Enter");
  await expect(selectable).toHaveAttribute("aria-expanded", "true");
  await expect(selectable).not.toHaveAttribute("aria-selected", "true");
  await nativeToggle.focus();
  await page.keyboard.press("Space");
  await expect(selectable).toHaveAttribute("aria-expanded", "false");
  await expect(selectable).not.toHaveAttribute("aria-selected", "true");
});

test("Tree activation reports live context before every selectable interaction and selection reports changes once", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui, data }) => {
    const { bindTree: bind }: { bindTree: typeof bindTree } = await import(ui);
    const { createRows: create }: { createRows: typeof createRows } = await import(data);
    const root = window.makeSelectionTree("Selectable folders", true);
    document.body.append(root);
    const rows = create([
      { key: "child", parent: "root", profile: { label: "Child" } },
      { key: "root", parent: null, profile: { label: "Root" } }
    ]);
    const context: unknown[] = [];
    const handle = bind(root, { rows, key: row => row.key, parent: row => row.parent,
      onActivate({ id, row, element, index, event }) {
        context.push([id, row.value.key, index, element === root.querySelector('li[role="treeitem"]'), event?.type ?? null,
          handle.selectedKey(), handle.selected() === id]);
      },
      onSelect({ id, row, event }) {
        context.push(["change", id, row?.value.key ?? null, event?.type ?? null, handle.selectedKey()]);
      }
    });
    const folder = root.querySelector<HTMLElement>('li[role="treeitem"]')!, id = rows.entries()[1].id;
    const title = folder.querySelector<HTMLElement>("[data-tree-label]")!, toggle = folder.querySelector("button")!;
    title.click();
    title.click();
    handle.selectKey("root");
    const selected = handle.selected() === id && folder.getAttribute("aria-selected") === "true";
    toggle.click();
    const toggled = folder.getAttribute("aria-expanded") === "true" && handle.selectedKey() === "root";
    handle.selectKey(null);
    handle.selectKey(null);
    handle.dispose();
    return { selected, toggled, context, id };
  }, modules);
  expect(actual.selected && actual.toggled).toBe(true);
  expect(actual.context).toEqual([
    [actual.id, "root", 1, true, "click", null, false],
    ["change", actual.id, "root", "click", "root"],
    [actual.id, "root", 1, true, "click", "root", true],
    [actual.id, "root", 1, true, null, "root", true],
    ["change", null, null, null, null]
  ]);
});

test("Tree clears a newly ineligible selection once when a selected leaf becomes a folder", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui, data }) => {
    const { bindTree: bind }: { bindTree: typeof bindTree } = await import(ui);
    const { createRows: create }: { createRows: typeof createRows } = await import(data);
    const root = window.makeSelectionTree("Department mutations");
    document.body.append(root);
    const rows = create<{ key: string; parent: string | null; profile: { label: string } }>([
      { key: "home", parent: null, profile: { label: "Home" } }
    ]);
    const id = rows.entries()[0].id;
    const events: unknown[] = [];
    const handle = bind(root, { rows, key: row => row.key, parent: row => row.parent, folderSelectable: false,
      onSelect({ id, row, event }) { events.push([id, row?.value.key ?? null, event?.type ?? null]); }
    });
    const item = root.querySelector<HTMLElement>('[role="treeitem"]')!;
    item.focus();
    handle.selectKey("home");
    const [child] = rows.append([{ key: "review", parent: "home", profile: { label: "Review" } }]);
    const cleared = handle.selected() === null && handle.selectedKey() === null && document.activeElement === item &&
      item.getAttribute("aria-selected") !== "true" && item.getAttribute("aria-expanded") === "false";
    rows.set(id, "profile", { label: "Renamed" });
    const nodeKept = item === root.querySelector('[role="treeitem"]') && item.querySelector("[data-tree-label]")?.textContent === "Renamed";
    rows.remove(child);
    const leftFolder = !item.hasAttribute("aria-expanded");
    handle.select(id);
    const reselected = handle.selectedKey() === "home" && document.activeElement === item;
    handle.dispose();
    return { cleared, nodeKept, leftFolder, reselected, events, id };
  }, modules);
  expect(actual).toEqual({ cleared: true, nodeKept: true, leftFolder: true, reselected: true, id: actual.id,
    events: [[actual.id, "home", null], [null, null, null], [actual.id, "home", null]] });
});

test("Tree bulk expansion and collapse retain selection, restore a visible focus owner and leave outside focus alone", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui, data }) => {
    const { bindTree: bind }: { bindTree: typeof bindTree } = await import(ui);
    const { createRows: create }: { createRows: typeof createRows } = await import(data);
    const root = window.makeSelectionTree("Bulk branches");
    root.tabIndex = 3;
    const original = root.outerHTML, template = root.firstElementChild;
    const outside = document.createElement("button");
    outside.textContent = "Outside Tree";
    document.body.append(outside, root);
    const rows = create([
      { key: "first", parent: null, profile: { label: "First" } },
      { key: "nested", parent: "first", profile: { label: "Nested" } },
      { key: "leaf", parent: "nested", profile: { label: "Leaf" } },
      { key: "second", parent: null, profile: { label: "Second" } },
      { key: "last", parent: "second", profile: { label: "Last" } }
    ]);
    const [first, nested, leaf, second] = rows.entries().map(row => row.id);
    const events: (string | null)[] = [];
    const handle = bind(root, { rows, key: row => row.key, parent: row => row.parent,
      onSelect({ row }) { events.push(row?.value.key ?? null); }
    });
    const item = (title: string) => [...root.querySelectorAll<HTMLElement>("[data-tree-label]")]
      .find(label => label.textContent === title)!.closest("li")!;
    outside.focus();
    handle.expandAll();
    const expanded = [...handle.expanded()].sort(), outerKept = document.activeElement === outside;
    handle.select(leaf);
    item("Leaf").focus();
    handle.collapseAll();
    const allClosed = handle.expanded().length === 0 && document.activeElement === item("First") && handle.selectedKey() === "leaf";
    handle.expandAll();
    item("Last").focus();
    handle.collapseAll({ openFirstRoot: true });
    const firstOnly = handle.expanded().length === 1 && handle.expanded()[0] === first && document.activeElement === item("Second") &&
      item("First").getAttribute("aria-expanded") === "true" && item("Nested").getAttribute("aria-expanded") === "false" &&
      item("Last").closest("[hidden]") !== null && handle.selected() === leaf;
    handle.expandAll();
    item("Last").focus();
    let disposedFromFocus = 0;
    item("Second").addEventListener("focus", () => { disposedFromFocus++; handle.dispose(); }, { once: true });
    handle.collapseAll();
    const reentrant = disposedFromFocus === 1 && root.outerHTML === original && root.firstElementChild === template;
    handle.dispose();
    const rebound = bind(root, { rows, key: row => row.key, parent: row => row.parent });
    let getterReads = 0, getterError = "";
    try {
      rebound.collapseAll({ get openFirstRoot() { getterReads++; rebound.dispose(); return true; } });
    } catch (cause) { getterError = (cause as { code: string }).code; }
    const getterQuiet = root.outerHTML === original && root.firstElementChild === template;
    return { expanded, expectedBranches: [first, nested, second].sort(), outerKept, allClosed, firstOnly, reentrant,
      getterReads, getterError, getterQuiet, events };
  }, modules);
  expect(actual).toEqual({ expanded: actual.expectedBranches, expectedBranches: actual.expectedBranches, outerKept: true,
    allClosed: true, firstOnly: true, reentrant: true, getterReads: 1, getterError: "TREE_DISPOSED", getterQuiet: true, events: ["leaf"] });
});

test("Tree keeps the latest nested Rows render and selection after a focus callback reselects", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui, data }) => {
    const { bindTree: bind }: { bindTree: typeof bindTree } = await import(ui);
    const { createRows: create }: { createRows: typeof createRows } = await import(data);
    const root = window.makeSelectionTree("Reentrant tree");
    root.querySelector("[data-field]")!.setAttribute("data-format", '[["rewrite"]]');
    document.body.append(root);
    const rows = create<{ key: string; parent: string | null; profile: { label: string } }>([
      { key: "base", parent: null, profile: { label: "Before" } },
      { key: "other", parent: null, profile: { label: "Other" } }
    ]);
    const [id, other] = rows.entries().map(row => row.id);
    const events: (string | null)[] = [];
    const handle = bind(root, { rows, parent: row => row.parent,
      key(row) {
        if (row.key === "obsolete-key") rows.setMany([{ id, values: {
          key: "latest-key", parent: null, profile: { label: "After key" }
        } }]);
        if (row.key === "queues-invalid") rows.setMany([{ id, values: {
          key: "invalid-latest", parent: "missing parent", profile: { label: "Must not publish" }
        } }]);
        return row.key;
      },
      rules: { format: { rewrite(value) {
        if (value === "Obsolete format") {
          rows.setMany([{ id, values: { key: "latest-format", profile: { label: "After format" } } }]);
          throw new Error("Failure from obsolete snapshot");
        }
        return value;
      } } },
      onSelect({ row }) { events.push(row?.value.key ?? null); }
    });
    const [firstNode, secondNode] = [...root.querySelectorAll<HTMLLIElement>('[role="treeitem"]')];
    handle.selectKey("base");
    rows.setMany([{ id, values: { key: "obsolete-key", parent: "transient missing parent" } }]);
    const afterKey = [handle.selectedKey(), firstNode.querySelector("[data-tree-label]")?.textContent];
    rows.set(id, "profile", { label: "Obsolete format" });
    const afterFormat = [handle.selectedKey(), firstNode.querySelector("[data-tree-label]")?.textContent];
    const stable = root.querySelector('[role="treeitem"]') === firstNode && handle.selected() === id;
    const rejects = ["obsolete-key", "latest-key"].map(key => {
      try { handle.selectKey(key); return false; } catch (cause) { return (cause as { code: string }).code === "TREE_KEY"; }
    });
    let invalid = "";
    try { rows.set(id, "key", "queues-invalid"); } catch (cause) { invalid = (cause as { code: string }).code; }
    const lastValid = [handle.selectedKey(), firstNode.querySelector("[data-tree-label]")?.textContent];
    rows.setMany([{ id, values: { key: "latest-format", parent: null, profile: { label: "After format" } } }]);
    firstNode.focus();
    secondNode.addEventListener("focus", () => handle.selectKey("other"), { once: true });
    rows.remove(id);
    const focused = document.activeElement === secondNode && handle.selected() === other && handle.selectedKey() === "other";
    handle.dispose();

    const cleanRoot = window.makeSelectionTree("Clean Tree");
    const outside = document.createElement("button");
    outside.textContent = "Application target";
    let detachMarker: Element | undefined, onDetach: (() => void) | undefined, movedOutside = false;
    customElements.define("tree-test-on-disconnect", class extends HTMLElement {
      disconnectedCallback() {
        if (this === detachMarker) onDetach?.();
      }
    });
    const cleanTemplate = cleanRoot.querySelector("[data-row-template]")!;
    cleanTemplate.append(document.createElement("tree-test-on-disconnect"));
    const cleanMarkup = cleanRoot.outerHTML;
    document.body.append(outside, cleanRoot);
    const cleanRows = create([
      { key: "clean", profile: { label: "Clean" } }, { key: "remove-next", profile: { label: "Remove next" } },
      { key: "keep", profile: { label: "Keep" } }
    ]);
    let armed = false, cleanReads = 0;
    const cleanTree = bind(cleanRoot, { rows: cleanRows, parent: () => null,
      key(row) {
        if (armed && row.key === "clean" && ++cleanReads <= 4) cleanRows.revert();
        return row.key;
      }
    });
    const removable = cleanRoot.querySelector<HTMLLIElement>('[role="treeitem"]')!;
    armed = true;
    cleanRows.revert();
    const unchanged = cleanRoot.querySelector('[role="treeitem"]') === removable && cleanReads === 1;
    removable.focus();
    detachMarker = removable.querySelector("tree-test-on-disconnect")!;
    onDetach = () => { outside.focus(); movedOutside = true; };
    cleanRows.remove(cleanRows.entries()[0].id);
    const keepsOutside = movedOutside && document.activeElement === outside && !removable.isConnected;
    let disposedOnDetach = 0, teardownError = "";
    detachMarker = cleanRoot.querySelector('li[role="treeitem"] tree-test-on-disconnect')!;
    onDetach = () => { disposedOnDetach++; cleanTree.dispose(); };
    try { cleanRows.remove(cleanRows.entries()[0].id); }
    catch (cause) { teardownError = (cause as Error).name; }
    const restored = cleanRoot.outerHTML === cleanMarkup && cleanRoot.firstElementChild === cleanTemplate &&
      cleanRoot.querySelector('[role="treeitem"]') === null;
    cleanTree.dispose();
    return { afterKey, afterFormat, stable, rejects, invalid, lastValid, focused, events, unchanged, keepsOutside,
      disposedOnDetach, teardownError, restored };
  }, modules);
  expect(actual).toEqual({ afterKey: ["latest-key", "After key"], afterFormat: ["latest-format", "After format"],
    stable: true, rejects: [true, true], invalid: "TREE_PARENT", lastValid: ["latest-format", "After format"],
    focused: true, events: ["base", "other"], unchanged: true, keepsOutside: true, disposedOnDetach: 1, teardownError: "", restored: true });
});
