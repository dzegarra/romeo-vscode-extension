---
description: "Tasks of 009, read slice: the ReviewFacts that 010 consumes"
---

# Tasks: Pull requests waiting for my review (read slice)

**Input**: [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/review-facts.md](contracts/review-facts.md), [quickstart.md](quickstart.md), [spec.md](spec.md)

**Scope**: story 1, scenarios 1–3. Scenario 4, group reviews, stories 2–3 and the view are not in these tasks (plan, Summary).

**Tests**: included (constitution VI). A test task comes before its implementation and must fail first.

## Phase 1: Foundational

- [x] T001 Change `src/store/pullRequestStore.ts` (008): `watch(predicate)` takes `(pr: PullRequestAnswer, meId: string) => boolean` instead of keys, and `refresh` keeps the details of the active PRs it matches fresh in the same cycle. Update the "009" test of `src/store/pullRequestStore.test.ts` and 008's contracts/pull-request-facts.md.

## Phase 2: User Story 1 - What waits for my review (P1)

**Goal**: `ReviewFacts.waiting`, filtered and ordered (data-model.md).

**Independent Test**: on each seeded project's recorded active PRs, the two PRs of the second identity are listed, required first; nothing of mine; no draft.

- [x] T002 [P] [US1] Test `src/core/reviews/reviews.test.ts` on the recorded seed of the five projects: `isWaitingForMe` (my vote 0, not mine, not draft, not declined; a -5 vote not listed, research R3; a group reviewer entry not listed, R4); `reviewFacts(active, meId, factOf)` gives `known` with `sidebar/<R1>-review-required` (order 0, required) then `-review-optional` (order 1); `failed` and `unknown` lists pass through; ties by publication then id.
- [x] T003 [US1] Implement `src/core/reviews/reviews.ts` (T002).
- [x] T004 [P] [US1] Test `src/core/reviews/waiting.test.ts`: `workingDaysWaited(publishedAt, today, workingDays)`: 0 on the day of publication; a Friday PR seen on Monday with Monday–Friday working days waits 1; a weekend-free team counts every day; a publication time in UTC that is another local day is counted by its date (`YYYY-MM-DD`).
- [x] T005 [US1] Implement `src/core/reviews/waiting.ts` (T004), reusing `workingDaysLeft` of `src/core/sprints/workingDays.ts`.

## Phase 3: Polish

- [x] T006 [P] Update `docs/architecture.md` Modules (`core/reviews/`) and `specs/README.md` (009's read slice).
- [x] T007 Run every check.
