# Tasks: Shared capacity across teams

**Input**: `specs/045-shared-capacity/` (spec.md, plan.md). Tests: pure modules are tested with their code (constitution VI, FR-008); no separate test tasks.

**Format**: `[ID] [P?] [Story] [UI:…]`. Cite FRs and plan Decisions instead of restating. Check tasks 1–7 of plan "Checks" map to stories below.

## Phase 1: Setup

- [x] T001 Verify on the test org (dzegarra.visualstudio.com, free to write) the plan's constitution V items (a)–(h) = FR-017; record the answers in docs/azure-devops-api.md (new API-TEAM-23). Blocks every write task (T012, T014).

## Phase 2: Foundational

- [x] T002 [P] Add `updateMemberCapacity` (PATCH `…/capacities/{identityId}`, full activity list + daysOff) in src/azdo/endpoints/work.ts with a test against recorded answers; shape per T001.
- [x] T003 [P] Extend src/store/capacityStore.ts: past sprints' capacities (last 3 per team, kept a day, only on demand, FR-016) and a fresh (cache-bypassing) read of one Team Sprint capacity; tests.
- [x] T004 [P] Create src/core/planner/people/participation.ts: who takes part per team sprint (FR-004), members not taking part, join/leave edits, work assigned outside (FR-019); tests with 032's four-process fixtures.
- [x] T005 Create src/core/planner/people/sharedSplit.ts part 1: totals and periods (FR-001), proposals (FR-002), period edits (FR-003); tests (include 50% period crossing a sprint, two-cadence case). Uses T004.

**Checkpoint**: reads, endpoint and pure totals ready.

## Phase 3: US1 — Split a shared person's hours (P1) 🎯 MVP

**Goal**: totals per person, per-person demand split, preview, confirmed write, Changes group, Undo.
**Independent Test**: plan Check 1, 2 and 5.

- [x] T006 [US1] sharedSplit.ts part 2: per-person demand (FR-005, reusing 035's load per assignee and mode), split per day (FR-006), value per Team Sprint capacity (FR-007), diff with leftOut reasons (FR-011); tests: equal split with no demand, Juan 6/2 case, team day off, Capacity Off equal split, activity with no hours.
- [x] T007 [US1] Create src/store/capacityWriter.ts: Apply run (fresh reads, preview, per-write re-read with conflict skip, 6 in flight, FR-011, FR-012, Changes group); add capacity lines to `ChangeLine` in src/webview/plannerProtocol.ts and Undo in src/core/planner/undo.ts (FR-013); tests incl. conflict and partial group. Needs T002, T003, T006.
- [x] T008 [US1] Messages `sharedNeeded`/`sharedData`/`applyShared`/`applyPreview`/`confirmApply`/`cancelApply`/`applyResult` in src/webview/plannerProtocol.ts and src/views/plannerPanel.ts; host test for the handling.
- [x] T009 [US1] [UI:new] Design "045 Shared capacity" (periods, team parts on hover, proposals, warnings, period and days-off editors; states per plan UI table) and "045 Apply" (preview, up to date, left out, writing, result with conflicts) with `/ui-design`; owner approves; record the boards and canvas links here. Approved 2026-12-11 (proposal B, view named "Members capacity"): boards "Capacity planner · Members capacity (045)" and "Capacity planner · Apply members capacity (045)", page Capacity planner, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL
- [x] T022 [US1] Unplanned days (FR-020) in src/core/planner/people/sharedSplit.ts: holes per person and day, the header count; tests (proposal over a hole still counts, day off is not a hole). Before T010.
- [x] T010 [US1] [UI:new] Implement SharedCapacity (the "Members capacity" view: third value of the view switch, sprint rulers, rows of hour blocks, holes of T022, sprint selection editor) (src/webview/components/SharedCapacity/) and CapacityApplyDialog (src/webview/components/CapacityApplyDialog/) per T009; look in baby-ui, shadcn, spectrum-ui first (table, number input, dialog; reuse `MoveDialog`/`PeoplePicker` if they fit); stories for every state; host them in src/webview/planner/ with the Shared capacity and Apply… buttons in CapacityHeader. Reference: T009 boards. Self-check: ui-check

## Phase 4: US2 — Days off as date ranges (P1)

**Goal**: ranges merged across teams, one-team warnings, cut per team sprint, written with Apply.
**Independent Test**: plan Check 4.

- [x] T011 [US2] Create src/core/planner/people/sharedDaysOff.ts: merge across teams, one-team warnings (FR-009), cut ranges per team sprint and name parts beyond the last sprint (FR-010); wire into the diff of T006 and the write of T007; tests incl. a range crossing two sprints in two cadences.
- [x] T012 [US2] [UI:new] Implement DaysOffRanges (src/webview/components/DaysOffRanges/; date range picker from a library first) inside SharedCapacity and show days-off lines in the Apply preview. Reference: T009 boards (days-off states). Self-check: ui-check

## Phase 5: US3 — Availability that changes over time (P2)

**Goal**: add, change, remove periods (hours typed; no percentage shortcut, owner 2026-12-11), applied per team sprint as averages.
**Independent Test**: plan Check 3.

- [x] T013 [US3] Wire period edits (add from a sprint start, change, remove, days off count 0; remove the `percent` option and `percentOf` from sharedSplit.ts, owner 2026-12-11; FR-003, FR-007) through the screen's edits state in src/webview/planner/ and the split of T006; tests for crossing-sprint averages.
- [x] T014 [US3] [UI:new] Period editor in SharedCapacity (add/change/remove in the table row, only sprint-start dates offered). Reference: T009 board (periods, half-time period, row editor states). Self-check: ui-check

## Phase 6: US4 — Out-of-date marker (P2)

**Goal**: header marker, no request, hidden in Off.
**Independent Test**: plan Check 1 (marker after assigning).

- [x] T015 [US4] Compute the marker from data already read (FR-014: > 0.1 h per day difference or a one-team day off) and send `sharedOutOfDate` with each capacity build in src/views/plannerPanel.ts; tests incl. Off hides it.
- [x] T016 [US4] [UI:variant] Add the "Shared split out of date · Apply…" marker to src/webview/components/CapacityHeader/. Reference: 035 board "Capacity planner · By team" header and CapacityHeader stories. Self-check: ui-check

## Phase 7: US5 — Who takes part (P2)

**Goal**: count + popup per team sprint, outside-work mark with Add, join/leave in edits and Apply.
**Independent Test**: plan Check 6.

- [x] T017 [US5] Feed join/leave edits (this sprint only, from this sprint on, Leave) into sharedSplit/diff and the write (FR-018; entry removal per T001 (g)); count "items assigned outside" for the header; tests.
- [x] T018 [US5] [UI:variant] People count per team sprint with its Popover (avatars, names, hours, "Not taking part" + Add) in src/webview/components/PeopleBoard/ (reuse `Popover`, `Avatar`, `PersonCard`); "Team B: not in Sprint 5–6" and Leave on the SharedCapacity row; header count of outside items in CapacityHeader. Reference: 035 board team-sprint header and PeopleBoard stories. Self-check: ui-check
- [x] T019 [US5] [UI:variant] "Assigned outside" mark with **Add <name> to this sprint** in src/webview/components/PlanCardItem/ (Release and Capacity planners). Reference: PlanCardItem stories (warning mark). Self-check: ui-check

## Phase 8: Polish

- [x] T020 Add "Shared people and days off" to docs/guide/people-and-capacity.md; check `noProcessNames` over `core/planner/people/` and plan Check 7 (Agile, CMMI, Basic, inherited with a custom activity).
- [ ] T021 Run `npm run check` once; fix what it reports; walk plan Checks 1–7 on the test org.

## Dependencies

T001 → T002/T007/T017 writes. T002–T005 → T006 → T007 → T008 → T010. T009 → T010, T012, T014, T018, T019. US2–US5 need US1's T006–T008; US3, US4, US5 are independent of each other after US1 (US5's T018 also needs T010 for the row).

## Implementation Strategy

MVP = US1 (T001–T010): one screen, one confirmation. Then US2 (also P1), then US3–US5.

## Implement chats

1. **Chat A — foundation + split core (T001–T008)**: verification, endpoint, store, pure modules, writer and messages; no UI, so it is one coherent logic chat. If heavy, move T007–T008 to their own chat.
2. **Chat B — screens (T009, T022, T010, T012)**: the canvas round and the owner's approval come first, then SharedCapacity, Apply dialog and DaysOffRanges (T011 days-off logic goes here too, as T012 needs it).
3. **Chat C — periods + marker (T013–T016)**: touches the same screen state and CapacityHeader. Move US4 out if heavy.
4. **Chat D — participation (T017–T019)**: PeopleBoard and PlanCardItem variants, independent of C.
5. **Chat E — polish (T020–T021)**: docs and the full check; commit last.

Each chat delegates its tasks to Sonnet sub-agents and commits at its end with the tasks ticked.
