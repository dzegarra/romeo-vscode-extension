# Feature Specification: One look for boards and tables

**Feature Branch**: `058-board-consistency`

**Created**: 2026-12-22

**Status**: Draft

**Input**: User description: "Second part of 057-ui-consistency: the board internals of the timeline board families and one shared table look, starting with the Structure matrix."

## Context

057 gave every webview one catalogue of controls and a style check with a baseline that only shrinks (057/FR-008–FR-010). It left the board internals out (057, Context "Phased"). The baseline now holds 29 files, all board internals: 273 literal lengths, 58 font sizes, 12 radii, 3 inline literals and 1 colour.

The three board families draw the same things in different ways. A survey on 2026-12-22 found:

- **Axis**: 18 px tall in the Timeline and 30/44 px in the Capacity planner; labels in 10, 11 and 11.5 px, some in sans and some in mono.
- **Bars and tracks**: 4, 5, 6 and 8 px tall, with radii of 2 px, `--radius-full` or none, and 3 px gaps between stacked bars (TrackBars, MiniTrack, PhaseTimeline, PeopleBoard).
- **Cards and lane labels**: PlanCard uses 5 and 6 px radii, 24/44/48 px heights and 11.5 px type. LaneLabel uses 10 and 11.5 px type and 3 px gaps.
- **Rows**: Timeline rows indent their children with 20 px and use 12 and 13 px titles. The People board has 22 px rows.

The Structure matrix (Structure panel) is a tree grid with cells of its own. It is the only data grid in the panels, and the next ones should not invent their own look.

**Decisions (owner, 2026-12-22)**:

- **Shared look, shared pieces.** One canvas round approves a common board look. The pieces the families share become shared components. Each board keeps its own layout, drag, scrolling and data.
- **Snap to the scale.** Board geometry uses the existing `--space-*`, `--radius-*`, `TYPE` and size tokens. Off-scale values (3, 5, 18, 30, 44 px…) move to the nearest step or existing size token. No board-only token is added unless the round shows that a step breaks a board (FR-004).
- **Tables from baby-ui.** baby-ui's Table joins the catalogue. The Structure matrix is rebuilt on it.
- **Out of scope**: the Glossary table and tables inside rich text (work item descriptions).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - One approved board look (Priority: P1)

The owner sees the board pieces of the three families side by side: axis, row, bar and track, card, lane label, today line, drag and link layers. Next to them is a proposed common set on the token scale. They approve one set. It is shown on the catalogue page under a new "Board" family.

**Why this priority**: Every other board story needs the approved set. It is also where the snapped values become visible and accepted.

**Independent Test**: Open "Design system / Catalogue": the Board family shows each approved piece in its states, in dark and light, and matches the approved board.

**Acceptance Scenarios**:

1. **Given** the axis of the Timeline and of the Capacity planner, **When** the owner approves the set, **Then** the catalogue shows one axis (heights, label type, tick and today marks) that both use.
2. **Given** a bar height or gap that is off the scale today, **When** the set is proposed, **Then** the board shows the snapped value next to the current one, so the owner sees the shift.

---

### User Story 2 - The boards use the approved look (Priority: P1)

The Timeline, the Capacity planner, and the Teams, People and Phase boards draw their axis, rows, bars, cards and lane labels from the approved pieces and tokens only. Bars, tracks and labels of the same role look the same in every board.

**Why this priority**: This is the visible consistency the spec is for, and it empties the baseline.

**Independent Test**: `design/style-baseline.json` is empty (or gone), and ui-check on the board stories (700 px, sidebar boards at 300 px, dark and light) reports no mismatch with the catalogue's Board family.

**Acceptance Scenarios**:

1. **Given** a work item's state bar in the Timeline and a card's track in the Capacity planner, **When** compared, **Then** they share height, radius and gap.
2. **Given** a lane label in the Capacity planner and a person row label in the People board, **When** compared, **Then** they use the same type, avatar size and spacing.
3. **Given** any board, **When** the user drags a card, draws a link, scrolls or resizes the label column, **Then** it behaves as before.

---

### User Story 3 - One table look (Priority: P2)

The owner approves a table look in the catalogue: header, row, cell, row header, hover, selected, focused cell, sticky header and the column resizer. The Structure matrix uses it. A later table (for example a list in a panel) has a ready pattern.

**Why this priority**: Only one surface uses it today, but without it the next table brings its own look.

**Independent Test**: The catalogue shows the Table family in both themes at 700 px. The Structure matrix stories match it, and its keyboard and tree behaviour tests pass unchanged.

**Acceptance Scenarios**:

1. **Given** the Structure matrix, **When** the user moves with the arrow keys, expands a row or resizes the first column, **Then** it behaves as before, with the same accessible roles and names.
2. **Given** a hovered and a selected row, **When** compared with the catalogue's Table, **Then** they match.

---

### Edge Cases

- A value computed at runtime (a bar's left and width, a lane's height from its items, a team or process colour) stays inline or a CSS variable and is never a finding (057 edge cases).
- A 1 px hairline, a today line or an arrow stroke stays `1px`; arrow paths and marker sizes in SVG use tokens through CSS variables.
- A snapped value that makes a dense board taller (for example 5 → 6 px bars across many rows) is accepted in the round. It is not a reason for a new token.
- A step that breaks a board (labels clip, rows overlap, a drag target becomes smaller than `--control`) is the only case for a board token (FR-004).
- The board pieces in the sidebar (TrackBars, MiniTrack, BranchLane, StateBar) follow the same set at 300 px.
- High-contrast rules found in board files may be removed while migrating, never added.

## Requirements _(mandatory)_

### Functional Requirements

**Board look**

- **FR-001**: One canvas round (`[UI:variant]`, ui-designer, dark board) shows the current board pieces of the three families and the sidebar tracks, each with where it is used, next to a proposed common set on the token scale. The owner approves it explicitly before any board code changes.
- **FR-002**: The approved set defines, once for all boards: the axis (row heights, month, week and day label type, tick, today and sprint marks), the row (height per density, title and meta type, child indent), the bar and track (heights per role, radius, stacking gap), the card on the board (heights, radius, padding, type), the lane label (type, avatar size, gap) and the drag, link and days-off layers (outline, handle, stripe).
- **FR-003**: Pieces that two or more families draw become shared components or shared CSS on tokens, used by every board that draws them. Each board keeps its own layout, scroll, virtualisation, drag and data code. No board engine is merged.
- **FR-004**: Every length, font, radius and colour in board files uses the existing tokens: `--space-*`, `--radius-*`, `TYPE`, `--row`, `--control`, `--avatar-*` and the colour tokens. Off-scale values snap to the nearest step. A board-only size token is added only when FR-001's board shows that a step breaks a board, and the round approves it.
- **FR-005**: The Board family joins "Design system / Catalogue": every approved piece in its states (default, hover, selected, dragging, today, disabled or empty where it applies), in dark and light, at 700 px, and the sidebar tracks at 300 px.

**Tables**

- **FR-006**: baby-ui's Table is installed as source (057/FR-006) and added to the catalogue through one `[UI:variant]` round. The round covers the header, row, row header, cell, hover, selected, focused cell, sticky header, column resizer and an expandable tree row. A narrowing wrapper exposes only the approved variants.
- **FR-007**: The Structure matrix is built on the Table family. It keeps its tree grid roles, its keyboard paths, its tooltips, its column resizer and its test ids. If baby-ui's parts cannot carry the tree grid roles or the sticky header, the Table family is our own component on the same theme, and its README says why (057/FR-006 fallback order).

**Guard and migration**

- **FR-008**: All 29 baseline files end with zero findings. The baseline file and its "board internals" note are removed. The style check then fails on any finding in any file, as it does for a new file today (057/FR-010).
- **FR-009**: The migration changes no behaviour: the same actions, drag and drop, keyboard paths, tooltips, accessible names and test ids. Existing tests pass unchanged, apart from selectors of removed components.
- **FR-010**: Removed board variants and duplicated pieces are deleted with their stories. Shared pieces have stories for every state (constitution IX).

**Process**

- **FR-011**: design-system.md removes the "Gaps" note on board-internal files, names the Board and Table families in "Catalogue and the rule", and drops the baseline sentence. The State bars paragraph keeps its colour rules and points to the catalogue for geometry. The ui-check agent compares board and table stories with the catalogue's Board and Table families.

### Key Entities

- **Board family**: the approved axis, row, bar and track, card, lane label and layer pieces, with their states.
- **Table family**: the approved table parts and states, from baby-ui.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: The style baseline goes from 29 files to none. A hard-coded length, font, radius or colour anywhere in the webviews fails `npm run check`.
- **SC-002**: Each board piece (axis, bar or track, card, lane label) has one look across the three families. ui-check finds no difference in height, radius, gap or type between boards for pieces of the same role.
- **SC-003**: One table look exists in the catalogue, and the Structure matrix uses it with no styles of its own for cells, rows or headers.
- **SC-004**: Every existing board and Structure matrix test passes, and drag, link, scroll, resize and keyboard behave as before in the Extension Development Host.

## Assumptions

- No Azure DevOps request is added or removed (constitution IV: cost zero).
- No new dependency apart from baby-ui's Table source (its packages came with 057). Third-party notices are updated if it pulls a new one.
- Visible shifts of a few pixels on every board are expected (snapping). The canvas round is where the owner accepts them. There is no further approval per board.
- Storybook stories and ui-check are the reference after the rounds (constitution VIII). The boards are deleted from the canvas once the stories pass ui-check.
- Panels are checked at 700 px and sidebar tracks at 300 px (CLAUDE.md, one width per surface).
