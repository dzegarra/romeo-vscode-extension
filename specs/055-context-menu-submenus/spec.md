# Feature Specification: Context menu submenus

**Feature Branch**: `055-context-menu-submenus`

**Created**: 2026-12-17

**Status**: Draft

**Input**: The right-click menu of a work item can reach about 25 entries in 8 flat groups, and a pull request's about 20. The owner wants them shorter: the frequent actions at the top, the rarer ones in native VS Code submenus. Native menus only: VS Code shows no icons in context menus, and a menu drawn in the webview is out of scope.

## Clarifications

### Session 2026-12-17

- Q: Work item layout? → A: Open and edit entries at the top; Branch ▸, Link ▸, Team rules ▸ and Copy ▸ submenus (FR-002).
- Q: Pull request menu? → A: The same pattern; its work item's Open entries go into Work item ▸ (FR-003).
- Q: Details ⋯ All actions…? → A: Stays a flat picker, in menu order, with a titled separator per submenu (FR-006).
- Q: How does the user know which element the menu belongs to (a Tasks or PR badge on a card)? → A: A greyed first row names it by backlog level: Work item, Task, Bug, Pull request, Branch (FR-008). VS Code menu titles are static, so it cannot name the type or the ID.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - A short work item menu (Priority: P1)

I right-click a work item or task (sidebar card or row, Details panel, timeline row) and see the Open and edit entries at once, with the branch, link, team rule and copy entries one level down in named submenus.

**Why this priority**: the work item menu is the longest and the most used.

**Independent Test**: right-click a requirement with a branch, a broken rule and a fill entry on each of the three views; the top level matches FR-002 and each submenu holds its entries.

**Acceptance Scenarios**:

1. **Given** a requirement of the open project, **When** I right-click it, **Then** the top level shows the Open group, the edit group, then Branch ▸, Link ▸, Team rules ▸ and Copy ▸.
2. **Given** an item with no broken rule, no active and no snoozed alert, **When** I right-click it, **Then** there is no Team rules ▸.
3. **Given** an item of another project, **When** I right-click it, **Then** I see the Open entries and Copy ▸ only.
4. **Given** a task row under a card, **When** I right-click it, **Then** the first row is a greyed "Task"; on the card it is "Work item".

---

### User Story 2 - A short pull request menu (Priority: P2)

I right-click a pull request card or row and see the pull request's own actions at the top; its work item, branch, link, team rule and copy entries are in submenus named like the work item's.

**Why this priority**: the second longest menu; the same names in both menus make them predictable.

**Independent Test**: right-click my open PR with a linked work item and a checked-out branch; the top level and the submenus match FR-003.

**Acceptance Scenarios**:

1. **Given** my open PR with a work item, **When** I right-click it, **Then** Work item ▸ holds Open in Details panel, Open in Sprint timeline (when on it) and Open in Azure DevOps.
2. **Given** a PR with no work item, **When** I right-click it, **Then** there is no Work item ▸.
3. **Given** a PR badge on a work item card, **When** I right-click it, **Then** the first row is a greyed "Pull request".

---

### User Story 3 - All actions… follows the menu (Priority: P3)

From the Details panel's ⋯ > All actions… I see the same entries in the same order as the menu, with a separator named after each submenu.

**Why this priority**: a convenience; the picker already lists every entry.

**Independent Test**: open All actions… on the item of US1; the order and separators match the right-click menu.

**Acceptance Scenarios**:

1. **Given** the item of US1, **When** I open All actions…, **Then** the top-level entries come first, then a "Branch" separator and its entries, then "Link", "Team rules", "Copy".

### Edge Cases

- A submenu with one applicable entry stays a submenu (the place of an entry does not move with the target's state).
- A submenu with no applicable entry is not shown.
- A branch target (a branch row) keeps a flat menu: all its entries are branch entries (FR-004).

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The action catalogue (017/FR-002) gives each entry an optional submenu; the menus, the submenus and the All actions… list are generated from it, and the manifest test also checks the submenus. Titles, commands and conditions of the entries do not change.
- **FR-002**: Work item menu, in order:
  - top level: Open in Details panel, Open in Sprint timeline, Open in Azure DevOps | Change state…, Assign to…, Fill field value…, Add task…;
  - **Branch ▸**: Create branch for work item…, Create pull request, Checkout branch, Open in worktree, Pull latest changes, Rebase over the default branch | Remove worktree, Delete branch…;
  - **Link ▸**: Link to a PR…, Link branch to a task…, Link branch to a work item… | Add a predecessor by ID…, Add a successor by ID…;
  - **Team rules ▸**: Fix a broken team rule…, Snooze a team rule alert…, Unsnooze team rule alerts;
  - **Copy ▸**: Copy ID and title, Copy ID, Copy link.
- **FR-003**: Pull request menu, in order:
  - top level: Open PR in Azure DevOps, Open last CI run, Why did the CI fail?, Dismiss events | Publish pull request…, Complete pull request…, Complete pull request when policies pass…, Cancel auto-complete…, Review pull request…, Vote on pull request…, Restart merge…, Retarget pull request…;
  - **Work item ▸**: Open work item in Details panel, Open work item in Sprint timeline, Open work item in Azure DevOps;
  - **Branch ▸**: Checkout branch, Open in worktree, Pull latest changes, Rebase over the default branch | Remove worktree, Delete branch…;
  - **Link ▸**: Link to a work item…, Link branch to a task…, Link branch to a work item…;
  - **Team rules ▸**: Snooze a team rule warning…, Unsnooze team rule alerts;
  - **Copy ▸**: Copy ID and title, Copy link.
- **FR-004**: The branch target's menu, the sidebar's branch area menu (024/FR-016) and the planner's link and card menus (034, 035) stay flat and unchanged.
- **FR-005**: A submenu is shown only when at least one of its entries applies to the target now; entries keep today's conditions (017/SC-003, constitution II).
- **FR-006**: All actions… (017/FR-013) lists the top-level entries, then each submenu's entries under a separator titled with the submenu's name, in the order of FR-002 and FR-003.
- **FR-007**: Request cost: none. Opening a menu or a submenu sends no request (017/SC-004).
- **FR-008**: Every work item, pull request and branch menu starts with a greyed row that cannot run, naming what was right-clicked: "Task" and "Bug" for those backlog levels, "Work item" for the other levels, "Pull request", "Branch". It names the level, never the type (constitution I), and is not in All actions… or the command palette.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: The top level of a work item's menu has at most 11 rows (7 entries, 4 submenus) instead of up to 25, plus the header row (FR-008).
- **SC-002**: For the same target the three views show the same top level and submenus (one test over the catalogue).
- **SC-003**: Every entry reachable today is still reachable, with the same title and the same condition (catalogue test).

## Assumptions

- No UI piece of ours: the menus are VS Code's own, so no canvas design or story (constitution VIII, IX).
- The implement commit rewrites 017/FR-002 and 017/FR-013 in place to mention submenus.
- Whether VS Code hides an empty submenu by itself is checked in the plan; if not, the submenu gets its own condition (FR-005).
- Entry titles are kept as they are, including "alert" on work items and "warning" on pull requests (054).
