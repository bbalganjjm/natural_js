# Natural-JS 2.0

Natural-JS attaches TypeScript UI behavior to authored HTML and CSS. Its CVC pattern pairs a view with a controller, and the page runner owns the controller's lifetime. Form, Grid and List can share one Rows store while each view keeps its own markup, state and focus.

Build and install the unpublished candidate from this checkout. The package manifest identifies its version.

## Working with a coding agent

Start with the [agent instructions](AGENTS.md) and [wiki index](wiki/index.md). The [API index](wiki/v2/index.md) links each feature to its contract, implementation and regression tests.

An npm installation includes the same instructions, wiki and TypeScript source. To help an agent working in your application discover them, add the following line to your project's agent instructions or include it in your request.

```text
For Natural-JS tasks, read node_modules/@bbalganjjm/natural_js/AGENTS.md and node_modules/@bbalganjjm/natural_js/wiki/index.md, then follow the relevant topic.
```

Run maintenance commands and regression tests from a Git checkout. In the installed package, paths to tests and development tools refer to that checkout.

## Bind an authored form

```html
<form data-employee>
  <label>Name <input data-field="name" required></label>
</form>
```

```js
import { createRows } from "@bbalganjjm/natural_js/data";
import { bindForm } from "@bbalganjjm/natural_js/ui";

const rows = createRows([{ name: "Ada" }]);
const form = bindForm(document.querySelector("[data-employee]"), { rows });
form.bind(rows.entries()[0].id);
```

Register `form.dispose` with the page controller's `own` callback, or call it when removing a standalone form. Share `rows` with a Grid or List to reflect the same committed values.

## Package entry points

| Import suffix | Purpose |
|---|---|
| Package root | `FrameworkError` |
| `/page` | CVC page mounting, lifecycle types and HTML inspection |
| `/data` | Rows, stable row IDs, immutable snapshots and changes |
| `/comm` | Requests, response decoding and cancellation |
| `/ui` | Form, Grid, List, native controls, dialogs, page containers and field rules |

The [package manifest](package.json) defines the five entry points for ESM and TypeScript. The [source](src/) contains their declarations.

## Migrate from 1.x

Keep the authored HTML and CSS. Move CVC controllers into ESM modules and connect each HTML view with the page entry point. Use typed Rows for shared Form, List and Grid state. The [authored Form example](#bind-an-authored-form) shows the binding pattern.

Replace synchronous calls with awaited requests. Serve JSON with the appropriate CORS headers when migrating JSONP. Connect HTML and controllers explicitly, supply filter functions, and register application event listeners in their intended order.

The [migration guide](wiki/v2/migration.md) walks through converting a search, list and detail screen.

## Build and check

The archived 2.0.0 release was verified with Node.js 24.18.0 and npm 11.16.0 on Windows, using Playwright Chromium, Firefox and WebKit plus installed Chrome and Edge.

```sh
npm ci
npm run build
npm run typecheck
npm test
npm run docs:check
npm pack
```

Install the generated `.tgz` in your own project. Packing runs a clean build. `npm test` runs the unit suite after a build. The browser regression specs and consumer fixtures remain available for adapting to a new example server and test harness.

After changing source code, run `npm run docs:check -- --changed` and compare each affected wiki page with its source. If you change the meaning of a page, run `npm run docs:stamp -- <wiki-page> --by <producer/version>` to record the author and refresh its source fingerprints. If the text still matches the changed source, run `npm run docs:stamp -- <wiki-page>` to refresh its fingerprints. Finish with `npm run docs:check`. See the [wiki maintenance workflow](wiki/governance/repository-workflow.md) for independent review.

## License

The 2.0 source and package use [Apache-2.0](LICENSE). The [archived 1.x source and guides](https://github.com/bbalganjjm/natural_js/tree/7a3be74487a53a98124739790d4d8ab395c62703/v1) retain their [LGPL-2.1 license](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/v1/LICENSE). The archive is preserved in Git history.
