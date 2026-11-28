// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { createRows } from "../../src/data/index.js";
import type { mountPage } from "../../src/page/index.js";
import type { bindTree } from "../../src/ui/index.js";

declare global {
  interface Window {
    makeCheckTree: (label: string, ordered?: boolean) => HTMLUListElement | HTMLOListElement;
    treeChecks?: { handle: ReturnType<typeof bindTree>; events: { event: string | null; trusted: boolean }[] };
  }
}

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const modules = { ui: source("../../src/ui/index.ts"), page: source("../../src/page/index.ts"), data: source("../../src/data/index.ts") };

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
  await page.evaluate(() => {
    window.makeCheckTree = (name, ordered = false) => {
      const tag = ordered ? "ol" : "ul", root = document.createElement(tag);
      root.setAttribute("aria-label", name);
      const input = '<input type="checkbox" data-tree-check>', label = '<span data-tree-label data-field="label"></span>';
      root.innerHTML = `<li data-row-template class="authored-check-node">${ordered ? label + input : input + label}
        <${tag} data-tree-children></${tag}></li><li data-empty hidden>Empty</li>`;
      return root;
    };
  });
});

test("Tree validates its authored checkbox schema, allocates unique label references and restores the template", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui, data }) => {
    const { bindTree: bind }: { bindTree: typeof bindTree } = await import(ui);
    const { createRows: create }: { createRows: typeof createRows } = await import(data);
    const root = window.makeCheckTree("Check schema");
    document.body.append(root);
    const rows = create([
      { key: "a", parent: null, label: "Same label" },
      { key: "b", parent: null, label: "Same label" }
    ]);
    const template = root.firstElementChild!, input = template.querySelector("input")!;
    const options = { rows, key: (row: { key: string }) => row.key, parent: (row: { parent: null }) => row.parent };
    function rejected() {
      const before = root.outerHTML;
      try { bind(root, options).dispose(); return false; }
      catch { return root.outerHTML === before && root.firstElementChild === template; }
    }
    input.type = "text";
    const type = rejected();
    input.type = "checkbox";
    input.id = "repeated-check";
    const id = rejected();
    input.removeAttribute("id");
    const extra = input.cloneNode() as HTMLInputElement;
    input.after(extra);
    const duplicate = rejected();
    extra.remove();
    const before = root.outerHTML;
    const handle = bind(root, options);
    const checkboxes = [...root.querySelectorAll<HTMLInputElement>("[data-tree-check]")];
    const labels = checkboxes.map(box => box.closest("li")!.querySelector<HTMLElement>("[data-tree-label]")!);
    const ids = [...root.querySelectorAll<HTMLElement>("[id]")];
    const unique = labels.every(label => label.id) && new Set(ids.map(node => node.id)).size === ids.length &&
      ids.every(node => document.getElementById(node.id) === node);
    const native = checkboxes.length === 2 && checkboxes.every(box => box instanceof HTMLInputElement && box.type === "checkbox" &&
      !box.checked && !box.indeterminate);
    handle.dispose();
    return { type, id, duplicate, unique, native, restored: root.outerHTML === before && root.firstElementChild === template };
  }, modules);
  expect(actual).toEqual({ type: true, id: true, duplicate: true, unique: true, native: true, restored: true });
});

test("Tree projects mixed ancestors in DOM preorder and reports one scoped programmatic check action", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui, data }) => {
    const { bindTree: bind }: { bindTree: typeof bindTree } = await import(ui);
    const { createRows: create }: { createRows: typeof createRows } = await import(data);
    const root = window.makeCheckTree("Branch projections");
    document.body.append(root);
    const rows = create([
      { key: "b", parent: "branch", label: "B" },
      { key: "branch", parent: null, label: "Group" },
      { key: "a", parent: "branch", label: "A" },
      { key: "other", parent: null, label: "Other" }
    ]);
    const ids = new Map(rows.entries().map(row => [row.id, row.value.key]));
    const [b, branch, a, other] = rows.entries().map(row => row.id);
    const events: unknown[] = [];
    const handle = bind(root, { rows, key: row => row.key, parent: row => row.parent,
      onCheck({ id, row, index, element, checked, event, checkedLeafIds }) {
        events.push([ids.get(id), row.value.key, index, element.querySelector("[data-tree-label]")?.textContent,
          checked, event?.type ?? null, checkedLeafIds.map(id => ids.get(id))]);
      }
    });
    handle.setChecked(other, true);
    handle.setChecked(b, true);
    const projection = () => [handle.checkedIds("all").map(id => ids.get(id)), handle.checkedIds("leaves").map(id => ids.get(id))];
    const mixed = { state: handle.checkState(branch), ids: projection() };
    handle.setChecked(b, true);
    handle.setChecked(branch, true);
    const complete = { state: handle.checkState(branch), ids: projection(), a: handle.checkState(a).checked };
    handle.setChecked(b, false);
    const partial = { state: handle.checkState(branch), ids: projection() };
    handle.dispose();
    return { mixed, complete, partial, events };
  }, modules);
  expect(actual).toEqual({
    mixed: { state: { checked: false, indeterminate: true, disabled: false }, ids: [["branch", "b", "other"], ["b", "other"]] },
    complete: { state: { checked: true, indeterminate: false, disabled: false }, ids: [["branch", "b", "a", "other"], ["b", "a", "other"]], a: true },
    partial: { state: { checked: false, indeterminate: true, disabled: false }, ids: [["branch", "a", "other"], ["a", "other"]] },
    events: [["other", "other", 3, "Other", true, null, ["other"]],
      ["b", "b", 0, "B", true, null, ["b"]],
      ["branch", "branch", 1, "Group", true, null, ["b", "a", "other"]],
      ["b", "b", 0, "B", false, null, ["a"]]]
  });
});

test("Tree uses Space and native pointer input for checks while Enter and label keep selection separate", async ({ page }) => {
  await page.evaluate(async ({ ui, data }) => {
    const { bindTree: bind }: { bindTree: typeof bindTree } = await import(ui);
    const { createRows: create }: { createRows: typeof createRows } = await import(data);
    const root = window.makeCheckTree("Interactive checks");
    root.id = "tree-check-a11y";
    const instructions = document.createElement("p");
    instructions.id = "tree-check-actions";
    instructions.textContent = "Select a row by its name or Enter. Mark rows using the checkbox or Space.";
    root.setAttribute("aria-describedby", instructions.id);
    const input = root.querySelector<HTMLInputElement>("[data-tree-check]")!;
    const checkLabel = document.createElement("label");
    const caption = document.createElement("span");
    caption.dataset.checkCaption = "";
    caption.textContent = "Check this item";
    input.before(checkLabel);
    checkLabel.append(input, caption);
    const form = document.createElement("form"), fieldset = document.createElement("fieldset");
    fieldset.dataset.checkGate = "";
    fieldset.disabled = true;
    fieldset.append(root);
    const peer = document.createElement("input");
    peer.dataset.resetPeer = "";
    peer.defaultValue = "Authored default";
    form.append(instructions, fieldset, peer);
    document.body.append(form);
    const rows = create([
      { key: "group", parent: null, label: "Group" },
      { key: "a", parent: "group", label: "Alpha" },
      { key: "b", parent: "group", label: "Bravo" }
    ]);
    const events: { event: string | null; trusted: boolean }[] = [];
    const handle = bind(root, { rows, key: row => row.key, parent: row => row.parent,
      onCheck({ event }) { events.push({ event: event?.type ?? null, trusted: event?.isTrusted ?? false }); }
    });
    handle.expandAll();
    window.treeChecks = { handle, events };
  }, modules);
  const root = page.getByRole("tree", { name: "Interactive checks" });
  const branch = root.getByRole("treeitem", { name: "Group", exact: true });
  const leaf = root.getByRole("treeitem", { name: "Alpha", exact: true });
  const group = branch.locator(":scope > label > [data-tree-check]");
  const analyze = () => new AxeBuilder({ page }).include("#tree-check-a11y")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  await expect(group).toBeDisabled();
  await expect(group).toHaveAccessibleName("Check this item");
  await branch.focus();
  await page.keyboard.press("Space");
  await group.evaluate((input: HTMLInputElement) => {
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(group).not.toBeChecked();
  expect(await page.evaluate(() => window.treeChecks!.events)).toEqual([]);
  await page.locator("[data-check-gate]").evaluate((fieldset: HTMLFieldSetElement) => { fieldset.disabled = false; });
  await expect(group).toBeEnabled();
  await page.keyboard.press("Space");
  await expect(group).toBeChecked();
  expect(await page.evaluate(() => window.treeChecks!.handle.selectedKey())).toBeNull();
  expect((await analyze()).violations, "Checked branch after keyboard action").toEqual([]);
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => window.treeChecks!.handle.selectedKey())).toBe("group");
  await leaf.locator("[data-check-caption]").click();
  await expect(group).not.toBeChecked();
  expect(await group.evaluate((input: HTMLInputElement) => input.indeterminate)).toBe(true);
  expect(await page.evaluate(() => window.treeChecks!.handle.selectedKey())).toBe("group");
  expect((await analyze()).violations, "Selected branch with mixed checks after pointer action").toEqual([]);
  const peerAfterReset = await group.evaluate((input: HTMLInputElement) => {
    const form = input.form!;
    const peer = form.querySelector<HTMLInputElement>("[data-reset-peer]")!;
    peer.value = "Edited";
    form.reset();
    return peer.value;
  });
  expect(peerAfterReset).toBe("Authored default");
  await expect(leaf.getByRole("checkbox")).not.toBeChecked();
  await expect(root.getByRole("treeitem", { name: "Bravo", exact: true }).getByRole("checkbox")).toBeChecked();
  expect(await group.evaluate((input: HTMLInputElement) => input.indeterminate)).toBe(true);
  expect(await page.evaluate(() => window.treeChecks!.events)).toHaveLength(2);
  await leaf.getByRole("checkbox").focus();
  await page.keyboard.press("Space");
  await expect(group).toBeChecked();
  await leaf.locator("[data-tree-label]").click();
  const actual = await page.evaluate(() => ({ selected: window.treeChecks!.handle.selectedKey(), events: window.treeChecks!.events }));
  expect(actual.selected).toBe("a");
  expect(actual.events).toEqual([
    { event: "keydown", trusted: true }, { event: "change", trusted: true }, { event: "change", trusted: true }
  ]);
});

test("Tree retains explicit choices through reparenting and disabled branches and inherits nearest new-leaf intent", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui, data }) => {
    const { bindTree: bind }: { bindTree: typeof bindTree } = await import(ui);
    const { createRows: create }: { createRows: typeof createRows } = await import(data);
    const root = window.makeCheckTree("Mutable check branches", true);
    document.body.append(root);
    type Item = { key: string; parent: string | null; label: string; blocked?: boolean };
    const rows = create<Item>([
      { key: "outer", parent: null, label: "Outer" },
      { key: "inner", parent: "outer", label: "Inner" },
      { key: "quiet", parent: "inner", label: "Quiet" },
      { key: "local", parent: "outer", label: "Local" },
      { key: "second", parent: null, label: "Second root" },
      { key: "moved", parent: "second", label: "Moved" }
    ]);
    const [outer, inner, quiet, local, , moved] = rows.entries().map(row => row.id);
    const actions: string[] = [];
    const handle = bind(root, { rows, key: row => row.key, parent: row => row.parent, checkDisabled: row => row.blocked === true,
      onCheck({ row }) { actions.push(row.value.key); }
    });
    handle.setChecked(outer, true);
    handle.setChecked(inner, false);
    handle.setChecked(moved, true);
    rows.set(moved, "parent", "inner");
    const movedKept = handle.checkState(moved).checked;
    const [inheritedOff, inheritedOn] = rows.append([
      { key: "new-inner", parent: "inner", label: "New inner" },
      { key: "new-outer", parent: "outer", label: "New outer" }
    ]);
    const inheritance = !handle.checkState(inheritedOff).checked && handle.checkState(inheritedOn).checked;
    rows.set(inner, "blocked", true);
    const disabled = [inner, quiet, moved, inheritedOff].every(id => handle.checkState(id).disabled) &&
      !handle.checkState(local).disabled;
    handle.setChecked(inner, true);
    handle.setChecked(moved, false);
    handle.setChecked(outer, false);
    rows.set(inner, "blocked", false);
    const restored = handle.checkState(moved).checked && !handle.checkState(inheritedOff).checked &&
      !handle.checkState(inheritedOn).checked && !handle.checkState(moved).disabled;
    const descendant = rows.add({ key: "temporary", parent: "moved", label: "Temporary" });
    const newLeafOff = !handle.checkState(descendant).checked;
    rows.remove(descendant);
    const leafChoice = newLeafOff && handle.checkState(moved).checked;
    const localChild = rows.add({ key: "local-child", parent: "local", label: "Local child" });
    handle.setChecked(local, true);
    rows.remove(localChild);
    const latestChoice = handle.checkState(local).checked;
    handle.setChecked(local, false);
    const beforeRemove = handle.checkedIds("leaves").slice();
    rows.remove(moved);
    const removed = handle.checkedIds("all").length === 0 && handle.checkedIds("leaves").length === 0;
    handle.dispose();
    return { movedKept, inheritance, disabled, restored, leafChoice, latestChoice, beforeRemove, moved, removed, actions };
  }, modules);
  expect(actual).toEqual({ movedKept: true, inheritance: true, disabled: true, restored: true, leafChoice: true, latestChoice: true,
    beforeRemove: [actual.moved], moved: actual.moved, removed: true, actions: ["outer", "inner", "moved", "outer", "local", "local"] });
});

test("Tree preserves check state on invalid policy and across synchronous disconnect callbacks", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui, data }) => {
    const { bindTree: bind }: { bindTree: typeof bindTree } = await import(ui);
    const { createRows: create }: { createRows: typeof createRows } = await import(data);
    const root = window.makeCheckTree("Check during disconnect");
    let marker: Element | null = null, onDetach = () => {};
    customElements.define("tree-check-on-disconnect", class extends HTMLElement {
      disconnectedCallback() { if (this === marker) onDetach(); }
    });
    const template = root.firstElementChild!;
    template.append(document.createElement("tree-check-on-disconnect"));
    const original = root.outerHTML;
    document.body.append(root);
    const rows = create([{ key: "first", label: "First" }, { key: "second", label: "Second" }]);
    const [first, second] = rows.entries().map(row => row.id);
    const changes: string[] = [];
    const handle = bind(root, { rows, key: row => row.key, parent: () => null,
      checkDisabled: row => row.label === "Invalid" ? undefined as unknown as boolean : false,
      onCheck: ({ row }) => { changes.push(row.value.key); }
    });
    handle.setChecked(first, true);
    const valid = root.outerHTML;
    let code = "";
    try { rows.set(second, "label", "Invalid"); } catch (cause) { code = (cause as { code: string }).code; }
    const preserved = root.outerHTML === valid && handle.checkState(first).checked && !handle.checkState(second).disabled;
    rows.set(second, "label", "Repaired");
    marker = root.querySelectorAll('li[role="treeitem"] tree-check-on-disconnect')[1];
    onDetach = () => { handle.setChecked(first, false); handle.setChecked(second, true); };
    rows.remove(second);
    const keptAction = !handle.checkState(first).checked && changes.join() === "first,first";
    marker = root.querySelector('li[role="treeitem"] tree-check-on-disconnect');
    let disposed = 0;
    onDetach = () => { disposed++; handle.dispose(); };
    rows.remove(first);
    return { code, preserved, keptAction, disposed, restored: root.outerHTML === original && root.firstElementChild === template };
  }, modules);
  expect(actual).toEqual({ code: "TREE_CHECK", preserved: true, keptAction: true, disposed: 1, restored: true });
});

test("Tree check choices and teardown stay independent across two authored CVC layouts with one Rows store", async ({ page }) => {
  const actual = await page.evaluate(async ({ ui, data, page }) => {
    const { bindTree: bind }: { bindTree: typeof bindTree } = await import(ui);
    const { createRows: create }: { createRows: typeof createRows } = await import(data);
    const { mountPage: mount }: { mountPage: typeof mountPage } = await import(page);
    const rows = create([
      { key: "root", parent: null, label: "Department" },
      { key: "leaf", parent: "root", label: "Employee" }
    ]);
    const [branch, leaf] = rows.entries().map(row => row.id);
    const hosts = [document.createElement("section"), document.createElement("article")];
    document.body.append(...hosts);
    const calls: string[] = [];
    function setup(host: HTMLElement, alternate: boolean) {
      const label = alternate ? "Details Tree" : "People Tree";
      const root = window.makeCheckTree(label, alternate);
      const original = root.outerHTML;
      let handle!: ReturnType<typeof bindTree>;
      const owner = mount(host, { view: () => root, controller({ own }) { return { init() {
        handle = bind(root, { rows, key: row => row.key, parent: row => row.parent,
          onCheck({ row }) {
            calls.push(label + ":" + row.value.key);
            if (!alternate && row.value.key === "leaf") rows.set(leaf, "label", "Changed by check");
          }
        });
        own(handle.dispose);
      } }; } });
      return { root, original, owner, handle: () => handle };
    }
    const a = setup(hosts[0], false), b = setup(hosts[1], true);
    await Promise.all([a.owner.ready, b.owner.ready]);
    const first = a.handle(), second = b.handle();
    first.expandAll();
    second.expandAll();
    first.setChecked(leaf, true);
    const sharedUpdate = b.root.textContent?.includes("Changed by check") && !second.checkState(leaf).checked;
    const labels = [...document.querySelectorAll<HTMLElement>('[role="tree"] [data-tree-label]')];
    const unique = labels.length === 4 && labels.every(label => document.getElementById(label.id) === label) &&
      new Set(labels.map(label => label.id)).size === labels.length;
    const retired = a.root.querySelectorAll<HTMLInputElement>("[data-tree-check]")[1];
    await a.owner.dispose();
    retired.click();
    second.setChecked(branch, true);
    const sibling = b.root.isConnected && second.checkedIds("leaves").join() === String(leaf);
    let disposed = "";
    try { first.setChecked(leaf, false); } catch (cause) { disposed = (cause as { code: string }).code; }
    const originalRestored = a.root.outerHTML === a.original;
    await b.owner.dispose();
    rows.dispose();
    return { sharedUpdate, sibling, disposed, originalRestored, unique, calls };
  }, modules);
  expect(actual).toEqual({ sharedUpdate: true, sibling: true, disposed: "TREE_DISPOSED", originalRestored: true, unique: true,
    calls: ["People Tree:leaf", "Details Tree:root"] });
});
