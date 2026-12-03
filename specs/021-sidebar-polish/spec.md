# Feature Specification: Sidebar polish

**Feature Branch**: `sidebar-upgrade`

**Created**: 2026-12-03

**Status**: US1–US3 done; Polish (T011–T012) next

**Input**: The owner's change list of 2026-12-03 (sidebar part); port first from the old project (`vscode-azdo-workitems`). Needs 018–020. The CI failure cause, tests and coverage on PR cards move here from CI and coverage (024).

## Old files (port source)

- Look: the old palette and fonts (`media/` global CSS and the component modules); `views/sidebar/webview/components/Tabs.tsx` (underline that slides).
- PR card: `webview-shared/components/PullRequestCard`, `PRSideInfo`, `CoverageBadge`, `ProgressBar` (review clock colours), `TrackStrip` (small strip).
- Work item card: `WorkItemCard` (the duplicate lines, `cardModels.ts` Rule WICARD-10), `MiniTrack`, `TrackBars` (station titles), `BranchRows`, `cardParts/HereIcon.tsx` (here and worktree icons).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - The old look (Priority: P1)

Every webview takes the old palette and fonts. The tab bar's underline runs from the bar's edge and slides between tabs. Card group labels and iteration names are in capitals. The sidebar has no SprintStrip: the sprint group headers say the same. RefBadge can show a type abbreviation between icon and ID; the sidebar keeps it off, 022 turns it on.

**Independent Test**: open the sidebar in a dark and a light theme: colours and fonts match the old sidebar; switch from Now to PRs: the underline slides.

**Acceptance Scenarios**:

1. **Given** the first tab is active, **Then** its underline starts at the bar's left edge, no gap.
2. **Given** reduced motion, **Then** the underline jumps without sliding.
3. **Given** a "Product Backlog Item" with the abbreviation on, **Then** the badge reads `[icon] PBI 123`; a pull request reads `[icon] PR 45`.

---

### User Story 2 - PR cards as the old ones (Priority: P1)

A PR card shows its repository, its size (files changed), tests and coverage of its last CI run when known, and the CI failure cause as the old card does; coverage colour by the user's thresholds (settings, none by default: no colour). Its age ("Open for 3 days") is a native tooltip. A review clock's time left or overdue sits in the header's first row, coloured by the old rules. The compact card shows only what the old compact card shows. The "behind" notice is one short line with a small Restart merge link. The "Require a merge strategy" policy no longer sets the status.

**Independent Test**: a review due tomorrow shows blue, not amber; a PR with a failed build shows the failing step and its message.

**Acceptance Scenarios**:

1. **Given** compact mode, **Then** the card shows RefBadge, title, the foreign-repository icon, time left, the small PR strip, the tests summary and the warning/info icons, nothing else.
2. **Given** a PR whose only unsatisfied blocking policy is "Require a merge strategy", **Then** its status is "Ready to complete" (or the next real blocker).
3. **Given** a behind PR, **Then** the line reads "N commits behind <target>" with Restart merge; "conflicts only show after a new merge" is its tooltip.
4. **Given** a CI run without tests or coverage, **Then** nothing about them shows.

---

### User Story 3 - Work item cards as the old ones (Priority: P2)

Hovering a MiniTrack or TrackBar segment shows its dates in a native tooltip. A task row whose task has a linked branch shows a branch icon right-aligned before the avatar, the branch name as its tooltip; the icon is animated when that branch is checked out here, and is the worktree icon when another worktree has it. The badges in task and PR rows sit closer. A work item that duplicates, or is duplicated by, another shows the old muted line ("Duplicate of #67190 · Done").

**Independent Test**: check out a task's branch: its row's icon animates; `git worktree add` another task's branch: that row shows the worktree icon.

**Acceptance Scenarios**:

1. **Given** a task without a linked branch, **Then** no icon and the avatar keeps its place.
2. **Given** no repository open, **Then** branch icons show, never animated or as worktree.

### Edge Cases

- Repository, size, tests or coverage not read yet or failed: that part is not shown (unknown means silent).
- A PR in the repository open in the workspace: no repository name (the old foreign-repository rule).
- Several branches linked to one task: one icon, every name in the tooltip; animated if any is checked out.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: Colour and font tokens take the old project's values in dark and light themes, for every webview (sidebar, timeline, Details).
- **FR-002**: Tabs: the underline spans the active tab edge to edge from the bar's start and slides between tabs (old timing; none under reduced motion).
- **FR-003**: Card group labels and iteration names show in capitals (CSS only; the text stays as Azure DevOps names it).
- **FR-004**: The SprintStrip is removed from the sidebar.
- **FR-005**: RefBadge takes an optional type abbreviation: the initials of a multi-word type name ("PBI", "PR", "US"), a one-word name in full ("Bug", "Task"). Its name is the tooltip.
- **FR-006**: PR cards show the repository name when it is not the workspace's repository, and the files changed in the last iteration (API-PR-5).
- **FR-007**: PR cards show the tests (passed/failed) and coverage of the last CI run, and its failure cause, as the old card does. The calls are the old project's, verified on the test organization before the card code (API-TST ids).
- **FR-008**: A native tooltip on the PR card gives how long it has been open, in calendar days and hours.
- **FR-009**: The review clock uses the old thresholds and colours, and its time left or overdue is in the header's first row.
- **FR-010**: Compact PR cards show exactly the parts of US2 scenario 1.
- **FR-011**: The behind notice is one line; its explanation is a native tooltip; Restart merge is a small link.
- **FR-012**: The "Require a merge strategy" policy (API-PR-10) never sets the status, Next or a warning (it is rejected until completion).
- **FR-013**: MiniTrack and TrackBar segments carry their dates in a native tooltip.
- **FR-014**: A task row with a linked branch shows a right-aligned branch icon before the avatar, the branch name as tooltip; animated when that branch is checked out here, the worktree icon when another worktree has it (read from the local repository).
- **FR-015**: The gap between badges in task and PR rows shrinks to the old value.
- **FR-016**: Duplicate links (API-PROC-10, both directions) show as the old muted line, with the other item's state.

## Success Criteria _(mandatory)_

- **SC-001**: Side by side at 300 px, the sidebar's colours, fonts and PR and work item cards match the old project's in both themes (ui-check).
- **SC-002**: No open PR on the test organization shows "Require a merge strategy" as its status.
- **SC-003**: The added PR parts cost at most one extra request per PR per new iteration or CI run (006 budget); an idle refresh adds none.

## Assumptions

- No canvas round: the ports are faithful, and the RefBadge abbreviation is checked in its story (owner, 2026-12-03).
- The palette and fonts apply to every webview (owner, 2026-12-03).
- Branch icons use the branches 007 already reads; the current branch and worktrees come from the local git repository, no request.
- Worktree management stays in 026.
