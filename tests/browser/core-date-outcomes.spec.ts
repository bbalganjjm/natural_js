// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const source = (path: string) => "/@fs/" + fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/");
const modules = {
  ui: source("../../src/ui/index.ts"),
  page: source("../../src/page/index.ts"),
  data: source("../../src/data/index.ts")
};

test("authored screens keep independent date and time separators without changing compact Rows", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async paths => {
    const { bindForm, createRules } = await import(paths.ui) as typeof import("../../src/ui/index.js");
    const { mountPage } = await import(paths.page) as typeof import("../../src/page/index.js");
    const { createRows } = await import(paths.data) as typeof import("../../src/data/index.js");
    const builtins = createRules({ fields: { date: { validate: [["date"]] }, time: { format: [["time", 6]] } } });
    const host = document.body.appendChild(document.createElement("main"));
    const screens = [[".", "/"], ["/", "."]].map(([dateSep, timeSep]) => {
      const rows = createRows([{ stamp: "20240229131415", time: "131415" }]);
      const target = host.appendChild(document.createElement("section"));
      let checks: boolean[] = [];
      const mounted = mountPage(target, {
        view() {
          const view = document.createElement("form");
          view.innerHTML = '<label>Timestamp <input data-field="stamp"></label><label>Time <input data-field="time"></label>';
          return view;
        },
        controller({ root, own }) {
          own(rows.dispose);
          const form = bindForm(root, { rows, rules: {
            fields: {
              stamp: { format: [["date", `Y${dateSep}m${dateSep}d H${timeSep}i${timeSep}s`]] },
              time: { format: [["localtime"]] }
            },
            format: { localtime: (value, _args, context) => builtins.format(value, context).replaceAll(":", timeSep) }
          } });
          own(form.dispose);
          form.bind(rows.entries()[0].id);
          const rules = createRules({
            fields: { date: { validate: [["localdate"]] } },
            validate: { localdate(value, _args, context) {
              const raw = value.replaceAll(dateSep, "");
              return /^\d{8}$/.test(raw) && builtins.validate(raw, context).valid;
            } }
          });
          const context = { field: "date", rowId: null, values: {} };
          checks = ["2024.02.29", "2024/02/29", `2024${dateSep}02${dateSep}30`]
            .map(value => rules.validate(value, context).valid);
          return {};
        }
      });
      return { target, rows, mounted, checks: () => checks };
    });
    try {
      return await Promise.all(screens.map(async ({ target, rows, mounted, checks }) => {
        await mounted.ready;
        return {
          display: Array.from(target.querySelectorAll("input"), input => input.value),
          checks: checks(),
          raw: rows.entries()[0].value,
          changes: rows.changes()
        };
      }));
    } finally {
      await Promise.all(screens.map(({ mounted }) => mounted.dispose()));
      host.remove();
    }
  }, modules);
  const raw = { stamp: "20240229131415", time: "131415" };
  expect(result).toEqual([
    { display: ["2024.02.29 13/14/15", "13/14/15"], checks: [true, false, false], raw, changes: [] },
    { display: ["2024/02/29 13.14.15", "13.14.15"], checks: [false, true, false], raw, changes: [] }
  ]);
});

test("an explicit millisecond timestamp selects the projected date independently of an earlier Date", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async path => {
    const { createRules } = await import(path) as typeof import("../../src/ui/index.js");
    const rules = createRules({ fields: { reportDate: { format: [["date", "Y-m-d%TH:i:s"]] } } });
    const context = { field: "reportDate", rowId: null, values: {} };
    const display = (date: Date) => rules.format(
      [date.getFullYear(), date.getMonth() + 1, date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds()]
        .map(part => String(part).padStart(2, "0")).join(""), context);
    const earlier = new Date(2001, 0, 2, 3, 4, 5);
    const timestamp = new Date(2024, 1, 29, 13, 14, 15).getTime();
    return {
      earlier: display(earlier),
      selected: display(new Date(timestamp)),
      earlierIntact: earlier.getFullYear() === 2001
    };
  }, modules.ui);
  expect(result).toEqual({ earlier: "2001-01-02T03:04:05", selected: "2024-02-29T13:14:15", earlierIntact: true });
});
