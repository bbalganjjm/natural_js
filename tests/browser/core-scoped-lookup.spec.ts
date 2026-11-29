// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { PageContext } from "../../src/page/index.js";
import type { FormHandle, MessageHandle } from "../../src/ui/index.js";

const source = (path: string) => `/@fs/${fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/")}`;
const modules = { ui: source("../../src/ui/index.ts"), page: source("../../src/page/index.ts") };

test("an application enumerates mixed native handles by name and receiver inside its CVC root", async ({ page }) => {
  await page.routeWebSocket(/127\.0\.0\.1:4173/, socket => socket.close());
  await page.goto("/");
  const result = await page.evaluate(async ({ ui, page }) => {
    const { bindForm, bindMessage } = await import(ui) as typeof import("../../src/ui/index.js");
    const { mountPage } = await import(page) as typeof import("../../src/page/index.js");
    type Form = FormHandle<{ name: string }>;
    type Handle = Form | MessageHandle;
    type Visitor = (this: Handle, name: string, handle: Handle, element: HTMLFormElement) => void;
    type Scope = {
      root: HTMLElement; primary: HTMLFormElement; form: Form; secondary: Form; message: MessageHandle;
      handles: Map<HTMLFormElement, Map<string, Handle>>; replaceMessage(): MessageHandle;
    };
    const scopes: Scope[] = [];
    const definition = {
      view() {
        const root = document.createElement("section");
        root.innerHTML = `<form data-component="primary"><label>Name <input data-field="name"></label>
          <output data-message-content>Authored status</output></form>
          <form data-component="unbound"></form>
          <form data-component="secondary"><label>Other name <input data-field="name"></label></form>`;
        return root;
      },
      controller({ root, input, own }: PageContext<number>) {
        const [primary, , secondary] = root.querySelectorAll<HTMLFormElement>("[data-component]");
        const handles = new Map<HTMLFormElement, Map<string, Handle>>();
        function register(element: HTMLFormElement, name: string, handle: Handle): () => void {
          let entries = handles.get(element);
          if (!entries) { entries = new Map(); handles.set(element, entries); }
          const owned = entries;
          owned.set(name, handle);
          const release = () => {
            if (owned.get(name) === handle) owned.delete(name);
            if (!owned.size && handles.get(element) === owned) handles.delete(element);
            handle.dispose();
          };
          own(release);
          return release;
        }
        const second = bindForm<{ name: string }>(secondary);
        register(secondary, "form", second);
        primary.querySelector("input")!.value = `Scope ${input}`;
        const form = bindForm<{ name: string }>(primary);
        register(primary, "form", form);
        const message = bindMessage(primary);
        const releaseMessage = register(primary, "message", message);
        message.show(`Notice ${input}`);
        scopes[input] = { root, primary, form, message, handles, secondary: second, replaceMessage() {
          message.dispose();
          const newer = bindMessage(primary);
          register(primary, "message", newer);
          releaseMessage();
          return newer;
        } };
        return {};
      }
    };
    function collect(scope: Scope, name?: string, visit?: Visitor): Handle[] {
      const matches: Handle[] = [];
      for (const element of scope.root.querySelectorAll<HTMLFormElement>("[data-component]")) {
        for (const [kind, handle] of scope.handles.get(element) ?? []) {
          if (name !== undefined && kind !== name) continue;
          matches.push(handle);
          visit?.call(handle, kind, handle, element);
        }
      }
      return matches;
    }
    function named(scope: Scope, name: string): Handle | Handle[] | undefined {
      const matches = collect(scope, name);
      return matches.length > 1 ? matches : matches[0];
    }
    const hosts = [0, 1].map(() => document.body.appendChild(document.createElement("main")));
    const pages = hosts.map((host, input) => mountPage(host, definition, input));
    try {
      await Promise.all(pages.map(owner => owner.ready));
      const [first, second] = scopes;
      function visits(scope: Scope, name?: string) {
        const seen: [string | undefined, string, boolean][] = [];
        collect(scope, name, function (kind, handle, element) { seen.push([element.dataset.component, kind, this === handle]); });
        return seen;
      }
      const order = visits(first), formVisits = visits(first, "form");
      const formMatches = named(first, "form");
      const shapes = { absent: named(first, "missing") === undefined, one: named(first, "message") === first.message,
        many: Array.isArray(formMatches) && formMatches[0] === first.form && formMatches[1] === first.secondary,
        scope: !collect(first).includes(second.message) && !collect(second).includes(first.form) };
      const primary = first.primary.querySelector("output")!;
      const originals = [primary.textContent, second.primary.querySelector("output")!.textContent];
      const newer = first.replaceMessage();
      newer.show("Replacement");
      const replacement = named(first, "message") === newer && primary.textContent === "Replacement";
      await pages[0].dispose();
      second.message.show("Still active");
      const afterFirst = { released: first.handles.size === 0 && !first.root.isConnected && primary.textContent === "Authored status",
        sibling: second.root.isConnected && named(second, "message") === second.message && second.form.read().name === "Scope 1" &&
          second.primary.querySelector("output")!.textContent === "Still active" };
      await pages[1].dispose();
      return { order, formVisits, shapes, originals, replacement, afterFirst, released: second.handles.size === 0 &&
        hosts.every(host => host.childElementCount === 0) };
    } finally {
      await Promise.all(pages.map(owner => owner.dispose()));
      hosts.forEach(host => host.remove());
    }
  }, modules);
  expect(result).toEqual({ order: [["primary", "form", true], ["primary", "message", true], ["secondary", "form", true]],
    formVisits: [["primary", "form", true], ["secondary", "form", true]], shapes: { absent: true, one: true, many: true, scope: true },
    originals: ["Notice 0", "Notice 1"], replacement: true, afterFirst: { released: true, sibling: true }, released: true });
});
