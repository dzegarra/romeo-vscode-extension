# Tasks: Shared capacity across teams

**Input**: `specs/045-shared-capacity/` (spec.md, plan.md). Tests: pure modules are tested with their code (constitution VI, FR-008); no separate test tasks.

**Format**: `[ID] [P?] [Story] [UI:…]`. Cite FRs and plan Decisions instead of restating. Plan "Checks" 1–7 map to stories below.

**Revision 2026-12-11**: spec and plan moved from a split by demand to direct edits per team sprint (spec decisions 8–10). T001–T025 below are done and kept as history; where the split, periods, proposals or the out-of-date marker are mentioned they are replaced by Phase 10 (T026–T034). US labels follow the revised spec: US1 edit hours, US2 repeat on the same day, US3 days off, US4 who takes part (older tasks: US2 = days off, US3 = periods, US4 = marker, US5 = who takes part).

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
- [x] T009 [US1] [UI:new] Design "045 Shared capacity" (periods, team parts on hover, proposals, warnings, period and days-off editors; states per plan UI table) and "045 Apply" (preview, up to date, left out, writing, result with conflicts) with `/ui-design`; owner approves; record the boards and canvas links here. Approved 2026-12-11 (proposal B, view named "Members capacity"): boards "Capacity planner · Members capacity (045)" and "Capacity planner · Apply members capacity (045)", page Capacity planner, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL. Days off on the row (T023, T024) and the resizable people column approved 2026-12-11: board "Capacity planner · Members capacity · days off (045)", same page and link.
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
- [ ] T021 Run `npm run check` once, after Phase 10; fix what it reports (passed 2026-12-11, chat H); walk plan Checks 1–7 on the test org (checks-to-walk.md, section I, rewritten by T034).

## Phase 9: Owner feedback (2026-12-11)

- [x] T023 [UI:variant] Days off on the person's row (owner, 2026-12-11): remove the DaysOffRanges rows under an opened person; a day-off band shows no text, a band with a problem only ⚠ (hover: range + problem), others their range on hover; option A: drag across days on the row → "Mark as days off" / "Set hours…" (widens to sprints), click a band → end handles + small editor (dates, problem, team sprints cut into, Remove). Reference: board "Capacity planner · Members capacity · days off (045)".
- [x] T024 [UI:variant] Option B: calendar button on the person's row opens a popover with the release's months (days off hatched, problem dot, unapplied accent, removed dashed); drag to add, drag an end to change, select to remove; same edits as T023. Calendar from a library first. Reference: board "Capacity planner · Members capacity · days off (045)".
- [x] T025 [UI:variant] Resizable people column in SharedCapacity (drag its edge, min 200 px, max 60 %, double-click resets), as the Sprint timeline's label column; team badges under the name, Leave… on the "gets" rows (done, uncommitted).

Design note (owner, 2026-12-11), approved 2026-12-11 (rounds 1–9): Members capacity redesigned as hours typed per activity per team sprint (no split, no averages, no proposals; Apply writes what was typed), header day bars stacked by activity against a daily target setting (default 8 h, scale 1.5 × target, cut mark above it), segmented team-sprint bars (2 px handle with grip, drag stops at 0.5 h, plain wheel ±0.5 h, modifier setting replicates across teams on the day under the cursor), activity palette --activity-1…10, day card, Apply listing exact edits. Boards on page Capacity planner, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL: "Capacity planner · Members capacity (045)", "Capacity planner · Members capacity · team sprint bar (045)", "Capacity planner · Members capacity · replicate across teams (045)", "Capacity planner · Members capacity · activity palette and day card (045)", "Capacity planner · Members capacity · days off (045)" and "Capacity planner · Apply members capacity (045)". Implemented by Phase 10.

## Phase 10: Direct edits per team sprint (revision 2026-12-11)

**Goal**: spec US1–US2 as revised: hours typed per activity per team sprint, day totals stacked in the header, repeat on the same day, Apply writes what was typed. Replaces the split, periods, proposals and the out-of-date marker (T006, T013, T015, T016, T022 logic and UI).
**Independent Test**: plan Checks 1–3 and 5.

- [x] T026 [US1] Create src/core/planner/people/memberEdits.ts (plan: replaces sharedSplit.ts and sharedOutOfDate.ts, delete both with their tests): day totals per person, day and activity (FR-001), holes (FR-020, from T022), edit steps and limits of drag/wheel/keys (FR-006, FR-007: 0.5 h, drag min 0.5 h, wheel to 0 removes the activity), repeat targets with skips (FR-009), diff `CapacityDiff` old → new with `leftOut` (FR-013); wire sharedDaysOff.ts and participation.ts edits (join/leave) into it. Tests: two-cadence totals, team day off, current sprint from today, drag stop at 0.5 h with repeat, past/read-only skipped, activity with no name; four-process fixtures.
- [x] T027 [P] [US1] Settings `romeo-azdo.planner.dailyTarget` (number, default 8, > 0) and `romeo-azdo.planner.repeatModifier` (`ctrl` | `alt` | `shift`, default `ctrl`) in package.json, read and sent with `sharedData` and on change (FR-021) in src/views/plannerPanel.ts; host test.
- [x] T028 [US1] Adapt src/store/capacityWriter.ts, src/webview/plannerProtocol.ts and plannerPanel.ts to T026: `applyShared { edits: SharedEdits }` carries typed hours, days-off ranges, join/leave; preview from the new diffs, same re-read and conflict skip, Changes lines and Undo unchanged in shape (FR-013–FR-015); remove `sharedOutOfDate` and the split's messages; update tests, incl. "applied again writes nothing" (SC-003). Needs T026.
- [x] T029 [US1] [UI:new] Activity palette: tokens `--activity-1…10` and `--activity-fg` (dark and light) in the webview token files, listed in docs/design-system.md; n-th activity of the process's list takes `--activity-n`, wrapping after 10, grey for none (FR-005). Reference: board "Members capacity · activity palette and day card (045)". Self-check: ui-check
- [x] T030 [US1] [UI:new] Rework SharedCapacity display (src/webview/components/SharedCapacity/, model.ts): per person a header of day bars stacked by activity with the target line, scale 1.5 × target, excess red, gap amber, cut mark with total, holes, day card on hover (FR-001, FR-002, FR-020); one lane per team with segmented team-sprint bars labelled where they fit, states edited/past (lock)/no hours (FR-003); drop the period rows, proposals and split UI; keep the people column (T025) and the days-off calendar (T024). Reference: boards "Members capacity (045)", "… team sprint bar (045)", "… activity palette and day card (045)". Stories for every state of plan UI table. Self-check: ui-check
- [x] T031 [US1] [UI:new] Editing on the bars (FR-006, FR-007): 2 px boundary handles with grip, drag in 0.5 h steps, wheel ±0.5 h with the gesture-start rule and 0.4 s pause, keyboard ←/→/↑/↓/Delete, read-only bars scroll; hosted in src/webview/planner/ (useSharedCapacity.ts, usePlannerScroll.ts) with edits state and the T026 steps. Reference: board "… team sprint bar (045)". Self-check: ui-check. Needs T026, T030.
- [x] T032 [US2] [UI:new] Exact-hours card (FR-008: hours per day per activity, add/remove activity, strip of the sprint's days, Save/Cancel) and repeat on the same day (FR-009: modifier from settings, highlighted targets, skipped ones marked, readout "Development +0.5 h/day · 3 sprints", Shift+wheel and pinch rules); look in baby-ui, shadcn, spectrum-ui first (popover, number input). Reference: board "… replicate across teams (045)". Self-check: ui-check. Needs T027, T031.
- [x] T033 [US1] [UI:variant] CapacityApplyDialog (src/webview/components/CapacityApplyDialog/) lists exact edits "Juan · Team A · Sprint 1: Development 3 → 3.5", days off added/removed, non-blocking note of days over/under target, left out with reasons, writing, result with Take (theirs)/Keep (mine) on conflicts (FR-013, FR-014); CapacityHeader (src/webview/components/CapacityHeader/): remove "Shared split out of date", keep Apply…, "N items assigned outside" and add "N people with unplanned days" (FR-020). Reference: board "Apply members capacity (045)" and CapacityHeader stories. Self-check: ui-check. Needs T028.
- [x] T034 Update docs/guide/people-and-capacity.md (section "Shared people and days off": hours per team sprint, day bars, target, repeat, days off), README.md of changed components, and rewrite the 045 section of checks-to-walk.md from plan Checks 1–7; run `noProcessNames` over `core/planner/people/` and plan Check 7. Needs T026–T033.
- [x] T035 [US1] [UI:variant] Design the Apply preview grouped by person → activity → team → sprint, and the "All set" state with Close (3) after a clean Apply (FR-013, FR-016), with `/ui-design`; approved 2026-12-12 (rounds 1–8), folded into board "Capacity planner · Apply members capacity (045) · dark" (capacity-apply.dc.html), page Capacity planner, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL.
- [x] T036 [US1] [UI:variant] Design the redesigned day card (FR-002, FR-005, FR-016) with `/ui-design`; approved 2026-12-12 (option A), board "Capacity planner · Members capacity · day card (045)" (capacity-members-day-card-final.dc.html), page Capacity planner, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL.
- [ ] T037 [US1] [UI:variant] Rebuild DayCard in src/webview/components/SharedCapacity/ (SharedCapacity.tsx, .module.css, model.ts card data): Popover surface, header day + total in h + meter (activity segments, dashed target, red excess, amber gap) + verdict in words (red over, amber under, green "On the 8 h target"); Activities list (summed over teams, process order, no activity last) and Teams list (TeamBadge sm + name, summed over activities, followed order, "Team day off" in words); no per team sprint rows; rows never wrap (ellipsis + title); blue dot on edited activity and team rows with one foot line; person day off: 🏖️ large + "Day off"; empty day: 0 h, under verdict, message; opens beside the hovered day, top-aligned with the person's header, flips left/up at the panel edges. Stories: over, under, on target, team day off, person day off, empty, many, edited (replace DayCardOver/DayCardUnder). Reference: board "Capacity planner · Members capacity · day card (045)". Self-check: ui-check

## Phase 11: Activity capacity setting (revision 2026-12-12)

- [x] T038 [US1] Setting `romeo-azdo.planner.activityCapacity` (`total` default | `perActivity`, FR-022) in package.json, src/vscode/settings.ts, sent to the planner webview with the other planner settings and on change; drop `checkPersonActivities` from src/core/planner/people/settings.ts and the CapacitySettings dialog (stories, tests); src/webview/planner/capacityBoard.ts: person over-by-activity, `freeRoom`, `estimateBars`, `activityBars` and the card's `noCapacity` follow the setting; docs/guide/people-and-capacity.md and the README of changed components. Self-check: ui-check of CapacitySettings.

## Dependencies

Phase 10: T026 → T028 → T033; T026 + T029 → T030 → T031 → T032 (T027 → T032); T034 last, then T021. T001 → T002/T007/T017 writes. T002–T005 → T006 → T007 → T008 → T010. T009 → T010, T012, T014, T018, T019. (history) US2–US5 need US1's T006–T008; US3, US4, US5 are independent of each other after US1 (US5's T018 also needs T010 for the row).

## Implementation Strategy

MVP = revised US1 (T026–T033): edit on the bars, header totals, Apply. Then the repeat (T032), already part of the chain; days off (T011, T012, T023, T024) and who takes part (T017–T019) are built and only need to work with T026–T028.

## Implement chats

1. **Chat A — foundation + split core (T001–T008)**: verification, endpoint, store, pure modules, writer and messages; no UI, so it is one coherent logic chat. If heavy, move T007–T008 to their own chat.
2. **Chat B — screens (T009, T022, T010, T012)**: the canvas round and the owner's approval come first, then SharedCapacity, Apply dialog and DaysOffRanges (T011 days-off logic goes here too, as T012 needs it).
3. **Chat C — periods + marker (T013–T016)**: touches the same screen state and CapacityHeader. Move US4 out if heavy.
4. **Chat D — participation (T017–T019)**: PeopleBoard and PlanCardItem variants, independent of C.
5. **Chat E — polish (T020–T021)**: docs and the full check; commit last.

6. **Chat F — direct edits, logic (T026–T028)**: pure module, settings, writer and protocol; no UI. Delete sharedSplit.ts and sharedOutOfDate.ts here.
7. **Chat G — direct edits, view (T029–T031)**: palette, header and lanes, drag/wheel/keys; the boards are approved, so no canvas round.
8. **Chat H — card, repeat, Apply (T032–T034, T021)**: exact-hours card, repeat, Apply dialog and header, docs, then the full check; commit last.

Chats A–H are done (T001–T034); T021 waits for the walk of checks-to-walk.md section I on the test org. Each chat delegates its tasks to Sonnet sub-agents and commits at its end with the tasks ticked.
