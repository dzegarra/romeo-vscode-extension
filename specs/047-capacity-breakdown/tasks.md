# Tasks: Capacity breakdown

**Input**: [spec.md](./spec.md), [plan.md](./plan.md) (branch `045-shared-capacity`, the owner's choice)

**Tests**: unit tests for the pure logic (constitution VI) and stories for UI; no other test tasks.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency)
- **[UI:new] / [UI:variant]**: from the plan's UI table. A design task blocks its implementation task. Every UI implementation task ends with "Self-check: ui-check"
- Before building the card from scratch, look in `baby-ui`, then `shadcn`, then `spectrum-ui` (CLAUDE.md); say in the report if none has it

---

## Phase 1: Foundational (blocks US1–US4)

- [x] T001 Add `DayCount` (`days`, `perDay`) to `Availability` in `src/core/planner/people/availability.ts` as in plan Data: `ownOff` excludes team days off, `fromToday` in Task hours for the current sprint. Create `src/core/planner/people/breakdown.ts` with `capacityBreakdown` (plan Data `CapacityBreakdown`, FR-004 a–f, edge cases) and tests in `breakdown.test.ts`: lines multiply out to the meter's numbers, overlap of team and own days off, 0 days, no hours, past sprint, no velocity.
- [x] T002 [P] Add `ratioSteps` and `velocitySteps` (the numbers of each step, rounded once at the end, FR-005) to `src/core/planner/people/conversion.ts`, with tests, including 8 h / 1 unit / 70 % → 60 h → 7.5 days → 5.3 units. `breakdown.ts` uses them (depends on T001 for the call).

**Checkpoint**: `capacityBreakdown` gives every number of the card.

---

## Phase 2: User Story 1 - Days off always come out of capacity (P1) 🎯 MVP

**Goal**: one way to read a meter (FR-001, FR-002).

**Independent Test**: 6 h/day, 10 days, 2 own days off → 48 h, 12 h hatched, with or without the old setting stored.

- [x] T003 [US1] Make `personMeter` in `src/core/planner/people/personMeter.ts` take its capacity and `full` (hatched part = `Σ perDay × (worked + ownOff)`, plan Decisions) from `capacityBreakdown`; drop `daysOffInMeters`. Remove the setting everywhere: `package.json`, `src/vscode/settings.ts` (stop reading it), `src/store/plannerStore.ts`, `src/extension.ts`, `src/webview/plannerProtocol.ts`, `docs/guide/settings.md`, and their tests. Update the `LoadMeter` stories if the hatched part changes (always shown with days off).

**Checkpoint**: SC-002; the meter's numbers are the same as the breakdown's.

---

## Phase 3: User Story 2 - Breakdown card on a person's meter (P1)

**Goal**: hover or focus on a person's meter shows how the number was made (FR-003 to FR-006).

**Independent Test**: Task hours, two activities and an own day off: the card multiplies out to the meter.

- [x] T004 [US2] [UI:new] Design the "Capacity breakdown card" and the header summary on the canvas with `/ui-design` (the `ui-designer` agent, Opus): card variants person meter, skill bar, By person piece; states full, no capacity entered, no velocity, past sprint, over (total and per activity); the header line for each mode × conversion × activity setting and Off. Dark only, 300 px. The owner approves; record the board and its canvas link here. Covers T006, T008 and T011. Approved 13 Dec 2026: board "Capacity planner · Capacity breakdown card (047) · dark", Capacity planner page, <https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL>.
- [x] T005 [US2] Make the meter a hover target: `HoverCardHost` accepts `data-tip="capacity"` with `data-key` (`person|team|sprint`); `LoadMeter` drops its own `title`/`aria-label` tip when it is a card target; `src/webview/planner/capacityBoard.ts` keeps a map key → breakdown thunk (built on hover only) for By team, By person and the drawer (plan Decisions "Hover target", "Drawer"). Keep what the old hover said (work split, "over in …").
- [x] T006 [US2] [UI:new] Implement `CapacityBreakdownCard` (person variant) in `src/webview/components/CapacityBreakdownCard/` (.tsx, .module.css, README.md, .stories.tsx) to match T004's board (depends on T004, T005). Reference: the T004 board; `HoverCardHost` surface, `LoadMeter` colours. Stories at 300 px, dark and light, for each state. Self-check: ui-check

**Checkpoint**: Checks 1–3 of the plan.

---

## Phase 4: User Story 3 - Cards on skill bars and on the By person bar (P2)

**Goal**: the parts of a summed bar are visible (FR-007, FR-008).

**Independent Test**: By person, a piece covered by two team sprints: the card lists both and their sum equals the piece.

- [x] T007 [US3] Add `skillBreakdown(team, sprint, activity)` to `breakdown.ts` (people with hours in the skill; the "against" hours follow `activityCapacity`, as `barHours`; units from `unitsIn`) and make `personPieces` in `src/core/planner/people/layout.ts` return each piece's `parts` (plan Decisions "Pieces"), with tests that the parts add up to the piece (depends on T001).
- [x] T008 [US3] [UI:new] Add the skill bar and By person piece variants to `CapacityBreakdownCard` to match T004's board (depends on T004, T006, T007). Pass the keys (`skill|team|sprint|activity`, `piece|person|start`) through `SkillBar`, `PeopleBoard` and `capacityBoard.ts`. Reference: the T004 board. Self-check: ui-check

**Checkpoint**: Checks 4–5 of the plan.

---

## Phase 5: User Story 4 - "How capacity is counted" in the header (P2)

**Goal**: a quiet line with the rules in force (FR-009).

**Independent Test**: change mode, conversion and activity setting; the line follows; Off hides it.

- [x] T009 [P] [US4] Create `src/core/planner/people/summary.ts` with `capacitySummary({ mode, conversion, activityCapacity })` (examples in plan Decisions "Summary text"; Fixed ratio form "fixed ratio (8 h = 1 unit at 70 %)") and tests for each combination.
- [x] T010 [US4] Wire `openGuide { anchor }` in the host (`src/extension.ts`): open `<repository>/blob/main/docs/guide/people-and-capacity.md#<anchor>` with `env.openExternal`, repository URL read from the extension's own `package.json` (plan Decisions "Guide link"); anchor `how-capacity-is-counted`. Test the URL building.
- [x] T011 [US4] [UI:new] Show the summary line and its guide link in the Capacity planner header in `src/webview/planner/capacityBoard.ts`, hidden when capacity is Off, to match T004's board (depends on T004, T009, T010). Reference: the T004 board; the header today. Story for each mode × conversion × activity setting. Self-check: ui-check

**Checkpoint**: Check 6 of the plan.

---

## Phase 6: User Story 5 - Fixed ratio in plain words (P2)

**Goal**: the formula reads as one sentence, with a live example (FR-010).

**Independent Test**: type 8, 1, 70 → the sentence and "6 h/day × 10 days = 60 h → 7.5 days → 5.3 units"; invalid values disable Save.

- [x] T012 [US5] [UI:variant] Design "Capacity settings: Fixed ratio" on the canvas with `/ui-design`: the sentence with its three fields, the live example, the invalid state (0, empty, over 100 %). Dark only, 300 px. The owner approves; record the board and its canvas link here. Approved 2026-12-13: board "Capacity settings · dark" (`capacity-settings.dc.html`), page Capacity planner, <https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL> ("Units = hours" with the three operator rows indented under it; the 560 px fixed-ratio frame and the 300 px column on the right). Decisions: no separate 560 px view; one reason line per invalid field, as drawn; the % field accepts decimals (e.g. 72.5).
- [x] T013 [US5] [UI:variant] Reword the Fixed ratio section of `src/webview/components/CapacitySettings/` to match T012's board (depends on T012, T002): the % field shows `focus × 100`, valid from 1 to 100, saved as `focus = % ÷ 100`; keys `unitsPerDay`, `focus`, `hoursPerDay` unchanged; no "ideal day" or "focus" wording; example from `ratioSteps`. Stories for defaults, typed values, invalid. Reference: the T012 board; current `CapacitySettings` stories. Self-check: ui-check

**Checkpoint**: Check 3 of the plan (dialog example).

---

## Phase 7: Polish

- [x] T014 [P] Write the "How capacity is counted" section of `docs/guide/people-and-capacity.md` (FR-012): working days, activities, days off, activity capacity, both conversions with an example, the cards. Heading anchor `how-capacity-is-counted`.
- [ ] T015 Run the plan's Checks 1–6 on the four test projects and record the result here. Run `npm run check`; format with `npx oxfmt` on the changed files.

---

## Dependencies & Execution Order

- T001 first; T002 can start with it (same folder, different file); `breakdown.ts` calls T002's functions.
- US1 (T003) needs T001. US2: T004 can start any time (needs only the spec); T005 needs T001; T006 needs T004 and T005.
- US3: T007 needs T001; T008 needs T004, T006, T007.
- US4: T009 and T010 are independent; T011 needs T004, T009, T010.
- US5: T012 can start any time; T013 needs T012 and T002.
- T014 any time after T001; T015 last.

## Implementation Strategy

MVP is T001–T003 (US1, pure logic). Then US2 as soon as T004's design is approved. Start T004 and T012 early so the approvals do not block the code.

## Implement chats

- **Chat A**: T001–T003 (foundation + US1). Same core files; no UI. Also T004 and T012 can start here with `/ui-design` if the owner wants the designs approved in parallel.
- **Chat B**: T004 (if not done), T005, T006, T007, T008 (US2 + US3). Both build the card on `HoverCardHost` and `capacityBoard.ts`. Move T007 and T008 (US3) to their own chat if it gets heavy.
- **Chat C**: T009–T011, T014 (US4 + guide). Header line and guide link share `capacityBoard.ts` and the guide.
- **Chat D**: T012, T013, T015 (US5, final checks). `CapacitySettings` is independent of the rest.

Each chat delegates its tasks to Sonnet sub-agents and commits at its end, with the tasks ticked.
