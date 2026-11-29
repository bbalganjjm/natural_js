// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { RowSnapshot } from "../../src/data/index.js";

const source = (path: string) => "/@fs/" + fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/");
const modules = { ui: source("../../src/ui/index.ts"), page: source("../../src/page/index.ts"), data: source("../../src/data/index.ts") };

test("owned native change animations retire on replacement and CVC disposal", async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
  const result = await page.evaluate(async paths => {
    const { bindGrid } = await import(paths.ui) as typeof import("../../src/ui/index.js");
    const { mountPage } = await import(paths.page) as typeof import("../../src/page/index.js");
    const { createRows } = await import(paths.data) as typeof import("../../src/data/index.js");
    function open(label: string) {
      const host = document.createElement("section");
      document.body.append(host);
      const rows = createRows([{ name: label }]);
      let active: Animation | undefined;
      const effects: Promise<string>[] = [];
      const page = mountPage(host, {
        view() {
          const root = document.createElement("article");
          root.innerHTML = `<table><caption>Owned change display</caption><thead><tr><th scope="col">Name</th></tr></thead>
            <tbody><tr data-row-template><td data-field="name"></td></tr></tbody></table>`;
          return root;
        },
        controller({ root, own }) {
          own(rows.dispose);
          const grid = bindGrid(root.querySelector("table")!, { rows,
            onRowBind({ own }) { own(() => active?.cancel()); },
            onSourceBind(value, { phase, elements }) {
              if (phase !== "val") return;
              active?.cancel();
              const animation = active = elements[0].animate([
                { backgroundColor: "#bce5ff" }, { backgroundColor: "transparent" }
              ], { duration: 5000 });
              animation.pause();
              effects.push(animation.finished.then(() => "finished " + String(value),
                error => (error as Error).name + " " + String(value)));
            }
          });
          own(grid.dispose);
          return {};
        }
      });
      return { host, rows, page, effects, active: () => active,
        field: () => host.querySelector<HTMLElement>('tbody [data-field="name"]') };
    }

    const first = open("First"), second = open("Second");
    await Promise.all([first.page.ready, second.page.ready]);
    first.rows.set(1, "name", "First edit");
    const retired = first.active()!;
    first.rows.set(1, "name", "Second edit");
    second.rows.set(1, "name", "Peer edit");
    const newer = first.active()!, peer = second.active()!;
    const during = { raw: first.rows.get(1)!.value.name, display: first.field()!.textContent,
      changed: first.field()!.hasAttribute("data-field-changed"), superseded: retired.playState,
      replaced: newer !== retired, peer: peer.playState };
    await first.page.dispose();
    peer.finish();
    const effects = await Promise.all([...first.effects, ...second.effects]);
    const after = { detached: first.host.childElementCount === 0, first: newer.playState,
      peer: second.field()!.textContent, peerAnimations: second.field()!.closest("tr")!.getAnimations({ subtree: true }).length };
    await second.page.dispose(); first.host.remove(); second.host.remove();
    return { during, effects, after };
  }, modules);
  expect(result).toEqual({
    during: { raw: "Second edit", display: "Second edit", changed: true, superseded: "idle", replaced: true, peer: "paused" },
    effects: ["AbortError First edit", "AbortError Second edit", "finished Peer edit"],
    after: { detached: true, first: "idle", peer: "Peer edit", peerAnimations: 0 }
  });
});

test("authored CSS transitions settle once and zero-duration changes complete immediately", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const notice = document.body.appendChild(document.createElement("output"));
    notice.textContent = "Bound row updated";
    notice.style.opacity = "0";
    notice.style.transition = "opacity 1s linear";
    try {
      const start = getComputedStyle(notice).opacity;
      notice.style.opacity = "1";
      getComputedStyle(notice).opacity;
      const running = notice.getAnimations();
      const changes: string[] = [];
      const settled = Promise.all(running.map(effect => effect.finished)).then(() => { changes.push("shown"); });
      const before = [...changes];
      for (const effect of running) effect.finish();
      await settled;
      notice.style.transitionDuration = "0s";
      notice.style.opacity = "0";
      const end = getComputedStyle(notice).opacity;
      const immediate = notice.getAnimations().length;
      if (immediate === 0) changes.push("hidden");
      return { start, end, running: running.length, immediate, before, changes };
    } finally { notice.remove(); }
  });
  expect(result).toEqual({ start: "0", end: "0", running: 1, immediate: 0, before: [], changes: ["shown", "hidden"] });
});

test("native startup promises forward a resolved tuple, skip a cached step and stop on failure", async ({ page }) => {
  const result = await page.evaluate(async () => {
    type OpenRecord = [id: number, revision: number, cachedName: string | null];
    type Detail = [id: number, revision: number, name: string];
    const calls: unknown[][] = [];
    function openRecord(scope: string, load: () => Promise<OpenRecord>, override?: Promise<Detail>) {
      calls.push([scope, "load"]);
      const loaded = load();
      const remote = loaded.then(async ([id, revision, cachedName]): Promise<Detail> => {
        if (cachedName !== null) return [id, revision, cachedName];
        calls.push([scope, "load detail", id, revision]);
        return [id, revision, await Promise.resolve("Employee " + id)];
      });
      const detail = override ? Promise.race([remote, override]) : remote;
      const ready = detail.then(([id, revision, name]) => {
        calls.push([scope, "show", id, revision, name]);
        return { id, revision, name };
      });
      return { detail, ready };
    }
    const opened = openRecord("normal", async () => [3, 2, null]);
    const cached = openRecord("cached", async () => [4, 7, "Cached name"]);
    const failed = openRecord("failed", async () => { throw Error("Catalog unavailable"); });
    let deliverRemote!: (value: OpenRecord) => void, useCached!: (value: Detail) => void;
    const pending = new Promise<OpenRecord>(resolve => { deliverRemote = resolve; });
    const override = new Promise<Detail>(resolve => { useCached = resolve; });
    const resumed = openRecord("resumed", () => pending, override);
    const synchronous = [...calls];
    useCached([8, 1, "Restored record"]);
    const [ordinary, prior, rejected, restored] = await Promise.all([
      opened.ready, Promise.all([cached.detail, cached.ready]),
      failed.ready.catch(cause => (cause as Error).message), resumed.ready
    ]);
    deliverRemote([8, 2, "Late record"]);
    await pending;
    return { synchronous, ordinary, prior, rejected, restored,
      normal: calls.filter(([scope]) => scope === "normal"),
      cached: calls.filter(([scope]) => scope === "cached"),
      resumed: calls.filter(([scope]) => scope === "resumed"),
      failed: calls.filter(([scope]) => scope === "failed") };
  });
  expect(result).toEqual({
    synchronous: [["normal", "load"], ["cached", "load"], ["failed", "load"], ["resumed", "load"]],
    ordinary: { id: 3, revision: 2, name: "Employee 3" },
    prior: [[4, 7, "Cached name"], { id: 4, revision: 7, name: "Cached name" }],
    rejected: "Catalog unavailable",
    restored: { id: 8, revision: 1, name: "Restored record" },
    normal: [["normal", "load"], ["normal", "load detail", 3, 2], ["normal", "show", 3, 2, "Employee 3"]],
    cached: [["cached", "load"], ["cached", "show", 4, 7, "Cached name"]],
    resumed: [["resumed", "load"], ["resumed", "show", 8, 1, "Restored record"]],
    failed: [["failed", "load"]]
  });
});

test("scoped native field matching and a first-party preference retain the authored filter behavior", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(() => {
    const scope = document.createElement("section");
    scope.innerHTML = `<button data-view="ledger-1" title="Grid ledger" class="ready-grid" style="display:block">Ledger</button>
      <button data-view="ledger-2" title="Grid ledger" class="ready-grid" style="display:none">Hidden</button>
      <button data-view="ledger-3" title="Grid ledger" class="pending-grid" style="display:block">Pending</button>
      <button data-view="ledger-4" title="Other object" class="ready-grid" style="display:block">Unrelated</button>
      <button data-view="list-1" title="Grid ledger" class="ready-grid" style="display:block">List</button>`;
    const sibling = scope.firstElementChild!.cloneNode(true);
    document.body.append(scope, sibling);
    const matches = [...scope.querySelectorAll<HTMLButtonElement>("button[data-view]")].filter(button =>
      /^Grid/.test(button.title) && /^ledger-/.test(button.dataset.view ?? "") &&
      [...button.classList].some(token => /^ready-/.test(token)) && /^block$/.test(getComputedStyle(button).display));

    const key = "natural-view-preference", prefix = key + "=";
    const preferred = matches[0].dataset.view + " + 상세";
    const preference = () => {
      const cookie = document.cookie.split("; ").find(pair => pair.startsWith(prefix));
      return cookie === undefined ? null : decodeURIComponent(cookie.slice(prefix.length));
    };
    try {
      const expires = new Date(Date.now() + 60_000).toUTCString();
      document.cookie = prefix + encodeURIComponent(preferred) + "; Path=/; SameSite=Lax; Expires=" + expires;
      const selected = preference();
      document.cookie = prefix + "; Path=/; Max-Age=0; SameSite=Lax";
      return { labels: matches.map(button => button.textContent), selected, removed: preference() };
    } finally {
      document.cookie = prefix + "; Path=/; Max-Age=0; SameSite=Lax";
      scope.remove();
      sibling.parentNode?.removeChild(sibling);
    }
  });
  expect(result).toEqual({ labels: ["Ledger"], selected: "ledger-1 + 상세", removed: null });
});

test("a typed Grid keeps raw keys while the app retains first matches and orders mixed ages", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async paths => {
    const { bindGrid } = await import(paths.ui) as typeof import("../../src/ui/index.js");
    const { createRows } = await import(paths.data) as typeof import("../../src/data/index.js");
    type Employee = { key: string; name: string; age: string | number | null };
    const batches: Employee[][] = [[{ key: "10", name: "Ten", age: "10" }, { key: "2", name: "Two", age: 2 }],
      [{ key: "2", name: "Duplicate two", age: 22 }, { key: "1", name: "One", age: "1" },
        { key: "3", name: "Three", age: "3" }, { key: "3", name: "Duplicate three", age: 33 }]];
    const unique = new Map<string, Employee>();
    for (const batch of batches) for (const employee of batch) if (!unique.has(employee.key)) unique.set(employee.key, employee);
    const rows = createRows([...unique.values()]);
    const table = document.createElement("table");
    table.innerHTML = `<caption>Projected employees</caption><thead><tr><th scope="col">Name</th><th scope="col">Age</th></tr></thead>
      <tbody><tr data-row-template><td data-field="name"></td><td data-field="age"></td></tr></tbody>`;
    document.body.append(table);
    const grid = bindGrid(table, { rows });
    const [first] = rows.entries();
    grid.select(first.id);
    const compare = (a: Pick<Employee, "age">, b: Pick<Employee, "age">) => {
      let left = a.age ?? 0, right = b.age ?? 0;
      if (Number(left) && Number(right)) { left = Number(left); right = Number(right); }
      return left < right ? -1 : left > right ? 1 : 0;
    };
    const visible = () => grid.rowIds("visible").map(id => rows.get(id)!.value.key);
    grid.setSort(compare);
    const ascending = visible();
    grid.setSort((a, b) => compare(b, a));
    const descending = visible();
    const projected = [...unique.values()], sorted = projected.sort(compare);
    const edgePairs = [["0", ""], [0, ""], [null, "5"], ["-2", "1"], ["01", 1]] as const;
    const snapshot = { ascending, descending, selected: grid.selected() === first.id,
      inPlace: sorted === projected, projected: sorted.map(({ key }) => key),
      pairs: edgePairs.map(([left, right]) => compare({ age: left }, { age: right })),
      rows: rows.entries().map(({ value }) => [value.key, value.name, value.age]), changed: rows.changes().length };
    grid.dispose(); rows.dispose(); table.remove();
    return snapshot;
  }, modules);
  expect(result).toEqual({ ascending: ["1", "2", "3", "10"], descending: ["10", "3", "2", "1"],
    selected: true, inPlace: true, projected: ["1", "2", "3", "10"], pairs: [1, 0, -1, -1, 0],
    rows: [["10", "Ten", "10"], ["2", "Two", 2], ["1", "One", "1"], ["3", "Three", "3"]], changed: 0 });
});

test("standalone dataset rules preserve raw totals and return ordered checks for all or one RowId", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async paths => {
    const { createRules } = await import(paths.ui) as typeof import("../../src/ui/index.js");
    const { createRows } = await import(paths.data) as typeof import("../../src/data/index.js");
    const rows = createRows([{ name: "Ada", total: 1200 }, { name: " ", total: 900 }]);
    const rules = createRules({ fields: {
      name: { format: [["trimtoempty"], ["upper"]], validate: [["required"], ["minlength", 2]] },
      total: { format: [["commas"], ["lpad", 8, "0:"]], validate: [["minvalue", 1000]] }
    }});
    const project = ({ id, value }: RowSnapshot<{ name: string; total: number }>) => {
      const context = { rowId: id, values: value };
      return { id, display: [rules.format(value.name, { ...context, field: "name" }),
        rules.format(value.total, { ...context, field: "total" })],
        checks: [...rules.validate(value.name, { ...context, field: "name" }).checks,
          ...rules.validate(value.total, { ...context, field: "total" }).checks]
          .map(({ rule, valid, message }) => [rule, valid, message === null]) };
    };
    const raw = rows.entries(), selected = rows.get(raw[1].id)!;
    const all = raw.map(project), one = project(selected);
    const preserved = rows.entries() === raw && rows.get(selected.id) === selected && rows.changes().length === 0;
    rows.dispose();
    return { all, one, raw: [selected.value.name, selected.value.total], preserved };
  }, modules);
  const first = { id: 1, display: ["ADA", "0:0:1,200"], checks: [["required", true, true], ["minlength", true, true], ["minvalue", true, true]] };
  const second = { id: 2, display: ["", "0:0:0:900"], checks: [["required", false, false], ["minlength", false, false], ["minvalue", false, false]] };
  expect(result).toEqual({ all: [first, second], one: second, raw: [" ", 900], preserved: true });
});

test("manual field commands reveal raw text and validate a single target without moving focus or writing Rows", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async paths => {
    const { createRules } = await import(paths.ui) as typeof import("../../src/ui/index.js");
    const { createRows } = await import(paths.data) as typeof import("../../src/data/index.js");
    const { mountPage } = await import(paths.page) as typeof import("../../src/page/index.js");
    const host = document.body.appendChild(document.createElement("section"));
    const rows = createRows([{ amount: 1200, name: "", note: "Project budget" }]);
    let stops = 0;
    const mounted = mountPage(host, {
      view() {
        const root = document.createElement("article");
        root.innerHTML = `<label>Amount <input data-amount aria-describedby="core-amount-error"></label>
          <output id="core-amount-error" aria-live="polite"></output><span data-note></span><button type="button">Review</button>`;
        return root;
      },
      controller({ root, own, signal }) {
        own(rows.dispose);
        const amount = root.querySelector("input")!, output = root.querySelector("output")!;
        const row = rows.entries()[0];
        const context = { field: "amount", rowId: row.id, values: row.value, element: amount };
        const rules = createRules({ fields: { amount: { format: [["commas"]], validate: [["minvalue", 1000]] },
          name: { validate: [["required"]] }, note: { format: [["limit", 7, "..."]] } }, messages: { minvalue: "Enter at least {0}." } });
        amount.value = rules.format(row.value.amount, context);
        const note = root.querySelector<HTMLElement>("[data-note]")!;
        note.textContent = rules.format(row.value.note, { ...context, field: "note", element: note });
        note.title = row.value.note;
        amount.addEventListener("showraw", () => { amount.value = String(row.value.amount); }, { signal });
        amount.addEventListener("checkamount", () => {
          stops++;
          const result = rules.validate(amount.value, context);
          amount.setAttribute("aria-invalid", String(!result.valid));
          output.textContent = result.issues.map(issue => issue.message).join("\n");
        }, { signal });
        return {};
      }
    });
    await mounted.ready;
    const amount = host.querySelector("input")!, output = host.querySelector("output")!;
    const button = host.querySelector("button")!;
    button.focus();
    const formatted = amount.value;
    amount.dispatchEvent(new Event("showraw"));
    const raw = amount.value;
    amount.value = "99";
    amount.dispatchEvent(new Event("checkamount"));
    const failed = [amount.getAttribute("aria-invalid"), output.textContent];
    amount.value = "1500";
    amount.dispatchEvent(new Event("checkamount"));
    const accepted = [amount.getAttribute("aria-invalid"), output.textContent];
    const untouched = [document.activeElement === button, rows.entries()[0].value.amount, rows.changes().length];
    const note = host.querySelector<HTMLElement>("[data-note]")!;
    const preview = [note.textContent, note.title, rows.entries()[0].value.note];
    await mounted.dispose();
    amount.dispatchEvent(new Event("showraw"));
    amount.dispatchEvent(new Event("checkamount"));
    host.remove();
    return { formatted, raw, failed, accepted, untouched, preview, detached: amount.value, stops };
  }, modules);
  expect(result).toEqual({ formatted: "1,200", raw: "1200", failed: ["true", "Enter at least 1000."],
    accepted: ["false", ""], untouched: [true, 1200, 0], preview: ["Project...", "Project budget", "Project budget"],
    detached: "1500", stops: 2 });
});
