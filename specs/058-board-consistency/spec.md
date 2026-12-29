# Feature Specification: One look for boards and tables

**Feature Branch**: `058-board-consistency`

**Created**: 2026-12-22

**Status**: Draft

**Input**: User description: "Second part of 057-ui-consistency: the board internals of the timeline board families and one shared table look, starting with the Structure matrix." The table part was narrowed on 2026-12-22 to the Glossary. The board part was reworked the same day: one role at a time, choosing among the pieces that exist.

## Context

057 gave every webview one catalogue of controls and a style check with a baseline that only shrinks (057/FR-008–FR-010). It left the board internals out (057, Context "Phased"). The baseline now holds 29 files, all board internals: 273 literal lengths, 58 font sizes, 12 radii, 3 inline literals and 1 colour.

There are four boards:

1. **Release planner**: PlannerAxis, PlannerBoard, PlannerCells, TeamsBoard, LaneLabel, PlanCard, DragLayer, LinkDragLayer, ArrowLayer, ReleaseStrip.
2. **Capacity planner, By team and By person**: one board, PeopleBoard (with TeamBand), on PlannerAxis, LaneLabel and PlanCard.
3. **Capacity planner, Members capacity**: SharedCapacity (with its own PersonSection, PersonLane, SprintBarView, DaysOffBand), on PlannerAxis.
4. **Sprint timeline**: TimelineAxis (with TimelineGrid, NowLine, DaysOffLayer), TimelineSection, PersonSection, TimelineRow, TimelineChildRows, BranchLane.

Several pieces do the same job in different ways: two axes, two today lines, two grids, two days-off layers, four group headers, three row or lane labels and five kinds of bars. They differ in sizes, type and radii, mostly off the token scale.

The Glossary's two tables (states and fields) were plain `<table>`s with styles of their own (done: they use the Table family).

**Decisions (owner, 2026-12-22)**:

- **One role at a time.** The boards' pieces are grouped by role (FR-001). For each role the owner sees the existing pieces side by side and picks the one that stays, or a mix. Every board then uses it, and the others are deleted. Then the next role.
- **Compare in Storybook, not on the canvas.** A temporary comparison story renders the real components. No canvas board unless a role needs a new design instead of a choice.
- **Snap to the scale.** Off-scale values (3, 5, 18, 30, 44 px…) move to the nearest `--space-*`, `--radius-*`, `TYPE` or size token, shown in the comparison. No board-only token unless a step breaks a board (FR-004).
- **Tables from baby-ui.** baby-ui's Table joins the catalogue as it is. The Glossary uses it. The Structure matrix keeps its own tree grid.
- **Out of scope**: the Structure matrix and tables inside rich text (work item descriptions).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - One piece per role (Priority: P1)

For one role at a time, the owner opens a comparison story that shows the pieces of that role from every board, side by side at 700 px in dark and light. Each piece lists its sizes and the boards that use it, and every off-scale value shows its nearest token step. The owner picks the piece that stays (or "A with B's label type"), and the choice is recorded in "Decisions per role".

**Why this priority**: Every other board change follows from these choices, and choosing among real pieces is what the owner can judge well.

**Independent Test**: Open "Board / Compare / <role>" in Storybook: every piece of the role is there, in both themes, with its sizes, its boards and the snapped values.

**Acceptance Scenarios**:

1. **Given** the axis role, **When** its comparison story opens, **Then** it shows TimelineAxis and PlannerAxis (and both today lines) with their row heights, label type and marks.
2. **Given** a value off the token scale, **When** it is shown, **Then** the snapped value is shown next to it.
3. **Given** the owner's choice, **When** it is recorded, **Then** "Decisions per role" names the piece that stays, the pieces that go and any change to the kept one.

---

### User Story 2 - The boards use the kept pieces (Priority: P1)

After each decision, every board draws that role with the kept piece. The other pieces are deleted.

**Why this priority**: This is the visible consistency the spec is for, and it empties the baseline.

**Independent Test**: After a role, its comparison story is gone, the board stories show the kept piece, ui-check reports no mismatch with it, and the role's files are out of the baseline. After the last role, `design/style-baseline.json` is gone.

**Acceptance Scenarios**:

1. **Given** the kept axis, **When** the Release planner, the Capacity planner and the Sprint timeline are compared, **Then** their axes share heights, label type and marks.
2. **Given** any board, **When** the user drags a card, draws a link, scrolls or resizes the label column, **Then** it behaves as before.

---

### User Story 3 - One table look (Priority: P2)

The catalogue has a Table family: baby-ui's Table, compact, borderless, with header, row, hover and selected states. The Glossary's states and fields tables use it.

**Independent Test**: The catalogue shows the Table family in both themes. The Glossary stories show its tables on it, and the Glossary tests pass.

**Acceptance Scenarios**:

1. **Given** a work item type in the Glossary, **When** its states and fields tables show, **Then** they use the Table family, and every type's columns still line up.
2. **Given** a state category that spans several states, **When** the states table shows, **Then** the category cell spans its rows, as before.

---

### Edge Cases

- A value computed at runtime (a bar's left and width, a lane's height from its items, a team colour) stays inline or a CSS variable and is never a finding (057 edge cases).
- A 1 px hairline, a today line or an arrow stroke stays `1px`.
- A snapped value that makes a dense board taller is accepted in the comparison. It is not a reason for a new token.
- A step that breaks a board (labels clip, rows overlap, a drag target becomes smaller than `--control`) is the only case for a board token (FR-004).
- A kept piece that cannot go into another board's markup (for example bars in virtualised rows, where a wrapper component would add elements) is shared as a CSS module instead of a component.
- High-contrast rules found in board files may be removed while migrating, never added.

## Requirements _(mandatory)_

### Functional Requirements

**Board pieces**

- **FR-001**: The roles, in this order: (1) axis and today line, (2) background grid and days off, (3) group header and row or lane label, (4) bars, (5) card on the board, (6) drag, link and arrow layers, (7) board chrome: header, footer, legend and loading skeleton, (8) sidebar tracks (StateBar, TrackBars, MiniTrack, PhaseTimeline). Roles 7 and 8 are in scope only if the owner confirms when they come up.
- **FR-002**: Each role gets a temporary comparison story ("Board / Compare / <role>") rendering the real components of that role from every board, at 700 px, dark and light, with each piece's sizes, the boards that use it, and the nearest token step for each off-scale value. The owner's choice is recorded in "Decisions per role" before any code of that role changes.
- **FR-003**: Every board uses the kept piece of a role; the other pieces of that role are deleted with their stories. Each board keeps its own layout, scroll, virtualisation, drag and data code.
- **FR-004**: Every length, font, radius and colour in board files uses the existing tokens: `--space-*`, `--radius-*`, `TYPE`, `--row`, `--control`, `--avatar-*` and the colour tokens. Off-scale values snap to the nearest step. A board-only size token is added only when the comparison shows that a step breaks a board, and the owner approves it.
- **FR-005**: The kept pieces join "Design system / Catalogue" as the Board family, in their states (default, hover, selected, dragging, today, empty where it applies), in dark and light. The comparison story of a role is deleted when its role is done.

**Tables**

- **FR-006**: baby-ui's Table is installed as source (057/FR-006) and joins the catalogue as the Table family. A narrowing wrapper exposes one look: the default variant, compact density, not bordered.
- **FR-007**: The Glossary's states and fields tables use the Table family. The page keeps only what the family doesn't do: fixed column widths so every type's tables line up, wrapping of long reference names, and the category cell's top alignment.

**Guard and migration**

- **FR-008**: All 29 baseline files end with zero findings. The baseline file and its "board internals" note are removed. The style check then fails on any finding in any file (057/FR-010).
- **FR-009**: The migration changes no behaviour: the same actions, drag and drop, keyboard paths, tooltips, accessible names and test ids. Existing tests pass unchanged, apart from selectors of removed components.
- **FR-011**: design-system.md removes the "Gaps" note on board-internal files, names the Board and Table families in "Catalogue and the rule", and drops the baseline sentence. The State bars paragraph keeps its colour rules and points to the catalogue for geometry. The ui-check agent compares board and table stories with the catalogue's Board and Table families.

## Decisions per role

1. **Axis and today line** (owner, 2026-12-22; open points marked): one axis for every board, from PlannerAxis (B). TimelineAxis, PeopleBoard's sprint header and the second NowLine go.
   - **Sprint rows**: as B, with the sprint name as written (no uppercase), the current sprint in link colour on B's 7 % tint, projected sprints dashed and hatched, gaps "No sprint", the sticky name, the native tooltip (name, dates, working days), and the drop highlight (blue, or red when refused) as a generic highlighted range. "N working days left" on the current sprint only when it fits; a long name is cut with an ellipsis, then shortened ("S41") with its end day. Rows, merged sprints and projected sprints are computed outside the axis by pure, unit-tested helpers; the axis only draws the rows it is given. Members capacity keeps sprint ends on their last day.
   - **Precision by zoom**: days from 40 px a day ("Tu 24"), weeks from about 8 px a day (the Monday's date, "Dec 7"; no week numbers), months below ("Dec", the year on the first month and on January). At day and week precision the first label of each month carries the month ("Dec 1"). Each board sets its own minimum and maximum zoom; the axis picks the precision. The Sprint timeline's "fit" zoom goes. The Capacity planner (all three views) gets a zoom.
   - **Hidden weekends**: an option of the axis, used only by the Sprint timeline.
   - **Today**: B's chip in the date row, the date only, on the now line; at day precision today's column is tinted amber (A's tint). One NowLine for every board, in the date row and down the lanes. Inside today the line follows the working hours, and stops at their start or end outside them.
   - **Label column**: not part of the axis. The axis has a sticky, empty slot at the left of each sprint row and of the date row, as wide as the board's label column; the board fills it.
   - **Ranges**: the axis takes date ranges of four kinds: bands (weekends, team days off), marks (OFF), highlights (drop) and custom rows (a range plus a component to render; for example a who-is-off avatars strip that measures its width and reads identities from a provider).
   - **Locale**: English names, weeks from Monday.
   - **Team badges**: every board fills the slot of a sprint row with the badges of the teams it belongs to, aligned right, beside the brackets.
   - **Working hours**: a new setting, `romeo-azdo.workingHours` (start and end, default 09:00–17:00), read only by the view layer. Working days stay with each team's settings in Azure DevOps. VS Code's order applies: a value in the repository's `.vscode/settings.json` wins over the user's own, so a team can set common hours; the setting's docs say so.
2. **Background grid and days off** (owner, 2026-12-23; open points marked): one grid for every board, on the axis's scale. TimelineGrid, PlannerCells, PeopleBoard's dividers and Members capacity's lane grid go.
   - **Lines by precision**: day precision, faint day lines and stronger week lines; week precision, week lines; month precision, month lines. A line at each sprint start on every board.
   - **Current sprint**: B's band down the current sprint, an option of the grid (the Sprint timeline does not use it).
   - **Weekends and team days off**: a band on every board, at day precision only.
   - **A person's days off**: hatched ranges over the rows the board names (the grid draws only there).
   - **Per-row sprints**: the board gives the grid each row's own sprints (its team's), and the grid draws that row's sprint lines, projected hatching and gaps ("No sprint") there only. A row with no team gets the time lines only.
   - **Removed**: the dimmed past and the release-end line of Members capacity. The release end becomes a mark in the axis's date row ("Release ends"), the same kind as the OFF marks.
   - **Sprint timeline range**: its helper adds 2 working days at each edge, always (replaces today's 1 day before, only when an item starts earlier, and 2 after, only with the current sprint).
3. **Section header, group header and row label** (owner, 2026-12-23). The names: a **section header** starts one person's or one team's block; a **group header** starts a group of rows inside a section ("In progress", "Development"); a **row label** is the left cell of one row of bars or cards.
   - **Section headers**: one pattern, the By team look, on the Sprint timeline's Whole team, the Release planner (a team: its stats and progress in the meta, its sprints in the first row, its cards under it), By team, By person and Members capacity: a cell in the left column that spans the section's rows (the chevron and the avatar or badge, then the name on its own line, then the meta), in the section's colour at 8 % with a 4 px bar; beside it, the section's first row in the colour at 4 %, with a short label pinned at its left ("Team sprints", the person's teams, "8 h a day") and the board's widgets over the days (sprint starts, a summary, meters, daily bars). The first row is 28 px (`--row`), 60 px in Members capacity for the daily bars (36 px compact). Folded (owner, 2026-12-29), the section is only as tall as its first row: the cell spans both left columns, in place of the first row's label, on one line (chevron, badge or avatar, name, then the count at the right); in Members capacity on two (chevron, avatar, name, "8 h a day"; then the team badges, ▲/▽ and the days-off button), or one when compact (avatar, name, ▲/▽). Open, a person in Members capacity has ▲/▽ beside "8 h a day" and no team badges: each team row has its own. Under every section, on every board, a 4 px groove a step darker than the page (owner, 2026-12-29) shows where it ends and the next starts. Consistent, not identical: each board fills the slots with its own content.
   - **Group headers**: the Capacity planner's (display 11/16, 600, uppercase) on every board; the Sprint timeline's "In progress", "Done"… take it.
   - **Row labels**: every board keeps its own content (Capacity planner lanes, Members capacity team rows, Sprint timeline items), in one shell: padding, gaps, type, stickiness, hover. A row without a chevron keeps its room when rows of its kind can fold, so names line up; the lines under the name start after that room too. In a row taller than its label (By team, By person), the content is at the top and stays in view under the sticky headers.
   - **Fold**: the rotating chevron everywhere; the ▸▾ text caret goes.
   - **Pinned left column**: no blur. The By team look on every board: an opaque column with a strong hairline on its right; a section's colour is a team's colour or a person's avatar colour. The Sprint timeline's frosted strip and the Release planner's blurred labels go.
   - **Architecture**: the three parts are shells with slots (`SectionHeader`, `GroupHeader`, `RowLabel`) in a Board family, with one `FoldChevron`, one stacking order and one pinned-column look; a new board fills the slots. Each board keeps its own layout, folds and virtualisation (FR-003); a shared board body is a later spec.
   - **Preview**: the owner approved the shells in "Board / Preview" (2026-12-23) before any board moves onto them.
4. **Bars** (owner, 2026-12-28): the bars show different data, so they share sizes, corners, label and marks (`Board/bar.module.css`, taken with `composes`), not one component. Colours keep their meaning on each board.
   - **Bar heights**: normal, 20 px for items and sprint hours, 16 px for pull requests, reviews and tasks; compact, 16 px for items, 12 px for reviews and tasks, 6 px for pull requests. Branch runs stay 12 px (corners 2 px) and the Release planner's folded-lane count 18 px.
   - **Row heights**: 48 px normal, 28 px compact; Members capacity's team rows 28 px. By team and By person, a compact card is 24 px with the title only (a click on it opens the item).
   - **Label**: caption (11/14, 500, sans) on every bar, Members capacity's hours included. Corners `--radius-xs`.
   - **Marks**: 16 px in both densities; avatars 24 px (20 compact), the push mark as it was; a comment is an 8 px dot, several a 12 px dot with no number (the tooltip says how many). The note starts 8 px after the bar.
   - **Overdue reviews** keep their red stripes, 4 px wide (022/FR-021).
   - **Focus**: a 2 px ring (`--ring`) on sprint hours, marks and days-off bands.
   - **Days-off band and release strip** keep their own look; the strip moves to tokens (bar 8 px, window 16 px).
5. **Card on the board** (owner, 2026-12-28): `PlanCard` and `PlanCardItem` stay, with their three looks and colours, on the token steps.
   - **Heights**: Epic 28 px, 48 comfortable; Feature 24 px, 48 comfortable; PBI and bug 48 px. The layout constants follow.
   - **Borders and corners**: Epic 2 px, 8 px corners; Feature 2 px, `--radius-sm` (as the box it opens); PBI and bug 1 px, `--radius-xs`.
   - **Type**: titles meta (12/16) on all three, 600 on an Epic; the head, second line and "+N" caption.
   - **Spacing**: PBI padding 6 px, 2 px from head to title; eagle view 2 px 4 px.
   - **Fold**: `FoldChevron`, as role 3.
   - **Rings**: error, picked, estimate open and focus are 2 px, 1 px off the card. The warning mark is 16 px (glyph 12).
   - The estimate and warning popups keep their widths (160 and 220 px, `style-ok`).
6. **Drag, link and arrow layers** (owner, 2026-12-28): the three layers stay, they do different jobs; colours unchanged, values on the token steps.
   - **Drop highlight**: dashed at `--ring-width`, 2 px inside the lane, on both planners; in the Release planner under the lane's first row, which would cover its top edge.
   - **Card in the hand**: 24 px, `--radius-sm`, 2 px left edge (2 px all round for a Feature), title centred; "+N" 16 px high.
   - **New link**: drawn as the arrow it becomes (1.75 px, dash 5 4); its head turns blue with the line over a card; the handle's border is 2 px.
   - **Arrows**: lines unchanged; tags and counts 16 px high, tags, counts and labels in caption size.
7. **Board chrome** (owner, 2026-12-28): out of scope, except the controls every board has (owner, 2026-12-29), drawn by the same components in the same places:
   - **Corner** (`BoardCorner`, above the row labels): Fold one level, Unfold one level, and Today at the right. Fold closes the deepest open level, Unfold opens the outermost folded one; the sections are the outermost. Today is a ghost button, always shown, disabled when today is not among the days drawn.
   - **Header tools**, at the right: Compact rows (`DensityToggle`), then zoom out, zoom in, reset and the zoom in % (`BoardZoom`), then legend, Refresh and view options. 100 % is the board's default zoom. Density is remembered per page; the Capacity planner has one for its three views.
8. **Sidebar tracks** (owner, 2026-12-28): in scope, only to move their values to token steps.
   - **State bar**: labels meta (12/16).
   - **Track bars**: 4 px high, as the mini track, 2 px apart; the current station's ring may touch its neighbours but never moves them. Names below, 4 px under the bars, in the same columns.
   - **Pull request rows on cards**: ids and counts 11 px.
   - The mini track, the caption and the phases of a merged pull request keep their sizes.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: The style baseline goes from 29 files to none. A hard-coded length, font, radius or colour anywhere in the webviews fails `npm run check`.
- **SC-002**: Each role has one piece across the four boards. ui-check finds no difference in height, radius, gap or type between boards for pieces of the same role.
- **SC-003**: One table look exists in the catalogue, and the Glossary's tables use it with no styles of their own for cells, rows or headers.
- **SC-004**: Every existing board and Glossary test passes, and drag, link, scroll, resize and keyboard behave as before in the Extension Development Host.

## Assumptions

- No Azure DevOps request is added or removed (constitution IV: cost zero).
- No new dependency apart from baby-ui's Table source (its packages came with 057).
- Visible shifts of a few pixels on every board are expected (snapping). The comparison is where the owner accepts them.
- Storybook stories and ui-check are the reference (constitution VIII).
- Panels are checked at 700 px and sidebar tracks at 300 px (CLAUDE.md, one width per surface).
