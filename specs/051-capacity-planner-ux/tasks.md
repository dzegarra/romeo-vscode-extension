# Tasks: Capacity planner UX

**Input**: `/specs/051-capacity-planner-ux/` (spec.md, plan.md). Tests: unit tests only for the pure helpers named in plan Project Structure (VI); stories for the UI states of FR-015.

## Format: `[ID] [P?] [Story] [UI:…] Description`

- **[P]**: can run in parallel (different files, no dependency)
- UI tasks: `[UI:variant]` (all four components are approved ones). Each design task blocks its implementation task. Every UI implementation task ends with "Self-check: ui-check"
- Cite the spec and plan (FR-003, plan Decisions) instead of restating them

## Phase 1: Setup

No setup: the stack and the files exist (plan Structure Decision).

## Phase 2: Foundational

**Purpose**: the fold options that US1 and US2 both read.

- [x] T001 Add `foldedActivities` / `foldedPeople` to `PlannerOptions` in src/store/plannerStore.ts (kept in workspace storage like `grouping`) and to the `setOptions` validation in src/webview/plannerProtocol.ts (string lists, ≤ 500 keys each; plan Decisions "Fold storage"). Unit test the validation.

**Checkpoint**: options round-trip host ↔ page.

---

## Phase 3: User Story 1 - Fold activities By team (P1) 🎯 MVP

**Goal**: fold an activity group By team; remembered (FR-001, FR-003, FR-004).

**Independent Test**: spec US1.

- [x] T002 [US1] [UI:variant] Design `PeopleBoard` on the canvas with `/ui-design` (board "Capacity planner · teams and folds", dark, 300 px): fold toggle on group and section headers (US1, US2), team column and where the old header row's sprint info goes (US4), states of plan UI table. Owner approves; record the board link here. Blocks T003, T005, T007, T008. Approved 2026-12-14: folded into the boards "Capacity planner · By team" and "Capacity planner · By person, Off, pieces" on the Capacity planner page, note "approved-051-teams-folds" (https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL).
- [x] T003 [US1] [UI:variant] Fold toggle on activity group headers in src/webview/components/PeopleBoard/ and `PeopleGroupModel.folded`/`onToggle` (reuse `LaneLabel`'s `onToggle`/`folded`); folded groups render only their header, lanes not built (plan "Fold vs open row"). Stories: folded/unfolded activity. Reference: T002's board. Self-check: ui-check
- [x] T004 [US1] Feed folds into src/webview/planner/capacityBoard.ts (`folded` input, keys `team|activity`, stale keys ignored, "No activity" group included, group with no lanes gets no toggle) and wire the toggle and `setOptions` in src/webview/planner/CapacityPlanner.tsx. Fold-all and "open row" stay cards-only (FR-004). Unit test the board model.

**Checkpoint**: US1 works and survives a restart.

---

## Phase 4: User Story 2 - Fold people By person (P1)

**Goal**: fold a person's row By person; remembered (FR-002).

**Independent Test**: spec US2.

- [x] T005 [US2] [UI:variant] Fold toggle on person section headers in src/webview/components/PeopleBoard/ (Unassigned keeps its Show/Hide). Stories: folded person. Reference: T002's board. Self-check: ui-check
- [x] T006 [US2] In src/webview/planner/capacityBoard.ts and CapacityPlanner.tsx: By person `folded` from `foldedPeople`; a folded person's row keeps its meters, lanes are not built (no drop target). Folds are per view (Assumptions). Unit test.

**Checkpoint**: US1 and US2 independent; By team unaffected by By person folds.

---

## Phase 5: User Story 3 - Green when the work fits (P2)

**Goal**: green count By person (FR-005).

**Independent Test**: spec US3.

- [x] T007 [US3] [UI:variant] Design `LoadMeter` `fits` tone on the canvas with `/ui-design` (board "LoadMeter · fits": fits, over, nothing planned, past, estimated, no room). Owner approves; record the board link here. Blocks T009. Approved 2026-12-14: folded into the board "Capacity planner · By person, Off, pieces" on the Capacity planner page, note "approved-051-loadmeter-tones" (https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL). Count on the total vs capacity: red over (every meter, By team too); By person only, green below (0 included), orange (`--warning`) equal; 0/0 grey; never for past, estimated, `neverOver`, no room.
- [x] T008 [P] [US3] `capacityTone(model)` (plan Decisions "Green rule") as a pure helper with unit tests (0, below, = capacity, over with done, past, estimated, capacity 0, `neverOver`); set `tone` on By person meters (person pieces and their team lanes) in src/webview/planner/capacityBoard.ts.
- [x] T009 [US3] [UI:variant] `fits`/`full` tones in src/webview/components/LoadMeter/ (`--success` / `--warning` count) and over on the total in every view; edit 035/FR-004 to match. Stories for every state of T007. Reference: T007's board. Self-check: ui-check

**Checkpoint**: By person colours as SC-002.

---

## Phase 6: User Story 4 - Teams in the first column By team (P2)

**Goal**: team cell in a first column (FR-006).

**Independent Test**: spec US4.

- [x] T010 [US4] Add `TEAM_COL_W` to src/core/planner/geometry.ts and the team-column model in src/webview/planner/capacityBoard.ts (each `section` group becomes a cell spanning its following groups; sprint info data kept in the model). Capacity Off: the cell spans the people. Unit test.
- [x] T011 [US4] [UI:variant] `teamColumn` mode in src/webview/components/PeopleBoard/: sticky cell (left and top), badge, name, people count, sprint info where T002's board puts it (team sprint name, days left, people popup with Add). Stories: tall team, capacity Off, loading, empty. Reference: T002's board and the Release planner's `TeamsBoard`. Self-check: ui-check

**Checkpoint**: By team has no header rows.

---

## Phase 7: User Story 5 - Open at today (P2)

**Goal**: both views open with today in view (FR-007, FR-008).

**Independent Test**: spec US5.

- [x] T012 [P] [US5] `todayLeft({today, from, pxPerWeek, labelW, viewW})` in src/core/planner/scrollToday.ts with unit tests (today inside, before start, after end → no scroll).
- [x] T013 [US5] In src/webview/planner/CapacityPlanner.tsx: save `left.board` / `left.members` in `useVsCodeState`; on the first show of each apply `todayLeft` (board 90 px/week from `axisDates.start`, Members 80 px/week from `model.from`), afterwards the saved value (plan Decisions "Scroll").

**Checkpoint**: SC-003.

---

## Phase 8: User Story 6 - Members capacity written at once, with Changes (P1)

**Goal**: edits written after a pause, listed in Changes, undoable (FR-009–FR-014, FR-016).

**Independent Test**: spec US6.

- [x] T014 [US6] [UI:variant] Design `CapacityHeader` (Changes button, no Apply/Discard) and `SharedCapacity` (locked, writing, not saved + Retry, conflict, days-off warning with Copy) on the canvas with `/ui-design` (boards "Capacity header · Changes", "Members capacity · live writes", 700 px). Owner approves; record the links here. Blocks T020, T021. Approved 2026-12-14: boards "Capacity planner · header, Changes and footer (051)" and "Capacity planner · Members capacity · live writes (051)" on the Capacity planner page, folded into "By team", "By person, Off, pieces" and "Members capacity (045)", note "approved-051-header-writes" (https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL). Header: no title, no mode label, no warnings; footer: status left, warnings (amber), quiet notes (grey) and "n capacity edits not saved" (click scrolls to the first) right; locked bars keep their colour; Changes capacity lines without #id (ChangeLogPanel tweak in T020).
- [x] T015 [P] [US6] `touchedSprints` and `baseConflicts` in src/core/planner/people/sharedWrite.ts (plan Data) with unit tests: hour keys, days-off ranges crossing sprints, join/leave, people whose fresh values differ from `base`.
- [x] T016 [US6] `capacityStore.hold(teamId, sprintId, page)` in src/store/capacityStore.ts and `CapacityWriter.write({request, sprints, edits, base, membership, labels})` in src/store/capacityWriter.ts: one fresh read per touched page, conflicts dropped, `capacityDiff` + existing PUT/PATCH without a second read, one Changes group per write (FR-010, FR-011, FR-014, FR-016). Unit test with a fake client: request counts of FR-016 (2+1, 6+3, 8+4).
- [x] T017 [US6] src/store/sharedCapacity.ts `write()` replaces preview/confirm/cancel; src/views/plannerPanel.ts: `writeShared` in `isWrite` (lock-gated), `applyShared`/`confirmApply`/`cancelApply` go; after a write `capacityStore.hold()` then `plannerStore.rebuildCapacity()`, no reload; Undo of a capacity group does the same (FR-014). Add the `writeShared` / `sharedWritten` messages to src/webview/plannerProtocol.ts and drop `applyPreview`, `applyProgress`, `applyResult`, the Apply dialog's `openChanges`.
- [ ] T018 [US6] src/webview/planner/useSharedCapacity.ts: write queue keyed `person|teamId|sprintId` / `person|daysOff` (1.5 s restart per step; exact-hours card flushes on Done; view switch, `pagehide`, hidden and the lock click flush; a key in flight queues its next edit), `base` per message, handle `sharedWritten` (written, conflict → bar takes `now`, failed → "not saved" + Retry; lock timeout with a queued edit → "not saved"). Apply/discard state goes. Unit test the queue.
- [ ] T019 [US6] [UI:variant] src/webview/components/SharedCapacity/: `readOnly` from `write.locked` (disabled Add, Leave…, days-off editing, Copy, tooltip "Click Edit plan to change capacity"), bar write states (FR-012), Copy on the days-off warning (FR-009). A click on a writable bar opens the exact-hours card, the hover button goes, a drag (≥ 3 px) or a handle press opens nothing, Enter opens it; the last activity's right corners rounded as the first's (FR-018; edit 045/FR-008 in place); unit test the click-vs-drag rule in `barGesture.ts`. Stories: locked, writing, not saved, conflict, warning with Copy, card opened from a click. Reference: board "Capacity planner · Members capacity · live writes (051)". Self-check: ui-check
- [ ] T020 [US6] [UI:variant] src/webview/components/CapacityHeader/: Changes button (all three views, once the release has a group), Apply/Discard/pendingApply go, no title and no mode label; the planner footer as FR-017 (progress, warnings moved from the header, notes, error + Retry, unsaved count); `ChangeLogPanel` capacity lines without "#0" (FR-014). Edit 035's header/footer requirements in place. Wire `ChangeLogPanel` in src/webview/planner/CapacityPlanner.tsx; delete src/webview/components/CapacityApplyDialog/ and its types in `sharedBoard.ts`. Stories: no changes, n changes, panel open, locked, footer states. Reference: board "Capacity planner · header, Changes and footer (051)". Self-check: ui-check

**Checkpoint**: a wheel gesture is one write, one Changes group, undoable.

---

## Phase 9: Polish

- [ ] T021 Run the Checks 1–6 of plan.md in the test org (dzegarra.visualstudio.com) and `npm run check`; tick the tasks.

---

## Dependencies

- T001 before T004, T006. Designs (T002, T007, T014) block the UI tasks that name them.
- US1 → US2 → US4 share `PeopleBoard` and `capacityBoard.ts` (same chat, in order). US3, US5 and US6 are independent of them; US6's T017 needs T016 and T015; T018 needs T017; T019/T020 need T018 and T014.
- Parallel: T008 with T007; T012 with anything; T015 with T014.

## Implementation Strategy

MVP is US1 + US2 (P1 folds) plus US6 (P1). Order of delivery: Chat 1, Chat 3 and 4, then the P2 chat.

## Implement chats

1. **Chat 1: T001–T006, T010, T011** (US1, US2, US4): all touch `PeopleBoard`, `capacityBoard.ts` and `CapacityPlanner.tsx`; T002's design first. If heavy, move US4 (T010, T011) out to its own chat.
2. **Chat 2: T007–T009, T012, T013** (US3, US5): small and independent (`LoadMeter`, scroll).
3. **Chat 3: T014–T017** (US6 host): the two US6 designs first so the owner approves while the host work runs; then pure helpers, writer, store and panel.
4. **Chat 4: T018–T021** (US6 page, polish): the write queue, `SharedCapacity`, `CapacityHeader`, the final checks.

Each chat delegates its tasks to Sonnet sub-agents and commits at its end with the tasks ticked.
