# Feature Specification: My work in the current sprints

**Feature**: `004-my-sprint-work` · **Created**: 2026-11-14 · **Status**: Draft · **Phase**: 1

**Input**: The first view a developer needs is "what is mine in this sprint": the work items assigned to them in the current sprints of the teams they follow, shaped like the team's backlog (requirements with their tasks inside), with each item's state category, its place in the hierarchy and its links. It must look right for every process and every bug setting.

## User Scenarios & Testing

### User Story 1: My items of the sprint, requirements with their tasks (Priority: P1)

The user opens the sidebar and sees, for each current sprint, their requirement-level items as cards, each with its tasks inside, including the tasks of other people.

**Why this priority**: it is the core of the extension; every other feature attaches to these cards.

**Independent Test**: in the Agile test project the list for Iteration 2 shows story #12 with tasks #13, #14, #15 and bug #21 inside, story #16 and bug #20 as cards, and story #19 folded as closed.

**Acceptance Scenarios**:

1. **Given** a requirement-level item assigned to me in a current sprint, **When** the list loads, **Then** it is a card showing type (name, colour, icon), id, title, state (name and colour) and its task-level children of any assignee, each with its assignee.
2. **Given** a task assigned to me whose parent is not assigned to me (or to nobody), **When** the list loads, **Then** the parent is shown as a card marked "not assigned to you", with my task inside, so tasks are never orphaned.
3. **Given** a task-level item assigned to me with no parent (a task, or a bug of an `asTasks` team, like Agile #20), **When** the list loads, **Then** it is its own card.
4. **Given** a Scrum team (`asRequirements`) and a Bug that is a child of a Product Backlog Item (Scrum #33 under #24), **When** the list loads, **Then** the Bug is a requirement-level card of its own, with "child of #24" in its breadcrumb, and is not nested as a task.
5. **Given** the Basic project, **When** the list loads, **Then** Issue #2 is a card with tasks #3, #4, #5, Issue #6 is a card and Issue #9 (Done) is folded as closed, using the names "Issue" and "Task" and the states To Do, Doing, Done.

### User Story 2: Grouped by sprint, in backlog order (Priority: P1)

Items are grouped by sprint (one group per sprint, with its teams, dates and days left from 003), inside a sprint by state category (in progress first), and inside a category in the team's backlog order.

**Acceptance Scenarios**:

1. **Given** the user follows two teams with different current sprints, **When** the list loads, **Then** there are two groups, each listing only its sprint's items.
2. **Given** items of one sprint, **When** they are listed, **Then** they are sorted by the team's Order field (002/FR-007: `BacklogPriority` in Scrum, `StackRank` in the others), items with no value last, then by id.
3. **Given** a sprint has no item of mine, **When** the list loads, **Then** its group says "Nothing assigned to you in this sprint" and stays visible.
4. **Given** Scrum Sprint 2 with #24 and #32 Committed, #28, #33 and #48 New, **When** the list loads, **Then** the group shows "In progress 2" (#24, #32) then "Not started 3" (#28, #33, #48), each in backlog order, then "1 closed".

### User Story 3: Finished work out of the way (Priority: P2)

Closed items (category `Completed` or `Removed`) are folded at the end of their sprint group with a count; resolved items stay in the list.

**Acceptance Scenarios**:

1. **Given** Agile story #19 is Closed, **When** the list loads, **Then** it is under "1 closed" at the end of the Iteration 2 group, unfolded on click.
2. **Given** Agile bug #20 is Resolved, **When** the list loads, **Then** it is listed with the open items, shown as resolved (category `Resolved`), not as closed.
3. **Given** a card whose tasks are all closed, **When** it is shown, **Then** the task count says "3 of 3 done" and its tasks are folded until the user unfolds them.

### User Story 4: Where an item sits in the hierarchy (Priority: P2)

Each card shows its parents up to the top portfolio level (for example Epic › Feature), named by the process's levels.

**Acceptance Scenarios**:

1. **Given** Agile story #12 (child of Feature #11, child of Epic #10), **When** its card is shown, **Then** the breadcrumb reads "Epic #10 › Feature #11" with their titles on hover.
2. **Given** a parent the user cannot read (another project, no permission), **When** the card is shown, **Then** the breadcrumb ends where reading stopped, without an error (constitution II).

### User Story 5: Items no sprint board shows (Priority: P3)

The user is told when one of their items is in a sprint but no team's sprint board shows it, because no team that selected the sprint owns its area.

**Why this priority**: it is a frequent and invisible planning mistake, and it is true for every process (Azure DevOps shows an item on a team's sprint board only when the item's area is one of the team's and its sprint is one of the team's, API-TEAM-14).

**Independent Test**: Scrum bug #48 (area Team B, iteration Sprint 2) shows the marker: the default team selected Sprint 2 but does not own area Team B, and Team B owns the area but did not select Sprint 2.

**Acceptance Scenarios**:

1. **Given** an item whose area is covered by some team of the project and none of the covering teams selected its sprint, **When** the list loads, **Then** the card has an information marker "Not on any team's sprint board: area <area> belongs to <teams>, which did not select <sprint>".
2. **Given** the sprint plans of some covering team could not be read, or no team covers the area, **When** the list loads, **Then** no marker is shown (unknown means silent).

### Edge Cases

- CMMI assigns new items to their creator (API-WI-10): "assigned to me" there includes items the user created and never assigned; the list shows them like any other.
- Items of types on no backlog (Scrum Impediment, Agile Issue) or Bugs of an `off` team, assigned to me in a current sprint: listed in an "Other" section of the sprint group, with their type.
- Portfolio-level items (Epic, Feature) assigned to me with a sprint as iteration (unusual): listed in the "Other" section too, so nothing assigned is hidden.
- An item in a sprint shared by two followed teams: classified with the backlog model of the team that owns its area, else the first team of the sprint.
- More than 200 items (batches, 006/FR-003) and items in other projects linked as parents (read, shown, never queried for).
- A task whose parent is a task-level item (a task under a bug-as-task): nested under the top-most requirement-level ancestor in the list, shown one level indented. [NEEDS CLARIFICATION: confirm one level of indentation is enough.]
- The current sprint changes while the window is open (003/FR-010): the groups follow on the next refresh.

## Requirements

### Functional Requirements

- **FR-001**: The list MUST contain every work item assigned to the signed-in user (by identity, 001/FR-012) whose iteration is the current sprint of a followed team (003), limited to the connected project ([System.TeamProject] = @project, API-WIQL-1).
- **FR-002**: The items MUST be found with one query per refresh for all current sprints together (iteration paths `IN (…)`), not one query per team.
- **FR-003**: Each item MUST be placed with the backlog model of its team (002/FR-001, FR-002 and the rule for shared sprints in Edge Cases): requirement-level items and items above are cards, task-level items are rows inside the card of their nearest requirement-level ancestor, task-level items with no such ancestor are cards. An item is one card only: a requirement whose tasks of mine sit in several current sprints is a card in its own sprint when listed, else in the first of them, with all those rows.
- **FR-004**: For every task-level item of mine whose requirement-level ancestor is not in the list, the ancestor MUST be read and shown as a context card marked "not assigned to you".
- **FR-005**: Every card MUST show all its task-level children, whoever they are assigned to, with their assignee; children that cannot be read are counted ("1 task not readable") and not listed.
- **FR-006**: Items MUST be grouped by sprint (003/FR-004) and sorted by the Order field, then by id (story 2).
- **FR-007**: Closed items MUST be folded at the end of their group with a count; the fold state is remembered per view.
- **FR-008**: Each card MUST show its ancestors up to the top portfolio level, read through `System.Parent` (API-WI-3) one level per request at most, and stopping silently at an item that cannot be read.
- **FR-009**: The "not on any sprint board" marker (story 5) MUST use the areas (`includeChildren`, case-insensitive, on `\` boundaries) and the selected sprints of **all** teams of the project, read at most once an hour, and MUST stay silent whenever any input is unknown. It MAY be turned off by a setting.
- **FR-010**: Everything shown MUST use the names, colours and icons of the process (002/FR-006); state badges MUST also carry the category (002/FR-005) for filters and counts.
- **FR-011**: The list MUST be built by a pure function from the query result, the work items and the team models, tested with the recorded data of the four test projects (constitution VI).
- **FR-012**: Opening an item (click) MUST open it in the browser (`_workitems/edit/{id}`) in phase one; a details panel is a later spec. _Since 012 (2026-11-27) the card's id, its Open icon and Open in its context menu open the details panel (012/FR-001); a click on the card still unfolds it._
- **FR-013**: The list MUST be a webview drawn with the design system's components (WorkItemCard, TaskRow, SprintGroupHeader, StatusSection, ClosedRow, Marker, Breadcrumb, Banner, ViewState) as the design canvas shows them, from a serialisable view model built by a pure module (FR-011).
- **FR-014** (accessibility): The list MUST be one ARIA `tree` with a single tab stop: ↑/↓ move, → expands or enters, ← collapses or goes to the parent, Home/End, Enter opens the item, Space folds and unfolds, Shift+F10 or the context menu key opens the row's context menu (Copy id, Copy link). Every row MUST have an accessible name that reads like a sentence (type, id, title, state) and its markers as a description; banners MUST be announced (`role="status"`), errors as alerts. Nothing clickable is a bare `div`.
- **FR-015** (theming): The view MUST take every colour from VS Code theme variables through the design system's tokens and MUST stay legible in dark, light and both high contrast themes: process colours (type, state) only tint icons and dots that sit next to their name, never carry meaning alone, and get a ring so pale colours stay visible. It MUST work from 260 to 340 px wide without horizontal scrolling.
- **FR-016** (status sections): Inside a sprint group, cards MUST be split by the state category of the item (002/FR-004) into sections in this order: In progress (`InProgress`), Not started (`Proposed`), Resolved (`Resolved`), State not in the process (`Unknown`); then the closed fold (FR-007). Each section shows its count, keeps the order of FR-006 and can be folded (fold state as in FR-007); a section with no card is not drawn. Section labels name the category, never a state of the process.
- **FR-017** (changed since you last looked): A card MUST show a "changed" dot when the item's revision (`System.Rev`) is higher than the revision the user last saw and its last change (`System.ChangedBy`) was not made by the user. The seen revision of an item is recorded when its card is selected or opened, and when the item first appears in the list (so a first load shows no dots). A command **Mark all as seen** records every listed item. The seen revisions are stored per organization in the extension's global state (006/FR-013) and cost no request.
- **FR-018** (effort and tags): A card MUST show the value of the item's Effort field (the field with the Effort role, 002/FR-007) as a small pill, and nothing when the process has no such role or the item has no value. It MUST show the item's tags (`System.Tags`), the first two and "+N" for the rest (all of them in the tooltip). Both are read in the batches of SC-002, at no extra request.
- **FR-019** (waiting): A card with open predecessors (005) MUST show a small clock on its status ring, and the "Waiting for N" marker MUST list each open predecessor with its id, title and state on hover and keyboard focus. Predecessors are already read by the batch of plan step 3.
- **FR-020** (quick actions): On hover and keyboard focus a card MUST show icon buttons **Open in browser** and **Copy link**. They are pointer shortcuts, outside the tab order and hidden from screen readers, because Enter and the context menu (FR-014) do the same.
- **FR-021** (motion): Changes brought by a refresh MAY animate, and only those: a changed state turns the ring into its new shape and flashes the card once; a card that leaves fades out before the list closes the gap; a new card fades in. A re-posted view model with nothing new MUST NOT animate, and nothing moves when the user asks for reduced motion.

### Key Entities

- **SprintGroup**: the sprint (003), my cards, other items, closed count.
- **WorkItemCard**: the item (id, type, title, state, category, assignee, order value, area, iteration, revision, effort, tags), its level, ancestors, children rows, "not assigned to you", markers, open predecessors (id, title, state), changed since last seen.
- **SeenRevisions**: per organization, item id → the revision the user last saw (FR-017).
- **TaskRow**: id, type, title, state, category, assignee.

## Success Criteria

- **SC-001**: On each test project the list equals the expected list written in docs/phase-one-validation.md (cards, rows, groups, folded items).
- **SC-002**: A cold load of the list for up to 200 items of mine costs at most: 1 query + 1 work item batch + 1 batch per missing ancestor level (at most the number of levels) + 1 batch for children not in the first read, on top of 002 and 003.
- **SC-003**: A refresh with nothing changed costs 1 request (006/FR-008).
- **SC-004**: The same code produces the lists of the four processes, with no branch on the process name.

## Assumptions

- "My work" means assigned to me; items I created, follow or review are later features.
- Clicking opens the browser until a details panel is specified.
- Effort values are shown as numbers without a unit; the tooltip says "Effort" (the role), not the field's name, so no extra request is needed for field names.
