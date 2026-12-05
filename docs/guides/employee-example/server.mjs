// SPDX-License-Identifier: Apache-2.0
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const build = new URL(".", import.meta.resolve("@bbalganjjm/natural_js"));
const employees = [
  { employeeId: "E-101", name: "Ada Lovelace", team: "Engineering" },
  { employeeId: "E-102", name: "Grace Hopper", team: "Research" },
];

function send(response, status, type, body) {
  response.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  response.end(body);
}

function json(response, status, value) {
  send(response, status, "application/json; charset=utf-8", JSON.stringify(value));
}

async function saveEmployees(request, response) {
  let text = "";
  request.setEncoding("utf8");
  for await (const chunk of request) {
    text += chunk;
    if (text.length > 16_384) {
      json(response, 413, { message: "The request is too large." });
      return;
    }
  }

  let updates;
  try {
    updates = JSON.parse(text);
  } catch {
    json(response, 400, { message: "Expected a JSON array." });
    return;
  }

  const valid = Array.isArray(updates) && updates.every(update =>
    update &&
    employees.some(employee => employee.employeeId === update.employeeId) &&
    typeof update.name === "string" && update.name.trim() &&
    typeof update.team === "string" && update.team.trim());
  if (!valid) {
    json(response, 400, { message: "Each update needs a known employee ID, name, and team." });
    return;
  }

  for (const { employeeId, name, team } of updates) {
    const employee = employees.find(row => row.employeeId === employeeId);
    Object.assign(employee, { name, team });
  }
  json(response, 200, employees);
}

const assets = new Map([
  ["/", { url: new URL("./index.html", import.meta.url), type: "text/html; charset=utf-8" }],
  ["/main.mjs", { url: new URL("./main.mjs", import.meta.url), type: "text/javascript; charset=utf-8" }],
  ["/styles.css", { url: new URL("./styles.css", import.meta.url), type: "text/css; charset=utf-8" }],
]);

async function serve(request, response) {
  const path = request.url.split("?")[0];
  if (path === "/api/employees") {
    if (request.method === "GET") return json(response, 200, employees);
    if (request.method === "POST") return saveEmployees(request, response);
  }

  if (request.method === "GET") {
    const asset = assets.get(path);
    if (asset) return send(response, 200, asset.type, await readFile(asset.url));

    // Serve compiled modules from the installed package and their relative imports.
    const module = /^\/natural-js\/((?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.js)$/.exec(path);
    if (module) {
      const body = await readFile(new URL(module[1], build));
      return send(response, 200, "text/javascript; charset=utf-8", body);
    }
  }
  json(response, 404, { message: "Not found." });
}

createServer((request, response) => {
  serve(request, response).catch(error => {
    if (!response.headersSent) {
      json(response, error.code === "ENOENT" ? 404 : 500, { message: "The server could not serve the request." });
    } else {
      response.end();
    }
  });
}).listen(4173, "127.0.0.1", () => {
  console.log("Employee editor: http://127.0.0.1:4173/");
});
