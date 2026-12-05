# Natural-JS 2.0

Natural-JS attaches TypeScript UI behavior to authored HTML and CSS. Its CVC pattern pairs a view with a controller, and the page runner owns the controller's lifetime. Form, Grid and List can share one Rows store while each view keeps its own markup, state and focus.

Build and install the unpublished candidate from this checkout. The package manifest identifies its version.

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

The [package manifest](package.json) defines the five entry points for ESM and TypeScript. The [source](src/) contains their declarations. Workspace maintainers can find the full API reference and 1.x migration guide in the local `wiki/` bundle.

## Migrate from 1.x

Keep the authored HTML and CSS. Move CVC controllers into ESM modules and connect each HTML view with the page entry point. Use typed Rows for shared Form, List and Grid state. The [authored Form example](#bind-an-authored-form) shows the binding pattern.

Replace synchronous calls with awaited requests. Serve JSON with the appropriate CORS headers when migrating JSONP. Connect HTML and controllers explicitly, supply filter functions, and register application event listeners in their intended order.

Use the build and installation steps below to try the unpublished package. The local wiki contains the migration guide. The checkout's local backup contains the original release and verification records.

## Build and check

The archived 2.0.0 release was verified with Node.js 24.18.0 and npm 11.16.0 on Windows, using Playwright Chromium, Firefox and WebKit plus installed Chrome and Edge.

```sh
npm ci
npm run build
npm run typecheck
npm test
npm pack
```

Install the generated `.tgz` in your own project. Packing runs a clean build. `npm test` runs the unit suite after a build. The browser regression specs and consumer fixtures remain available for adapting to a new example server and test harness.

## License

The 2.0 source and package use [Apache-2.0](LICENSE). The [archived 1.x source and guides](https://github.com/bbalganjjm/natural_js/tree/7a3be74487a53a98124739790d4d8ab395c62703/v1) retain their [LGPL-2.1 license](https://github.com/bbalganjjm/natural_js/blob/7a3be74487a53a98124739790d4d8ab395c62703/v1/LICENSE). The archive is preserved in Git history.
