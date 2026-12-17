# Feature Specification: Context menus and actions

**Feature Branch**: `main` (solo project)

**Created**: 2026-11-30

**Status**: Draft

**Input**: Migration spec 017 (specs/README.md, "Migration plan"), port first: the old project's menu model, action catalogue, helpers and menu commands, generalized for any process.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - One menu everywhere (Priority: P1)

I right-click a work item, a task, a pull request or a branch wherever it is drawn (a sidebar card or row, the Details panel's header and rows, a timeline row) and get the same menu for the same target, with the entries that make sense for it now.

**Why this priority**: only the sidebar has a menu today; every other story adds entries to it.

**Independent Test**: acceptance scenario 1.

**Acceptance Scenarios**:

1. **Given** an item in the sidebar, the Details panel and the timeline, **When** I right-click it in each, **Then** each menu has the same entries, groups and order.
2. **Given** a task row inside a card, **When** I right-click the row, **Then** the menu is the task's, not the card's.
3. **Given** a work item, **When** I choose Open in the Details panel, Open in the timeline (only when it is on the timeline) or Open in Azure DevOps, **Then** it opens there.
4. **Given** a work item or PR, **When** I choose Copy ID and title, **Then** the clipboard holds "<type name> <id>: <title>" ("PR <id>: <title>" for a PR), the type name as the process names it.

---

### User Story 2 - Edit from the menu (Priority: P1)

From the menu of a work item or task I change its state, assign it, or add a task under it, without opening the Details panel.

**Why this priority**: the most frequent writes, and the old project's main reason for the menu.

**Independent Test**: on the four test projects, change a state, assign and add a task from the sidebar menu.

**Acceptance Scenarios**:

1. **Given** a work item, **When** I choose Change state…, **Then** I pick among the states of its type, the current one marked, and the item moves.
2. **Given** a work item, **When** I choose Assign to…, **Then** I pick a person from the list of FR-007 or Unassigned, and the item is assigned.
3. **Given** an item that can hold tasks (FR-008), **When** I choose Add task… and type a title, **Then** a task is created under it, in its sprint and area, assigned to me.
4. **Given** someone changed the item since it was read, **When** I write, **Then** the write is refused, I am told so, and the item is read again.

---

### User Story 3 - Links from the menu (Priority: P2)

I link a work item to a pull request, a PR to a work item, a branch to a task or work item, and add a predecessor or successor by id.

**Why this priority**: links feed the tracks, the waiting chips and the timeline.

**Independent Test**: from the sidebar menu, link a PR to a work item and add a predecessor; both show in the Details panel after the refresh.

**Acceptance Scenarios**:

1. **Given** a work item, **When** I choose Link to a PR…, **Then** I pick one of my open PRs or type a PR number, and the PR is linked.
2. **Given** a PR, **When** I choose Link to a work item…, **Then** I pick from its likely items (tasks near its linked items, my sprint work) or type an id.
3. **Given** a target with a branch, **When** I choose Link branch to a task… or Link branch to a work item…, **Then** the branch is linked to the item I pick.
4. **Given** a work item, **When** I choose Add a predecessor by ID… and type an id, **Then** the dependency is added; its own id, an existing link or the reverse link is refused with a message.

---

### User Story 4 - Branch actions (Priority: P2)

On a branch row, or on an item whose branch is in this workspace, I check it out, pull its latest changes, rebase it over the base branch, create its PR or delete it.

**Why this priority**: the daily branch chores without the terminal.

**Independent Test**: with a work item's branch checked out, Pull latest and Rebase over the base branch work from its menu.

**Acceptance Scenarios**:

1. **Given** a branch not checked out here, **When** I choose Checkout branch, **Then** it is checked out (013's flow).
2. **Given** the branch checked out here, **When** I choose Pull latest changes, **Then** its upstream is pulled.
3. **Given** the branch checked out here, **When** I choose Rebase over <base branch>, **Then** the base branch is fetched and the branch rebased over it, nothing pushed; a stopped rebase is left to Source Control with a message.

---

### User Story 5 - Open the last CI run (Priority: P3)

On a PR with a CI run, Open last CI run opens it in the browser.

**Acceptance Scenarios**:

1. **Given** a PR with runs, **When** I choose Open last CI run, **Then** the latest run opens (a failed one first when several ran at once).
2. **Given** a PR with no run, **Then** the entry is not shown.

### Edge Cases

- A target whose type, state or team could not be read: the entries that need it are not shown (constitution II).
- A PR with several work items: Open in… asks which one.
- The repository is not open in this window: branch entries are not shown.
- No default branch known for the repository: Rebase is not shown.
- An item of another project: only the Open and Copy entries.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: One menu model names the target (work item, pull request, branch; a task is a work item of the task level) and what is known of it now. Every drawn element that stands for a target carries it, and every key is written, so a row never inherits its card's menu.
- **FR-002**: One action catalogue lists every entry once (title, group, order, condition, optional submenu). The menus of the three views and their submenus (055/FR-002, 055/FR-003) are generated from it, and a test fails when the extension manifest differs from it.
- **FR-003**: The sidebar, the Details panel (header, task rows, branch rows, dependency rows, PR rows) and the timeline (item and child rows) show the catalogue's menu. Entries already built (004, 007, 008, 009, 012, 013) move into the catalogue unchanged.
- **FR-004**: No entry, title or condition names a type, state or field of one process: types come from the process, levels from the team's backlog configuration (constitution I). Entry titles say "work item", not a type name.
- **FR-005**: Open in the Details panel, in the timeline (only when the item is on it) and in Azure DevOps; Copy ID and title (US1).
- **FR-006**: Change state… lists the states of the item's type from the process metadata and writes with a revision test (API-WI-16, API-WI-17).
- **FR-007**: Assign to… lists, in order and each person once: the parent's assignee; the people with the most work under each ancestor above the requirement level; the members of the followed teams; Unassigned when the item has an assignee. The current assignee is marked. The write has a revision test.
- **FR-008**: Add task… is offered on items of the requirement level, and on bugs when the team shows bugs with requirements. The task type comes from the task level; with several, I pick one (API-WI-18).
- **FR-009**: Link to a PR…, Link to a work item…, Link branch to a task…, Link branch to a work item… add development links (API-DEV-1, API-DEV-4). The choices are ported from the old link choices. With `romeo-azdo.branches.alsoLinkToParent` on (off by default), Link branch to a task… also links the task's parent: skipped when it has the link; a failure there keeps the task link and is reported.
- **FR-010**: Add a predecessor by ID… and Add a successor by ID… add a dependency link (API-PROC-10) behind a revision test, on the same items as FR-008.
- **FR-011**: Checkout branch, Pull latest changes, Rebase over <base branch>, Create pull request and Delete branch act on branch targets and on items whose branch is in this workspace. The base branch is the repository's default branch (API-GIT-1); 022 makes it a setting. Rebase pushes nothing.
- **FR-012**: Open last CI run on an open, draft or completed PR with runs; on an abandoned PR only when its runs are in a list already read (API-BLD-2, API-BLD-7).
- **FR-013**: The Details panel's ⋯ adds All actions…, a list of the same catalogue entries for the item, in menu order: the top-level entries, then each submenu's entries under a separator titled with its name (055/FR-006).
- **FR-014**: Every write is an explicit choice, says what it changed, and refreshes the views that show the item (constitution III).
- **FR-015**: Request cost: building a menu costs no request (it reads what the views hold). Each action costs one fresh read of the item and one write; Assign to… adds at most one link query per ancestor level and one team members read per followed team, cached with team metadata (006).

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: For the same target, the three views show the same entries in the same order (one test over the catalogue, one check per view).
- **SC-002**: Every action of US2–US5 works on the four test projects and an inherited one, with no type or state name in the code.
- **SC-003**: No entry is offered for a target that cannot take it.
- **SC-004**: Opening a menu sends no request.

## Assumptions

- Later specs add entries or targets: 022 the base-branch setting, 023 rule fixes, 024 worktrees, 018 the cards' PR and branch rows.
- Not yet verified: the assign write and the dependency link write; the plan verifies them first (constitution V).
- The Release planner entries and multi-item assign stay out (planner deferred).

## Clarifications

### Session 2026-11-30

- Owner chose: All actions… in the Details ⋯ (FR-013); the old Assign to… sections (FR-007); Add task and dependencies on the requirement level plus bugs shown with requirements (FR-008, FR-010); rebase over the default branch now, 022 makes it a setting (FR-011).
