# Tasks: Release planner: creating sprints

**Input**: [spec.md](spec.md), [plan.md](plan.md). OLD = `vscode-azdo-workitems` (files in spec "Old files"). Tests: written or ported with their modules (plan Constitution VI).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files). **[UI:port] / [UI:variant]**: path from the plan's UI table.
- Every task ends with `npm run test:changed`, `npm run lint`, type check and `npx oxfmt` on changed files.

## Phase 1: Design (blocks all view code)

- [x] T001 [UI:variant] Design with `/ui-design` (`ui-designer`, Opus; dark, 700 px) the header button, the SprintDialog and the drag label, with every state of the plan's UI table (FR-001, FR-019); owner approves; record boards and canvas link here. Blocks T005, T006, T013. Approved 2026-12-30: "Create sprint button (040)", "Create sprints dialog (040)", "Drop that creates sprints (040)" on [Explorations](https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL#page-explorations).

## Phase 2: Foundational

- [x] T002 [P] Iteration calls in src/azdo/endpoints/wit.ts (`createIteration`, `readIteration`, `deleteIteration`, never `$reclassifyId`) and work.ts (`addTeamIteration`, `removeTeamIteration`), port of OLD `azdoSprints.ts`, errors by `typeKey` (API-TEAM-24/25, plan Decisions). Tests with recorded answers.

## Phase 3: User Story 1 - Create the next sprints of a cadence (P1) 🎯 MVP

**Goal**: button on every projected sprint, dialog, iterations created and added to the teams. **Independent Test**: spec US1.

- [x] T003 [P] [US1] Port OLD `plannerSprints.ts` as src/core/planner/sprintDrafts.ts: drafts per distinct last sprint, names, dates, existing iteration, warnings, blocks, summary, steps (FR-002 to FR-009, plan Data). Share `nextLabel` of cadences.ts, keeping leading zeros. Tests ported.
- [x] T004 [US1] New src/store/sprintCreator.ts (open, create; port of OLD `plannerSprintWriter.ts`), using plannerWriter.ts's busy flag and change log; `ChangeLine.sprint` in changes.ts, skipped by undo.ts; `forget` in teamStore.ts and the iteration tree in plannerStore.ts; messages in plannerProtocol.ts and views/plannerPanel.ts behind the lock; wiring in src/extension.ts (FR-010 to FR-012, FR-018, plan Messages). Tests. Depends on T002, T003.
- [x] T005 [US1] [UI:variant] `cellAction` and "creating" look in src/webview/components/BoardAxis/; "+" on hover on every projected sprint in src/webview/planner/board.ts and App.tsx, editing only, no layout change (FR-001). Reference: T001's board, OLD `PlannerAxis.tsx`, BoardAxis stories. Depends on T001, T004. Self-check: ui-check
- [x] T006 [US1] [UI:variant] Port OLD `SprintDialog.tsx` as src/webview/components/SprintDialog/ with `Modal`, `DateField`, `TextField`, `TeamBadge`; checks re-run on each change; wire App.tsx, usePlannerWrite.ts ("Creating sprints · 3 of 8…"); stories in Screens.stories.tsx and the folder (FR-002 to FR-011, FR-019). Reference: T001's board. Depends on T001, T004. Self-check: ui-check
- [x] T007 [US1] [UI:port] Sprint lines in src/webview/components/ChangeLogPanel/: created, added, partly applied, undone; one group title per creation (FR-012). Reference: today's capacity lines (their tokens, no new look; generalize the line label). Self-check: ui-check

**Checkpoint**: plan Checks 1, 3 (create part), 4 and 6 pass.

## Phase 4: User Story 2 - Undo created sprints safely (P1)

**Goal**: Undo deletes unused iterations and keeps used ones, saying why. **Independent Test**: spec US2.

- [x] T008 [P] [US2] New src/core/planner/sprintUndo.ts: delete, keep (with the reason line) or already gone, per iteration; newest first; reused ones only leave the teams; an unreadable check counts as used (FR-013, FR-014). Tests.
- [x] T009 [US2] `undo` in src/store/sprintCreator.ts: node read, WIQL `UNDER` count, each team's capacity, delete, then forget and reload; plannerWriter.ts routes groups with sprint lines to it (`owns`); changes.ts / undo.ts keep what stays "partly applied" (FR-013, FR-014, plan Decisions). Tests. Depends on T004, T008.
- [x] T010 [US2] Section on creating sprints and undoing them in docs/guide/release-planner.md.

**Checkpoint**: plan Checks 2 and 3 pass. US1 and US2 ship together (spec US2 "Why this priority").

## Phase 5: User Story 3 - Drop a card on a sprint that does not exist yet (P2)

**Goal**: the drop creates the missing sprints, then the move goes on. **Independent Test**: spec US3.

- [ ] T011 [US3] `needs: { cadence, starts }` (only the projected sprints the move lands in) in src/core/planner/drop.ts, featureShift.ts and multiMove.ts, after every other check; two cadences refuse; Capacity planner and parentDrop.ts keep today's text (FR-015, FR-017, plan Decisions). Tests.
- [ ] T012 [US3] Drop → creator → replay in src/store/plannerWriter.ts and sprintCreator.ts, views/plannerPanel.ts: `min` and `forMove` in `sprintDialog`; after a full creation re-plan on the created sprints (a Feature shift keeps N), else drop the move and say so; lock and cancel write nothing more (FR-016, US3 scenarios 1-2, plan Decisions). Tests. Depends on T011.
- [ ] T013 [US3] [UI:variant] "Drop to create <label>…" (each sprint named when several) in src/webview/components/DragLayer/ and src/webview/planner/usePlannerDrag.ts (item, Feature, several; not shown as refused); the dialog opened by a drop cannot leave out needed sprints (FR-015). Reference: T001's board, the approved drop label, look only: its "up to" wording is not used. Depends on T001, T012. Self-check: ui-check
- [ ] T014 [US3] Edit in place: specs/032-release-planner/spec.md (FR-012, US3 scenario 2), specs/033-feature-moves-dates/spec.md (FR-005, FR-010, "Left out here"), specs/README.md, the drop part of docs/guide/release-planner.md (spec Assumptions).

**Checkpoint**: plan Check 5 passes.

---

## Dependencies & Execution Order

- T001 → T005, T006, T013. T002 + T003 → T004 → T005, T006, T007, T009. T008 → T009 → T010.
- US3 (T011 → T012 → T013 → T014) needs US1; it does not need US2.
- T002, T003 and T008 are the [P] tasks: different files, no open dependency.

## Implementation Strategy

MVP is US1 with US2 (never create without a safe Undo). US3 follows.

## Implement chats

- **Chat 1**: T001–T010 (US1 + US2): they share sprintCreator.ts, the change log and the writer. T001 waits for the owner's approval first; T002, T003, T008 can be delegated meanwhile. If it gets heavy, move T008–T010 to their own chat, before any release.
- **Chat 2**: T011–T014 (US3): the drop rules and replay, on top of chat 1.

Each chat delegates to Sonnet sub-agents, runs `npm run check`, commits with its tasks ticked, and deletes from the canvas the boards of what it built (chat 1: button and dialog; chat 2: drag label).
