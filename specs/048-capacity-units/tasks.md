# Tasks: Capacity units

**Input**: [spec.md](./spec.md), [plan.md](./plan.md). Paths are from the repo root.

**Format**: `[ID] [P?] [Story] Description`. [P] = different files, no dependency. Unit tests (plan, constitution VI) go with the code they cover; new stories are named in the plan's UI table.

## Phase 1: Foundational (blocks every story)

- [x] T001 Add `TimeUnit`, `EstimateUnit`, `timeUnit`, `estimateUnit`, `dailyTarget` to `ProjectCapacity` in `src/core/planner/people/settings.ts`, cleaned per FR-009 (unknown time unit → hours; target ≤ 0 → none; names trimmed, cut to 20 / 6, empty plural → none); remove `SharedSettings.dailyTarget`. Unit tests.
- [x] T002 Create `src/core/planner/people/units.ts`: `defaultEstimateUnit(fieldName)` ("point" in any case → "points"/"pts", else "units"/"units"), `unitsOf(settings, estimateFieldName)` → `CapacityUnits` (plan Data; short empty → plural; target default 8 / 1). Unit tests (depends on T001).

**Checkpoint**: one function resolves every label.

---

## Phase 2: User Story 1 - Count time in hours or days (P1) 🎯 MVP

**Goal**: with days, no "h" anywhere in the planner. **Independent Test**: days project, Capacity per day 1, 10-day sprint → "… / 10 d", card "1 d × 10 = 10 d".

- [x] T003 [US1] Thread `CapacityUnits` through the planner: `src/store/plannerStore.ts`, `src/store/sharedCapacity.ts`, `src/extension.ts`, `src/webview/plannerProtocol.ts`; messages carry units instead of the bare `unit` (plan Messages). Keep `dailyTarget` plumbing until T010.
- [x] T004 [P] [US1] Replace hard-coded "h"/"hours" with the time labels in `src/core/planner/people/summary.ts` and `load.ts` (`unit` becomes the resolved short label); `conversion.ts`: `hoursPerDay` = 1 when days (FR-003, stored value kept). Unit tests: hours unchanged, days.
- [x] T005 [US1] Use the labels in `src/webview/planner/capacityBoard.ts` and `sharedBoard.ts` (meters, hovers, summary line, Members view text).
- [x] T006 [P] [US1] [UI:variant] `LoadMeter` takes any short label; `CapacityBreakdownCard/parts.tsx` uses the labels, Fixed ratio line in days (spec US1-2). Stories: LoadMeter "d"; card Task hours in days, Fixed ratio in days. Reference: their current stories. Self-check: ui-check

**Checkpoint**: US1 works with the time unit set by hand in settings.

---

## Phase 3: User Story 2 - Name the estimate unit (P1)

**Goal**: every estimate value carries a unit name. **Independent Test**: "story points" / "pts" → "12 / 20 pts", card "= 4.5 story points".

- [x] T007 [US2] Estimate labels in `summary.ts`, `load.ts`, `conversion.ts` wording ("1 unit" → "1 {short}") and in `capacityBoard.ts`: short next to numbers in meters and bars, plural in sentences (FR-005); nothing shown in Task hours mode. Unit tests: defaults for a "point" field and another, short empty.
- [x] T008 [P] [US2] [UI:variant] `CapacityBreakdownCard` stories: velocity with a named unit, Fixed ratio "3.5 d × 1 pts × 70 % = 2.5 story points"; `LoadMeter` story "pts". Reference: their current stories. Self-check: ui-check

**Checkpoint**: US1 and US2 together cover SC-001 and SC-002.

---

## Phase 4: User Story 3 - Daily target follows the time unit (P2)

**Goal**: Members view in days is usable. **Independent Test**: days project: dashed line at 1 d, wheel notch ±0.1 d/day, readout "Development +0.1 d/day".

- [x] T009 [US3] `src/core/planner/people/memberEdits.ts`: `STEP` and `MIN` become parameters from `units.time.step` (FR-007), callers updated. Unit tests for 0.5 and 0.1 incl. drag snapping and the smallest value.
- [x] T010 [US3] Per-project daily target: read `dailyTarget` from `unitsOf`, remove `planner.dailyTarget` from `package.json`, `src/vscode/settings.ts`, `src/store/sharedCapacity.ts`, `src/extension.ts`, `src/webview/plannerProtocol.ts`; update the `planner.capacity` description in `package.json`; a stale setting is ignored (depends on T003).
- [x] T011 [US3] [UI:variant] `src/webview/components/SharedCapacity/`: target, steps and readout text from props (`model.ts`); story "days project: target 1 d, readout +0.1 d/day". Reference: its current stories (045). Self-check: ui-check

**Checkpoint**: Members view follows the time unit.

---

## Phase 5: User Story 4 - The new fields in Capacity settings (P2)

**Goal**: set everything in one visit, no JSON. **Independent Test**: switch to days, save: the board redraws in days; the empty target field shows 1.

- [x] T012 [US4] [UI:variant] Design the new `CapacitySettings` fields on the canvas with `/ui-design` (the `ui-designer` agent, Opus): time unit (both modes), daily target, name fields (PBI only), default placeholders, "hours in a working day" hidden in days with Fixed ratio. Owner approved 2026-12-13: board "Capacity settings · dark" (folded in), Capacity planner page, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL.
- [x] T013 [US4] [UI:variant] Implement the fields in `src/webview/components/CapacitySettings/` to match T012's board (depends on T012, T001, T002): placeholders from `defaultEstimateUnit` and the unit's default target; a typed target kept on a unit switch; save through the existing Save. Stories: Task hours hours / days; PBI default names / typed names; target typed / empty. Reference: T012 board. Self-check: ui-check
- [x] T014 [US4] Wire the screen's new fields through `plannerProtocol.ts`, `src/extension.ts` and `src/vscode/settings.ts` (cleaned on save per FR-009; estimate field name passed for the default).

**Checkpoint**: SC-004.

---

## Phase 6: Polish

- [x] T015 [P] Update `docs/guide/people-and-capacity.md` and `docs/guide/settings.md`: time unit, estimate names, per-project daily target, removed global setting (FR-010).
- [x] T016 Run the Checks of plan.md; `npm run check` once, then format with `npx oxfmt` on the changed files.

## Phase 7: User Story 5 - Convert the values (added on `capacity-planner-fixes`)

- [x] T017 [US5] Command `romeo-azdo.convertCapacityUnit` (FR-011): `src/core/planner/people/unitConversion.ts`, `src/store/capacityUnitConvert.ts`, `src/commands/convertCapacity.ts`, wiring in `src/extension.ts`, guide section "Switching between hours and days", with tests.

---

## Dependencies & Execution Order

- T001 → T002 → everything. T003 before T005, T007, T010, T014. T012 blocks T013.
- US1 → US2 (same files); US3 after US1 (same board files); US4 after T002 and approval of T012 (the design can run any time after T002).
- Tick tasks in the same commit as the work, with lowercase `[x]`.

## Implementation Strategy

MVP is US1 (time unit by hand-edited setting), then US2, US3, US4. T012 (design) can be done early in its own chat so approval does not block.

## Implement chats

1. **Chat A: T001–T008** (Foundational + US1 + US2): same files (`summary.ts`, `load.ts`, `capacityBoard.ts`, the two components). If heavy, move T007–T008 to their own chat.
2. **Chat B: T009–T011** (US3): Members view, `memberEdits.ts`, the global setting removal.
3. **Chat C: T012** (design only, `/ui-design`, owner approval). Can run before A or B once T002 is done.
4. **Chat D: T013–T016** (US4 implementation + polish): needs C approved, and T010 so the target lives in one place.

Each chat delegates its tasks to Sonnet sub-agents and commits at its end, with the tasks ticked.
