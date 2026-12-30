# Feature Specification: Release planner, part 1 (Teams view and moving PBIs)

**Feature Branch**: `main`

**Created**: 2026-12-05

**Status**: Implemented

**Input**: "Release planner" (owner, 2026-12-05), port first, the first of several specs. The old planner assumes every team's sprints share their dates; here they may not. Owner decisions of 2026-12-05: (1) a time axis in calendar days, with one sprint header row per cadence, each team lane snapping to its own sprints; (2) the release is an iteration node or a date range; (3) this spec covers the Teams view and moving a PBI. Later specs: Feature drag and Sync dates, link editing, People and capacity, creating sprints, next release and split, Find, Suggestions.

**Terms**: the old planner names Scrum levels. Here **Epic**, **Feature** and **PBI** stand for levels, never for types: the _group level_, the _card level_ (both portfolio levels, FR-006) and the _requirement level_; **Bug** is the bug category; **Task** the task level. The planner shows the process's own names ("Features", "Stories", "Issues", "Initiatives"…) and its type icons and colours. A level can hold several types; each is drawn the same way.

## Old files (port source)

Old project `vscode-azdo-workitems`, `docs/rules/8-release-planner.md` and `docs/decisions/8-release-planner.md`: the behaviour this spec keeps unless listed below. In scope: PLANNER-11, 14, 18–22, 25, 30–37, 39–49, 52–60, 63–70, 72, 73, 76–81, 91–94, 141, 149, 150, 157, 159–164, 185, 187, 191, 197, 199.

- Model: `src/views/planner/plannerModel.ts`, `plannerColumns.ts` (replaced, FR-003), `plannerLanes.ts`, `plannerItems.ts`, `plannerQuery.ts`, `plannerLoader.ts`, `plannerRelease.ts`, `plannerSprints.ts`, `plannerLinks.ts`, `plannerRelations.ts`, `plannerProgress.ts`, `plannerLaneStats.ts`, `plannerRisks.ts`, `epicColours.ts`, `plannerDates.ts`, `plannerSettings.ts`, `plannerTypes.ts`, `releasePlanner.ts`.
- Writes: `plannerLock.ts`, `plannerMove.ts`, `plannerWrites.ts`, `plannerWriter.ts`, `plannerPending.ts`, `plannerChanges.ts`, `plannerChangeLog.ts`, `plannerEditor.ts`, `plannerDropEditor.ts`.
- Webview: `webview/planner.tsx`, `PlannerContext.tsx`, `plannerLayout.ts`, `plannerPacking.ts`, `plannerGeometry.ts`, `plannerArrows.ts`, `plannerRoutes.ts`, `plannerColour.ts`, `plannerView.ts`, `plannerFlash.ts`, `plannerStripFlags.ts`, `plannerNoSprint.ts`, `plannerDrag.ts`, `usePlannerDrag.ts`, `usePlannerScroll.ts`, `usePlannerAnchor.ts`, `usePlannerWrite.ts`, and the components `TeamsBoard`, `PlannerBoard`, `PlannerAxis`, `PlannerCells`, `PlanCard`, `PlanCardItem`, `PlanBadge`, `LaneLabel`, `ArrowLayer`, `DragLayer`, `HoverCardHost`, `MoveDialog`, `ChangeLogPanel`, `EpicColourPicker`, `ReleaseStrip`, `PlannerHeader`, `PlannerToolbar`, `PlannerLegend`, `PlannerOptions`, `PlannerSkeleton`.
- Tests: the `.test.ts(x)` next to each of them.

Left for later specs: People layout, capacity, pools, skills and the drawer (PLANNER-7, 9, 24, 38, 61, 62, 142, 147, 148, 154, 173–179, 189, 190, 193, 194, 198); estimates (75); links editing (83–85, 95, 96, 180, 183, 184); Feature drag, Sync dates and derived dates (74, 87–90, 165); creating sprints (97–104); splitting a Feature into another release and undoing a move to one (110, 113, with 041); the parent mismatch badge (114, with 044); Suggestions (116–140, 172); Find and the chain (143–146, 152, 153, 155, 156, 158, 166, 169); multi-pick (181, 182); drop on a Feature (195, 196).

Left out (one team's way of working, constitution I): the UX lane (26, 170, 171), blocker tags (12), `[Release N]` titles and the `release` badge (17, 106), story points to days (4, 5), `Custom.*` fields, "System Test", requirements lead (13).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - See the release across teams (Priority: P1)

A lead opens **Release planner** (command and sidebar title menu), picks a release, and sees one lane per planner team: Epic cards (folded by default), their Feature cards in packed rows, a Feature's PBIs and Bugs when it is opened, a "No sprint" line, the lane label with counts and progress. The axis is in days; above it, one row of sprint headers per cadence, each labelled with its teams. Each lane shows its own team's sprint boundaries and current sprint band. Zoom, scroll, the release strip, hover cards, the legend, the options, colours by Epic and the footer work as in the old planner.

**Why this priority**: the view is what the rest builds on, and it already answers "where is each Feature planned, per team" for teams on different cadences.

**Independent Test**: on the test organization, two teams with 2-week sprints on the same dates and a third with 3-week sprints: the axis shows two header rows ("Team A, Team B" and "Team C"); a PBI of Team C in its sprint 4 spans exactly that sprint's days in Team C's lane.

**Acceptance Scenarios**:

1. **Given** all planner teams share their sprint dates, **Then** there is one header row and the board looks like the old planner (one column per sprint).
2. **Given** two teams number the same dates differently ("Sprint 128" and "Sprint 129"), **Then** they share a header row and the header follows 022's naming of merged sprints.
3. **Given** a Feature with PBIs in two teams, **Then** it has a card in each lane, spanning that lane's PBIs.
4. **Given** the Agile project, **Then** the cards read Features in Epics with Stories inside, and no Bug cards (bugs behave as tasks).
5. **Given** the inherited project with Initiatives above Epics, **When** Options > Levels picks Initiatives → Epics, **Then** Epic cards group by Initiative and open to their Stories or PBIs.
6. **Given** the window is scrolled to a far date, **When** "Today" in the corner is clicked, **Then** today is centred.

---

### User Story 2 - Dependencies on the board (Priority: P2)

Predecessor and successor links between PBIs and Bugs are drawn as arrows, read-only: colours by order in time, chevrons between neighbours, rails, faint until a card is hovered, long links as stubs with tags, roll-ups between folded Epics, a click on an arrow into a closed Feature opens it. PBIs and Feature cards carry the `late` and `same` badges.

**Why this priority**: across cadences, "is the predecessor finished before this starts" is the question a lead cannot answer by eye.

**Independent Test**: a PBI of Team C (3-week) whose predecessor in Team A (2-week) ends after it starts: red arrow, `late` badge on the successor.

**Acceptance Scenarios**:

1. **Given** a predecessor whose sprint ends on or before the successor's sprint starts, **Then** the arrow is `earlier` (blue), even if the two sprints have different lengths.
2. **Given** the two sprints overlap, **Then** the arrow is `same` (soft), not `late`.

---

### User Story 3 - Move a PBI to another sprint (Priority: P1)

With **Edit plan** on, the lead drags a PBI or Bug along its lane. The drop target is the lane team's sprint under the pointer: that sprint is highlighted in the lane and in its header row, with "Drop: Sprint 7 · 8 wd". A drop that needs confirmation opens the move dialog; the write moves the PBI and its not-started Tasks; the card looks pending until Azure DevOps answers; **Changes** lists it, and it can be undone.

**Why this priority**: moving work between sprints is why the planner is more than a chart (owner, 2026-12-05).

**Independent Test**: on the test organization, drag a PBI of Team C from its sprint 4 to sprint 5: its Iteration and that of its Proposed Tasks become Team C's sprint 5; Changes shows the group; Undo puts both back.

**Acceptance Scenarios**:

1. **Given** the planner is locked, **Then** no card moves, and dragging one shows the locked hint (059/FR-011).
2. **Given** the pointer is over a date where the lane's team has no sprint, created or projected, **Then** the drop is refused with the reason, and nothing is written. A projected sprint offers to create it (040/FR-015).
3. **Given** someone else changed the PBI after it was read, **When** it is dropped, **Then** the write is refused by the revision test and the error says so.

### Edge Cases

- A planner team with no sprints in the release: its lane says so, with no cards placed.
- A team whose sprints have no dates (API-TEAM-10): they are left out of its header row and its lane; its items go to "No sprint".
- Overlapping sprints of one team (API-TEAM-12): the later sprint starts its column where the earlier one ends; the overlap is not drawn twice.
- A PBI in a sprint of another team, with no planner team that has that sprint: placed by that sprint's dates with the `sprint` badge (PLANNER-186, generic).
- An area that no planner team owns: the item has no lane (PLANNER-20), and PLANNER-157 says why when asked.
- One portfolio level (Basic: Epics → Issues): it is the card level; there is no group level.
- No portfolio level with a type: requirement cards stand directly in the lane, under a "No sprint" line as usual.
- A card whose parent is not on the group level (no parent, or a parent on another level): it goes under "No <group level name>" at the end of the lane (OLD "No Epic").
- A requirement whose ancestors skip the card level: it goes under "No <card level name>" in its group.
- A level the team hides (`backlogVisibilities`, as Epics on a new Agile, Scrum or CMMI team): still drawn, since every lane must share its levels.
- A portfolio level with no type (API-PROCX-16): skipped.
- A team whose bugs behave as tasks or are off (API-TEAM-4): its Bugs are not cards (they count as Tasks of their parent).
- A team that cannot be read: PLANNER-191.

## Requirements _(mandatory)_

### What changes from the old project

- **FR-001**: Settings and commands take the `romeo-azdo.planner.` prefix: `teams` (default: the followed teams, `teams.followed`), `release`, `lockAfterMinutes` (5, from 1 to 240), `epicColours`, `hideTitlePrefixes` (on), `refreshOnReturn` (on). The options panel choices are kept (PLANNER-185).
- **FR-002**: **Release**: an iteration node or a date range. A node: the planner teams' sprints under it (at any depth), its range the span of those sprints; the node's own dates, when set, widen it (API-TEAM-20). A team that selected the node itself, with dates, and has no dated sprint under it is a **release-long team**: the node is its one sprint (060/FR-001). A range: every planner team's sprint that overlaps it. The release menu lists the nodes of the iteration tree (API-TEAM-20, one request) that hold sprints of the planner teams, or that a planner team selected, with dates and with iterations below them, then "Date range…". Default: `planner.release`, else the current iteration of the first planner team when it is such a selected node, else the node holding that team's current sprint, else the last one (PLANNER-29 generalized).
- **FR-003**: **Time axis**: the horizontal unit is the calendar day (PLANNER-1 and 2 replaced). Teams whose sprints in the release have exactly the same start and finish dates form a **cadence**; each cadence has one sprint header row in the axis, labelled with its teams (in `teams.colors` colours), the first row being the cadence of the first planner team. A sprint header shows its name (022's merged name when the teams differ), its dates and working days in its tooltip; the current one is marked. After a cadence's last created sprint, projected sprints of the same length run to the release end, hatched, as in PLANNER-2; one missing between two created sprints (their final numbers skip it or, with no numbers, a whole sprint fits) is projected too; none follows the release iteration of a release-long team. Months and today are marked on a thin date row under the header rows.
- **FR-004**: **Lanes snap to their team**: a lane draws faint lines at its team's sprint boundaries and its current sprint as the band of PLANNER-197. A PBI or Bug card spans its sprint's days; a Feature card spans its first to last PBI sprint in the lane; an Epic card spans its Features in the lane (PLANNER-21, 47). With one cadence, this is the old column grid.
- **FR-005**: **Zoom** in fixed steps of pixels per week: 30, 40, 60, 80 (default, the old 160 px per two-week sprint), 120, 160, 200, 240; PLANNER-33's anchor. The controls are every board's (058, decision 7): fold and unfold go Features, then Epics, then teams.
- **FR-006**: **Levels from the process** (constitution I, API-PROC-1, API-PROCX-5): the requirement level gives the PBI cards. The **card level** is the lowest portfolio level with a type and the **group level** the one above it (Agile, Scrum, CMMI: Features in Epics; Basic: Epics alone). With more portfolio levels (a custom "Initiatives" above Epics), Options > Levels picks the pair (any card level and one of the levels above it, or none), kept between openings; a card attaches to its nearest ancestor on the chosen level, walking up the parent links. Levels above the group level are not drawn. Bugs are cards only for teams whose bugs behave as requirements (API-TEAM-4: Scrum), on the requirement level; in Basic, the Issue is the requirement itself. Every text that counts cards uses the level's name ("5 Features", "32 Stories"). The team of an item: PLANNER-20, from each team's team field (API-TEAM-6).
- **FR-007**: **Effort** is the requirement level's Effort field (API-PROC-3), written with no unit ("5"); an unestimated PBI counts as 0 and is counted apart in progress (PLANNER-44 without the 2d rule). Days and capacity come with the People spec.
- **FR-008**: **Tone and progress** from state categories (002): Proposed → new, InProgress → committed, Resolved and Completed → done; "approved" (PLANNER-11) is dropped. "Not started" (PLANNER-73) = Proposed.
- **FR-009**: **Badges kept**: `late`, `same` (PLANNER-14, by dates: `late` when the predecessor's sprint ends after the successor's sprint starts and they do not overlap; `same` when they overlap; neither for an item placed on the release iteration of a release-long team, 060/FR-013), `sprint` (FR edge case above). Every other old badge is left for later specs or left out.
- **FR-010**: Milestones of a Delivery Plan (PLANNER-27) are left for a later spec; the release strip shows the release range, sprints created per cadence (the earliest end of a cadence's last sprint), today and the release end.

### Moving a PBI

- **FR-011**: **Lock**: the plan is locked until **Edit plan**, and the host refuses every write while it is. It locks on **Done**, when the planner is hidden or closed, and after `lockAfterMinutes` without a use (anything that writes or leads to a write: a drop, an answer to a dialog, an edit, a sync, an undo). Locking closes a dialog that waits and writes nothing; a write already running finishes, and a capacity edit still waiting in a planner being hidden is written (059/FR-008).
- **FR-012**: **Drop target**: the sprint of the lane's team whose dates contain the pointer's day (snap). The lane highlights that sprint's days and its header row highlights its header; the label is "Drop: <sprint> · N wd" (working days from the team's settings, API-TEAM-4). On a projected sprint of the lane the drop creates it first (040/FR-015). A drop is refused (PLANNER-72): no sprint of that team there, created or projected, the sprint the item is in already, an item loaded only for a link. A card cannot change lane (it would change its area).
- **FR-013**: **Writes**: `System.IterationPath` of the PBI or Bug = the team's sprint, then that of each child Task in the Proposed category (the others stay and are listed), one PATCH each with the revision test (constitution III). Feature and Epic dates are not written (later spec). PLANNER-73, 76, 79–81, 91–94 as in the old project.
- **FR-014**: **Changes and Undo**: PLANNER-77 and 78, kept per release (node path or range) for 30 days.

### Request cost

- **FR-015**: A load: per planner team, its settings, area paths and sprints (cached as team metadata, 006); one query for the release's items of the drawn levels in the teams' areas (iteration under the node or in the range's sprints, plus the node itself, for the items of release-long teams and, for every other team, "No sprint"); their parents and the link ends outside that set; work items in batches of 200 (API-WI-1). The old revision cache (fields kept by revision on disk, links read fresh) is ported: a reload reads in full only what changed. Refresh on return: PLANNER-187 (API-WI-7). Nothing is read while the panel is hidden.
- **FR-016**: A move: one read of the item and its Tasks, then one PATCH per item. Undo: one PATCH per item.

### UI

- **FR-017**: Faithful `[UI:port]` (no canvas round): cards, lane labels, arrows, hover card (the shared Popover of 018), move dialog, Changes panel, Epic colour picker, release strip, header, toolbar, legend, options, skeleton, footer (TimelineFooter). `[UI:variant]` with a canvas design and the owner's approval before code: the axis with one header row per cadence (old PlannerAxis, and 014's stacked brackets), the per-lane sprint lines and band, and the drop highlight in lane and header row. The panel is designed at 1200 px and judged at 600 px or more.
- **FR-018**: Pure modules for the model, the cadences, the snapping, the moves and the writes, tested with recorded answers of the four processes (constitution VI); the old tests are ported with the old process names replaced.

### Key Entities

- **Release**: a node path or a date range; its range; its sprints per team.
- **Cadence**: the teams that share all their sprint dates in the release; its sprints (created and projected).
- **Levels**: the requirement level, the card level and the group level (or none), with their names, types and category ids.
- **Team lane**: team, team field values, sprints, Epics, Features, PBIs and Bugs, "No sprint" items, stats.
- **Move**: item, from and to sprint, Tasks that move and stay, revisions; recorded as a change group.

## Success Criteria _(mandatory)_

- **SC-001**: With teams on 2- and 3-week cadences, every PBI card starts and ends on its own team's sprint dates (checked on the test organization).
- **SC-002**: A lead moves a PBI to another sprint of its team in one drag and, at most, one confirmation.
- **SC-003**: Every move can be undone, and no undo overwrites a newer change made by someone else.
- **SC-004**: A release of 3,000 work items scrolls without visible stutter at the default zoom, as the old planner does (only what is seen is drawn, PLANNER-36).
- **SC-005**: The planner works on the four system processes and an inherited one; no type, state or field name is written in its code.
- **SC-006**: A second load of an unchanged release reads no work item in full.

## Assumptions

- The planner teams' sprints all live in the same project.
- The test organization gets a third team on a 3-week cadence for SC-001 (the test org is free to change).
