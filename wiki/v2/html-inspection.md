---
type: API Reference
title: createHtmlInspector
description: Report ordered findings on HTML source and optionally block a fetched CVC view.
tags: [cvc, html, migration, typescript]
status: draft
symbols: [createHtmlInspector]
sources:
  - id: inspection
    resource: ../../src/page/html-inspection.ts
    symbol: createHtmlInspector
    title: HTML inspection options, custom rules and diagnostic delivery
    git_blob: 1800c7e9e5bc4c1e8504af5a439d2089350de55a
    symbol_sha1: 1d87e1e191f3
  - id: migration-rules
    resource: ../../src/page/html-inspection.ts
    title: Inline script scanning and lexical migration rules
    git_blob: 1800c7e9e5bc4c1e8504af5a439d2089350de55a
  - id: runtime
    resource: ../../src/page/runtime.ts
    title: Fetched CVC view loading, cancellation and executable markup checks
    git_blob: de5cbd83c9a663d443beff1ca60fcef8bb2a1247
  - id: reporting
    resource: ../../tests/browser/runtime-inspection.spec.ts
    title: Localized native console reports with the original URL and line
    git_blob: 28a260ca17ddf103b58f6493624fbd239661a448
generated: { by: codex/gpt-6.2-sol, at: 2026-11-29T06:37:33Z }
verified:
  - { by: codex/gpt-6.2-sol, at: 2026-11-29T06:37:33Z }
---

`createHtmlInspector()` prepares a reusable function for reporting on unmodified HTML text. Call it directly or pass it to `PageDefinition.inspectHtml` for checks before CVC parses a fetched view.[^inspection][^runtime]

# Summary

| Symbol | Signature | Returns |
|---|---|---|
| `createHtmlInspector` | `createHtmlInspector({ rules?, exclude?, onFinding?, abortOnError? } = {})` | `(source) => Promise<readonly Finding[]>` |

Import the factory from `@bbalganjjm/natural_js/page`. TypeScript infers the source, custom rule, reporter and finding types from the factory call.[^inspection]

# Options

| Key | Type | Default and behavior |
|---|---|---|
| `rules` | Readonly array of built-in names or `{ name, run }` | Runs `unscoped-query` then `direct-value-write` when omitted. Pass `[]` to run zero rules. Each name must be unique and nonblank. |
| `exclude` | Readonly array of nonempty strings | Empty. Skip a finding if its extracted text contains a listed fragment, with case-sensitive matching. |
| `onFinding` | `(finding) => void \| Promise<void>` | Optional. Report each admitted finding in order, awaiting each callback. |
| `abortOnError` | `boolean` | `false`. With `true`, reject after reporting the first `Blocker` or `Critical` finding. |

The factory captures its configuration, including custom rule names and `run` references. Each call uses separate diagnostic state.[^inspection]

# Functions

Call the configured inspector with `{ html: string, url?: string | URL, signal?: AbortSignal }`. A custom `run(source, report)` receives a frozen `{ html, url, signal, exclude }`. A URL object becomes its `href` string. `exclude` is the frozen captured array. A rule can return `void` or a promise and can report against the entire HTML source.[^inspection]

`report({ severity, message, offset, length? })` requires one of `Blocker`, `Critical`, `Major` or `Minor`, a nonblank message and a zero-based UTF-16 offset. `length` optionally gives the exact excerpt length in code units. The omitted length excerpts from the offset to the end of the current line. Findings contain frozen `{ rule, severity, message, line, text, url }` objects. `line` starts at 1 and recognizes LF, CR and CRLF.[^inspection]

Rules run in configured order. Findings within a custom rule follow its reporting order. After all rules finish, the inspector delivers findings to `onFinding` in that order. Strict mode delivers the blocking finding and rejects with `HTML_INSPECTION_BLOCKED`, including that finding in `detail.finding`. Later findings do not reach `onFinding`. A successful call returns a frozen array even when `onFinding` is omitted.[^inspection]

| Error | Cause |
|---|---|
| `HTML_INSPECTION_OPTIONS` | Invalid factory options or duplicate rule names. The factory throws synchronously. |
| `HTML_INSPECTION_SOURCE` | Missing HTML text or an invalid source URL value type. |
| `HTML_INSPECTION_RULE` | A rule throws or reports an invalid diagnostic. |
| `HTML_INSPECTION_REPORT` | `onFinding` throws or rejects. |
| `AbortError` | The signal aborts. Calls reject while pending, and later reports from closed rule callbacks are ignored. |

# Rule catalog

| Rule | Severity | Lexical check |
|---|---|---|
| `unscoped-query` | `Critical` | Finds direct `$()` or `N()` calls starting with a quoted selector and no explicit scope argument. Skips HTML creation, `html` and `body`, and known Natural-JS component chains. |
| `direct-value-write` | `Major` | Finds a nonempty `.val(...)` setter immediately after a direct `$()` or `N()` call. |

The built-ins scan inline scripts outside HTML template contents. They recognize an absent or empty type, `module`, and common JavaScript and ECMAScript MIME type spellings. They skip external scripts and HTML comments. They use lexical patterns for migration feedback. Aliases, application-specific selectors and syntax-aware checks need an explicit application rule.[^migration-rules]

To localize a report, use `onFinding` with the current page locale and a catalog keyed by `finding.rule`. Format the report from the finding's severity, URL, line and excerpt. A reporter may route `Blocker` and `Critical` to `console.error`, `Major` to `console.warn` and `Minor` to `console.log`. Map returned findings to copies if the application also needs localized structured data.[^inspection][^reporting]

# Pitfalls

When passed to CVC, the inspector receives the exact fetched text, original request URL and generation signal. It runs after the loader and before parsing. Its return value is diagnostic data. CVC still rejects executable markup, even inside nested templates, and performs its ordinary root and ID checks. Move executable controllers to explicit ESM modules and use their source maps for browser debugging.[^runtime]

A canceled rule or reporter with its own async work should observe `source.signal` or the signal available in its closure. Cancellation rejects the inspector and prevents later delivery. It cannot undo a callback that already started.[^inspection]

# Examples

```ts
import { createHtmlInspector } from "@bbalganjjm/natural_js/page";

const inspectHtml = createHtmlInspector({
  rules: ["unscoped-query", {
    name: "temporary-marker",
    run({ html }, report) {
      const offset = html.indexOf("data-temporary");
      if (offset >= 0) report({ severity: "Minor", message: "Remove the temporary marker.", offset, length: 14 });
    }
  }],
  exclude: ["#knownLegacyRoot"],
  onFinding: finding => console.warn(finding)
});

await inspectHtml({ html: '<main data-temporary></main>', url: "/orders.html" });
```

# Related

[CVC page runtime](page.md) explains fetched and local view lifetimes. The [migration guide](migration.md) maps legacy diagnostics, scoped selectors and typed filters.

[^inspection]: Configured inspector, rule and reporting lifecycle
[^migration-rules]: Inline source detection and lexical migration diagnostics
[^runtime]: Exact source attribution, cancellation and inert CVC HTML insertion
[^reporting]: Localized console severity and original source coordinates
