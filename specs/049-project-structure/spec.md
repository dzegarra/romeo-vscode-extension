# Feature Specification: Project structure panel

**Feature Branch**: `049-project-structure`

**Created**: 2026-12-13

**Status**: Draft

**Input**: Owner, 2026-12-13: a command that opens a new panel showing the Teams, Areas and Iterations of the current project and how they relate. Azure DevOps shows each on a different screen (the project's Iterations and Areas pages, then one settings page per team), so the relations are hard to see, above all which team follows which iteration.

Owner decisions of 2026-12-13: (1) **read-only**; changes are made in Azure DevOps through links; (2) **all teams** of the project, not only the user's; (3) **two matrices with one column per team**: an Iterations tab (the iteration tree as rows) and an Areas tab (the area tree as rows); (4) four set-up hints: areas owned by no team, areas shared by several teams, teams not set up, dated iterations no team uses.

A new feature, not a port: the old project has no such view. Every read it needs is verified and already has an endpoint (API-TEAM-4, -6, -7, -20, -22; the project's teams through the team store).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - See which team follows which iteration (Priority: P1)

The user runs **Romeo: Show teams, areas and iterations** (Command Palette, or the sidebar's "…" menu). A panel opens on the Iterations tab: the project's iteration tree down the left (each dated node with its dates), one column per team. A cell is marked where the team has picked that iteration as a sprint; the team's current sprint, its backlog iteration and its default iteration have their own marks. A legend explains the marks.

**Why this priority**: this is the relation Azure DevOps hides most (one settings page per team) and the reason for the feature.

**Independent Test**: on the Scrum test project, open the panel: each team's column marks exactly the sprints its Iterations settings page lists, its backlog iteration and its current sprint (the one API-TEAM-11 names).

**Acceptance Scenarios**:

1. **Given** Team A follows Sprint 1–3 and Team B follows Sprint 2–4, **When** the panel opens, **Then** Sprint 2 and Sprint 3 are marked in both columns, Sprint 1 only in A's, Sprint 4 only in B's.
2. **Given** a team whose backlog iteration is "Release 1", **Then** the "Release 1" row carries the backlog mark in that team's column.
3. **Given** a team's current sprint ended last week and the next one has not started (API-TEAM-11), **Then** that sprint still carries the current mark and stays visible with past sprints hidden.
4. **Given** a parent node without dates ("Release 1"), **Then** its row shows no dates and can be folded; folding hides its children's rows in every column.
5. **Given** a team's default iteration is the macro "@CurrentIteration", **Then** no row gets the default mark and the team's header tooltip says "New items go to the current sprint".

---

### User Story 2 - See which team owns which area (Priority: P2)

The Areas tab shows the area tree down the left and the same team columns. A cell is marked where the team owns the area, with a different mark for "with sub-areas" and "this area only"; a sub-area covered through a parent's "with sub-areas" shows an inherited (lighter) mark. The team's default area has its own mark.

**Why this priority**: the second relation the owner named; less hidden than iterations, since each team has one Areas page, but the cross-team view is still missing.

**Independent Test**: on the Scrum and Custom test projects, each column matches the team's Areas settings page; a sub-area under a "with sub-areas" area shows the inherited mark.

**Acceptance Scenarios**:

1. **Given** Team A owns "Web" with sub-areas and "Web\Admin" exists, **Then** "Web" has A's owned-with-sub-areas mark and "Web\Admin" has A's inherited mark.
2. **Given** Team B owns "Web\Admin" only (without sub-areas), **Then** "Web\Admin" carries both A's inherited mark and B's own mark.
3. **Given** a team's default area is "Web", **Then** the "Web" row carries the default mark in that team's column.

---

### User Story 3 - Spot set-up gaps (Priority: P3)

The panel points out, as quiet labels (not warnings), what it knows for certain is odd in the set-up: an area no team owns ("No team": its work items are on no team's backlog), an area owned by several teams ("Shared by N teams"), a team with no area or no backlog iteration ("Not set up", in its column header), and a dated iteration no team follows ("No team"). A filter in the toolbar shows only rows with a label.

**Why this priority**: useful once the two matrices exist; they already make the gaps visible to a careful eye.

**Independent Test**: on the test organization, a team created through the API (API-TEAM-3) shows "Not set up"; a new area that no team owns shows "No team"; turning on the filter leaves only labelled rows.

**Acceptance Scenarios**:

1. **Given** an area that no team owns, directly or through a parent's sub-areas, **Then** its row shows "No team".
2. **Given** "Web" owned by Team A with sub-areas and "Web\Admin" owned by Team B, **Then** "Web\Admin" shows "Shared by 2 teams" and "Web" shows nothing.
3. **Given** one team's areas could not be read, **Then** no "No team" and no "Shared" label is shown on the Areas tab (FR-011).

---

### User Story 4 - Go fix it in Azure DevOps (Priority: P3)

Each team header offers "Open team's iterations in Azure DevOps" and "Open team's areas in Azure DevOps"; the tab toolbar offers "Open project iterations" / "Open project areas". After the user changes something there and presses Refresh, the panel shows the change.

**Why this priority**: the panel is read-only (owner decision 1); links close the loop but are not needed to read it.

**Independent Test**: each link opens the matching Azure DevOps settings page for the right team; after selecting a sprint there, Refresh marks it.

### Edge Cases

- No project chosen: empty state with a "Choose project" action.
- A project with one team: one column; all hints still apply.
- Many teams (20+): the tree column stays fixed, team columns scroll sideways; team names longer than the column are cut with an ellipsis and shown in full in the tooltip.
- A team that follows an iteration whose node was deleted or that the tree does not list: the team's header tooltip names it; no row is invented.
- Iteration and area paths come in two formats (API-TEAM-8, API-TEAM-22): matching ignores the format.
- A deep tree (5+ levels): indentation stays readable at 600 px.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: A command "Show teams, areas and iterations" (Romeo category, also in the sidebar's "…" menu) opens the panel in an editor tab for the current project; running it again reveals the open panel.
- **FR-002**: The panel has two tabs, Iterations and Areas, sharing one toolbar (Refresh, the project links of FR-014) and one set of team columns: every team of the project, the user's own teams first, then the teams most likely active (a current or future sprint, A–Z), then those with only past sprints (latest last sprint first), then those with no sprints or unreadable (A–Z); the user's teams carry a "Your team" mark. A header shows the team's badge (and "Your team") above its name; the tree column can be resized.
- **FR-003**: Iterations tab: rows are the project's iteration tree in Azure DevOps order, foldable at every level, all expanded at first. A node with dates shows them (date part only, API-TEAM-9).
- **FR-004**: Iterations tab cells: "selected" where the team follows the iteration (API-TEAM-7); "current" on the team's current sprint (the `current` timeframe of API-TEAM-7/-11); "backlog iteration" and "default iteration" (API-TEAM-4) on those nodes. A cell can carry several marks.
- **FR-005**: Past iterations (finish date before today) are hidden by default behind a toolbar toggle "Show past iterations"; a past iteration that is some team's current sprint, or a parent of a shown row, stays shown.
- **FR-006**: Areas tab: rows are the project's area tree, foldable, all expanded at first. Cells: "owns with sub-areas", "owns this area only" (API-TEAM-6 `includeChildren`), "inherited" on every descendant of an area owned with sub-areas, and "default area" (`defaultValue`).
- **FR-007**: Hovering a cell shows a tooltip in words ("Team A follows Sprint 2 (current) · 17–28 Nov"); hovering a team header shows its backlog iteration, default iteration (or macro) and default area.
- **FR-008**: A legend below the toolbar on the Iterations tab explains the backlog and default iteration icons (the sprint pills need none). The Areas tab has no legend. Sibling iterations are listed by start date (undated last), then by name.
- **FR-009**: Hints (owner decision 4): "No team" on an area no team owns directly or by inheritance; "Shared by N teams" on an area owned (directly or by inheritance) by 2+ teams; "Not set up" on a team with no area values or an empty backlog iteration (API-TEAM-3); "No team" on an iteration node with dates that no team follows. Hints are labels, never warning colours or notifications.
- **FR-010**: A team whose reads failed shows "Couldn't read" in its header (tooltip: the reason) and an empty column; the other columns are shown as usual.
- **FR-011**: Unknown means silent: a hint that depends on every team ("No team", "Shared", the iteration "No team") is not shown on a tab while any team's reads for that tab failed.
- **FR-012**: Removed (owner, 2026-12-13): no hints filter.
- **FR-013**: Refresh re-reads the trees and every team; the global Romeo refresh does too while the panel is open.
- **FR-014**: Links (US4) open, in the browser, the project's Iterations or Areas settings page and a team's Iterations or Areas settings page. The page addresses are checked on the test organization before the links are built.
- **FR-015**: Reads happen only while the panel is visible (constitution IV). Cost on first open: the project's teams (shared with the team store, usually cached), 1 iteration tree, 1 area tree, and per team 3 reads (settings, areas, iterations): 2 + 3 × teams. The trees and team settings use the metadata cache (006); a reopen within its lifetime costs nothing, and Refresh bypasses it.
- **FR-016**: The panel is read-only: it never writes to Azure DevOps.
- **FR-017**: States, each a story: loading (skeleton), no project, project with no teams, one team unreadable, a team not set up, many teams (scroll), long names; dark and light themes; panel width 600 px.
- **FR-018**: Owner, 2026-12-13 (revised): columns and marks use one accent; a team's colour shows only on the `TeamBadge` of its header. No setting. Iteration and area names show exactly as received (no case change), so inconsistent naming stays visible.

### UI pieces

All `[UI:new]` (canvas design and owner approval first): the panel layout (toolbar, tabs, legend), the matrix (fixed tree column, team header row, mark cells), the mark set and the hint label. Reused: `SidebarTabs` or a library tab component for the tabs, `RefreshButton`, `Fold`, `Badge` for hint labels, `HoverCardHost` for tooltips, `PlannerSkeleton` patterns for loading. The plan checks baby-ui, shadcn and spectrum-ui for a table/tree grid before building one.

### Key Entities

- **Team**: id, name, "your team"; areas (values with `includeChildren`, default area), sprints (iteration ids with timeframe), backlog iteration, default iteration or macro; read status.
- **Iteration node**: id, name, path, dates (optional), children.
- **Area node**: id, name, path, children.
- **Cell**: a (row node, team) pair with its marks; computed, not stored.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: For a given sprint, the user can tell every team that follows it in under 10 seconds, without leaving VS Code (today: one settings page per team).
- **SC-002**: On the four test projects, every column matches the team's Iterations and Areas settings pages in Azure DevOps (no missing or extra mark).
- **SC-003**: A project with 15 teams opens in under 5 seconds on first open and costs at most 47 requests; a reopen within the cache lifetime costs 0.
- **SC-004**: No hint is shown that Azure DevOps contradicts (zero false hints across the four test projects and the "Not set up" test team).

## Assumptions

- The team's areas field is the area path in every test project (API-TEAM-6); a project whose team field is another field shows its values as given, and the Areas tab hints are not shown for it.
- "Current project" is the one chosen with "Choose project"; switching projects reloads the open panel.
- Out of scope: editing sprints or areas, work item counts per area or iteration, capacity, a team filter (scrolling and "your teams first" cover it for now).
