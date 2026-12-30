# Tasks: Release planner: move to another release and split

**Input**: [spec.md](spec.md), [plan.md](plan.md) (Decisions, Data, Messages). OLD = `vscode-azdo-workitems` (files in spec "Old files"). Tests: written or ported with their modules, on the four processes (constitution VI).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files). **[UI:new] / [UI:port] / [UI:variant]**: path from the plan's UI table.
- Every task ends with `npm run test:changed`, `npm run lint`, type check and `npx oxfmt` on changed files.

## Phase 1: Design (blocks all view code)

- [x] T001 [UI:new] Design with `/ui-design` (`ui-designer`, Opus; dark, 700 px) `TargetPicker`, `PartRow`, the move dialog and the split dialog, with every state of the plan's UI table and FR-017 (FR-002, FR-006, FR-010, FR-011); look in `baby-ui`, `shadcn`, `spectrum-ui` first; owner approves; record boards and canvas link here. Blocks T009, T010, T014.
  - Approved 2026-12-30: "Release planner · Target picker / Part row / Move dialog / Split dialog (041)", page Explorations, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL. Dialogs 640 px wide (new width token); the release shown is left out of the picker; "nothing to move" asks for no target; both pickers on baby-ui `combobox`. The first three boards are built and deleted (their stories are the reference); the split board stays until T014.

## Phase 2: Foundational (pure rules and the create call, both actions)

- [x] T002 [P] `createItem` in src/azdo/endpoints/wit.ts, through src/azdo/gateway.ts: POST of the type with its fields and several links (parent, Related) in one JSON patch, returning id and rev; Azure DevOps' message on failure (FR-009, FR-012). Test with recorded answers.
- [x] T003 [P] New src/core/planner/releaseTargets.ts: the iteration tree as rows with dates, "past", and which can be picked: not the release node or below, not a range's shown sprints, not their ancestors; export the "in the release shown" test (FR-002, FR-003). Tests: releases with sprints, sprints alone, none to pick.
- [x] T004 [P] New src/core/planner/releaseFamily.ts and releaseFixture.ts: `FamilyItem` and `PartCandidate` of plan Data, levels and state categories from the process, Removed ignored; candidates and suggested part (FR-003, FR-007, FR-008: Related link, else title ignoring case, spaces and one `[tag]`; a tie suggests none). Port from OLD `plannerRelease.ts`. Tests, a fixture per process.
- [x] T005 New src/core/planner/releaseMove.ts: one `planRelease(family, target, choices)` for move and split (a split is a Feature with ticked items), giving `ReleaseStep`s in FR-012's order, the lines and trees the dialogs show, warnings, "nothing to move", the write count and a signature (FR-004 to FR-006, FR-009 to FR-011, FR-013, spec Edge Cases). Port from OLD `plannerRelease.ts` and its tests. Depends on T003, T004.

## Phase 3: User Story 1 - Move a Feature or an Epic (P1) 🎯 MVP

**Goal**: menu, dialog with target and parts, one group of writes. **Independent Test**: spec US1.

- [x] T006 [US1] Dates of a move (FR-013, only with 033/FR-001 set): src/store/plannerStore.ts puts every dated sprint of the planner teams on the plan; src/store/plannerDates.ts gives what stays its derived dates with the moved items taken out of their parents; releaseMove.ts clears the movers' dates or sets the target sprint's (plan Decisions "Dates"). Tests. Depends on T005.
- [x] T007 [US1] New src/store/releaseMover.ts (open, target, confirm, cancel; port of OLD `plannerReleaseWriter.ts`): family read by level (an id that does not come back blocks), one candidates query, copy fields from `typeFields`, fresh re-plan against the signature (`changed`), refs resolved while writing, iteration and parent in one patch with `test /rev`, one group with each write recorded as answered, stop on failure, reload (FR-012, FR-014, FR-016, plan Decisions). `ChangeLine.created` in src/webview/plannerProtocol.ts, skipped by src/core/planner/undo.ts until T016. plannerWriter.ts lends patch, read and the busy flag. Tests. Depends on T002, T006.
- [x] T008 [US1] [UI:port] "Move to another release…": src/core/planner/releaseMenu.ts (context, `when`, parse, package.json entries, as people/assignMenu.ts), src/commands/plannerRelease.ts, card level and finished in src/webview/contextMenu.ts and components/PlanCardItem/, plan Messages in plannerProtocol.ts and src/views/plannerPanel.ts behind the lock, wiring in src/extension.ts (FR-001; locking closes the dialog). Reference: the Assign to… entry. Tests. Depends on T007. Self-check: ui-check (cards unchanged)
- [x] T009 [US1] [UI:new] Implement `TargetPicker` (iteration tree with dates and search, on baby-ui `combobox`) and `PartRow` ("joins #id title", "new copy" with editable title, "moves itself") in src/webview/components/TargetPicker/ and PartRow/, stories with generic data for every state, dark and light (FR-002, FR-006 to FR-009). Reference: T001's boards. Depends on T001, T003, T004. Self-check: ui-check
- [x] T010 [US1] [UI:variant] Port OLD `ReleaseMoveDialog.tsx` as src/webview/components/ReleaseMoveDialog/ with `Modal`, `TargetPicker`, `PartRow`; the page runs `planRelease` on each change; wire src/webview/planner/App.tsx and usePlannerWrite.ts (`releaseDialog`, `releaseParts`, "Moving · 7 of 19…" with Cancel, pending cards); stories in the folder and planner/Screens.stories.tsx (FR-002, FR-010, FR-012, FR-017). Reference: T001's board. Depends on T008, T009. Self-check: ui-check
- [x] T011 [US1] [UI:port] Created lines and the "Moved <title> to <target>" group in src/webview/components/ChangeLogPanel/ (FR-014). Reference: today's lines (their tokens; generalize the line label). Self-check: ui-check
- [x] T012 [US1] Edit in place: the "left" lists of specs/032-release-planner/spec.md and specs/033-feature-moves-dates/spec.md (move part), the table of specs/README.md, the move section of docs/guide/release-planner.md.

**Checkpoint**: plan Checks 1, 2, 5 and 6 pass (undo aside).

## Phase 4: User Story 2 - Split a Feature (P1)

**Goal**: tick the PBIs and Bugs that go to the Feature's part. **Independent Test**: spec US2.

- [ ] T013 [US2] "Split into another release…" on card-level cards only: releaseMenu.ts, commands/plannerRelease.ts, package.json, the split mode of releaseMover.ts and releaseMove.ts (`ticked`, group "Split <title> into <target>", first copy suggested on a second split) (FR-001, FR-009, FR-014). Tests. Depends on T008.
- [ ] T014 [US2] [UI:variant] Port OLD `SplitDialog.tsx` as src/webview/components/SplitDialog/: tick boxes, disabled rows with reason, two trees, red lines, summary with the process's level names, "Split" off with nothing ticked or no target, "Splitting · 3 of 6…"; wire App.tsx; stories (FR-011, FR-012, FR-017). Reference: T001's board. Depends on T001, T009, T013. Self-check: ui-check

**Checkpoint**: plan Check 3 (split part) passes.

## Phase 5: User Story 3 - Undo a move or a split (P1)

**Goal**: everything goes back; copies are set aside, never deleted. **Independent Test**: spec US3.

- [ ] T015 [P] [US3] Undo rules in src/core/planner/undo.ts and writes.ts: children go back first; a copy is set to its type's Removed state only with no children (links read fresh) and the create's revision, else kept with its reason (has children, changed, no Removed state); the group stays "partly applied" while a copy remains (FR-015, plan Decisions). Tests.
- [ ] T016 [US3] Undo of created lines in src/store/plannerWriter.ts: fresh reads, parents (033/FR-007) and dates back, conflicts left and named, Removed state from the process (API-PROC-5), never a delete (FR-015). Tests. Depends on T007, T015.
- [ ] T017 [US3] [UI:port] Copy lines in ChangeLogPanel/: set to Removed, or stays with its reason and a link (FR-015). Reference: today's lines. Depends on T011, T016. Self-check: ui-check
- [ ] T018 [US3] Split and Undo in docs/guide/release-planner.md; what is left of the 032/033 "left" lists and specs/README.md (spec Assumptions).

**Checkpoint**: plan Checks 3, 4 and 6 pass.

---

## Dependencies & Execution Order

- T001 → T009 → T010, T014. T003 + T004 → T005 → T006 → T007 → T008 → T010. T002 → T007.
- US2 (T013, T014) builds on US1; US3 (T015 to T018) needs US1's change group and covers US2's with no extra code.
- [P]: T002, T003, T004, and T015 once T007 is in.

## Implementation Strategy

US1 is the MVP, but nothing ships without US3: the branch is merged only after chat 2.

## Implement chats

- **Chat 1**: T001–T012 (design and US1): the foundation and the move share releaseMove.ts, releaseMover.ts and the dialog parts. T001 waits for the owner's approval; T002 to T007 need no design and can be delegated meanwhile. If it gets heavy, move T009–T012 to their own chat.
- **Chat 2**: T013–T018 (US2 and US3): small additions on the same files.

Each chat delegates to Sonnet sub-agents, runs `npm run check`, commits with its tasks ticked, and deletes from the canvas the boards of what it built (chat 1: picker, part row, move dialog; chat 2: split dialog).
