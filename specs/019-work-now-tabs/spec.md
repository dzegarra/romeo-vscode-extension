# Feature Specification: Sidebar: Work and Now tabs

**Feature Branch**: `sidebar-upgrade` (migration branch)

**Created**: 2026-12-01

**Status**: Draft (owner questions Q1–Q4 open; recommended answers written in)

**Input**: Migration spec 019 (specs/README.md), port first: the old project's WorkTab, NowTab, Filters, SidebarCards, Fold and Banners, generalized: sort by state, the filters, the search, the working-on rules, expand or collapse every task list. Needs 018 (cards) and 019b (PR source branch), both done.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - The Work tab in a useful order, with every filter (Priority: P1)

Inside each sprint group the cards are sorted by state: by category (in progress, not started, resolved; closed stay in the closed fold), then by the state's place in its type's workflow, then by priority when a priority field is set (018/FR-012), then in backlog order. The filter panel offers, besides Type: State, Pull request (the five chip states of 018/FR-003 plus "No PR"), Priority (only with a priority field), Waiting (open predecessors / none open) and Duplicates (only when a listed item is a duplicate). Each chip shows its count and the marker the cards use, so a chip matches its cards at a glance.

**Why this priority**: the Work tab is the daily list. Today it has no state order inside a group and the PR filter is never offered.

**Independent Test**: on the Scrum test project, with two in-progress items in different workflow states and one item with an open predecessor, the order follows the workflow; hiding "Waiting: open predecessors" hides that item and "1 hidden by filters" appears.

**Acceptance Scenarios**:

1. **Given** items of one category in two states, **When** the tab draws, **Then** the state earlier in the workflow comes first, and items in one state keep backlog order (or priority order when set).
2. **Given** a card whose PR is "CI failed", **When** the user hides that PR chip, **Then** the card is hidden, the funnel badge counts 1 and "1 hidden by filters" opens the panel.
3. **Given** no priority field set, **Then** no Priority group is shown and priority plays no part in the order.
4. **Given** the user filters by State, **Then** the chips are the states of the listed items, from the process, coloured as the cards (Q2).

---

### User Story 2 - What I am working on stays in sight (Priority: P1)

An item is "working on" (here, or in another worktree) by 007's rule (its branch or a task's branch is checked out, else its id in the branch name) and also when one of its linked active PRs has the checked-out branch as source (019b). Working-on items skip the State, Pull request, Priority, Waiting and Duplicates filters (not Type nor the search) and stay listed when their sprint group is collapsed. Three settings, on by default, can turn this off (Q3): ignore filters, count other worktrees, count linked items (PR source and id in the name).

**Why this priority**: the item of the open code must never be hidden by a filter or a fold; it is the reason to look at the sidebar while coding.

**Independent Test**: check out the source branch of a PR linked to an item whose own branch is not linked; the item's card shows the here mark, and stays when its sprint group is collapsed.

**Acceptance Scenarios**:

1. **Given** the window is on an active PR's source branch, **Then** every listed item linked to that PR is marked here.
2. **Given** a here item and its state hidden by a filter, **Then** its card is still listed; **Given** the "ignore filters" setting off, **Then** it is hidden like the rest.
3. **Given** its sprint group collapsed, **Then** the header stays folded and the working-on cards are listed under it.
4. **Given** "count other worktrees" off, **Then** no card shows the worktree mark.

---

### User Story 3 - Open or close every task list at once (Priority: P2)

The Work toolbar has Expand all tasks and Collapse all tasks (Q4). A card's task list keeps the user's last choice (opened or closed) across refreshes and reloads; closed by default.

**Why this priority**: opening twenty folds one by one is slow.

**Independent Test**: Expand all, reload the sidebar: every list is open; close one, refresh: it stays closed.

**Acceptance Scenarios**:

1. **Given** cards with tasks, **When** the user picks Expand all tasks, **Then** every card's task list opens, Compact cards included once unfolded.
2. **Given** the lists open, **When** Collapse all tasks, **Then** every list closes, and a card opened afterwards remembers it.

---

### User Story 4 - The Now tab as in the old sidebar (Priority: P3)

The Now tab keeps 010's queue and groups and ports what the old one did beyond them: an item in the queue is not repeated under "Working on"; a "Working on" card can be folded to Compact and back, remembered; a source that could not be read shows its line with Retry, which reads that source again.

**Independent Test**: a finish item on the checked-out branch shows once; a failed reviews read shows Retry, which reads them again.

**Acceptance Scenarios**:

1. **Given** a queue item that is also working on, **Then** it is drawn once, in the queue.
2. **Given** the user folds a "Working on" card, **When** the sidebar refreshes, **Then** it stays Compact.

### Edge Cases

- A state the process no longer lists: sorted after the known ones of its category, its chip under "State not in the process" (constitution II).
- Priority values that are not numbers: sorted as text after the numbers; no value: last.
- Predecessors that could not be read: the item is in neither Waiting chip and never hidden by it.
- No repository open: no working-on item; the settings change nothing.
- No card with tasks: the two buttons are disabled.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001** (sort): Each sprint group MUST order its open cards by category (004/FR-016 order), then by the state's index in its type's process states, then by priority when `romeo-azdo.cards.priorityField` is set (numbers ascending, then text, then none), then backlog order (Q1).
- **FR-002** (filters): The filter panel MUST offer Type, State (Q2), Pull request (018's chip states + No PR), Priority (only with a priority field), Waiting (only when some predecessor is known) and Duplicates (only when a listed item is a duplicate), with counts and the cards' markers. Values come from the listed items and the process, never from names in the code (constitution I).
- **FR-003** (persist): Filter choices MUST stay per project as today (010); new groups are added to the stored set, old stored sets still load.
- **FR-004** (search): The search MUST keep 010's match (id, title, linked branch) and apply before the filters; a working-on item never skips it.
- **FR-005** (working on): An item MUST be working on when 007's rule matches, or when a linked active PR's source branch, in that PR's repository, is checked out here (here) or in another worktree (worktree). Here wins over worktree.
- **FR-006** (exempt): Working-on items MUST skip every filter but Type and the search, and MUST stay listed under a collapsed sprint group header.
- **FR-007** (settings): `romeo-azdo.workingOn.ignoreFilters`, `.showWorktrees`, `.includeLinked` (booleans, default true) MUST turn off FR-006, the worktree level and the PR/id matches of FR-005 respectively (Q3).
- **FR-008** (tasks): Expand all and Collapse all MUST set every listed card's task list; each card's choice MUST be remembered in the view state (at most 200 cards) and survive refreshes and reloads.
- **FR-009** (Now): A work item MUST be drawn once in the Now tab, in the queue when it is there; "Working on" cards MUST fold to Compact on the user's choice, remembered; each failed source line MUST offer Retry for that source.
- **FR-010** (cards): The Work and Now tabs MUST draw work item cards through one shared wrapper (old SidebarCards) so density, task list, state pill and PR chips act the same in both.
- **FR-011** (requests): This spec MUST add no request to a refresh (first sidebar refresh stays 25). Retry costs one read of the failed source, on the user's click only.
- **FR-012** (design): Before view code, the designer MUST draw the UI rows of plan.md and the owner approve them (constitution VIII, IX).

### Key Entities

- **Filter set**: per project; hidden types, states (or categories, Q2), PR chip states, priorities, waiting values, duplicates.
- **Sidebar view state**: folds, density, unfolded cards, task lists opened or closed, folded working-on cards.

## Success Criteria _(mandatory)_

- **SC-001**: On the four test projects, the order and filter chips use only process names; no type or state name is in the code.
- **SC-002**: A refresh's request count is unchanged (25 first, then 006's incremental cost).
- **SC-003**: A here item is visible with any filter but Type and any group fold, in a browser test.
- **SC-004**: Expand all opens every task list in one click, and the choice survives a reload.

## Assumptions

- Old Banners is the sprint strip, already built (010 SprintStrip): nothing to port. The alerts banner ("N need attention · show only these") and any task list opening by itself for alerts wait for 023.
- The card animations of the old "working on" setting are left out; only the pulse of the here mark is considered (Q3).
- One group per sprint stays as today; parallel sprint headers are 021.
- The PRs tab is 020; base-branch status is 022.

## Owner questions

- **Q1 Sort**: A) category, then workflow position, then priority, then backlog (recommended); B) the old order, most advanced state first; C) category then backlog only (today).
- **Q2 State filter**: A) state names from the process, coloured by category, one chip per name across types (recommended, port); B) keep the categories (010/FR-020).
- **Q3 Working-on settings**: A) the three switches and the here mark's pulse (on, none under reduced motion), no card animations (recommended); B) the three switches, no pulse; C) no settings, always on.
- **Q4 Expand / collapse all**: A) two icon buttons in the Work toolbar, as the old one (recommended); B) one toggle button; C) in the view's title bar menu.
