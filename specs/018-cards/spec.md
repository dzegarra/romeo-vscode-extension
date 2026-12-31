# Feature Specification: Cards

**Feature Branch**: `sidebar-upgrade` (migration branch)

**Created**: 2026-11-30

**Status**: Design approved 2026-12-01 (canvas v181, board "Cards (spec 018)": the visual reference; this spec does not restate it)

**Input**: Migration spec 018 (specs/README.md), port first: the old project's cards, card parts, models and actions, the Track, hover cards and badges, generalized for any process. They replace the rebuilt cards and Track wherever they are shown.

**Clarifications** (owner): 2026-11-30: hover cards on sidebar cards, timeline rows and Details dependency rows; asleep badge and priority opt-in. 2026-12-01 (design): PRs as state chips in the tasks fold; no "your move" pill; no state separators; PersonCard; motion; stable gutter.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - The ported work item card (Priority: P1)

In the Work and Now tabs each item is drawn by the ported card (FR-002). In the Work tab the cards stack under their iteration header, in-progress first, with no per-state separators: the state pill carries the state.

**Why this priority**: the sidebar's main element; the other stories add to it.

**Independent Test**: the Work tab on the four test projects shows only ported cards, in both densities.

**Acceptance Scenarios**:

1. **Given** my item, **When** I click its state pill, **Then** 017's Change state… pick opens; on someone else's item the pill is a label.
2. **Given** I follow one team, **Then** no team badge shows; with two, each card shows its sprint's team.
3. **Given** an unassigned item, **Then** the empty avatar shows.
4. **Given** compact density, **Then** every card is two lines and 48 px high.
5. **Given** any part of a card, **When** I right-click it, **Then** 017's menu for that target opens.

---

### User Story 2 - Tasks and pull requests in the fold (Priority: P1)

The card's tasks line (task summary, PR count, effort at the right) opens a fold: one row per task (ID chip, its linked PR's state chip, title, assignee avatar), then one row per PR linked to no task (state chip, PR title, author avatar).

**Why this priority**: today the card only counts development links.

**Independent Test**: an item with a task whose PR is a draft and a PR on the item itself: the fold shows both rows.

**Acceptance Scenarios**:

1. **Given** a PR whose last CI run failed, **Then** its chip is the CI-failed chip; **When** I click it, **Then** the PR opens. The run opens only from the chip's right-click menu (017's Open last CI run).
2. **Given** an item with no task and no PR, **Then** the tasks line says so and has no fold.

---

### User Story 3 - The ported Track (Priority: P1)

The six stations (Branch, Pull request, CI, Review, Ready to merge, Done) come from the ported track rules: a strip on the card with a line naming the station to look at, and per-station bars in the Details panel.

**Why this priority**: the Track exists twice today; the port replaces both at once.

**Independent Test**: one item at each station on the four projects; sidebar card and Details panel agree.

**Acceptance Scenarios**:

1. **Given** a PR whose CI is running, **Then** the CI station is in flight and the line names it.
2. **Given** my item with every PR merged and every task closed (010's finish rule), **Then** Done is my move.
3. **Given** an item in a Resolved category, **Then** Done is passed only when `romeo-azdo.resolvedCountsAsDone` is on.

---

### User Story 4 - The ported pull request card (Priority: P2)

In the PRs tab each PR is drawn by the ported card (FR-005): the author's avatar in the head, every reviewer's ring showing vote and role.

**Why this priority**: the PRs tab works today; the port adds the reviewers.

**Independent Test**: a PR with a required reviewer who approved and an optional one waiting: two rings, solid green and dashed neutral, required first.

**Acceptance Scenarios**:

1. **Given** a reviewer ring, **When** I hover or focus it, **Then** it thickens without moving anything, and its tooltip gives the vote and the role.
2. **Given** a PR with 3 unresolved comments, **Then** a note "3 open comments" shows.

---

### User Story 5 - Hover cards, person cards, asleep badge (Priority: P3)

Hovering or focusing a work item's ID badge (on a card, waiting line, timeline row, Details dependency row) shows its hover card; hovering any avatar shows the PersonCard (FR-011). An item not updated for N days shows "zZ Nd".

**Why this priority**: context; the cards work without it.

**Independent Test**: an item with an open predecessor in a later sprint: its hover card lists it in red.

**Acceptance Scenarios**:

1. **Given** a chain line, **When** I click it, **Then** that item opens in the Details panel.
2. **Given** the sidebar at 260 px wide, **Then** no hover card opens.
3. **Given** a PersonCard, **When** I press "Copy email", **Then** the email is copied and the button says "Copied" for 2 s.

### Edge Cases

- A process without an effort role: no effort on the tasks line (002/FR-007).
- A PR in a repository the user cannot read: no chip, no warning (constitution II).
- A removed item: every station not reached, Done says "removed".
- Two followed teams with the same initials: one more letter of the last word.
- A person with no photo: initials; with no email: no email line.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The ported cards and Track replace the rebuilt `WorkItemCard`, `PullRequestCard` and `Track` in the Work, Now and PRs tabs and the Details panel. The Work tab drops its per-state separators (cards in-progress first under the iteration header).
- **FR-002**: Work item card: a head in the board's order (type and ID, team badge, xs assignee avatar or the empty one | here mark, state pill), then title, parent line, tag and priority badges, blockers, the tasks line (FR-003) and the station strip with the line naming the station to look at. No "your move" pill anywhere: the model keeps a your-move flag for the amber card tone and the Now queue. Compact: two lines, 48 px.
- **FR-003**: Tasks line and fold as in US2. A PR state chip (RefBadge variant) is one of Draft, In review, CI failed, Ready to merge, Completed, told by icon and edge as well as colour, its tooltip naming the state; a click opens the PR.
- **FR-004**: Six stations; Done is passed when the item's category is Completed, or Resolved with `romeo-azdo.resolvedCountsAsDone`, never by a name (constitution I). 010's rules stay: the user's move only on the user's own PR or item; an unknown input leaves its station not reached (II). "Breaks a team rule" stays unused until 023.
- **FR-005**: PR card: head (IDs, author avatar), title, age or author, reviewer rings (colour = vote, line = role: solid required, dashed optional; required first), an unresolved-comments note, the strip. Team-rule notes (023), criteria to verify (020) and the CI foot (022) are out.
- **FR-006**: Team badge: the followed team whose sprint holds the item, only when more than one team is followed; initials, full name in its tooltip. Colour: the team's `romeo-azdo.teams.colors` entry, else picked from its name in the design system's team palette (owner, 2026-12-01). Team and priority badges are as high as the RefBadge beside them.
- **FR-007**: State pill: opens 017's Change state… where 017's menu offers it; a label on other people's items. Border on hover or focus only, background only while pressed.
- **FR-008**: Every drawn target (card, task row, PR chip, chain line) carries 017's target attributes; the cards add no menu of their own.
- **FR-009**: Cost: **no request** beyond what the stores already read (reviewers per API-PR-7, CI per API-BLD-8, links, predecessors, people, days off), except PR threads: re-read about every 10 min while the PRs tab is visible (≤ N requests per 10 min for N PRs read today, 0 otherwise). Hover cards and PersonCards show only what their view holds.
- **FR-010**: Hover cards open only from a work item's ID badge (hover or focus; owner, 2026-12-01) on a sidebar card, waiting line, timeline row and Details dependency row, hidden when the sidebar is 260 px wide or less: head, assignee, the chain of predecessors and successors with their short sprint (red when a predecessor ends after the item's sprint, amber without a sprint). The Release planner's hover card has its own chain (042/FR-012, FR-013).
- **FR-011**: PersonCard on any avatar: 44 px photo, name, email (the `uniqueName` already read) with a copy button only when known, followed teams, days off this sprint, and for a reviewer the vote and role.
- **FR-012**: Asleep badge: an in-progress item whose `System.ChangedDate` is older than `romeo-azdo.cards.asleepAfterDays` working days; 0 (default) is off. Priority badge: only when `romeo-azdo.cards.priorityField` names a field of the item's type; empty by default.
- **FR-013**: Motion per the board (density switch, fold open and close, ring), on the motion tokens; reduced motion gives short fades or none.
- **FR-014**: The sidebar's scroll container keeps a stable scrollbar gutter: content does not move when the scrollbar appears or goes.
- **FR-015**: Every component handles loading, empty, error and disabled states and has stories with generic data.

## Success Criteria _(mandatory)_

- **SC-001**: On the four test projects, every card in the three tabs and every track in the Details panel is the ported one.
- **SC-002**: A refresh makes the same number of requests as before 018, plus only FR-009's thread re-reads (request log).
- **SC-003**: For 10 items across the stations, the sidebar strip and the Details track agree.
- **SC-004**: No type, state, team or field name of one process in the card code.
- **SC-005**: A list that grows past the view height moves no card sideways (test or story).

## Assumptions

- 017's menu model, catalogue and target attributes are reused as they are.
- The Details panel (012) and the timeline (014, 015) keep their layout; the timeline takes the hover cards and the track rules.
- 022 owns the CI run detail; the CI station and chip use only the status the store holds.
- Not ported: card confetti, the review clock (020), PR size (020), team-rule notes (023), per-PR strips and status icons.
