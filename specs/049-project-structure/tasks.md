# Tasks: Project structure panel

**Input**: [spec.md](./spec.md), [plan.md](./plan.md). Paths are from the repo root.

**Format**: `[ID] [P?] [Story] [UI:…] Description`. [P] = different files, no dependency. Unit tests (constitution VI) go with the code they cover. Every UI task names its reference and ends with "Self-check: ui-check" (both themes, 600 px).

## Phase 1: Foundational (blocks every story)

- [x] T001 Create `src/core/structure/model.ts` (types of plan Data) and `paths.ts`: one path key built from names for both path formats (API-TEAM-8, -22), a helper to match a team's sprint by node `identifier`, then by key. Tests: both formats meet; project root handled.
- [x] T002 [P] Create `src/core/structure/teams.ts`: column order (user's teams first, then alphabetical), `yours`, status `ok` / `notSetUp` (no area values, or backlog iteration unset = all-zero GUID, API-TEAM-3) / `unreadable` with reason. Tests.
- [x] T003 [P] Record the answers of the four test projects (teams, `teamsettings`, `teamfieldvalues`, team iterations, iteration tree, area tree; plus one unconfigured team) as fixtures, with the same recorder and place as the planner's (`src/core/planner/plannerFixture.ts`). No personal data.
- [x] T004 [UI:new] Design with `/ui-design` (Opus), owner approval before any UI code: the page (toolbar, tabs, legend, toggles), the matrix (fixed tree column, team headers with "Your team", hint labels, header menu for the links), the mark set and its combinations in one cell, and the states of plan UI table. Dark only, 600 px, one board per screen or component, under 30 KB. Also decides: how "inherited" differs from "owned", and where "Couldn't read" shows. Approved 2026-12-13: boards "Teams, areas and iterations · page", "· filter and states", "· matrix" and "· marks" on the canvas page **Teams, areas and iterations** (https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL). Decisions: owned = filled pill, inherited = dashed pill on a rail from the owner; "Couldn't read" in the team header (amber glyph, tinted empty column) plus one line under the legend; each column in its team colour (setting, on by default; off = one accent); names never uppercased.

**Checkpoint**: types, path key, team columns and fixtures exist; the design is approved.

---

## Phase 2: User Story 1 - See which team follows which iteration (P1) 🎯 MVP

**Goal**: the Iterations tab. **Independent Test**: on Scrum, each team's column equals its Iterations settings page, with backlog, default and current marks.

- [x] T005 [US1] Create `src/core/structure/iterations.ts`: iteration rows from the tree (names, depth, dates as date part, API-TEAM-9) with marks `selected`, `current` (server `timeFrame`, API-TEAM-11), `backlog`, `default` (macro → no mark, text for the header tooltip), and the "Show past" filter keeping rows that are some team's current sprint or a parent of a shown row (FR-003–005). Tests on the four fixtures: overlap (API-TEAM-12), sprint missing from the tree (`unknownSprints`), node without dates.
- [x] T006 [US1] Create `src/store/structureStore.ts`: reads `projectTeams`, `iterationTree`, `areaTree` and per team `teamSettings`, `teamFieldValues`, `teamIterations`; at most 4 teams at a time; `QueryCache` with `DAY_MS`; a failed team becomes `unreadable`, the rest load (FR-010); reloads on project change or sign-out; `refresh()` bypasses the cache; reads only while visible (FR-015). Tests with fake deps: request count = 2 + 3 × teams, 0 on reopen, one failing team.
- [x] T007 [US1] Create `src/views/structurePanel.ts` + `structurePanelHost.ts` (copy of the glossary pair), `src/webview/structureProtocol.ts` (+ test: `ready`, `refresh`, `openLink`; `model`, `refreshing`), `src/commands/structure.ts` and the wiring in `src/extension.ts`: command `romeo-azdo.structure.open` ("Show teams, areas and iterations"), one reused tab, global refresh also refreshes it (FR-013). `package.json`: command and the sidebar "…" menu entry in `2_settings`, next to the Glossary.
- [x] T008 [US1] [UI:new] Components `StructureMark` and `StructureMatrix` in `src/webview/components/` (+ README, stories, `index.ts` exports): tree column and team header row sticky, horizontal scroll, `role="treegrid"`, fold per row, tooltips through `HoverCardHost` (FR-007). First look in baby-ui, then shadcn, then spectrum-ui for a tree grid (baby-ui has none, searched 2026-12-13); say in the report if built from scratch. Stories: one team, 20+ teams, long names, folded, deep tree, unreadable team, each mark alone and combined. Reference: T004 board. Self-check: ui-check.
- [x] T009 [US1] [UI:new] Page `src/webview/structure/` (entry + page): toolbar (Refresh, "Show past"), tabs with `SidebarTabs`, legend (FR-008), the Iterations tab, states loading / no project / no teams; team colours per column with setting `romeo-azdo.structure.teamColours` (default on, in `package.json` and sent by the host with the model; off = one accent), names as received, no uppercase (FR-018). Stories for each, team colours on and off. Reference: T004 board. Self-check: ui-check.

**Checkpoint**: US1 works on its own: the command opens the panel with the Iterations tab.

---

## Phase 3: User Story 2 - See which team owns which area (P2)

**Goal**: the Areas tab. **Independent Test**: on Scrum and Custom, columns equal the Areas settings pages; a sub-area under "with sub-areas" shows the inherited mark.

- [ ] T010 [US2] Create `src/core/structure/areas.ts`: rows from the area tree (keys from names, API-TEAM-22), marks `ownsWithChildren`, `ownsOnly`, `inherited` (any descendant of an area owned with sub-areas), `default`; `teamFieldIsArea` false → no area marks. Tests on the fixtures: parent with children + child owned by another team, a team listing both parent and child.
- [ ] T011 [US2] [UI:new] Areas tab in `src/webview/structure/` using `StructureMatrix`, with its own legend and stories (inherited, default area, two teams on one area, team field other than the area path). Reference: T004 board. Self-check: ui-check.

**Checkpoint**: both tabs work.

---

## Phase 4: User Story 3 - Spot set-up gaps (P3)

**Goal**: quiet hints. **Independent Test**: the unconfigured team shows "Not set up"; an unowned area shows "No team"; the filter leaves only labelled rows.

- [ ] T012 [US3] Add hints to `iterations.ts`, `areas.ts` and `teams.ts` (FR-009): `noTeam` on an unowned area and on a dated iteration no team follows, `shared` with the team count, `notSetUp`; none of the all-team hints on a tab while any team is `unreadable` for it (FR-011); `onlyHints` filter keeping the parents of labelled rows (FR-012). Tests: a failed team removes the hints; shared counts a team once.
- [ ] T013 [US3] [UI:variant] Hint label (variant of `Badge`), the header states "Not set up" and "Couldn't read" with tooltip, and the "Only rows with a hint" toggle in the page toolbar. Stories for each. Reference: T004 board and `Badge`. Self-check: ui-check.

---

## Phase 5: User Story 4 - Go fix it in Azure DevOps (P3)

**Goal**: links to the settings pages. **Independent Test**: each link opens the right page; after a change there, Refresh shows it.

- [ ] T014 [US4] Check on the test organization the web addresses of the project's Iterations and Areas pages and of a team's Iterations and Areas pages; write them in `docs/azure-devops-api.md` as verified facts (constitution V) with the date and project. Build nothing before this is recorded.
- [ ] T015 [US4] Create `src/core/structure/links.ts` (pure address builder from T014, tests with names needing encoding) and handle `openLink` in `structurePanel.ts` with the real opener supplied by the host (FR-014).
- [ ] T016 [US4] [UI:variant] Team header menu and toolbar buttons "Open … in Azure DevOps" in `src/webview/structure/` and `StructureMatrix`. Stories. Reference: T004 board. Self-check: ui-check.

---

## Phase 6: Polish

- [ ] T017 Docs: a short `docs/` entry or the existing command list gets the new command; READMEs of the two components; the Glossary or user guide, if one lists commands, names it.
- [ ] T018 Run the six Checks of plan.md on the test organization (four processes), count requests in the request log (SC-003), then `npm run check` once. Tick the tasks.

## Implement chats

1. **Chat A: T001–T003, T005–T007** (logic, store, panel and command; no UI): all in `src/core/structure`, `src/store`, `src/views`, `src/commands`. T003 needs the test organization.
2. **Chat B: T004** (design only, `/ui-design`, owner approval). Can run any time, even before A.
3. **Chat C: T008–T009** (US1 UI): needs A and B approved.
4. **Chat D: T010–T013** (US2 and US3): logic in T010 and T012 can start after A; UI after C.
5. **Chat E: T014–T018** (US4 and polish): T014 can run earlier, alone.

Each chat delegates its tasks to Sonnet sub-agents and commits at its end, with the tasks ticked.
