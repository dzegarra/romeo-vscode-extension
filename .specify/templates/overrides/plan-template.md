# Implementation Plan: [FEATURE]

**Branch**: `[###-feature-name]` | **Date**: [DATE] | **Spec**: [link]

**Input**: Feature specification from `/specs/[###-feature-name]/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

<!--
  PROJECT CONVENTIONS (this repository; they override the /speckit-plan workflow; keep this comment out of the finished plan)
  - Write plan.md only. No research.md, data-model.md, quickstart.md or contracts/: their content
    goes in the short sections below (Decisions, Data, Messages), and only when the feature has it.
  - Aim for 8 KB at most; if it ends up larger, say so, don't trim it unasked. Say each thing once; cite the spec (FR-003) instead of restating it.
-->

## Summary

[Extract from feature spec: primary requirement + technical approach from research]

## Technical Context

<!--
  ACTION REQUIRED: Replace the content in this section with the technical details
  for the project. The structure here is presented in advisory capacity to guide
  the iteration process.
-->

<!-- The shared stack is in docs/architecture.md; write here only what this feature adds or changes. -->

**Language/Version**: TypeScript 7 (strict); extension host on the Node of VS Code 1.95 (Node 20)

**Primary Dependencies**: VS Code API 1.95; webviews in React 18 with CSS Modules, Motion, lucide-react; no new runtime dependency without a reason in Decisions

**Storage**: memory caches in the stores; the disk cache (006/FR-005) only for answers that can no longer change; settings and webview state

**Testing**: Vitest 5: unit (Node) for `src/core`, stores and components; stories (every story in Chromium); browser (the webview pages); recorded fixtures of the four test projects

**Target Platform**: VS Code 1.95+ desktop, Azure DevOps Services

**Project Type**: VS Code extension (extension host + webviews)

**Performance Goals**: [requests per refresh and per hour for this feature, against the budget of 006]

**Constraints**: strict webview CSP; every request through `src/azdo/gateway.ts`; `src/core` imports neither `vscode` nor `src/azdo`; process-agnostic (no type, state or field names of one process)

**Scale/Scope**: [items, teams and projects this feature must handle]

## Constitution Check

_GATE: Must pass before the Decisions. Re-check after Data and Messages._

[Gates determined based on constitution file]

- IX UI: every UI row has a path and a reference; every new design is approved or has a blocking design task.

## Project Structure

### Documentation (this feature)

```text
specs/[###-feature]/
├── spec.md              # /speckit-specify
├── plan.md              # This file (/speckit-plan); the only file it writes
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

<!--
  List only the files this feature adds or changes, in the layout of docs/architecture.md
  (Modules). Tests sit next to their module (*.test.ts, *.browser.test.tsx, *.stories.tsx).
-->

```text
src/
├── azdo/endpoints/      # typed wrappers of the endpoints this feature reads or writes
├── core/<area>/         # the pure logic (no vscode, no azdo imports), with *.test.ts
├── store/               # state, caches, refresh cycle
├── commands/            # command handlers
├── views/               # webview hosts (shell, CSP, messages)
└── webview/
    ├── components/<Name>/   # <Name>.tsx, .module.css, README.md, <Name>.stories.tsx
    └── <view>/              # the page of the view
```

**Structure Decision**: [the modules this feature adds, and why they sit there]

**UI** (constitution VIII, IX; paths in docs/design-system.md): one row per component or screen this feature adds or changes. No UI: write "No UI".

| Component / screen | Path                        | Reference                                                         | States                             |
| ------------------ | --------------------------- | ----------------------------------------------------------------- | ---------------------------------- |
| [Name]             | new design / port / variant | [canvas board, old component + screenshot, or approved component] | [loading, empty, error, disabled…] |

## Decisions

<!-- Replaces research.md. One bullet per open question of the spec: the decision, why, and the alternative rejected, in one or two lines. Cite docs/azure-devops-api.md facts by id. -->

- [Decision]: [why]; rejected [alternative] because [reason]

## Data

<!-- Replaces data-model.md. Only the types this feature adds or changes, as a short list or a TypeScript sketch. Omit the section if none. -->

## Messages

<!-- Replaces contracts/. Only new webview ↔ host messages, commands or settings, one line each. Omit the section if none. -->

## Checks

<!-- Replaces quickstart.md. The manual checks of the finished feature on the test organization, at most 6 numbered lines. -->

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

| Violation                  | Why Needed         | Simpler Alternative Rejected Because |
| -------------------------- | ------------------ | ------------------------------------ |
| [e.g., 4th project]        | [current need]     | [why 3 projects insufficient]        |
| [e.g., Repository pattern] | [specific problem] | [why direct DB access insufficient]  |
