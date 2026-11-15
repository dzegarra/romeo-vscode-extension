# Implementation Plan: Pull requests waiting for my review (read slice for 010)

**Branch**: `009-reviews` | **Date**: 2026-11-15 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/009-reviews/spec.md`, limited to what 010 consumes (specs/010-sidebar/tasks.md T040).

## Summary

The **read slice** of 009: the pull requests waiting for the user's review, as the `ReviewFacts` input of [specs/010-sidebar/contracts/inputs.md](../010-sidebar/contracts/inputs.md) §4: story 1, scenarios 1–3.

Out of this plan: scenario 4 ("updated since your vote", research R3), reviews through a group (the spec's open question, research R4), stories 2–3 (review, vote, history) and the view (010's PRs tab).

The approach: no request of its own. The reviews are picked from the project's active list that 008's store reads each cycle (008 research R2); 008's store also reads their threads (publication time) because 009 tells it which PRs to keep fresh. A pure module filters and orders them and counts the waiting time in the team's working days.

## Technical Context

**Language/Version**: TypeScript 7 (strict); extension host on the Node of VS Code 1.95 (Node 20)

**Primary Dependencies**: VS Code API 1.95. No new dependency.

**Storage**: none of its own (008's store holds the list and the details).

**Testing**: Vitest 5, unit: `core/reviews/*` on the recorded seed of the five projects (the second identity's PRs naming the user as required and optional reviewer, 010 T035).

**Target Platform**: VS Code 1.95+ desktop, Azure DevOps Services

**Project Type**: VS Code extension (extension host)

**Performance Goals**: **0 requests** of its own per cycle: the active list is 008's (SC-001 met with one request per project shared by 008 and 009). Threads of a listed PR: read by 008's store once per change (FR-002).

**Constraints**: `src/core` imports neither `vscode` nor `src/azdo`; working days are the team's (003), no personal setting (FR-003).

**Scale/Scope**: up to 100 reviews per project.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design: still passes._

| Principle                                    | How the plan meets it                                                                                                                                                                      | Status |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| I. Any process, no configuration             | No process data involved; working days come from the team (003).                                                                                                                           | Pass   |
| II. Unknown means silent                     | A failed or unknown list gives `failed` / `unknown` reviews (never an empty "nothing waits"); group reviews and "updated since your vote" are left out until verified rather than guessed. | Pass   |
| III. Read first, write on purpose            | Read only.                                                                                                                                                                                 | Pass   |
| IV. A small request budget                   | 0 requests of its own (shared list).                                                                                                                                                       | Pass   |
| V. Verified facts only                       | API-PR-2 (votes, groups), API-PR-4 (threads), API-PR-7, API-PR-9 (`reviewerId` and the list's reviewers), seeded on 2026-11-15.                                                            | Pass   |
| VI. Pure logic, tested on the four processes | `core/reviews/` tested on the recorded seed of the five projects.                                                                                                                          | Pass   |
| VII. Secrets stay secret                     | Nothing beyond the gateway.                                                                                                                                                                | Pass   |
| VIII. Specs first, design first              | No view in this slice.                                                                                                                                                                     | Pass   |

## Project Structure

```text
specs/009-reviews/
├── spec.md
├── plan.md
├── research.md          # R1–R4
├── data-model.md
├── quickstart.md
└── contracts/review-facts.md
```

```text
src/
├── core/reviews/
│   ├── reviews.ts          # NEW: which PRs wait for me, their order (story 1)
│   └── waiting.ts          # NEW: working days since publication (FR-003)
└── store/pullRequestStore.ts   # CHANGED: watch(predicate) so 009's PRs get their details in the same cycle
```

**Structure Decision**: no store of its own: a store would only copy 008's list. `core/reviews/` holds 009's rules, and the extension computes `ReviewFacts` from 008's store after each refresh (010 T041).

## Complexity Tracking

No violations to justify.
