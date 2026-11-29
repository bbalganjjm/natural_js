// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { RowId, Snapshot } from "../../src/data/index.js";
import type { RuleSet } from "../../src/ui/index.js";

type RecordValue = { key: string; tenant: string; profile: { name: string; score: number; month: string };
  "profile.name": string; picked: 0 | "0"; choices: { label: string; value: 0 | "0" }[];
  model: { pick: string[] }; codes: { items: { label: string; value: string }[] };
  extra: { active: boolean; rank: number; note: null }; status: string; receipt?: string };

declare global {
  interface Window {
    sharedWorkflow: {
      holdDecode(): void; releaseDecode(): Promise<void>; reopen(): Promise<void>; dispose(): Promise<void>;
      snapshot(): { wire: unknown[]; phases: [string, string | null, number][]; outcome: string;
        pending: number; selected: string | null; acknowledgements: number; editorCleanups: number; draftId: RowId;
        current: Snapshot<RecordValue> | undefined; other: Snapshot<RecordValue> | undefined; unchangedOther: boolean };
    };
  }
}

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const modules = { ui: source("../../src/ui/index.ts"), data: source("../../src/data/index.ts"),
  comm: source("../../src/comm/index.ts"), choices: source("./fixtures/generated-row-controls.ts") };
const calendar = `<dialog aria-label="Calendar"><section data-datepicker>
  <h2 data-date-title>Choose a month</h2><button type="button" data-date-prev>Previous year</button>
  <button type="button" data-date-next>Next year</button><div data-date-months>${
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((month, index) =>
      `<button type="button" data-date-month-value="${index + 1}">${month}</button>`).join("")}</div>
  </section><button type="button" data-date-cancel>Cancel date</button></dialog>`;
const documents = `<div role="tablist" aria-label="Documents"><template data-document-tab-template><div>
  <button type="button" role="tab" data-document-tab><span data-document-title></span></button>
  <button type="button" data-document-close aria-label="Close document">Close</button>
  </div></template></div><div data-document-items></div>
  <div data-document-request-region aria-busy="false"><div data-document-panels><template data-document-panel-template>
    <section role="tabpanel"></section></template></div></div>
  <p data-document-empty>Choose a document</p><p data-document-error role="alert" hidden>Cannot open document</p>
  <progress data-document-progress aria-label="Document requests" max="7" value="2" hidden></progress>`;

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
  await page.evaluate(async ({ modules, calendar, documents }) => {
    const { bindDocuments, bindForm, bindGrid, bindList, bindTree } =
      await import(modules.ui) as typeof import("../../src/ui/index.js");
    const { createRows } = await import(modules.data) as typeof import("../../src/data/index.js");
    const { createCommunicator } = await import(modules.comm) as typeof import("../../src/comm/index.js");
    const { field, option } = await import(modules.choices) as typeof import("./fixtures/generated-row-controls.js");
    class Received { get tenant() { return "Inherited team"; } }
    function record(key: string, name: string, score: number, month: string): RecordValue {
      const value = Object.assign(new Received(), { key, profile: { name, score, month }, "profile.name": `literal:${key}`,
        picked: 0 as const, choices: [{ label: "Numeric zero", value: 0 as const }, { label: "Text zero", value: "0" as const }],
        model: { pick: ["mail"] }, codes: { items: [option("mail"), option("chat")] },
        extra: { active: false, rank: 0, note: null }, status: "domain" });
      return { ...value, tenant: value.tenant };
    }
    const initial = [record("edit", "Editable", 1, "2024-11"), record("draft", "Draft", 2, "2024-08"),
      record("retire", "Retired", 3, "2024-09")];
    const rows = createRows(initial), otherRows = createRows(initial);
    const [edit, draft, retire] = rows.entries().map(row => row.id);
    const otherId = otherRows.entries()[0].id, otherOriginal = otherRows.get(otherId);
    const shell = document.createElement("section"), independent = document.createElement("section");
    shell.dataset.documents = ""; shell.innerHTML = documents;
    independent.innerHTML = '<label>Independent score <input readonly data-field="profile.score"></label>';
    document.body.append(shell, independent);
    const otherForm = bindForm(independent, { rows: otherRows }); otherForm.bind(otherId);
    const phases: [string, string | null, number][] = [], wire: unknown[] = [];
    const docs = bindDocuments(shell, { requestProgress: { block: true, onChange(state, event) {
      if (event.phase !== "reset") phases.push([event.phase, event.key, state.pending]);
    } } });
    const comm = createCommunicator({ async send(request) {
      wire.push(await request.json()); return Response.json({ receipt: "accepted" });
    } });
    const parser = { "profile.score": (value: string) => Number(value) };
    const rules: RuleSet = { fields: { "profile.score": { validate: [["validScore"]] } },
      validate: { validScore(value) {
        const score = Number(value);
        return Number.isInteger(score) && score >= 0 && score <= 10 || "Enter a score from 0 to 10.";
      } } };
    const peers = '<label>Peer score <input readonly data-field="profile.score"></label>';
    await docs.open("peer", { title: "Peer", prepare(mount) {
      return mount({ view: () => { const view = document.createElement("article"); view.innerHTML = peers; return view; },
        controller({ root, own }) { const peer = bindForm(root, { rows }); own(peer.dispose); peer.bind(edit); return {}; } });
    } });

    let hold = false, release: (() => void) | undefined, outcome = "", acknowledgements = 0, editorCleanups = 0;
    let decoded = Promise.resolve();
    const reopen = () => docs.open("editor", { title: "Editor", prepare(mount, _host, { request }) {
      return mount({
        view: () => {
          const view = document.createElement("article");
          view.innerHTML = `<ul aria-label="Records tree"><li data-row-template>
            <span data-tree-label data-field="profile.name"></span><ul data-tree-children></ul></li></ul>
            <form data-detail><label>Detail name <input data-field="profile.name" required></label>
              <label>Month <input data-field="profile.month" data-date-input="month" data-date-min="2024-01" data-date-max="2024-12"></label>
              <button type="button" data-date-open="profile.month">Edit month</button>
              <label>Raw choice <select data-field="picked" data-options="choices" data-option-label="label" data-option-value="value"></select></label>
              ${field("checkbox")}</form>${calendar}
            <table><caption>Grid values</caption><thead><tr><th scope="col">Month</th><th scope="col">Score</th></tr></thead>
              <tbody><tr data-row-template><td data-field="profile.month"></td><td data-field="profile.score"></td></tr></tbody></table>
            <ol aria-label="Editable records"><li data-row-template><span data-field="profile.name"></span>
              <label>List score <input inputmode="numeric" data-field="profile.score"></label>
              <output data-error-for="profile.score"></output>${field("checkbox")}</li></ol>
            <button type="button" data-list-page="1">First record</button><button type="button" data-list-page="2">Second record</button>
            <button type="button" data-revert>Discard draft</button>
            <form data-new><label>New name <input data-field="profile.name" required></label>
              <button type="button" data-add>Add record</button></form>
            <button type="button" data-delete>Delete received record</button><button type="button" data-save>Save changes</button>
            <output data-status>Ready</output>`;
          return view;
        },
        controller({ root, own, signal }) {
          const form = bindForm(root.querySelector<HTMLElement>("[data-detail]")!, {
            rows, dateEditor: { dialog: root.querySelector("dialog")! }
          });
          const grid = bindGrid(root.querySelector("table")!, { rows });
          const list = bindList(root.querySelector("ol")!, { rows, editable: true, parse: parser, rules });
          const tree = bindTree(root.querySelector("ul")!, { rows, key: row => row.key, parent: () => null,
            onSelect: selection => form.bind(selection.id) });
          const creation = bindForm(root.querySelector<HTMLElement>("[data-new]")!);
          own(form.dispose); own(grid.dispose); own(list.dispose); own(tree.dispose); own(creation.dispose);
          list.setPage({ page: 1, size: 1 });
          const status = root.querySelector<HTMLOutputElement>("[data-status]")!;
          for (const button of root.querySelectorAll<HTMLButtonElement>("[data-list-page]")) {
            button.addEventListener("click", () => list.setPage({ page: Number(button.dataset.listPage), size: 1 }), { signal });
          }
          root.querySelector("[data-revert]")!.addEventListener("click", () => rows.revert(draft), { signal });
          root.querySelector("[data-add]")!.addEventListener("click", () => {
            const prepared = creation.prepare(), profile = prepared.values?.profile;
            if (prepared.valid && profile && typeof profile === "object" && "name" in profile && typeof profile.name === "string") {
              rows.add(record("new", profile.name, 3, "2024-10"));
            }
          }, { signal });
          root.querySelector("[data-delete]")!.addEventListener("click", () => {
            rows.set(retire, "profile.name", "Last committed preview"); rows.remove(retire);
          }, { signal });
          async function save(): Promise<void> {
            if (!form.validate().valid) { outcome = "blocked:detail"; status.textContent = outcome; return; }
            const checked = list.validate();
            if (!checked.valid) { outcome = `blocked:${checked.issues[0].rowId}`; status.textContent = outcome; return; }
            const changes = rows.changes().map(({ status, value }) => ({ status, value: { key: value.key, tenant: value.tenant,
              profile: value.profile, "profile.name": value["profile.name"], picked: value.picked, model: value.model,
              extra: value.extra, status: value.status } }));
            status.textContent = "Saving";
            try {
              const result = await request(comm, { url: new URL("/joined-save", document.baseURI), method: "POST",
                json: changes, decode(response): Promise<{ receipt: string }> {
                  const read = async (): Promise<{ receipt: string }> => {
                    if (hold) await new Promise<void>(resolve => { release = resolve; shell.dataset.decode = "waiting"; });
                    return response.json();
                  };
                  const body = read(); decoded = body.then(() => {}, () => {}); return body;
                } });
              signal.throwIfAborted();
              rows.set(edit, "receipt", result.receipt); acknowledgements++; outcome = "saved"; status.textContent = "Saved";
            } catch (cause) {
              outcome = cause instanceof Error ? cause.name : "failed";
              if (!signal.aborted) status.textContent = "Save failed";
            }
          }
          root.querySelector("[data-save]")!.addEventListener("click", () => { void save(); }, { signal });
          return { dispose() { editorCleanups++; } };
        }
      });
    } });
    await reopen();
    window.sharedWorkflow = { holdDecode() { hold = true; }, async releaseDecode() { release?.(); await decoded; }, reopen,
      async dispose() { await docs.dispose(); otherForm.dispose(); rows.dispose(); otherRows.dispose(); shell.remove(); independent.remove(); },
      snapshot: () => ({ wire, phases, outcome, pending: docs.requestState().pending, selected: docs.selected(),
        acknowledgements, editorCleanups, draftId: draft, current: rows.get(edit)?.value, other: otherRows.get(otherId)?.value,
        unchangedOther: otherRows.get(otherId) === otherOriginal }) };
  }, { modules, calendar, documents });
});

function expected(key: string, name: string, score: number, month: string, picked: 0 | "0" = 0) {
  return { key, tenant: "Inherited team", profile: { name, score, month }, "profile.name": `literal:${key}`, picked,
    model: { pick: ["mail"] }, extra: { active: false, rank: 0, note: null }, status: "domain" };
}

test("Tree and shared editors save the exact complete raw payload after a hidden draft is discarded", async ({ page }) => {
  await page.getByRole("treeitem", { name: "Editable" }).click();
  await expect(page.getByRole("textbox", { name: "Detail name" })).toHaveValue("Editable");
  await page.getByRole("button", { name: "Edit month" }).click();
  await page.getByRole("dialog", { name: "Calendar" }).locator('[data-date-months] [data-date-value="2024-12"]').click();
  await expect(page.getByRole("cell", { name: "2024-12" })).toBeVisible();
  await page.getByRole("combobox", { name: "Raw choice" }).selectOption({ label: "Text zero" });
  await page.getByRole("textbox", { name: "List score" }).fill("4");
  await expect(page.getByRole("cell", { name: "4", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Second record" }).click();
  await page.getByRole("textbox", { name: "List score" }).fill("99");
  await page.getByRole("button", { name: "First record" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  const draftId = await page.evaluate(() => window.sharedWorkflow.snapshot().draftId);
  await expect(page.locator("[data-status]")).toHaveText(`blocked:${draftId}`);
  expect(await page.evaluate(() => window.sharedWorkflow.snapshot().wire)).toEqual([]);
  await page.getByRole("button", { name: "Discard draft" }).click();
  await page.getByRole("button", { name: "Second record" }).click();
  await expect(page.getByRole("textbox", { name: "List score" })).toHaveValue("2");
  await page.getByRole("textbox", { name: "New name" }).fill("Created");
  await page.getByRole("button", { name: "Add record" }).click();
  await page.getByRole("button", { name: "Delete received record" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("[data-status]")).toHaveText("Saved");
  const result = await page.evaluate(() => { const workflow = window.sharedWorkflow; return structuredClone(workflow.snapshot()); });
  expect(result.wire).toEqual([[
    { status: "update", value: expected("edit", "Editable", 4, "2024-12", "0") },
    { status: "delete", value: expected("retire", "Retired", 3, "2024-09") },
    { status: "insert", value: expected("new", "Created", 3, "2024-10") }
  ]]);
  expect(result).toMatchObject({ unchangedOther: true, acknowledgements: 1, selected: "editor",
    other: { profile: { name: "Editable", score: 1, month: "2024-11" } } });
  await page.evaluate(() => window.sharedWorkflow.dispose());
});

test("closing a saving CVC document aborts its decoded response and leaves its peers and replacement current", async ({ page }) => {
  await page.getByRole("treeitem", { name: "Editable" }).click();
  await page.getByRole("textbox", { name: "Detail name" }).fill("Pending edit");
  await page.getByRole("textbox", { name: "List score" }).fill("6");
  await page.evaluate(() => window.sharedWorkflow.holdDecode());
  await page.getByRole("button", { name: "Save changes" }).click();
  const shell = page.locator("[data-documents]");
  await expect(shell).toHaveAttribute("data-decode", "waiting");
  const region = shell.locator("[data-document-request-region]"), meter = shell.locator("progress");
  await expect(region).toHaveAttribute("inert", "");
  await expect(meter).toBeVisible();
  await shell.locator("[data-document-items] > div").filter({ hasText: "Editor" })
    .getByRole("button", { name: "Close document" }).click();
  await expect(page.getByRole("textbox", { name: "Peer score" })).toHaveValue("6");
  await expect(region).toHaveAttribute("aria-busy", "false");
  expect(await region.getAttribute("inert")).toBeNull();
  await expect(meter).toHaveAttribute("max", "7");
  await expect(meter).toHaveAttribute("value", "2");
  await expect(meter).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.sharedWorkflow.snapshot().outcome)).toBe("AbortError");
  await page.evaluate(async () => {
    await window.sharedWorkflow.reopen();
    await window.sharedWorkflow.releaseDecode();
  });
  await expect(page.locator("[data-status]")).toHaveText("Ready");
  await expect(page.getByRole("treeitem", { name: "Pending edit" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "List score" })).toHaveValue("6");
  await expect(page.getByRole("textbox", { name: "Independent score" })).toHaveValue("1");
  const result = await page.evaluate(() => structuredClone(window.sharedWorkflow.snapshot()));
  expect(result).toMatchObject({ pending: 0, acknowledgements: 0, editorCleanups: 1, selected: "editor", unchangedOther: true,
    current: { profile: { name: "Pending edit", score: 6 } }, phases: [["start", "editor", 1], ["abort", "editor", 0]] });
  expect(result.current?.receipt).toBeUndefined();
  expect(result.wire).toEqual([[{ status: "update", value: expected("edit", "Pending edit", 6, "2024-11") }]]);
  await page.evaluate(() => window.sharedWorkflow.dispose());
});
