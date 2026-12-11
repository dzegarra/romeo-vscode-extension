# Tasks: Overlapping sprints

**Input**: `specs/046-overlapping-sprints/` (spec.md, plan.md). Branch: `045-shared-capacity` (owner's choice, see spec).

**Tests**: unit tests live with the logic tasks (constitution VI); stories with the UI tasks.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency)
- **[UI:new] / [UI:variant]**: task writes UI; the path comes from plan's UI table

## Phase 1: Setup / Foundational

None: no new dependency, no new request (FR-010).

---

## Phase 2: User Story 1 - The same sprint wins every time (P1) 🎯 MVP

**Goal**: stable order and winner; capacity matched by full path.

**Independent Test**: unit tests over all permutations of up to 4 sprints (SC-001); two sprints with the same leaf name keep their own capacity.

- [x] T001 [US1] In `src/core/planner/cadences.ts`, make `teamSprintsInOrder` sort by start, finish, then `path.toLowerCase()` with a plain `<` compare, keeping the trimming loop (FR-001/002, plan Decisions "Winner"). Add tests in the same folder: every permutation of up to 4 sprints gives the same result; same dates, partial, inside, 3 equal.
- [x] T002 [P] [US1] In `src/core/planner/people/personMeter.ts`, match capacity by `samePath(a.sprint, path)` instead of the leaf name; remove `sameSprint`; update callers in `src/extension.ts`, `assignMenu.ts`, `capacityBoard.ts` to pass the sprint `path` (FR-003). Test: capacity in "R1\Sprint 6" and "R2\Sprint 6" counts only for its own sprint.

**Checkpoint**: refreshing the Planner keeps the same sprint; Capacity bars show their own hours.

---

## Phase 3: User Story 2 - Tell the sprints apart (P1)

**Goal**: sprints with colliding leaf names get the shortest unique path suffix, joined with " / ".

**Independent Test**: unit tests on the labels (spec scenarios 1–5); two teams on "R1\Sprint 6" and "R2\Sprint 6" show two labelled brackets, or one bracket with a two-label tooltip when dates match.

- [x] T003 [US2] Create `src/core/sprints/sprintLabels.ts` with `uniqueSprintLabels(sprints: {path; name}[]): Map<string, string>` per plan Decisions "Labels" (keyed by lower-cased path, same path twice is one sprint, case-insensitive leaf, never longer than the full path) + unit tests for spec US2 scenarios 1, 2, 3, 5 and case.
- [x] T004 [US2] Planner and Capacity labels (depends on T003): in `src/core/planner/cadences.ts` and `model.ts`, compute the labels once per snapshot over every planner team's sprints in the release (before trimming), carry `label` on `TeamSprint`/lane sprints and use it in `CadenceSprint.names`; use the label in Capacity bars, `CapacityApplyDialog` and `ChangeLogPanel` texts (FR-004/005). Unit tests for the model.
- [x] T005 [P] [US2] Timeline labels (depends on T003): add `path` to `AxisIteration` and `IterationChoice` (`src/core/timeline/axis.ts`, `viewModel.ts`); `MergeSprint.label?` in `sprintMerge.ts`, tooltip names from `label ?? name`, `mergedLabel` stays on leaf names (FR-006); label brackets with `uniqueSprintLabels` over the dated chosen iterations. Tests: spec US2 scenarios 4, 5, merge setting off.
- [x] T006 [P] [US2] [UI:variant] Add a "colliding names" story to `TimelineAxis` and `PlannerAxis` in `src/webview/components/*/` (text only, look unchanged). Reference: their own stories. Self-check: ui-check

**Checkpoint**: SC-002 holds in Timeline, Planner and Capacity.

---

## Phase 4: User Story 3 - Know that a team's sprints overlap (P2)

**Goal**: one warning in the Planner and Capacity pages naming team, full paths, shared days and the sprint shown.

**Independent Test**: two sprints with the same dates show one notice; fixing the dates and refreshing removes it; stories cover every state at 300 px, both themes.

- [x] T007 [US3] In `src/core/planner/cadences.ts` add `SprintOverlap` and `teamOverlaps(team, sprints)` (plan Data and Decisions "Overlaps": FR-001 order, fold equal-dated runs, kinds same/partial/inside, planner teams in the release only, undated never part of one: FR-009); put `overlaps?` on `PlanSnapshot` in `src/webview/plannerProtocol.ts` and fill it in `src/store/plannerStore.ts`, where the snapshot is built (absent when none). Unit tests for the spec edge cases and scenario 4.
- [x] T008 [US3] [UI:new] Design "Sprint overlap warning" on the canvas with `/ui-design` (the `ui-designer` agent, Opus): Banner as a base; states one overlap, three in two teams, partial, long paths at 300 px, folded; dark only. Owner approves; record the board and canvas link here. **Blocks T009.** Approved 2026-12-12: board "Capacity planner · Iteration overlap warning (046)", page Capacity planner, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL. Own text says "Iteration" (paths unchanged); sentence form, list form for an overlap with a path over 40 characters; partial drawn from the calendar day after; muted "Fix the dates in Azure Boards, then refresh."
- [x] T009 [US3] [UI:new] Implement `SprintOverlapNotice` in `src/webview/components/SprintOverlapNotice/` (.tsx, .module.css, README.md, .stories.tsx) to match T008's board (depends on T007, T008). Reference: the T008 board; Banner. Information only, foldable (FR-008). Self-check: ui-check
- [x] T010 [US3] Show the notice in the Planner and Capacity pages under `src/webview/planner/`; fold state in the webview state for the session, keyed by the overlaps' text, shown again on a refresh that still finds them (plan Decisions "Fold state"). Test the keying.

**Checkpoint**: SC-003 holds; no notice when no overlap.

---

## Phase 5: Polish

- [ ] T011 Run the plan's Checks 1–6 on the test org (Scrum, then Basic, Agile, CMMI) and record the result here. Run `npm run check`; format with `npx oxfmt` on the changed files. 2026-12-12: `npm run check` passes (576 files). Checks 1–6 on the test org still to do in VS Code (owner).

---

## Dependencies & Execution Order

- US1 (T001, T002) has no dependency; T001 and T002 touch different files.
- US2: T003 first; T004 and T005 after it; T006 after T005.
- US3: T007 after T001 (same file, same order); T008 can start any time (needs only the spec); T009 needs T007 and T008; T010 needs T009 and T004's labels.

## Implementation Strategy

MVP is US1 (stable numbers, pure logic). Then US2 (labels), then US3 once the design is approved.

## Implement chats

- **Chat A**: T001–T006 (US1 + US2). One chat: both change the ordering, the labels and the same planner model files. Move T005 and T006 (Timeline) to their own chat if it gets heavy.
- **Chat B**: T007 and T008 (US3 logic, then design with `/ui-design`). Stops at the owner's approval of the board.
- **Chat C**: T009, T010, T011 (notice, wiring, checks, final `npm run check`).

Each chat delegates its tasks to Sonnet sub-agents and commits at its end, with the tasks ticked.
