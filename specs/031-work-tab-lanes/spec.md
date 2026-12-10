# Feature Specification: Work tab lanes

**Feature Branch**: `main`

**Created**: 2026-12-05

**Status**: Draft

**Input**: Owner, 2026-12-05: redesign the sidebar's Work tab with sprint lanes, level-by-level fold buttons and a hover header. In projects with several teams and overlapping sprints, users could not tell which sprint a card belongs to, and most never found out that the sprint header folds its cards. The design is approved (5 Dec 2026): board "Work tab · 300 px · dark" (work-dark.dc.html), page Sprint sidebar, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL, with its approval note "work-about" (the decisions not drawn). No design round.

Owner's answers (2026-12-05): a folded lane hides every card, working-on cards too (019 FR-006's first sentence is withdrawn for the Work tab; its filter exemption stays); cards start normal, and a user who had Compact on starts with every card compact; the "N closed" row stays out of the fold buttons.

Owner, 2026-12-09 (US4): a setting to list the Work tab's cards with no sprint lanes, as if every card were in one sprint; on by default. Asked directly, no design round: it only removes the lanes, the cards are drawn as built.

Changes: 010 FR-013 (no density switch: each card folds on its own), 019 FR-006 (first sentence withdrawn: FR-009; the filter exemption and FR-007's `ignoreFilters` stay), 019 FR-014 (the bar shows the user's cards at rest, the sprint on hover).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Sprint lanes and the two-line header (Priority: P1)

A user who follows several teams sees each sprint as a framed lane in its team's colour, with its cards inside, so a card's sprint is clear at a glance. The header always shows the fold button, the name, the badge, then the bar and count of the user's own cards. Hovering the header shows the dates and the whole sprint.

**Why this priority**: it is the problem the redesign exists for.

**Independent Test**: open the Work tab on the test project with two followed teams and overlapping sprints: each card sits inside a lane whose edge has its team's colour; hover a header and the badge becomes the dates and the bar the whole sprint.

**Acceptance Scenarios**:

1. **Given** a running sprint of team A and an upcoming sprint of team B, **When** the tab is drawn, **Then** A's lane edge is A's colour at full strength, B's is B's colour at 55 %, and each header has an 8 % tint of its team's colour.
2. **Given** a sprint with 5 of my cards (1 done) in a sprint of 18 items, **When** the header is at rest, **Then** the bar and count read 1/5; **When** the pointer is over the header, **Then** the badge shows the date range and the bar and count read the sprint (my share solid in front), crossfading.
3. **Given** a sprint shared by teams A and B, **When** drawn, **Then** the lane takes A's colour and its tooltip names A and B.
4. **Given** the list scrolled past a sprint's header, **When** the header sticks, **Then** it is one line: name, count, badge.

---

### User Story 2 - Folding a sprint (Priority: P1)

The fold button is boxed so users see the header folds. A folded lane keeps its header and says how many cards it hides.

**Why this priority**: the second reason for the redesign; small and independent.

**Independent Test**: click a sprint header: its cards go, the lane says "3 cards hidden"; Space, ← and → do the same from the keyboard.

**Acceptance Scenarios**:

1. **Given** an open sprint with 3 cards, one of them the item I am working on, **When** I click its header, **Then** all 3 cards fold away and "3 cards hidden" fades in.
2. **Given** a folded sprint with focus on its header, **When** I press → or Space, **Then** it unfolds.

---

### User Story 3 - Level-by-level fold buttons, no density switch (Priority: P2)

The Normal/Compact switch is gone. Two toolbar buttons fold and unfold one level at a time, from what is open now, and say what the next press does.

**Why this priority**: replaces a control most users did not use, but the lanes work without it.

**Independent Test**: with every sprint open, every card normal and some task lists open, press Collapse three times: task lists close, then cards go compact, then sprints fold; Expand reverses it, one level per press.

**Acceptance Scenarios**:

1. **Given** open sprints, normal cards and an open task list, **When** I look at Collapse, **Then** its label is "Collapse all tasks"; after a press it is "Collapse all cards", then "Collapse all sprints".
2. **Given** every sprint folded, **When** I look at the buttons, **Then** Collapse is disabled and Expand reads "Expand all sprints".
3. **Given** a 250 px wide sidebar, **When** the toolbar is drawn, **Then** both buttons are visible.
4. **Given** a search with no match, **When** the toolbar is drawn, **Then** both buttons are disabled.

---

### User Story 4 - One list with no sprint lanes (Priority: P2)

The `romeo-azdo.cards.ungrouped` setting (on by default) lists every card of the Work tab in one list, ordered as the cards of one sprint, with no lane. Search, filters and the fold buttons work as before.

**Why this priority**: users who do not care which sprint a card is in get a shorter, flatter list.

**Independent Test**: with cards in two sprints, turn the setting on: no lane is drawn, the in-progress cards of both sprints come first; turn it off: the lanes are back.

**Acceptance Scenarios**:

1. **Given** the setting on and cards in two sprints, **When** the Work tab is drawn, **Then** no sprint lane or header is drawn and the cards follow FR-001's order of 019 across both sprints, with one "N closed" row at the end.
2. **Given** the setting on, **When** I search or hide a value in the filters, **Then** the list and "N hidden by filters" change as with lanes.
3. **Given** the setting on, every card compact, **When** I look at Collapse, **Then** it is disabled ("Collapse all": no sprint level).
4. **Given** the setting changed, **When** I look at the sidebar, **Then** it redraws at once, no reload.

---

### Edge Cases

- Sprint with no dates: badge "No dates"; hover shows no date range and keeps the badge.
- Sprint counts not read or refused (019 FR-014): hover keeps the user's bar; the tooltip shows Yours only.
- Followed team with no colour setting: the palette colour from its name, as the team badge.
- Sprint whose cards are all hidden by filters: the lane says so (as today), not "N cards hidden".
- Sprint with no card of mine: the lane holds the dashed "Nothing assigned to you in this sprint." box.
- Loading cards: the header shows an empty track instead of the bar and the lane says "Loading cards…".
- One followed team: lanes still get its colour.
- Ungrouped (US4), every card hidden by filters: no lane says so; "N hidden by filters" under the list does. A sprint fold saved before the setting was turned on is ignored.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001** (lane): Each sprint MUST be a framed lane holding its header and cards, with a 4 px left edge in its team's colour: full while running, 55 % when upcoming, ended or without dates. The header MUST carry an 8 % tint of that colour. Colour: the `romeo-azdo.teams.colors` value of the team, else the team badge's palette colour (018 FR-006).
- **FR-002** (shared sprint): A sprint of several followed teams MUST take the first team's colour, and the lane MUST name every team in a tooltip.
- **FR-003** (other items): "Other items" MUST be a dashed grey lane without tint, its title muted, with its count badge; no second line.
- **FR-004** (header): The header MUST be two lines, folded or not: (1) a boxed fold button, the sprint name and the badge ("5 days left", "Last day", "Starts 23 Nov", "Ended 13 Nov", "No dates"); (2) the progress bar and count. The team line and the date line are removed.
- **FR-005** (at rest): At rest the bar and count MUST show the user's own cards of the sprint (done, in progress, total).
- **FR-006** (hover): While the pointer is over the header, the badge MUST give way to the date range and the bar and count MUST show the whole sprint with the user's share solid in front (019 FR-014). The progress tooltip (Yours / Sprint) MUST stay. Without the sprint's counts the bar stays the user's; without dates the badge stays.
- **FR-007** (badge tooltip): The badge MUST have a tooltip with the full dates, so keyboard and touch users can read them.
- **FR-008** (stuck): While stuck under the toolbar (019 FR-015), the header MUST be one line: fold button, name, count, badge.
- **FR-009** (fold a sprint): A click on the header, Space, ← or → MUST fold and unfold the sprint. Folded, the lane keeps its header, hides every card (working-on ones too), and says "N cards hidden" (N = open and closed cards; "1 card hidden").
- **FR-010** (no density): The Normal/Compact switch MUST be removed from the Work tab. Every card folds to compact and unfolds on its own, by click, Enter and Space as 010 FR-013 describes, and keeps its state across reloads while listed. Cards start normal; a user whose saved density was Compact starts once with every listed card compact.
- **FR-011** (levels): The toolbar MUST have Collapse and Expand buttons that act on one level per press, judged on what is visible (cards in open sprints, and in open "N closed" rows):
  - Collapse acts on the innermost level with something open: task lists (closes all), then cards (all to compact), then sprints (folds all).
  - Expand acts on the outermost level with something closed: sprints (opens all), then cards (all to normal), then task lists (opens all).
  - An action applies to every listed card or sprint, visible or not. The "N closed" rows are never opened or closed by these buttons.
- **FR-012** (labels, disabled): Each button's label and tooltip MUST say what the next press does ("Collapse all tasks", "Collapse all cards", "Collapse all sprints"; "Expand all sprints", "Expand all cards", "Expand all tasks"). A button with nothing to do MUST be disabled and read "Collapse all" / "Expand all".
- **FR-013** (width): Both buttons MUST be visible at every sidebar width.
- **FR-014** (motion): The hover swap MUST roll in about 0.2 s, the leaving face fading out upwards while its replacement rises into its place (fade only with reduced motion) and the bar's fill MUST tween. Sprint, card and task folds keep their animations inside the lanes. "N cards hidden" MUST fade in. A bulk fold MUST animate every item together, without a stagger. A sprint opened by itself (click, Space, arrows) MUST cascade its cards from 5 px above, one after another (35 ms apart, as the timeline's rows); a bulk expand drops them together, and neither runs on first render or for cards a refresh adds.
- **FR-015** (requests): The feature MUST cost no request: the teams and sprint counts are already read (003, 019 FR-011).
- **FR-016** (ungrouped setting): `romeo-azdo.cards.ungrouped` (boolean, default true, window scope) MUST list every card of every sprint, "Other items" included, in one list with no lane; off, the lanes of FR-001–FR-009. A change MUST redraw the sidebar at once.
- **FR-017** (ungrouped order): The open cards MUST follow 019 FR-001 over the whole list (equal cards keep their sprints' order); the closed ones MUST sit in one "N closed" row at the end.
- **FR-018** (ungrouped levels): Ungrouped, the fold buttons MUST have no sprint level (FR-011 without "sprints"), and a saved sprint fold MUST NOT hide a card.

### Key Entities

- **Lane colour**: per sprint: the first team's colour and every team's name.
- **Card fold state**: the work items shown compact, kept in the page's saved state while listed; replaces the density.

## UI

| Piece                                                             | Path         | Reference                                                                                    |
| ----------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------- |
| SprintGroup (lane, folded line), SprintGroupHeader                | [UI:variant] | board "Work tab · 300 px · dark" + note "work-about" (approved 5 Dec 2026: design task done) |
| Work toolbar (level buttons, no DensityToggle)                    | [UI:variant] | same board                                                                                   |
| WorkItemCard, ClosedRow, Progress, Badge, Hint, TeamBadge colours | reuse        | Storybook                                                                                    |
| Work list with no lanes (US4)                                     | [UI:variant] | owner's request, 9 Dec 2026 (no board: lanes removed, cards as built)                        |

Stories to add or update (both themes, 300 px): lane running / upcoming / ended / shared by two teams; header hover; folded with "N cards hidden"; stuck; Other items; loading; empty; all hidden by filters; toolbar with each label and both disabled; ungrouped list (US4).

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: With two followed teams and overlapping sprints, a tester names the sprint of 10 of 10 random cards correctly.
- **SC-002**: A first-time tester folds a sprint without help within 30 seconds.
- **SC-003**: From any mix of open sprints, cards and task lists, at most three presses of one button reach fully folded or fully unfolded.
- **SC-004**: No added request per refresh (request log before and after).
- **SC-005**: Every new story passes ui-check in dark and light at 300 px.

## Assumptions

- The board is drawn dark only; light follows the same tokens (canvas dark only).
- The PRs tab keeps its own per-box layout (020); only the Work tab loses the density.
- Now tab cards are untouched.
- Hover is the pointer only; keyboard and touch get the dates from the badge tooltip and the sprint counts from the progress tooltip.
