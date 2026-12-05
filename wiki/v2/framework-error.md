---
type: API Reference
title: FrameworkError
description: Shared 2.0 error with a stable code, API name, message, cause, and optional detail.
tags: [core, error, typescript]
status: draft
symbols: [FrameworkError]
sources:
  - id: entry
    resource: ../../src/index.ts
    title: Public package entry
    git_blob: d99a783055cf6bea9b6e15ca591c370ff514cec9
  - id: error
    resource: ../../src/internal/framework-error.ts
    title: FrameworkError implementation
    git_blob: 6930da1fbcfd71733a45dab22a51aec784cafe7f
generated: { by: codex/gpt-6.2-sol, at: 2026-12-04T02:11:26Z }
verified:
  - { by: codex-demo/gpt-6.2-sol, at: 2026-12-04T02:11:26Z }
---

Import `FrameworkError` from the package root. The page runner, row store, communicator and UI owners use it for coded failures. Diagnose an operation by `api` and `code`, and use its message, cause and detail for context.[^entry][^error]

# Summary

| Symbol | Signature | Returns |
|---|---|---|
| `FrameworkError` | `new FrameworkError({ code, api, message, cause?, detail? })` | `Error` with public `code`, `api`, `cause`, and `detail` |

# Constructor

## `new FrameworkError(options)`

The constructor requires nonblank `code`, `api`, and `message` strings. A missing required value throws `TypeError`. It sets `name` to `FrameworkError` and passes `cause` through the standard `Error` cause option.[^error]

# Options

| Key | Type | Required | Meaning |
|---|---|---|---|
| `code` | `string` | Yes | Stable short failure identifier. |
| `api` | `string` | Yes | Public operation that failed. |
| `message` | `string` | Yes | Concise explanation for diagnosis. |
| `cause` | `unknown` | No | Original error without wrapping away its identity. |
| `detail` | `Readonly<Record<string, unknown>>` | No | Field, rule, root, or other correction context. |

# Pitfalls

Page and request cancellation uses `AbortError`. For validation failures returned in `ValidationResult`, read `issues` and keep the coded exception path for operation failures. The owning contract documents its error codes and which callback failures propagate.[^error]

# Examples

```ts
import { FrameworkError } from "@bbalganjjm/natural_js";

throw new FrameworkError({
  code: "INVALID_EMPLOYEE",
  api: "saveEmployee",
  message: "The employee name is required.",
  detail: { field: "profile.name" }
});
```

# Related

[Package and installation](package.md) lists the five public entries. See [page](page.md#pitfalls), [communication](comm.md#pitfalls), and [rule contracts](rules.md) for the error and validation paths.

[^entry]: Public package entry
[^error]: FrameworkError implementation
