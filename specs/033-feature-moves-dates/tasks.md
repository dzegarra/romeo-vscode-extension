# Tasks: Release planner, part 2 (Feature moves and dates)

**Input**: [spec.md](spec.md), [plan.md](plan.md). OLD = `vscode-azdo-workitems`. Tests: ported with their modules (FR-015), on the four processes' fixtures of 032.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files). **[UI:port]**: faithful port, no canvas round; reference is the old component.
- Every task ends with the checks (tests, `npm run lint`, type check, `npx oxfmt` on changed files).

## Phase 1: Setup

- [ ] T001 Verify the parent swap (one PATCH: `test /rev`, `remove /relations/{index}`, `add` `Hierarchy-Reverse`) on the five test projects, incl. the rev bump; record it in docs/azure-devops-api.md as API-WI-25 (plan Constitution V). Blocks T014.

## Phase 2: Foundational (dates in every move)

**⚠️ CRITICAL**: FR-003 puts date lines in every move, so the date model comes before the stories.

- [ ] T002 Add setting `romeo-azdo.planner.dateFields` `{ start, target }`, default `{}`, in package.json; read it in src/store/plannerStore.ts and add the fields to 032's batch fields when set; rebuild the model on change with no request (FR-001, FR-012).
- [ ] T003 [P] Port OLD `plannerDerivedDates` as src/core/planner/derivedDates.ts and add src/core/planner/dateFields.ts (field applies to a type only if the type lists it as `dateTime`): derived Start/Target by sprint days, `leftAlone` reasons, UTC-midnight compare (FR-001, FR-002, plan Decisions). Tests ported.
- [ ] T004 Store: children-read flags per Feature/Epic and a "read missing children" batch (≤ 200) in src/store/plannerStore.ts (FR-012, FR-013).
- [ ] T005 Date lines in 032's move: extend src/core/planner/move.ts, writes.ts, undo.ts and the MoveDialog (old → new / unchanged / left alone) for the Features and Epics a move leaves and joins; the writer reads missing children first (FR-003, FR-011). Reference: OLD `MoveDialog` part A. Self-check: ui-check. [UI:port]

**Checkpoint**: with `dateFields` empty nothing changes (SC-002); with it set, a 032 move shows and writes the date lines.

## Phase 3: User Story 1 - Drag a Feature along its lane (P1) 🎯 MVP

**Goal**: shift a Feature's unstarted PBIs and Bugs of one lane by N sprints. **Independent Test**: spec US1.

- [ ] T006 [P] [US1] Port OLD `plannerFeatureMove` as src/core/planner/featureShift.ts: shift by N of the lane team's sprints, Proposed Tasks, staying list, refusals (projected sprint, past last created, nothing to shift) (FR-005, FR-006). Tests ported.
- [ ] T007 [US1] Plan kind `dropFeature` in src/core/planner/drop.ts, writes.ts, undo.ts, src/store/plannerWriter.ts and src/views/plannerPanel.ts: host re-plans and re-checks, one group, date lines (FR-003, FR-011, FR-013).
- [ ] T008 [US1] [UI:port] Feature drag in src/webview/planner/usePlannerDrag.ts and DragLayer: grab sprint, target sprint highlight per lane and header row, dashed stretched box, refusal reason while dragging; dialog lines in MoveDialog. Reference: OLD `usePlannerDrag`, `DragLayer`. Stories for allowed and refused. Self-check: ui-check

**Checkpoint**: plan Check 1 passes.

## Phase 4: User Story 2 - Feature and Epic dates follow their PBIs (P2)

**Goal**: Sync dates bar and writes. **Independent Test**: spec US2.

- [ ] T009 [P] [US2] Port OLD `plannerSync` as src/core/planner/sync.ts: mismatches by day on load (complete items only), the sync plan, "same list" check (FR-004). Tests ported.
- [ ] T010 [US2] Writer and panel: `syncDates`, `confirmSync`, `cancelSync`, `dateMismatches`, `writeProgress {done, total}`; fresh read in batches, re-plan on confirm, one PATCH per item, Cancel between items leaves an undoable partial group (FR-004, FR-011, FR-013) in src/store/plannerWriter.ts, src/views/plannerPanel.ts.
- [ ] T011 [P] [US2] [UI:port] SyncBar and SyncDialog in src/webview/components/ (new), wired in src/webview/planner/App.tsx: shown only unlocked with `dateFields` set; "Show them", "Sync dates", progress, cancelled, changed-since re-plan. Reference: OLD `SyncBar`, `SyncDialog`. Stories for every state. Self-check: ui-check
- [ ] T012 [US2] Options panel note "<Type> has no <field>" for a type without the named field (spec edge case, plan Decisions).

**Checkpoint**: plan Check 2 passes.

## Phase 5: User Story 3 - Drop a PBI onto a Feature (P2)

**Goal**: new parent, and team and sprint in another lane. **Independent Test**: spec US3.

- [ ] T013 [P] [US3] Port OLD `plannerParentDrop` as src/core/planner/parentDrop.ts: new parent, other lane's team field value (owned, else default, none → refused) and the sprint holding the start day of the current one, Tasks (FR-007, FR-008). Tests ported, incl. a type that cannot be a parent.
- [ ] T014 [US3] Plan kind `dropOnFeature` in drop.ts, writes.ts, undo.ts, plannerWriter.ts, plannerPanel.ts: fresh read, one PATCH per item with the T001 swap, Undo resolves the old parent against a fresh read (FR-007, FR-011, FR-013). Depends on T001.
- [ ] T015 [US3] [UI:port] Feature card as drop target in PlanCard and usePlannerDrag: outline, "Parent: #id title" / "· to <team>" / refusal label, own Feature card in own lane is no target; parent and team lines in MoveDialog. Reference: OLD `PlanCard`, `DragLayer`. Self-check: ui-check

**Checkpoint**: plan Check 3 passes.

## Phase 6: User Story 4 - Pick several cards and move them together (P3)

**Goal**: pick with Shift + click, move all to each team's sprint on the drop day. **Independent Test**: spec US4.

- [ ] T016 [P] [US4] Port OLD `plannerPicks` and `plannerMultiMove` as src/core/planner/picks.ts and multiMove.ts: pick/clear/keep on reload; each item to its team's sprint on the drop day, stays if there, all-or-none refusal (FR-009, FR-010). Tests ported.
- [ ] T017 [US4] Plan kinds `dropSeveral` and several-on-Feature in drop.ts, writes.ts, undo.ts, plannerWriter.ts, plannerPanel.ts: always the dialog, one group, FR-007/008 per item (FR-010, FR-011, FR-013).
- [ ] T018 [US4] [UI:port] Picks in src/webview/planner/ (App.tsx Esc and empty-board clear, usePlannerDrag, PlanCardItem ring, DragLayer "+N" and dashed places, highlight per involved lane and header row, MoveDialog several-items lines). Reference: OLD `usePlannerPicks`, `PlanCardItem`, `DragLayer`. Self-check: ui-check

**Checkpoint**: plan Check 4 passes.

## Phase 7: Polish

- [ ] T019 [P] Update docs/guide/release-planner.md (setting, Feature drag, Sync, drop on Feature, picks) and specs/README.md status.
- [ ] T020 Run plan Checks 1–5 on the test organization (incl. Basic, Agile, CMMI, inherited); `npm run check`; `noProcessNames` test covers the new modules (SC-006).

## Dependencies & Execution Order

Setup → Foundational → stories. US1, US2 and US3 are independent after Phase 2 (T014 needs T001). US4 needs US3's drop plan (T014) for the "on a Feature" case. Polish last.

## Implementation Strategy

MVP = Phase 2 + US1. Then US2, US3, US4 in that order.

## Implement chats

- **Chat A**: T001–T005 and T009–T012 (Setup, Foundational, US2): one date model, same store and writer files.
- **Chat B**: T006–T008 (US1): the drag hook and DragLayer, independent of A's UI once T005 is in.
- **Chat C**: T013–T018 (US3 and US4): both extend `drop.ts` and the drag hook; US4 reuses US3's plan. Polish (T019, T020) at the end of chat C.
- If C gets heavy, move US4 (T016–T018) and Polish to a fourth chat.

Each chat delegates its tasks to Sonnet sub-agents and commits at its end, with the tasks ticked.
