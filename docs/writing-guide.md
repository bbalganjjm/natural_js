# Documentation writing guide

Use this standard to write and maintain the Natural-JS user documentation in this repository.

## Page types

| Path | What to document |
| --- | --- |
| `docs/architecture/` | How the framework fits together. Identify module responsibilities, inputs, outputs, and the code that implements them. |
| `docs/api/` | Public import paths, signatures, options, results, and failure conditions. Check them against the exported types and implementation. |
| `docs/guides/` | How to complete a specific task. State the prerequisites, show the steps and expected result, and link to the APIs used. |

Check `src/`, the package manifest, and relevant tests before describing current behavior. Consult the wiki for implementation contracts and design decisions. [Natural-JS v2 wiki](../wiki/v2/index.md)

## HTML and language

- Use a lowercase topic slug with hyphens. Append `_en_US.html` for the English source and `_ko_KR.html` for the Korean translation. Set `lang` to `en-US` or `ko-KR`.
- Update the English source first. Keep facts, examples, and conditions in sync across both pages. Preserve API names, commands, and code.
- Add each page to the corresponding language index. Link related pages in the same language and give the language switch a `hreflang` attribute for its target.
- Put the result or action first. Name the actor, state the applicable conditions, and use the same term for the same concept. Mark symbols and commands with `<code>` and multi-line examples with `<pre><code>`.

## Shared assets

Link the same stylesheet from each page. Resolve the path relative to the HTML file so it works when opened locally.

| HTML location | Stylesheet path |
| --- | --- |
| Directly under `docs/` | `assets/docs.css` |
| Directly under `docs/architecture/`, `docs/api/`, or `docs/guides/` | `../assets/docs.css` |

- Use `.docs-article` on `<main>` for a single-column page. For a page with a side index, place `.sidebar` and `<main>` inside `.layout`.
- Use `.chapter-section` for sections and `.visual` for diagrams. Keep common presentation in `docs/assets/docs.css`.
- Use the Pretendard variable web font defined by the shared stylesheet. Keep `docs/assets/fonts/PretendardVariable.woff2` with `docs/assets/fonts/OFL-Pretendard.txt`.

## Diagrams and checks

- Choose the diagram for the question. Process shows steps and owners, Sequence shows calls over time, Dependency shows module imports, and Layer Stack shows technology layers.
- Give each SVG a `viewBox`, an accessible name, and a short description. Keep labels readable on narrow screens. Put an explanation or text alternative next to the diagram.
- Open the HTML locally at desktop and mobile widths. Check its links, language switch, stylesheet, web font, and diagram labels in both languages.
- Run `npm run docs:check` for the wiki and its source references. Verify HTML links and assets in the browser.
