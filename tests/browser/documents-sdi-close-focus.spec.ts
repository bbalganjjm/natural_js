// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { bindDocuments } from "../../src/ui/documents.js";

const url = `/@fs/${fileURLToPath(new URL("../../src/ui/documents.ts", import.meta.url)).replaceAll("\\", "/")}`;

test("Documents SDI keeps deliberate external focus when the active page disposes", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async url => {
    const { bindDocuments: bind }: { bindDocuments: typeof bindDocuments } = await import(url);
    const root = document.createElement("section");
    root.dataset.documents = "";
    root.innerHTML = `<div data-document-panels><template data-document-panel-template><section></section></template></div>
      <div data-document-empty><button type="button">Open a report</button></div>
      <p data-document-error role="alert" hidden>Error</p>`;
    const outside = document.createElement("button");
    outside.textContent = "Reports home";
    document.body.append(root, outside);
    const shell = bind(root, { mode: "sdi" });
    const open = async (key: string, transfer: boolean) => {
      await shell.open(key, { title: key, prepare(mount) {
        return mount({ view: () => document.createElement("input"), controller: () => ({
          dispose() { if (transfer) outside.focus(); }
        }) });
      } });
      root.querySelector("input")!.focus();
    };
    await open("transfer", true);
    await shell.close("transfer");
    const external = document.activeElement === outside;
    await open("fallback", false);
    await shell.close("fallback");
    const fallback = document.activeElement === root.querySelector("[data-document-empty] button");
    await shell.dispose();
    return { external, fallback };
  }, url);
  expect(result).toEqual({ external: true, fallback: true });
});
