# Feature Specification: Sidebar: Work and Now tabs

**Feature Branch**: `sidebar-upgrade`

**Created**: 2026-12-01

**Status**: Draft; Q1–Q4 answered (A); design approved 2026-12-01 (board "Work and Now tabs (spec 019)", canvas v196)

**Input**: Migration 019, port first: old WorkTab, NowTab, Filters, SidebarCards, Fold, Banners. Needs 018 and 019b, done.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - The Work tab in a useful order, with every filter (Priority: P1)

Inside each sprint group the cards are sorted by state: by category (in progress, not started, resolved; closed stay in the closed fold), then by the state's place in its type's workflow, then by priority when a priority field is set (018/FR-012), then in backlog order. The filter panel offers FR-002's groups.

**Independent Test**: Scrum, two in-progress items in different states, one with an open predecessor: order follows the workflow; hiding "Waiting: open predecessors" hides that item, "1 hidden by filters" appears.

**Acceptance Scenarios**:

1. **Given** items of one category in two states, **When** the tab draws, **Then** the state earlier in the workflow comes first, and items in one state keep backlog order (or priority order when set).
2. **Given** a card whose PR is "CI failed", **When** the user hides that PR chip, **Then** it is hidden, the funnel badge counts 1 and "1 hidden by filters" opens the panel.
3. **Given** no priority field set, **Then** no Priority group is shown and priority plays no part in the order.
4. **Given** the user filters by State, **Then** the chips are the states of the listed items, from the process, coloured as the cards (Q2).

---

### User Story 2 - What I am working on stays in sight (Priority: P1)

An item is "working on" (here, or in another worktree) by 007's rule (its branch or a task's branch is checked out, else its id in the branch name) and also when one of its linked active PRs has the checked-out branch as source (019b). Working-on items stay listed under a collapsed group; filters apply to them like the rest, unless `ignoreFilters` is on (they then skip all but Type and the search). Settings (Q3): ignore filters (off), count other worktrees, count linked items (PR source, id in the name; both on).

**Independent Test**: check out the source branch of a PR linked to an item: its card shows the here mark and stays when its group is collapsed.

**Acceptance Scenarios**:

1. **Given** a here item and its state hidden by a filter, **Then** its card is still listed; **Given** the "ignore filters" setting off, **Then** it is hidden like the rest.
2. **Given** its sprint group collapsed, **Then** the header stays folded and the working-on cards are listed under it.
3. **Given** "count other worktrees" off, **Then** no card shows the worktree mark.

---

### User Story 3 - Open or close every task list at once (Priority: P2)

The Work toolbar has Expand all and Collapse all tasks: two icon buttons after a hairline, between the density switch and the funnel; hidden under 340 px. A card's task list keeps the user's last choice (opened or closed) across refreshes and reloads; closed by default.

**Independent Test**: Expand all, reload: every list is open; close one, refresh: it stays closed.

**Acceptance Scenarios**:

1. **Given** cards with tasks, **When** the user picks Expand all tasks, **Then** every card's task list opens, Compact cards included once unfolded.
2. **Given** the lists open, **When** Collapse all tasks, **Then** every list closes, and a card opened afterwards remembers it.

---

### User Story 4 - The Now tab as in the old sidebar (Priority: P3)

The Now tab keeps 010's queue and groups and ports what the old one did beyond them: an item in the queue is not repeated under "Working on"; a "Working on" card folds to Compact and back by a click on its head (no extra button), remembered; a source that could not be read shows its line with Retry, which reads that source again.

**Independent Test**: a finish item on the checked-out branch shows once; a failed reviews read offers Retry.

**Acceptance Scenarios**:

1. **Given** a queue item that is also working on, **Then** it is drawn once, in the queue.
2. **Given** the user folds a "Working on" card, **When** the sidebar refreshes, **Then** it stays Compact.

### Edge Cases

- A state the process no longer lists: sorted after the known ones of its category, its chip under "State not in the process" (constitution II).
- Priority values that are not numbers: sorted as text after the numbers; no value: last.
- Predecessors not read: in no Waiting chip.
- No repository open: no working-on item.
- No card with tasks: the two buttons are disabled.
- Every card of a sprint hidden: its header, a dashed line "Every card of this sprint is hidden by filters.", then "N hidden by filters".
- Sprint counts not read: the user's bar alone (constitution II).

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001** (sort): Each sprint group MUST order its open cards by category (004/FR-016 order), then by the state's index in its type's process states, then by priority when `romeo-azdo.cards.priorityField` is set (numbers ascending, then text, then none), then backlog order (Q1).
- **FR-002** (filters): The filter panel MUST offer Type, State (Q2), PR (018/FR-003's five chip states + No PR), Priority (only with a priority field), Waiting (open predecessors / none open, only when some predecessor is known) and Duplicates (only when a listed item is a duplicate), with counts and the cards' markers. Values come from the listed items and the process, not from names in code (constitution I).
- **FR-003** (persist): Filter choices MUST stay per project as today (010); new groups are added to the stored set, old stored sets still load.
- **FR-004** (search): The search MUST keep 010's match (id, title, linked branch) and apply before the filters; a working-on item never skips it.
- **FR-005** (working on): An item MUST be working on when 007's rule matches, or when a linked active PR's source branch, in that PR's repository, is checked out here (here) or in another worktree (worktree). Here wins over worktree.
- **FR-006** (exempt): Working-on items MUST stay listed under a collapsed group header (Work tab: withdrawn by 031 FR-009). Filters MUST apply to them; with `ignoreFilters` on they MUST skip all but Type and the search.
- **FR-007** (settings): `romeo-azdo.workingOn.ignoreFilters`, `.showWorktrees`, `.includeLinked` (booleans; `ignoreFilters` default false, the others true) MUST turn on FR-006's exception / turn off the worktree level and the PR/id matches of FR-005 (Q3).
- **FR-008** (tasks): Expand all and Collapse all MUST set every listed card's task list; each card's choice MUST be remembered in the view state (at most 200 cards) and survive refreshes and reloads.
- **FR-009** (Now): A work item MUST be drawn once in the Now tab, in the queue when it is there; "Working on" cards MUST fold to Compact on the user's choice, remembered; each failed source line MUST offer Retry for that source (under 340 px a running one is its glyph only), except branches when the PR list failed.
- **FR-010** (cards): The Work and Now tabs MUST draw work item cards through one shared wrapper (old SidebarCards) so density, task list, state pill and PR chips act the same in both.
- **FR-011** (requests): A refresh MUST add only FR-014's counts: one Analytics request per shown sprint (fixture, one sprint: 25 → 26); refused: 3 WIQL (29 on the refresh meeting the refusal, then 28). Retry, on click only, PR sources: 1 (details held), 7 past 60 s (6 running policies), 9 past 10 min (+2 lists); nothing held 19, or 21 (3 lists). Branches: 1 per refused or unread repository.
- **FR-012** (design): Views MUST follow the approved board (constitution VIII, IX).
- **FR-013** (layout): Card head: Normal id, team, avatar, priority, then here mark and state pill at the end (tags on their own line); Compact id, avatar, title, then here mark and state dot. Filter panel: a line per group (name; "3 shown" or bold "1 of 6 hidden"), one open, Type first, its chips below; choice kept in memory only; at most half the view's height, groups scroll, actions pinned; instant under reduced motion. Sprint header edges, progress bar included, MUST align with the cards.
- **FR-014** (progress): The sprint bar MUST be on the whole sprint's scale (031 FR-005, FR-006: the user's cards at rest, the sprint on hover) (its items of every assignee in the team's area, by state category), the user's share solid in front; the count shows the sprint (12/40); the tooltip gives both. Counts: one Analytics request per sprint; if refused (401/403: no Basic access, PAT without `vso.analytics`) or failed (other status, not JSON), one WIQL per state category; after a refusal the session skips Analytics.
- **FR-015** (sticky): The Work toolbar MUST stick; the current sprint header (collapsed too) sticks under it until the next pushes it up, with the scroll only (no animation). Only while stuck: page background, hairline, card shadow. Toolbar and open filter panel above the header, header above cards.

### Key Entities

- **Filter set**: per project; hidden values per group.
- **Sidebar view state**: folds, density, unfolded cards, task lists opened or closed, folded working-on cards.

## Success Criteria _(mandatory)_

- **SC-001**: On the four test projects, order and chips use only process names.
- **SC-002**: First refresh on the fixture: 26 (Analytics), 29 then 28 (WIQL fallback: the refused request counts once per session); the budget test pins them.
- **SC-003**: A here item shows under any fold; with `ignoreFilters` on, through any filter but Type.
- **SC-004**: Expand all opens every task list in one click, and the choice survives a reload.

## Assumptions

- Old Banners is 010's SprintStrip: no port. The alerts banner and task lists opening for alerts wait for 023.
- One group per sprint stays as today; parallel sprint headers are 021.
- The PRs tab is 020; base-branch status is 022.

## Owner questions

Answered 2026-12-01 (A each): Q1 the sort of FR-001; Q2 process state names, coloured by category; Q3 three switches and the here mark's pulse (none under reduced motion), no card animations; Q4 two icon buttons.
