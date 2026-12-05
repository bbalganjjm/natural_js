---
type: Specification
title: Natural-JS project goals
description: Required feature migration, agent-readable ownership and evidence-based simplification guide Natural-JS development and maintenance.
tags: [project, goals, migration, maintenance]
sources:
  - id: roadmap
    resource: https://github.com/bbalganjjm/natural_js/blob/d57925ae61eee0b3cc0b3968e89607ec8307cd8b/docs/implementation/roadmap.md
    title: Migration goals, required scope and simplification decisions
    git_blob: 492b2e46db6a3c0635ebcf0bde7a8eef1adbc41d
  - id: contract
    resource: ni:///sha-256;IudVYURfywSBIHSLfL0D3SQZrrKHqjmzw7tcRK2K1-U
    archive_member: docs/implementation/m1-contract.md
    title: Authored HTML, explicit ownership and retained framework behavior
    git_blob: f39bdee758a2a474d6d63a81609570ba64490498
  - id: evaluation
    resource: ni:///sha-256;5ngPWIt9tz1WG_IaPBlD4kag4kR83Z4_DzHx9DGjZD4
    archive_member: docs/implementation/m8-plan.md
    title: Fixed coding-agent tasks and honest cost measurements
    git_blob: 46604dc4d380cb545a2d32c43995dd6bba22b36b
  - id: review
    resource: ni:///sha-256;8cEZNF53SxaXWnFodshiKXifmKHFA-CbF7TmA9Z2eEo
    archive_member: docs/implementation/m13-review-plan.md
    title: Whole-code review and unpublished development handoff
    git_blob: 54ba3dcd44d6b0d4b53b6d9e5fc567d07b239f80
  - id: owners
    resource: v2/architecture.md
    title: Implemented module boundaries and concrete responsibility sharing
    git_blob: 407972a4280869fdb5f35289145279796f1f1d4a
generated: { by: codex/gpt-6, at: 2026-12-05T10:33:35Z }
---

Natural-JS has three required outcomes: migrate the required 1.x capabilities to modern typed owners, make the UI framework understandable and maintainable by coding agents, and simplify its implementation without losing required behavior. These goals continue after the v2 migration; current stage numbers and test counts belong in work records.[^roadmap][^owners]

# Goals

| Goal | Required outcome | Evidence |
|---|---|---|
| Required feature migration | TypeScript-source, ESM and jQuery-free v2 preserves required v1 workflows, CVC, authored HTML/CSS, nested raw values, stable row identity and accessible interaction. Mandatory advanced Grid outcomes remain required. | Owning-stage contracts, executable workflow cases and the feature coverage ledger. |
| AI maintenance and extension | An agent can locate a contract, identify its owning code/types/callers, change the behavior and run its acceptance checks without reading the entire repository or reconstructing decisions from chat. | Source-linked wiki concepts, explicit module/lifetime boundaries and the fixed coding-agent tasks. |
| Evidence-based refactoring | Remove or merge unnecessary code, duplicated responsibilities and redundant public surface; rewrite required implementations for clarity and measured efficiency. | Reachability and compatibility checks, smallest complete changes, regressions and unchanged workload budgets. |

All three goals are required. A smaller implementation cannot trade away required behavior, and functional parity alone does not establish agent usability or a clear ownership structure.[^roadmap][^contract][^evaluation][^owners]

# Boundaries

Before classifying a feature or helper as unused, inspect direct and indirect callers, authored HTML declarations, configuration, types, dynamic rule dispatch and external usage contracts. Preserve framework-used formatter, validator, mask, date and byte behavior. Lack of a static call is insufficient evidence for removal.[^roadmap][^contract]

Deleting a public API or type, or changing its name, signature or meaning, follows the owning contract review and existing approval procedure independently of unused-code analysis. Reuse approvals already granted within scope; do not introduce a repeated permission gate.[^evaluation][^contract]

Only the exact O01-O05 losses in the [approved omission decision](governance/release-archive.md#omission-decision) are approved. Review any further supported capability loss together with its evidence, alternative and migration cost. Prefer native standards and private concrete owners over copied legacy machinery or public convenience wrappers.[^roadmap][^owners]

Preserve the v2 Apache-2.0 and historical v1 LGPL boundaries. Application code owns business policy and visual design. Do not turn the framework into an application configuration registry, a second data engine or an unrelated utility library.[^roadmap][^owners]

# Development acceptance

1. Resolve required functional coverage against actual source and executable cases, including cross-owner paths and explicitly approved exceptions.
2. Validate the exact source and package using the prescribed browser, consumer, accessibility, performance and documentation gates. Retain source/artifact/log identities, failures and unverified limits.
3. Complete the prescribed fixed coding-agent tasks under their authorized evaluation contract. Record correctness, retries, read files/bytes, changed scope and elapsed time separately from actual token telemetry; claim no unmeasured token or model improvement.
4. Complete M13's whole-code review, corrections and independent re-review with no unresolved confirmed Must fix or Should fix. Hand off an unpublished package, feature checklist, verification records and known limits for personal acceptance.[^review][^evaluation]

Personal acceptance is a user action. Registry publication, release tags and master/v1 transitions retain their separately requested and artifact-specific approval conditions. This document does not authorize them.[^roadmap][^review]

# Maintenance after migration

Begin with these goals, the relevant implemented contract and its source. Use a bounded work plan for multi-step changes; completed migration milestones remain history rather than a new checklist for every fix. Keep the same contract, ownership, accessibility, data-integrity and simplification rules.[^owners][^review]

For each fix or extension, identify affected callers/declarations/configuration, reproduce the problem or define acceptance, make the smallest complete correction and run the affected checks. Update the relevant wiki concept, links and knowledge log in the same task. Put the dated plan, execution/review record and raw evidence in docs/, and integrate lasting findings into the existing wiki topic instead of adding another task-summary page. See [Repository workflow](governance/repository-workflow.md).

# Related

Use [module boundaries](v2/architecture.md) for implementation ownership and [the package contract](v2/package.md) for public entries and installed-artifact checks. During the 2.0 migration, [the work plan](governance/release-archive.md#current) recorded the resume point and [the numbered continuation](governance/release-archive.md#remaining-work-plan) recorded dependencies and final gates.

[^roadmap]: Migration goals, required scope and simplification decisions
[^contract]: Authored HTML, explicit ownership and retained framework behavior
[^evaluation]: Fixed coding-agent tasks and honest cost measurements
[^review]: Whole-code review and unpublished development handoff
[^owners]: Implemented module boundaries and concrete responsibility sharing
