# Feature Specification: Cards

**Feature Branch**: `sidebar-upgrade` (migration branch)

**Created**: 2026-11-30

**Status**: Draft

**Input**: Migration spec 018 (specs/README.md, "Migration plan"), port first: the old project's work item card, pull request card, card parts, card models and actions, the Track, the hover cards and the badges, generalized for any process. They replace the rebuilt cards and Track wherever they are shown.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - The ported work item card (Priority: P1)

In the Work and Now tabs each work item is drawn by the ported card: type, id, a state pill, its team when several are followed, "your move" pill, branch-checked-out mark, title, parent line, badges (effort, tags), what blocks it, and the tasks bar that opens its task rows.

**Why this priority**: the card is what the sidebar shows most; every other story adds to it.

**Independent Test**: open the Work tab on the four test projects; every card is the ported one, with the content of FR-002.

**Acceptance Scenarios**:

1. **Given** an item with tasks, **When** I click its tasks bar, **Then** its task rows open (TasksLine), each with its state, assignee and 017's task menu.
2. **Given** my item, **When** I click its state pill, **Then** 017's Change state… pick opens for it.
3. **Given** someone else's item (FR-007), **When** I look at its state pill, **Then** it is a label, not a button.
4. **Given** I follow one team, **Then** no team badge shows; with two teams, each card shows its sprint's team.
5. **Given** any part of a card, **When** I right-click it, **Then** 017's menu for that target opens (card, task row, PR row, branch).

---

### User Story 2 - Pull requests on the work item card (Priority: P1)

Under each card, its open pull requests (two at most, the one that needs me first): each with its six-station strip, what holds it ("CI failed", "1 of 2 approvals", "draft") and a status icon that opens the CI run or the PR; then "N merged", or a "no PR yet" row that says how far the work got (no branch, branch).

**Why this priority**: today the card only counts development links; the PR rows are the old card's main value.

**Independent Test**: an item with a draft PR, one with a failed CI run and one with no PR: each card shows the matching row.

**Acceptance Scenarios**:

1. **Given** an item with three open PRs, **Then** two rows show, the one that needs me first, then "+1".
2. **Given** a PR row whose CI failed, **When** I click its status icon, **Then** that run opens in the browser (017's Open last CI run when the run is not yet known).
3. **Given** an item whose PRs are all merged, **Then** a "2 merged" line shows and no PR row.

---

### User Story 3 - The ported Track (Priority: P1)

The six stations (Branch, Pull request, CI, Review, Ready to merge, Done) are computed by the ported track rules and drawn by the ported components: a strip on the cards and PR rows, the named steps in the Details panel.

**Why this priority**: the Track exists twice today (rebuilt); the port must replace it everywhere at once.

**Independent Test**: one item at each station on the four projects; sidebar card and Details panel agree.

**Acceptance Scenarios**:

1. **Given** a PR whose CI is running, **Then** the CI station is in flight and the strip points at it.
2. **Given** my item with every PR merged and every task closed (010's finish rule), **Then** Done is my move.
3. **Given** an item in a Resolved category, **Then** Done is passed only when `romeo-azdo.resolvedCountsAsDone` is on.
4. **Given** the Details panel of an item, **Then** its track shows each station's name and note (TrackSteps).

---

### User Story 4 - The ported pull request card (Priority: P2)

In the PRs tab each pull request is drawn by the ported card: head (id, draft, its work item with team), title, author or age, every reviewer's avatar and vote (required first), status icon, a note for unresolved comments, and its track strip.

**Why this priority**: the PRs tab works today; the port adds the reviewer line and the status icon.

**Independent Test**: a PR with two reviewers (one approved, one waiting): the card shows both avatars with their votes.

**Acceptance Scenarios**:

1. **Given** a PR with a required reviewer who rejected, **Then** that avatar carries the rejected ring and the status says so.
2. **Given** a PR with 3 unresolved comments, **Then** a note "3 open comments" shows.

---

### User Story 5 - Hover cards and the asleep badge (Priority: P3)

Hovering a card's id or its waiting chip shows the hover card: type, id, state, team, assignee, and the dependency chain (what it waits on, what waits on it, each with its sprint, out-of-order sprints in red). ⚑ An item not updated for N days shows a "zZ Nd" badge.

**Why this priority**: context that saves a click; the rest of the card works without it.

**Independent Test**: an item with one open predecessor in a later sprint: the hover card lists it in red.

**Acceptance Scenarios**:

1. **Given** a chain line, **When** I click it, **Then** that item opens in the Details panel.
2. **Given** a predecessor the store has not read, **Then** its line shows its id only (FR-009).

### Edge Cases

- A process without an effort role: no effort badge (002/FR-007).
- A PR in a repository the user cannot read: no row, no warning (constitution II).
- A type with no Resolved state: Done follows Completed only.
- Compact density: the strip and badges stay, task rows and PR rows fold to one line.
- A removed item: every station not reached, Done says "removed".

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The ported cards (work item, pull request) and the ported Track replace the rebuilt `WorkItemCard`, `PullRequestCard` and `Track` in the sidebar's Work, Now and PRs tabs and in the Details panel; no view keeps a rebuilt one.
- **FR-002**: The work item card shows: type marker, id, state pill (StateButton), team badge (FR-006), "your move" pill, here mark, title, parent line when the parent is not on the list, effort and tag badges (MetaBadge), blockers (waiting, blocking tags), the tasks bar and its task rows, PR rows (FR-003) and the strip.
- **FR-003**: PR rows: open PRs linked to the item or its tasks, at most 2 (the user's move first), "+N" beyond, "N merged", or the "no PR yet" row; each with its strip, short status and status icon.
- **FR-004**: The Track has six stations: Branch, Pull request, CI, Review, Ready to merge, Done. Done is passed when the item's state category is Completed, or Resolved with `romeo-azdo.resolvedCountsAsDone`; never by a state or type name (constitution I). 010's rules stay: a station is the user's move only on the user's own PR or item; an unknown input leaves its station not reached (constitution II). The "breaks a team rule" state stays unused until 023.
- **FR-005**: The pull request card shows: head, title, author (review cards) or age (mine), reviewers with avatars (016) and votes, required first, status icon, an unresolved-comments note, and the strip. Notes about team rules (023), acceptance criteria to verify (020) and the CI foot (022) are out.
- **FR-006**: The team badge shows the short name of the followed team whose sprint holds the item, only when more than one team is followed; its colour comes from the name, no team built in.
- **FR-007**: The state pill opens 017's Change state… pick, only where 017's menu offers it; elsewhere it is a label. It shows the state's colour from the process (002).
- **FR-008**: Every drawn target (card, task row, PR row, branch, chain line) carries 017's target attributes; the cards add no menu of their own.
- **FR-009**: Cost: the cards make **no request** on a refresh beyond what the stores already read; all data (reviewers and votes per API-PR-7, CI per API-BLD-8, links, predecessors) comes from them. A click that opens something may read as 017 does.
- **FR-010**: Hover cards (Popover) on a work item card's id and waiting chip ⚑ (sidebar only): head, assignee, chain of predecessors and successors with their sprint; red when a predecessor ends after the item's sprint, amber without a sprint.
- **FR-011**: ⚑ Asleep badge (ZzBadge): an in-progress item whose `System.ChangedDate` is older than `romeo-azdo.cards.asleepAfterDays` working days; 0 (the default) turns it off.
- **FR-012**: ⚑ Priority badge: shown only when `romeo-azdo.cards.priorityField` names a field the item's type has; empty by default.
- **FR-013**: Every ported component handles loading (skeleton), empty, error and disabled states and has its stories with generic data.

### Key Entities

- **Work item card model**: shell (key, tone, faded, dashed), head, badges, blockers, tasks, PR rows, strip.
- **Pull request card model**: shell, head, people (author, reviewers with vote and required), status, notes, strip.
- **Station**: id, state (passed, in flight, your move, broken, not reached), note.

## Success Criteria _(mandatory)_

- **SC-001**: On the four test projects, every card in the three tabs and every track in the Details panel is the ported one.
- **SC-002**: A refresh with the cards makes the same number of requests as before 018 (request log).
- **SC-003**: For 10 items across the stations, the sidebar strip and the Details track agree on every station.
- **SC-004**: No type, state, team or field name of one process in the card code (constitution I review).

## Assumptions

- 017 is done: its menu model, catalogue and target attributes are reused as they are.
- The Details panel (012) and the timeline (014, 015) keep their layout; the timeline draws rows, not cards, so it only takes the targets it already has.
- 022 owns the CI run detail (progress, failure cause, tests, coverage) for the card foot; the CI station uses only the status the store holds.
- Old pieces not ported: card confetti, the review clock in working time (020), PR size (020), team-rule notes (023).
