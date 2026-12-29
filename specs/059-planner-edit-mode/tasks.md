# Tasks: Planner edit mode

**Input**: `/specs/059-planner-edit-mode/` (spec.md, plan.md)

**Tests**: no separate test tasks; a task updates or adds the tests of the code it changes.

**UI reference** (all UI tasks): the approved board [Planners · Edit mode](https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL#artboard-planner-edit-mode), round 3, and the plan's UI table (states). Every UI task has stories in dark and light (FR-016), a README for a new or changed component, and new ones are exported from `components/index.ts`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependencies)
- **[UI:new] / [UI:port] / [UI:variant]**: the plan's UI table

## Phase 1: Setup

- [x] T001 [UI:new] Design edit mode (frame, footer line, locked hint, message and the variants) on the canvas; approved by the owner on 2026-12-29 (the board above).

---

## Phase 2: User Story 1 - Always see that the board is in edit mode (P1) 🎯 MVP

**Independent Test**: in each planner, "Edit plan" then "Done": the frame, button and footer change and the first lane does not move.

- [x] T002 [US1] Countdown from the host (FR-005, plan Decisions): `src/core/planner/lock.ts` gives the time to the next whole minute; `src/views/plannerPanel.ts` posts `lockState` after each use and at each change of minute while unlocked and visible, and restarts the idle time for every `isWrite` message (FR-009). Tests in `lock.test.ts` and `plannerPanel.test.ts`.
- [x] T003 [P] [US1] [UI:variant] `Button` variant `warning` (solid amber, FR-003) in `src/webview/components/Button/`, added to the catalogue. Reference: the board and baby-ui's `warning`. Self-check: ui-check
- [x] T004 [US1] [UI:variant] `EditLockButton`: "Edit plan" (lock) and "Done" (check, `warning`) in one slot as wide as the longer label; the mode change is announced and focus stays (FR-003); its look crossfades (FR-017). Depends on T003. Reference: board panels 1 and 2. Self-check: ui-check
- [x] T005 [P] [US1] [UI:new] New `EditFrame` (overlay, 4 px top, 2 px sides and bottom, `pointer-events: none`, under popovers; FR-002; transition FR-017) and `EditingLine` (FR-004 text, amber icon, minutes) in `src/webview/components/`, with a line slot in `TimelineFooter/` and `CapacityFooter/`: progress takes its place; Capacity warnings stay at the right. Reference: board panels 2 and 3b. Self-check: ui-check
- [x] T006 [P] [US1] [UI:variant] `SyncDates/` replaces `SyncBar/` (FR-007): button "N dates to sync" with a `PopoverPanel` holding the count by type, `SyncList`, "Sync dates", "Writing N of M…" with Cancel and "Cancelled after N of M.". Move the browser test, delete `SyncBar/`. Reference: board panel 2b; today's `SyncBar` for writing. Self-check: ui-check
- [x] T007 [US1] [UI:variant] `PlannerHeader` rows by container query, no `flex-wrap`, and a dates slot; `CapacityHeader` keeps its order with the new lock button (FR-006, plan "Rows by container width"; DOM order as seen; long release name ellipsized; measure the one-row width with every button). Depends on T004, T006. Reference: board panels 1, 2, 3, 3b. Self-check: ui-check
- [x] T008 [US1] [UI:variant] Wire both pages (`src/webview/planner/App.tsx`, `CapacityPlanner.tsx`, `page.css`, `Screens.stories.tsx`): frame, footer line, `SyncDates` in the header instead of the bar; the Release footer drops the asleep text. Browser tests: first lane at the same position locked and editing at 700 and 1400 px, with and without changes and dates to sync (SC-001). Depends on T002, T005, T007. Reference: board, both screens. Self-check: ui-check
- [x] T009 [P] [US1] Docs: rewrite in place `specs/033-feature-moves-dates/spec.md` (FR-004, the bar) and `specs/032-release-planner/spec.md` (FR-014, the bar); `docs/design-system.md` (frame, `warning` button); `docs/guide/release-planner.md` (edit mode, dates button).

**Checkpoint**: edit mode is visible and nothing moves. Commit.

---

## Phase 3: User Story 2 - The plan does not stay open by accident (P2)

**Independent Test**: editing, open a tab over the planner and come back: locked. Wait the idle time: locked.

- [x] T010 [US2] `src/views/plannerPanel.ts`: lock when the panel hides; if it was unlocked, still accept `writeShared` for 2 s (FR-008, plan "Lock on hide"); new dependency `onLocked()` on every lock. Tests in `plannerPanel.test.ts`.
- [x] T011 [US2] Locking closes a waiting dialog (FR-010): `src/extension.ts` calls the writer's `cancel` on `onLocked` when that panel asked for it; the page resets its sync dialog on lock (`App.tsx`). A write already running finishes. Tests: the next move after unlocking works.
- [x] T012 [P] [US2] Default 5 minutes (FR-009): `lock.ts` (and test), `package.json` default and description (also locks when hidden), `docs/guide/settings.md`, `docs/guide/release-planner.md`; rewrite 032/FR-001 and FR-011 in `specs/032-release-planner/spec.md`. Check `src/vscode/settings.ts` keeps a user's value.

**Checkpoint**: a hidden or idle planner is locked. Commit.

---

## Phase 4: User Story 3 - Find "Edit plan" when it is needed (P3)

**Independent Test**: locked, drag a card: the hint shows; its button unlocks; the same drag then works.

- [ ] T013 [P] [US3] [UI:new] New `LockedHint` in `src/webview/components/LockedHint/`: kit Popover on a point (as `LinkCard`), "The plan is locked" and "Edit plan"; stays inside the panel; closes on Escape, outside press or 4 s (not while hovered or focused); announced, takes no focus (FR-011). Reference: board panel 4. Self-check: ui-check
- [ ] T014 [US3] [UI:new] `onLockedDrag(point)` in `usePlannerDrag.ts` and `useCapacityDrag.ts`: when the reason is the lock, follow the pointer to the drag threshold, call it and swallow the click; a running dialog or write stays silent; a drop checks the lock again (plan "Locked drag", "Lock during a drag"). Show `LockedHint` in `App.tsx` (pass the handlers while locked too) and `CapacityPlanner.tsx`; close it when the lock changes; capacity bars unchanged (FR-012). Browser tests: items, Features and Capacity cards, no write; a click without drag as today. Depends on T013. Reference: board panel 4. Self-check: ui-check

**Checkpoint**: every drag on a locked plan says why. Commit.

---

## Phase 5: User Story 4 - See and undo a move that did not ask (P3)

**Independent Test**: editing, move a not-started item without Tasks: the message shows; "Undo" puts it back.

- [ ] T015 [P] [US4] `moved { group, id, sprint }` in `src/webview/plannerProtocol.ts`; `src/store/plannerWriter.ts` sends it after a complete write that skipped the dialog; `src/extension.ts` routes it to the panel that asked. None for a confirmed, failed or refused move, or for estimate and capacity edits. Tests in `plannerWriter.test.ts`.
- [ ] T016 [P] [US4] [UI:new] New `Toast` in `src/webview/components/Toast/` on Base UI's toast (not `sonner`, plan Decisions), Popover surface, one at a time, "Undo", 8 s, paused on hover and focus; in the catalogue. Reference: board panel 5. Self-check: ui-check
- [ ] T017 [US4] [UI:new] Handle `moved` in `usePlannerWrite.ts` and show the `Toast` above the footer in both pages (FR-013): "Undo" sends the `undo` of Changes; it goes on lock, replacement or Undo. Browser test. Depends on T015, T016. Reference: board panel 5. Self-check: ui-check

**Checkpoint**: a move without a dialog can be undone from its message. Commit.

---

## Phase 6: Polish

- [ ] T018 ui-check on both planner screens, locked and editing (700 px, both themes); the Checks of plan.md; `npm run check`; then delete the board from the canvas (CLAUDE.md).

---

## Dependencies & Execution Order

- US1 first. US2 needs T002 (same panel code). US3 and US4 need US1 (they sit in the edit mode it draws and share `App.tsx` and `CapacityPlanner.tsx`), not US2.
- T018 needs every story.

## Implementation Strategy

MVP is US1. Then US2, US3, US4 in order, each usable on its own.

## Implement chats

1. **Edit mode and locking** (US1, US2: T002–T012): both change the panel's lock and `App.tsx`. If it grows heavy, leave US2 (T010–T012) for its own chat.
2. **Hint, message and close** (US3, US4: T013–T018): both add one piece to the two pages; ends with the final checks.

Each chat delegates its tasks to Sonnet sub-agents and commits with the tasks ticked.
