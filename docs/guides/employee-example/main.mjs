// SPDX-License-Identifier: Apache-2.0
import { mountPage } from "@bbalganjjm/natural_js/page";
import { createRows } from "@bbalganjjm/natural_js/data";
import { bindForm, bindGrid } from "@bbalganjjm/natural_js/ui";
import { createCommunicator } from "@bbalganjjm/natural_js/comm";

const requests = createCommunicator({ baseURL: new URL(location.origin) });
const host = document.querySelector("#app");
const template = document.querySelector("#employee-view");
const page = mountPage(host, {
  view: () => template.content.firstElementChild.cloneNode(true),
  controller({ root, signal, own }) {
    const rows = createRows();
    own(() => rows.dispose());

    const formElement = root.querySelector("form");
    const form = bindForm(formElement, { rows });
    own(() => form.dispose());

    const grid = bindGrid(root.querySelector("table"), {
      rows,
      onSelect: ({ id }) => form.bind(id),
    });
    own(() => grid.dispose());

    const editor = root.querySelector("#editors");
    const status = root.querySelector("#save-status");
    const saveButton = root.querySelector("[type=submit]");

    function load(records, employeeId) {
      rows.replace(records);
      const entries = rows.entries();
      const selected = entries.find(({ value }) => value.employeeId === employeeId) ?? entries[0];
      grid.select(selected?.id ?? null);
    }

    async function save() {
      if (saveButton.disabled) return;
      const formValid = form.validate().valid;
      const gridValid = grid.validate().valid;
      if (!formValid || !gridValid) {
        status.textContent = "Enter a name and team before saving.";
        return;
      }

      const updates = rows.changes().map(({ value }) => ({
        employeeId: value.employeeId,
        name: value.name,
        team: value.team,
      }));
      if (!updates.length) {
        status.textContent = "There are no changes to save.";
        return;
      }

      const selectedId = grid.selected();
      const employeeId = selectedId === null ? null : rows.get(selectedId)?.value.employeeId;
      editor.inert = true;
      saveButton.disabled = true;
      status.textContent = "Saving…";
      try {
        const records = await requests.request({ url: "/api/employees", method: "POST", json: updates, signal });
        load(records, employeeId);
        status.textContent = "Changes saved.";
      } catch (error) {
        if (!signal.aborted) status.textContent = "Save failed. " + error.message;
      } finally {
        if (!signal.aborted) {
          editor.inert = false;
          saveButton.disabled = false;
        }
      }
    }

    formElement.addEventListener("submit", event => {
      event.preventDefault();
      void save();
    }, { signal });

    return {
      async init() {
        load(await requests.request({ url: "/api/employees", signal }));
        saveButton.disabled = false;
        status.textContent = "Select an employee to edit.";
      }
    };
  }
});

page.ready.catch(error => {
  host.textContent = "Could not load employees. " + error.message;
});
window.addEventListener("pagehide", event => {
  if (!event.persisted) void page.dispose();
});
