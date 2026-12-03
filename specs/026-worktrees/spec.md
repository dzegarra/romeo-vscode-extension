# Feature Specification: Worktrees

**Feature Branch**: `main`

**Created**: 2026-12-03

**Status**: Implemented 2026-12-03

**Input**: "spec 026": the whole of the old `worktrees/` (owner, 2026-12-03), port first. Needs 017 (menus). Already built: worktree reading (007), worktree marks (019b, 021), working on (019), the review worktree flow (009 story 2).

## Old files (port source)

Old project `vscode-azdo-workitems`, README "Worktrees" and "Leftover worktrees" (the behaviour this spec keeps unless listed below):

- `src/worktrees/worktrees.ts`, `worktreeGit.ts`, `worktreeSetup.ts`: open in / remove / list, the path rule (new: `core/reviews/worktree.ts` already has it).
- `src/worktrees/worktreeHygiene.ts`, `worktreeTracker.ts`: leftover detection, the origins of created worktrees, the notification.
- `src/worktrees/worktreeRows.ts`, `worktreesView.ts`: the Worktrees view.
- `src/commands/removeWorktree.ts`: Remove worktree, Remove Worktrees…, Clean Up Worktrees….
- `src/views/statusbar/worktreeStatusBar.ts`: the main / worktree status bar item.
- Tests to port: `worktrees.test.ts`, `worktreeHygiene.test.ts`, `worktreeRows.test.ts`.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Open in and remove a worktree (Priority: P1)

From the menu of a card, a task row, a branch or a pull request (017), **Open in worktree** creates `<repo>.worktrees/<branch>` when the branch has none and opens it in a new window; **Remove worktree** asks first and keeps the branch. The Details panel's Checkout reads **Open worktree** when another worktree has the branch. **Delete branch** also removes its worktree.

**Independent Test**: open in worktree a task's branch from its menu: a new window opens on the new folder; open it again: the same folder opens, nothing is created.

**Acceptance Scenarios**:

1. **Given** a worktree window, **When** Open in worktree, **Then** the folder goes next to the main repository, never inside the current worktree.
2. **Given** a worktree with uncommitted changes, **When** Remove worktree or Delete branch, **Then** it says the changes will be lost and removes only on confirmation; a locked worktree is skipped with a message.

---

### User Story 2 - Checkout mode (Priority: P1)

With uncommitted changes, Checkout (menus, Details, 009's Review) offers **Open in a worktree** first, beside 007's Stash and switch and Bring the changes. The `checkout.mode` setting: `ask` (default), `branch` (always in place, today's behaviour), `worktree` (always in a worktree).

**Independent Test**: edit a file, Checkout another branch: three choices; set `worktree`: Checkout opens the worktree without asking.

**Acceptance Scenarios**:

1. **Given** no uncommitted changes and `ask`, **Then** Checkout switches at once, as today.

---

### User Story 3 - Leftover worktrees (Priority: P2)

The extension remembers what each worktree it creates is for (work item, task, own PR, reviewed PR) and classifies every worktree of the repository as **Can be removed**, **Idle** or **In use**, with the old rules. A **Worktrees** view, collapsed, below My sprint work, groups them, with the old rows, inline actions and title bar (Clean Up Worktrees…, Refresh). **Remove Worktrees…** and **Clean Up Worktrees…** pickers as in the old project. One notification when a worktree becomes removable (several: one notification with Clean Up…).

**Independent Test**: create a worktree for a PR, complete the PR: the view moves it to Can be removed and one notification offers Remove Worktree.

**Acceptance Scenarios**:

1. **Given** a worktree made outside the extension, **Then** it is classified by its branch (own PRs, reviews, listed work items); with no match it is In use.
2. **Given** the PR or work item data could not be read, **Then** it stays In use (constitution II).

---

### User Story 4 - Main or worktree in the status bar (Priority: P3)

The old item, left of 011's work item item: `$(repo) main` in the main folder (click: show the Worktrees view), `$(list-tree) worktree`, highlighted, in a worktree (tooltip: the folder tree from main down; click: open the main folder in a new window). Setting `worktrees.showInStatusBar`, on by default.

**Independent Test**: open a worktree window: the item reads worktree, highlighted; the main window reads main.

### Edge Cases

- No repository, or no git: no worktree actions, no view rows, no status bar item.
- A branch name that cannot be a folder: 009's message, nothing created.
- A worktree folder deleted by hand: Can be removed (prunes it).

## Requirements _(mandatory)_

### What changes from the old project

- **FR-001**: Settings and commands take the `romeo-azdo.` prefix: `checkout.mode`, `worktrees.idleDays` (14), `worktrees.notifyWhenStale` (on), `worktrees.showInStatusBar` (on).
- **FR-002**: "Work item Done / Removed" becomes: its state is in the Completed or Removed category (002) (constitution I).
- **FR-003**: Copying `.env.local` files and running `npm ci` is one team's setup: it becomes two opt-in settings, `worktrees.copyFiles` (glob patterns copied from the main folder, empty by default) and `worktrees.setupCommand` (run in a terminal of the new window, empty by default).
- **FR-004**: The Summary row "N worktrees to clean up" and `worktrees.showInSummary` are dropped: this extension has no Summary view. The Worktrees view's group header carries the count instead.
- **FR-005**: Skipping the notification when the merge notification's Delete branch already removes the worktree waits for 028; until then the leftover notification always shows.
- **FR-006**: Every create, open and remove reuses 007's git access and 009's worktree flow; there is one path rule (`core/reviews/worktree.ts`).
- **FR-007**: Classification and rows are pure modules tested with the old tests, the process-specific states replaced by state categories (constitution VI).

### Request cost

- **FR-008**: No request to Azure DevOps: classification reuses the data the sidebar, the PRs tab and reviews already hold. Local git only: the worktree list (007), branch facts per repository, and the uncommitted-changes check per worktree at most every 5 minutes, only while the view or status bar item is shown.

### UI

- **FR-009**: Faithful ports, no canvas round: the Worktrees view and the status bar item are native VS Code parts (tree view, status bar), the menus are 017's. No new webview component.

### Key Entities

- **Worktree origin**: path, branch, kind (work item, task, own PR, review), id, creation time; kept per machine, pruned when the folder is gone.
- **Classified worktree**: worktree, class (can be removed, idle, in use), reasons, last commit age, uncommitted changes.

## Success Criteria _(mandatory)_

- **SC-001**: Opening a branch in a worktree takes one menu action from any card, row or Details panel.
- **SC-002**: A worktree whose PR is completed, abandoned or whose review is over shows as Can be removed within one sidebar refresh, with one notification.
- **SC-003**: No uncommitted change is ever lost without the user confirming it.
- **SC-004**: The feature adds zero requests to Azure DevOps (request log).
- **SC-005**: The old tests pass, ported, on the four processes' recorded data.

## Assumptions

- Removing a worktree whose window is open is refused by git; the message asks to close that window, as in the old project.
- Origins are stored in the extension's global state, so they survive restarts and are shared by all windows.
