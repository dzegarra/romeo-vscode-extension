---
description: "Tasks of 032: Release planner, part 1 (Teams view and moving PBIs)"
---

# Tasks: Release planner, part 1 (Teams view and moving PBIs)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Tests**: every `src/core/planner/` module has a test written first, on recorded answers of the four processes (FR-018, constitution VI); components have stories for each state of the plan's UI table; the page has a `*.browser.test.tsx`.

**Organization**: by user story: US1 (P1) is the MVP, US3 (P1) moves a PBI, US2 (P2) draws dependencies. Old code: `vscode-azdo-workitems/src/views/planner/` (list in spec "Old files"); port the pure modules to `src/core/planner/` and replace the column index by day ranges (plan Decisions). No type, state, tag or field name of one process (constitution I).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallel (other files, no dependency on an unfinished task)
- **[UI:port] / [UI:variant]**: the path from the plan's UI table. Ports skip the canvas; the variant board (T015) needs the owner's approval before T016, T017 and T027
- Paths from the repository root; tests sit next to their module; commit at the end of each implement chat on `main`

---

## Phase 1: Setup

- [x] T001 Add to `package.json` the command `romeo-azdo.planner.open` (title-menu button of the sidebar view) and the six `romeo-azdo.planner.*` settings of FR-001 (`teams` default = `teams.followed`, `release`, `lockAfterMinutes` 10, `epicColours`, `hideTitlePrefixes` on, `refreshOnReturn` on); feature name `releasePlanner` for the request log.
- [x] T002 [P] Verify API-TEAM-20 (iteration tree, one request) on the test org and add `iterationTree` in `src/azdo/endpoints/wit.ts` with a test on a recorded fixture; add a third team on a 3-week cadence to the Scrum project of the test org and record the fixtures of the four processes under `src/core/planner/fixtures/` (plan Constitution VI).

---

## Phase 2: Foundational (blocks every story)

- [x] T003 [P] Test first, then `src/core/planner/dates.ts` and `release.ts`: day = UTC day number (nearest-midnight rule, PLANNER-76), release as node or range, its range from the teams' sprints (node dates widen it), default release (FR-002; old `plannerDates`, `plannerRelease`, `plannerSprints`).
- [x] T004 [P] Test first, then `src/core/planner/cadences.ts`: cadence key = ordered (start, finish) of a team's dated sprints; header names merged per 022 (`core/timeline/sprintMerge`); projected sprints to the release end; overlapping sprints of one team start at the earlier one's end; undated sprints dropped (FR-003, spec edge cases).
- [x] T005 [P] Test first, then `src/core/planner/geometry.ts`: x = (day − release start) × pxPerWeek / 7, the eight zoom steps and eagle view below 80, sprint span `[start, finish + 1)`, level insets, visible day range ± 14 days in 7-day buckets (FR-004, FR-005; old `plannerGeometry`).
- [x] T006 [P] Test first, then `src/core/planner/levels.ts`: requirement, card and group levels from `backlogconfiguration` (portfolio by rank, `Custom.<guid>` ids), chosen pair of Options > Levels, nearest ancestor on a level, level names, bugs as cards only for `bugsBehavior` = requirements, `backlogVisibilities` ignored (FR-006; API-PROC-1, API-PROCX-5, API-TEAM-4).
- [x] T007 Test first, then `src/core/planner/query.ts`, `items.ts`, `lanes.ts`, `model.ts`: the WIQL of FR-015, team of an item from each team's team field with `includeChildren` (API-TEAM-6), tone and progress from state categories, effort from the Effort role (FR-007, FR-008), placement by the iteration's dates with the `sprint` badge, "No sprint", "No <level>" groups, effort and counts per lane (old `plannerQuery`, `plannerItems`, `plannerLanes`, `plannerModel`, `plannerProgress`, `plannerLaneStats`, `plannerRisks`). Depends on T003–T006.
- [x] T008 [P] Test first, then `src/core/planner/packing.ts`, `layout.ts`, `colours.ts`, `flash.ts`, `stripFlags.ts`, `noSprint.ts`: first-fit packing and row layout by day intervals, Epic colours, strip flags, the release strip marks (FR-010; old `plannerPacking`, `plannerLayout`, `epicColours`, `plannerColour`, `plannerFlash`, `plannerStripFlags`, `plannerNoSprint`). Depends on T005.
- [x] T009 [P] `src/core/planner/noProcessNames.test.ts`: greps the folder for the four processes' type, state and field names (SC-005), as `core/timeline`'s.
- [x] T010 `src/webview/plannerProtocol.ts`: types `Release`, `Cadence`, `Levels`, `PlanItem`, `DropTarget`, `ChangeGroup` and the messages of plan Data and Messages, `parsePlannerMessage` with limits (ids ≤ 64 chars, closed option names, arrays ≤ 200); tested.
- [x] T011 `src/store/plannerStore.ts` (+ test): load per FR-015 (iteration tree and team metadata cached, one WIQL, revision read in batches of 200, full read only of what changed, revision cache on disk through `store/cache.ts`, parents and link ends in batch), refresh on return (API-WI-7), nothing while hidden, release and options in `workspaceState`, last plan kept with an error on failure. Depends on T002, T007, T010.
- [x] T012 `src/views/plannerPanel.ts`, `plannerPanelHost.ts` and `src/commands/planner.ts` (+ tests): the single reused `WebviewPanel`, `romeo-azdo.planner.open` (optional work item id, PLANNER-157 line), title button, message routing, lock state in the host (PLANNER-69, `lockAfterMinutes`); wire in `src/extension.ts`. Depends on T001, T010, T011.

**Checkpoint**: commit "032 foundation".

---

## Phase 3: User Story 1 - See the release across teams (P1) 🎯 MVP

**Goal**: FR-001 to FR-010, FR-017. **Independent test**: plan Checks 1 and 6.

- [x] T013 [US1] Wire the model into `plannerPanel.ts`: send `plan` on `ready`, on release or options change and on `refresh`; handle `chooseRelease` (node list + "Date range…"), `setOptions`, `setEpicColour`, `openItem`; footer text of what loads. Depends on T011, T012.
- [x] T014 [P] [US1] [UI:port] `PlanCard`, `PlanCardItem`, `PlanBadge`, `LaneLabel` in `src/webview/components/` (old components; `RefBadge` of 018, `late`/`same`/`sprint` badges only): Epic, Feature, PBI, Bug, tones, pending, not planned, eagle view; stories for each state. Reference: old components, screenshots kept outside the repo. Self-check: ui-check.
- [x] T015 [US1] [UI:variant] Design the variant board with `/ui-design` (`ui-designer`, Opus, dark only, 1200 px, judged at 600 px or more): axis with one header row per cadence and the thin date row (old `PlannerAxis` + 014 stacked brackets), per-lane sprint lines and current band, gap between sprints, drop highlight in lane and header row (allowed, refused with reason, projected). Owner approves; record the board, its page and the canvas link here. Approved 2026-12-05: boards "Release planner axis" (`planner-axis.dc.html`, T016, T017) and "Release planner drop target" (`planner-drop.dc.html`, T027), page "Release planner" of the Sprint sidebar canvas, <https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL>. Team headers are `TeamBadge`s; a sprint runs to the day before the next starts; today's line crosses the date row and lanes only; no weekend bands.
- [x] T016 [US1] [UI:variant] `PlannerAxis` (+ `NowLine`, projected sprints hatched, eagle view) in `src/webview/components/PlannerAxis/` to match T015's board. Reference: the board. Stories: one cadence, three cadences, projected, current. Self-check: ui-check. Depends on T015.
- [x] T017 [US1] [UI:variant] Lane backdrop `PlannerCells` (sprint lines, current band, gap) in `src/webview/components/PlannerCells/` to match T015's board. Stories: one cadence, mixed cadences, gap. Self-check: ui-check. Depends on T015.
- [x] T018 [P] [US1] [UI:port] `PlannerBoard`, `TeamsBoard`, `PlannerSkeleton`, `ReleaseStrip` (release range, cadence sprints created, today, end) in `src/webview/components/`: lanes with Epics folded, Features in packed rows, opened Feature with PBIs, "No sprint", no sprints lane, not-read lane; virtualization by day buckets. Stories: folded, unfolded, no sprints, not read, loading. Reference: old components. Self-check: ui-check. Depends on T016, T017.
- [x] T019 [P] [US1] [UI:port] `PlannerHeader` (release menu with "Date range…"), `PlannerToolbar` (zoom steps, "‹ Today", ← →), `PlannerLegend`, `PlannerOptions` (Levels, colours by Epic, title prefixes, refresh on return), `EpicColourPicker`, `HoverCardHost` on 018 `Popover`, footer = `TimelineFooter`. Stories: locked, editing, loading, up to date, error. Reference: old components. Self-check: ui-check.
- [x] T020 [US1] [UI:port] The page `src/webview/planner/` (`main.tsx`, `App.tsx`, `page.css`, `fixtures.ts`, `Screens.stories.tsx`) with `usePlannerScroll`/`usePlannerAnchor` on days (zoom anchor, "‹ Today" centres today), screens: first load, one cadence, three cadences, Basic (no group level), error; `App.browser.test.tsx` (rows appear, `chooseRelease`, `setOptions`, `openItem`, two header rows for 2- and 3-week teams). Add `vite.webview.planner.mts` (`webviewConfig("planner", "src/webview/planner/main.tsx", false)`) and append it to the `build` script: the host (T012) already loads `dist/webview/planner.js` and `planner.css`. Depends on T013, T014, T018, T019. Self-check: ui-check.

**Checkpoint**: commit "032 US1".

---

## Phase 4: User Story 3 - Move a PBI to another sprint (P1)

**Goal**: FR-011 to FR-014, FR-016. **Independent test**: plan Checks 3 to 5.

- [x] T021 [P] [US3] Test first, then `src/core/planner/drop.ts`: sprint of the lane's team under a day, highlight range, "Drop: <sprint> · N wd" (working days, API-TEAM-4), refusals (gap, projected sprint, same sprint, item loaded only for a link, another lane) (FR-012; old `plannerDrag`, `plannerMove` checks).
- [x] T022 [P] [US3] Test first, then `src/core/planner/move.ts`, `writes.ts`, `pending.ts`: one read of the item and its Tasks, plan of PATCHes (`System.IterationPath` of the PBI or Bug, then each Proposed Task; others stay and are listed) with `test /rev`, dialog need, pending marks (FR-013, FR-016; old `plannerMove`, `plannerWrites`, `plannerPending`).
- [x] T023 [P] [US3] Test first, then `src/core/planner/changes.ts`, `undo.ts`, `lock.ts`: change groups per release key (node path or `range:<start>..<end>`) kept 30 days, undo with the revision test so a newer change gives the conflict line, partly applied, lock timer (FR-011, FR-014, SC-003; old `plannerChanges`, `plannerChangeLog`, `plannerLock`).
- [x] T024 [US3] `src/store/plannerWriter.ts` (+ test): one action at a time on the gateway's PATCH (API-WI-22 pattern), change log in `globalState`, `writeProgress`, `pending` and `changes` messages; the host checks lock and drop again (constitution III). Depends on T012, T022, T023.
- [x] T025 [US3] Handle `lock`/`unlock`, `drop`, `confirmMove`, `cancelMove`, `undo` in `plannerPanel.ts` with `drop.ts` re-checked in the host. Depends on T021, T024.
- [x] T026 [P] [US3] [UI:port] `MoveDialog` (side effects, conflict), `ChangeLogPanel` (applied, partly, undone, Undo) in `src/webview/components/`. Stories: with side effects, conflict, partly applied, undone. Reference: old components. Self-check: ui-check.
- [x] T027 [US3] [UI:variant] `DragLayer` and drop highlight (lane sprint days, header-row highlight, label with reason when refused) with `usePlannerDrag`/`usePlannerWrite` in `src/webview/components/DragLayer/` and `src/webview/planner/`, to match T015's board; Edit plan toggle, locked = no drag. Stories: allowed, refused, projected. Reference: the board. Self-check: ui-check. Depends on T015, T020, T025, T026.

**Checkpoint**: commit "032 US3".

---

## Phase 5: User Story 2 - Dependencies on the board (P2)

**Goal**: FR-009, FR-017. **Independent test**: plan Check 2.

- [x] T028 [P] [US2] Test first, then `src/core/planner/links.ts`, `relations.ts`, `arrows.ts`, `routes.ts`: predecessor and successor links of PBIs and Bugs, kind by dates (`earlier` when the predecessor's sprint ends on or before the successor's start, `same` on overlap, `late` otherwise), chevrons, rails in the inset gap, stubs and tags for long links (PLANNER-60), roll-ups between folded Epics, `late` and `same` badges on PBIs and Features (old `plannerLinks`, `plannerRelations`, `plannerArrows`, `plannerRoutes`).
- [x] T029 [US2] Add links to the load of `plannerStore.ts` (read fresh, FR-015) and to the `plan` message; a click on an arrow into a closed Feature sends `openItem`/unfolds it. Depends on T011, T028.
- [x] T030 [US2] [UI:port] `ArrowLayer` in `src/webview/components/ArrowLayer/` (rest faint, hover, stubs with tags, roll-up, click opens the Feature) and its use in the page. Stories: rest, hover, long link stubs, roll-up; browser test for the red `late` arrow across cadences. Reference: old component. Self-check: ui-check. Depends on T020, T028, T029.

**Checkpoint**: commit "032 US2".

---

## Phase 6: Polish

- [x] T031 [P] `docs/guide/release-planner.md`, README settings and command, component READMEs; spec `Status` to Implemented.
- [ ] T032 Run the Checks of plan.md on the test org (all six); `npm run check`; request count of a warm reload (SC-006).

---

## Dependencies & Execution Order

- Setup → Foundational → US1 → US3 → US2. US2 needs only the page of US1; US3 needs the page, the panel and T015's board. T015 (design) can start with Phase 2, as soon as the owner is free, and blocks T016, T017 and T027.
- Within a story: tests first, core before store, store before panel, panel before components' wiring.

## Implementation Strategy

MVP = Setup + Foundational + US1: the board with cadences. US3 next (the reason for the planner), then US2. Parts of US1 that are ports (T014, T018, T019) start at once; the variant parts wait for the approval of T015.

## Implement chats

1. **Chat A: T001–T012** (Setup and Foundational): pure core, store, panel host; one area (`core/planner`, `store`, `views`), so one chat. If heavy, move T008 to chat B.
2. **Chat B: T013–T020** (US1): the view and its components. Starts with T015 (design) if it is not approved yet; stop the chat after the board is approved when the owner is not there, and resume at T016.
3. **Chat C: T021–T027** (US3): drop, writes, undo, dialog, drag; shares the panel and the page with chat B, so it follows it.
4. **Chat D: T028–T032** (US2 and Polish): arrows and docs; can share chat C if C stays light.

Each chat delegates its tasks to Sonnet sub-agents and commits at its end with the tasks ticked (lowercase `[x]`).
