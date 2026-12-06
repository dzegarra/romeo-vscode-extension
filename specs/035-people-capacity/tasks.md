# Tasks: Release planner, part 4 (People and capacity)

**Input**: [spec.md](spec.md), [plan.md](plan.md). **Tests**: pure-module tests ride with their module (FR-022, constitution VI), on 032's four-process fixtures plus recorded Capacity answers.

**Format**: `[ID] [P?] [Story] [UI:…] description`. Port source = OLD `vscode-azdo-workitems` (spec, "Old files").

## Phase 1: Setup

- [ ] T001 Check on the test organization (five projects), plan Constitution V (a)–(f): Capacity pages and team days off of future sprints; Tasks WIQL by sprint with Remaining Work and Activity; Completed-PBI WIQL in past sprints; Activity allowed values incl. a custom one; area tree; `System.AssignedTo` write and remove with `test /rev`. Seed the Capacity pages (plan Check 1). Record in docs/azure-devops-api.md. Code the reads only after this.

---

## Phase 2: Foundational (blocks all stories)

- [ ] T002 `src/core/planner/people/settings.ts` and `availability.ts` with tests: read and clean `romeo-azdo.planner.capacity` with defaults (FR-005, FR-009); hours per person, team, sprint and activity, days off, "from today" in the current sprint (FR-006, plan Decisions). Add `romeo-azdo.planner.capacity` and `daysOffInMeters` to package.json.
- [ ] T003 `people/load.ts` and `conversion.ts` with tests: both loads and the meter parts by category (FR-004, FR-007, FR-008); velocity share and fixed ratio (FR-009); unassigned activity counts in the total only.
- [ ] T004 Reads: `src/store/capacityStore.ts` (Capacity pages, days off, Tasks, velocity; cache as plan Performance Goals), Activity values in `src/store/processStore.ts`, areas tree in `src/azdo/endpoints/work.ts`, mode-driven reads and rebuild in `src/store/plannerStore.ts`, messages `capacityNeeded`/`capacity` in `src/views/plannerPanel.ts`. No mode = no extra request (FR-023, SC-006). `noProcessNames` covers `core/planner/people/`. Depends on T001–T003.

**Checkpoint**: meters can be computed from recorded answers in both modes.

---

## Phase 3: User Story 1 - See each person's load per sprint (P1) 🎯 MVP

**Goal**: the People layout with team sections, lanes and meters.

**Independent Test**: spec US1 (fixed ratio 1, member with 6 h/day and 2 days off in sprint 5).

- [ ] T005 [US1] [UI:variant] Design the "035 People" board with `/ui-design` (Opus): team sections, skill group header and bar, meter in hours, warning mark; owner approves; record the board and canvas link here.
- [ ] T006 [P] [US1] `people/layout.ts` with tests: sections, skill groups, lanes, pools, cell order (FR-001–FR-003). Port OLD `plannerPeopleLayout.ts`.
- [ ] T007 [P] [US1] [UI:port] Port OLD `PeopleBoard` and `LoadMeter` as `src/webview/components/PeopleBoard/` and `LoadMeter/` (+N more, open rows, arrows, fold all, days off), stories per state. Reference: OLD stories. Self-check: ui-check
- [ ] T008 [US1] [UI:variant] Team sections in `PeopleBoard/` to T005's board; Teams | People switch and "Everyone" in `PlannerToolbar/` and `PlannerOptions/`, `daysOffInMeters`, message `layout`, kept options, "Choose how this project counts capacity…" header in `src/webview/planner/`. Depends on T004–T007. Reference: T005 board. Self-check: ui-check

**Checkpoint**: US1 works alone (load only, or with the settings edited by hand).

---

## Phase 4: User Story 2 - Choose how the project counts capacity (P1)

**Goal**: the Capacity settings screen sets mode, field and conversion.

**Independent Test**: spec US2 (Task hours, then PBI estimates with velocity share over 3 sprints).

- [ ] T009 [US2] [UI:new] Design the "035 Settings" board with `/ui-design` (Opus): mode, estimate field, conversion, per-team source and map with unmapped count; owner approves; record the board and canvas link here.
- [ ] T010 [US2] [UI:new] Implement `src/webview/components/CapacitySettings/` (mode, estimate field, conversion; the source and map section is T015), opened from Options and the People header. Depends on T009. Reference: T009 board. Self-check: ui-check
- [ ] T011 [US2] Host: message `capacitySettings` writes the setting, refuses an estimate field that is not a number field of the requirement level's types and says why, rebuilds with only the reads the new mode needs; "No velocity yet" in the header (FR-005, FR-009, FR-020).

---

## Phase 5: User Story 3 - Task hours (P2)

**Goal**: meters in hours from Remaining Work, and a bar per activity.

**Independent Test**: spec US3 (current sprint, 6 h/day, hours from today; unassigned Tasks in team and activity bars only).

- [ ] T012 [US3] [UI:variant] Meter in hours and the per-activity bar (red against 0h) in `LoadMeter/` and new `src/webview/components/SkillBar/`; option "Check each person's activities"; Task-hours layout (no pool lanes, unassigned Tasks in activity bars, FR-007). Reference: T005 board. Self-check: ui-check

---

## Phase 6: User Story 4 - Skills from activities, pools and warnings (P2)

**Goal**: skill groups, pools, skill bars and the "No capacity in …" warning in PBI estimates.

**Independent Test**: spec US4 (Team C, tags `UI`/`Frontend` mapped to Design).

- [ ] T013 [US4] `people/skills.ts` with tests: people's activities, a PBI's skill from tags, area, field or title pattern with the map (same name, case ignored), skill bars (FR-011–FR-013).
- [ ] T014 [US4] [UI:variant] Pool lanes and skill bars in PBI estimates, warning mark on `PlanCardItem/`, "No skill" header with **Open Capacity page** (message `openCapacityPage`) (FR-014). Depends on T013. Reference: T005 board. Self-check: ui-check
- [ ] T015 [US4] [UI:new] Source and map section of `CapacitySettings/` (message `skillValues`, values read only while shown; FR-020). Depends on T010, T013. Reference: T009 board. Self-check: ui-check

---

## Phase 7: User Story 5 - Assign PBIs to people (P2)

**Goal**: give a PBI to someone by lane drop, drawer drop or **Assign to…**.

**Independent Test**: spec US5 (drop Ann's PBI on Bo's lane in the next sprint; Undo restores both).

- [ ] T016 [US5] `people/candidates.ts` and `assign.ts` with tests: free room, ranking (FR-010, FR-019), who can drop where, dialog lines, refusals (skill, other team). Port OLD `plannerCandidates.ts`.
- [ ] T017 [US5] Writes: plan kind `assign` in `src/store/plannerWriter.ts` (one PATCH per item, `test /rev`, sprint with it, Tasks untouched), `assign` on the Change line, undo on a fresh read in `src/core/planner/undo.ts` and `writes.ts` (FR-015, FR-017).
- [ ] T018 [US5] [UI:port] Drop on a lane or pool with the dashed "Give to Bo · Sprint 7" label, `MoveDialog/` lines ("Ann → Bo", started, capacity); nothing offered in Task hours or with no mode. Depends on T016, T017. Reference: OLD drop-on-person. Self-check: ui-check
- [ ] T019 [US5] **Assign to…**: `data-vscode-context` on cards (`src/webview/contextMenu.ts`), command `romeo-azdo.planner.assignTo` (webview/context only, package.json), QuickPick ranked by `candidates.ts` with a search over members, one dialog for picked cards (plan Decisions). Depends on T016, T017.

---

## Phase 8: User Story 6 - Edit an estimate on the card (P3)

**Goal**: click a PBI's estimate while editing, Enter writes.

**Independent Test**: spec US6 (empty to 3; meter and "not estimated" count update; Undo empties).

- [ ] T020 [US6] Plan kind `estimate` in `src/store/plannerWriter.ts` (`test /rev`, add the field; empty removes it), `estimate` on the Change line, undo; message `estimateWrite` (FR-016).
- [ ] T021 [US6] [UI:port] Port OLD `EstimateCard` as `src/webview/components/EstimateCard/` (empty, editing, invalid, writing; Enter and Esc) and the click in `PlanCardItem/`, editing only. Depends on T020. Reference: OLD stories. Self-check: ui-check

---

## Phase 9: User Story 7 - Capacity while planning in Teams (P3)

**Goal**: the drawer under the Teams board, per mode.

**Independent Test**: spec US7 (PBI estimates: select an unassigned Design PBI, ranked rows with "+3"; Task hours: "34h / 40h").

- [ ] T022 [US7] [UI:variant] Design the "035 Drawer" board with `/ui-design` (Opus): PBI rows with ranking and "+N", Task skill rows open and closed, folded; owner approves; record the board and canvas link here.
- [ ] T023 [P] [US7] `people/drawer.ts` with tests: rows per mode, header numbers, over only, ranking with missing sprint, estimate or skill (FR-018, spec US7 scenarios). Port OLD `plannerDrawer.ts`.
- [ ] T024 [US7] [UI:variant] `src/webview/components/CapacityDrawer/` and its host in `src/webview/planner/` (docks under Teams, option "People capacity in Teams", height, sort, folded and over-only kept; a row is a drop target = assign, T016–T018). Depends on T022, T023. Reference: OLD `CapacityDrawer` and T022 board. Self-check: ui-check

---

## Phase 10: Polish

- [ ] T025 [P] Guide: write docs/guide/people-and-capacity.md from [guide-notes.md](guide-notes.md) (its first lines say how); link section in docs/guide/release-planner.md; the two settings in docs/guide/settings.md.
- [ ] T026 [P] Set the spec 035 status in specs/README.md; update docs/architecture.md for the new store.
- [ ] T027 Run the Checks of plan.md (1–6) on the test organization and `npm run check`; report any file over its size limit.

---

## Dependencies & Execution Order

T001 before the read code of T004; T002–T004 block every story. US1 first: US2–US5 and US7 share `PeopleBoard`, `App` and `plannerPanel.ts`. T008 after T005; T010 after T009; T015 after T010, T013; T018–T019 after T016–T017; T024 after T022, T023 and US5. UI ports have no design task (FR-021). The canvas rounds T005, T009 and T022 can run early, beside the pure-module tasks.

## Implementation Strategy

MVP = US1 after Phase 2, with US2 to choose a mode. US3 and US4 deepen the modes; US5–US7 add writes and the drawer. Polish last.

## Implement chats

- **Chat A**: T001–T004 (API check, pure core, store; no UI). Move T001 to its own chat if the test organization work runs long.
- **Chat B**: T005–T011 (US1 and US2: People board, switch, settings; the two canvas rounds first, with owner approval).
- **Chat C**: T012–T015 (US3 and US4: hours meter, skills, pools, warning, map; same webview files).
- **Chat D**: T016–T021 (US5 and US6: candidates, assign, estimate; same writer and undo files).
- **Chat E**: T022–T027 (US7 drawer, then guide and checks). Move T025–T027 to a sixth chat if heavy.

Each chat delegates its tasks to Sonnet sub-agents and commits at its end, with the tasks ticked.
