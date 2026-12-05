# Changelog

## 2.0.0 (unpublished)

- Prepared the stable local package from the same RC source and public exports. See the [migration guide](README.md#migrate-from-1x) for installation and upgrade steps.

## 2.0.0-rc.0 (unpublished)

- Added the verified local release path for the ESM package. The [migration guide](README.md#migrate-from-1x) describes the 1.x transition and links the local build instructions.
- The legacy surface audit and comparative binding benchmark read their inputs from the preserved 1.x Git commit.

## 2.0.0-beta.0 (unpublished candidate)

- Rebuilt Natural-JS from strict TypeScript as an ESM package with five explicit entry points: root, page, data, UI, and communication.
- Kept CVC page lifecycles and attached Form, List, Grid, Select, Pagination, Popup, and Tabs behavior to authored HTML and CSS. Buttons and plain dialogs use native HTML.
- Added nested row-local Select binding, stable row identity and change tracking, scoped lifecycle cleanup, and accessible keyboard/focus behavior.
- Retained framework-reachable Form formatter and validator rules. Removed the unused public `Rule` type alias; no formatter or validator runtime was removed.
- Removed jQuery and legacy convenience utilities from the 2.0 artifact. Preserved the 1.x LGPL source and documentation under `v1/` without changing them.
- Added fixed-artifact JavaScript, TypeScript, and browser consumer checks and M9 accessibility review. Safari is outside the initial 2.0 browser support scope; Playwright WebKit remains engine-only evidence.

This beta candidate is unpublished. See [migration and candidate testing](README.md#migrate-from-1x) for the migration starting point and personal testing sequence.
