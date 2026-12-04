# Natural-JS 2.0

Natural-JS attaches TypeScript UI behavior to authored HTML and CSS. Its CVC pattern pairs a view with a controller, and the page runner owns the controller's lifetime. Form, Grid and List can share one Rows store while each view keeps its own markup, state and focus.

The development branch contains the unpublished `2.0.0-beta.0` candidate.

## Run the examples

```sh
npm ci
npm run build
npm run example
```

Open the local URL printed by Vite and choose **Browse demos** in the [example launcher](examples/vite/index.html). The Grid demo offers column controls, selection, paste, virtual scrolling and an editable detail page.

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

Use the build and installation steps below to try the unpublished candidate. Personal feature testing precedes publication. The detailed migration and verification records live in the local wiki and work documents.

## Build and check

```sh
npm run build
npm run typecheck
npm test
npm run test:consumers
npx playwright install chromium firefox webkit
npm run test:browser
```

`npm run test:consumers` packs and installs the candidate in separate JavaScript and TypeScript projects. To try the candidate in your own project, run `npm pack` and install the resulting `.tgz` file. Packing runs a clean build. Stop the example server before running the source browser suite, which starts its own server on port 4173.

## License

The 2.0 source and package use [Apache-2.0](LICENSE). The preserved [1.x source and guides](v1/) retain their [LGPL-2.1 license](v1/LICENSE) and are outside the 2.0 package.
