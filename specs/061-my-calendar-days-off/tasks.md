# Tasks: My days off from my calendar

**Input**: [spec.md](spec.md), [plan.md](plan.md) (Decisions, Data, Messages, UI table)

**Tests**: each code task writes the tests next to its module. Calendar files are made up, never a real one.

**Check of every code task**: `npm run test:changed`, `npm run lint`, `npm run typecheck`, `npx oxfmt <files>`.

## Phase 1: Setup

- [x] T001 Add the runtime dependency `ical.js` 2.2.1 to package.json (plan Decisions) and run `npm run notices` for THIRD_PARTY_NOTICES.md

## Phase 2: Design (blocks T010, T013, T014)

- [x] T002 [UI:new] Design with `/ui-design` (700 px, dark): CalendarDaysOff (row mark, list, confirmation; states of the plan's UI table) and the two variants (CapacityFooter clickable notes, DaysOffCalendar link). Owner approves; record the boards and canvas link here. Approved 2026-12-31: boards "Capacity planner · My calendar's days off (061)", "… · Footer notes for my calendar (061)" and "… · Compare link in Days off (061)", page Capacity planner of <https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL>. Decisions: while connected, the calendar button stays without a number when there is nothing to add; Add is confirmed inside the list; no Compare link while the plan is locked

## Phase 3: User Story 1 - Connect my calendar (P1) 🎯 MVP

**Goal**: connect, see the count of days, disconnect. No trace for who never connects.

**Independent Test**: spec US1, plus plan Checks 1, 2 and 6.

- [x] T003 [P] [US1] src/core/calendar/link.ts: accept `https` and `webcal` (to `https`), and the four failure cases with their messages, none showing the link (FR-003)
- [x] T004 [P] [US1] src/core/calendar/daysOff.ts + fixtures/ (Google shape): text → sorted `YYYY-MM-DD`, today to 400 days ahead (FR-006; Edge Cases on repeats; plan "Filter, then expand" and "Busy or free"). The daily target in hours and the deadline are arguments; it yields between series; test: 2,000 events under 1 s
- [x] T005 [P] [US1] src/calendar/download.ts: FR-011 limits, FR-012 redirects followed one by one (`https` only), no `Auth`, a RequestLog line (src/azdo/requestLog.ts) with a fixed name for the address, no bodies log
- [x] T006 [US1] src/store/calendarStore.ts: the `romeo-azdo.calendar` secret (`CalendarConnection`, plan Data): test-then-save, read, 24 hours, re-read before download, failed automatic read counts, disconnect, change event (FR-003 to FR-005, FR-011). Depends on T003–T005
- [x] T007 [US1] src/commands/calendar.ts: Connect (what is kept, provider help, password input, result) and Disconnect (FR-001 to FR-003; plan "Connect in VS Code's own inputs"). Pass the daily target with `defaultHoursPerDay` (src/core/planner/people/unitConversion.ts)
- [x] T008 [US1] package.json (two commands, Disconnect shown by a context key) and src/extension.ts wiring. The `context.secrets.onDidChange` handler there must skip the calendar key, or every read re-reads the connection
- [x] T009 [US1] Messages of the plan: src/webview/plannerProtocol.ts (validated, with tests), src/views/plannerPanel.ts: `calendar` sent with `sharedData` and on change; `me` is `personKey(connection.ready.me)`; reads only while the Capacity planner is visible, and on its Refresh; connect, retry, ignore, restore (FR-011)
- [ ] T010 [US1] [UI:variant] "Compare with my calendar…" in src/webview/components/DaysOffCalendar/, shown only on the user's own popover while not connected; through SharedCapacity/DaysOffButton.tsx to src/webview/planner/useCalendar.ts (new), which sends `calendarConnect` (FR-001). Reference: T002's board. Self-check: ui-check
- [x] T011 [US1] In the commit that stores the link (FR-013, plan Complexity Tracking): amend constitution VII in .specify/memory/constitution.md; edit in place specs/045-shared-capacity/spec.md (SC-005; FR-012 gets the link) and specs/006-*/spec.md (FR-001)

**Checkpoint**: connect and disconnect work with a Google link

## Phase 4: User Story 2 - Add the days off Azure DevOps lacks (P1)

**Goal**: the difference on the user's row, added to every team sprint in one confirmed write.

**Independent Test**: spec US2, plus plan Checks 3 and 5.

- [ ] T012 [P] [US2] src/core/calendar/compare.ts: "to add" differences (FR-007, `CalendarDifference` in plan Data; Edge Cases), over the release's sprints only (not `afterRelease`); `sprints` lists every one the copy write would touch (src/core/planner/people/sharedWrite.ts), so the confirmation is true. Tests with the four processes' fixtures
- [ ] T013 [US2] [UI:new] Implement src/webview/components/CalendarDaysOff/ (mark, list, confirmation) with every state of FR-014 as stories, including "Only in Azure DevOps" and ignored; place the mark on the user's row in SharedCapacity/PersonSection.tsx (FR-008). Depends on T002. Reference: its boards. Self-check: ui-check
- [ ] T014 [US2] [UI:variant] Clickable quiet notes in src/webview/components/CapacityFooter/: "N possible days off in your calendar" (all three views; opens the list in Members) and "Calendar not read since <date>" with Retry and Connect again (FR-008, FR-010). Depends on T002. Reference: its board. Self-check: ui-check
- [ ] T015 [US2] Wire useCalendar.ts and CapacityPlanner.tsx: compare, FR-010's 7 days, notes, list. Add is one `copyOff` edit with a range per run of `days` (new method in useSharedCapacity.ts beside `copyDaysOff`), so lock, conflict, Changes and Undo come with it (FR-008). Browser test. Depends on T009, T012–T014

**Checkpoint**: US1 and US2 work together (MVP)

## Phase 5: User Story 3 - Ignore what is not a day off (P2)

**Independent Test**: spec US3 (plan Check 4).

- [ ] T016 [US3] Ignore and Restore: src/store/calendarStore.ts (ignored days, past ones deleted), src/core/calendar/compare.ts (left out), useCalendar.ts wired to T013's buttons and "N ignored" (FR-009)

## Phase 6: User Story 4 - Days off my calendar lacks (P3)

**Independent Test**: spec US4.

- [ ] T017 [US4] "Only in Azure DevOps" in src/core/calendar/compare.ts, only after a successful read in the last 24 hours, shown by T013's quiet line: no button, no mark, no footer count (FR-007, FR-010)

## Phase 7: Polish

- [ ] T018 Update docs/architecture.md, docs/guide/privacy.md (also: sign-out and clearing the cache keep the calendar) and docs/guide/people-and-capacity.md (Outlook not tested); edit specs/051-capacity-planner-ux/spec.md (FR-017) for the new notes
- [ ] T019 `npm run check`, then plan Checks 1–6 with the owner's Google link and the test org; delete the T002 boards from the canvas

## Phase 8: Outlook (another computer, Microsoft 365 work account; does not block the merge)

- [ ] T020 Answer the plan's Outlook questions with a real published link; add a made-up Outlook file to src/core/calendar/fixtures/, fix src/core/calendar/daysOff.ts, update the spec's Assumptions and docs/guide/people-and-capacity.md

## Dependencies & Execution Order

- T001 → T004. T002 → T010, T013, T014. T006 → T007 → T008; T006 → T009 → T010, T015.
- US1 → US2 → US3 and US4 (the last two are independent of each other but share compare.ts). T020 needs only US1–US4 pushed.

## Implementation Strategy

MVP is US1 + US2. US3 and US4 are small and ship with them.

## Implement chats

1. **Design and host**: T001–T009, T011. No UI code, so the board approval can run beside it.
2. **Page**: T010, T012–T019. All stories share useCalendar.ts, compare.ts and the new component. If heavy, move T016–T019 to their own chat.
3. **Outlook**: T020, on the other computer.
