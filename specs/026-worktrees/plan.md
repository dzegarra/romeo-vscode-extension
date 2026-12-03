# Implementation Plan: Worktrees

**Branch**: `main` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Summary

Port OLD `src/worktrees/` (OLD = `vscode-azdo-workitems`): Open in / Remove worktree in 017's menus and the Details panel, a worktree choice in every Checkout with `checkout.mode`, leftover classification with the Worktrees view, pickers and notification, and the main / worktree status bar item. Pure logic goes to `src/core/worktrees/` with OLD's tests; git calls to one `src/vscode/worktreeGit.ts` that 009's review flow also moves onto.

## Technical Context

Only what this feature adds to docs/architecture.md:

- **Dependencies**: none new. Git through the `git` binary the VS Code git extension reports (as `reviewUi.ts` does today).
- **Storage**: worktree origins in the extension's `globalState` (all windows, survives restarts); "already notified" per main folder in `globalState` too.
- **Performance Goals**: zero Azure DevOps requests (FR-008). Local git: `git worktree list --porcelain` on repository change (007 already runs it), `git for-each-ref` (upstream gone, last commit date) once per refresh, `git status --porcelain` per worktree at most every 5 minutes, only while the Worktrees view is visible or a classification is needed for the notification.
- **Scale**: up to about 30 worktrees per repository; one repository per window (007).

## Constitution Check

- I: no state names. "Work item closed" = state category Completed or Removed through 002's classifier (FR-002). `.env.local` and `npm ci` become empty-by-default settings (FR-003).
- II: a worktree whose PR, review or work item is unknown is In use, never Can be removed; no notification from unknown data.
- III: no Azure DevOps write. Local writes (create, remove, delete branch) only on a click, with a confirmation that names the uncommitted changes.
- IV: zero requests (above).
- V: no new API fact.
- VI: classification, rows, checkout decision, path rule, status bar view and folder tree are pure modules in `src/core/worktrees/`, tested with OLD's tests adapted to state categories and to fixtures of the four processes for the work item side.
- IX UI: native parts only (tree view, status bar, quick picks, notifications); faithful ports, no canvas round (FR-009). The Details panel's button label is a text change in an existing component.

**Gate**: passes.

## Project Structure

```text
src/core/worktrees/         # new, pure, each with *.test.ts ported from OLD
  worktrees.ts              #   OLD worktrees.ts: find, main folder, window worktree, removal blocker,
                            #   checkout decision (parseCheckoutMode, decideCheckout), labels, status bar view, folder tree
  hygiene.ts                #   OLD worktreeHygiene.ts: origins, classify, reasons text, newly stale, to notify
  rows.ts                   #   OLD worktreeRows.ts: view groups and rows
src/core/reviews/worktree.ts   # path rule stays here (FR-006); OLD worktreePath/branchProblem not ported again
src/core/menu/flags.ts, target.ts   # canOpenWorktree, hasWorktree, canRemoveWorktree flags
src/core/details/actions.ts         # Checkout → "Open worktree" when another worktree has the branch
src/vscode/worktreeGit.ts      # new: OLD worktreeGit.ts (list, add, remove safely, prune, branch facts, status, copy files)
src/vscode/reviewUi.ts         # openWorktreeRepo uses worktreeGit.ts; path from the main folder
src/vscode/branchActions.ts    # checkout: mode + "Open in a worktree" choice; deleteBranches removes the worktree first
src/vscode/reviewActions.ts    # Review's here/worktree pick follows checkout.mode
src/vscode/settings.ts         # checkout.mode, worktrees.* (FR-001, FR-003)
src/vscode/worktreeTracker.ts  # new: OLD worktreeTracker.ts on the new stores
src/vscode/worktreesView.ts    # new: OLD worktreesView.ts (TreeDataProvider)
src/vscode/worktreeStatusBar.ts # new: OLD worktreeStatusBar.ts
src/commands/worktrees.ts      # new: open in, remove, Remove Worktrees…, Clean Up Worktrees…, view actions
src/extension.ts, package.json  # wiring; view romeo-azdo.worktrees (collapsed), commands, menus, settings
```

**Structure Decision**: OLD's split kept (pure / git / tracker / view), placed in the new layout: pure in `core`, VS Code and git in `vscode`, handlers in `commands`.

**UI**:

| Component / screen         | Path | Reference                                     | States                                                    |
| -------------------------- | ---- | --------------------------------------------- | --------------------------------------------------------- |
| Worktrees view             | port | OLD `worktreesView.ts`, `worktreeRows.ts`     | empty (viewsWelcome text), no repository, groups, dirty ● |
| Remove / Clean Up pickers  | port | OLD `removeWorktree.ts`                       | none to remove, locked skipped, dirty confirm             |
| Main / worktree status bar | port | OLD `worktreeStatusBar.ts`                    | main, worktree (highlighted), no repository: hidden       |
| Menu items, Details label  | port | OLD package.json menus; 013's Checkout button | has worktree, no worktree                                 |

## Decisions

- **One git module**: `vscode/worktreeGit.ts` ports OLD `worktreeGit.ts` and replaces `reviewUi.ts`'s inline `worktree add`; 009 keeps its flow but calls it. Rejected two copies: FR-006.
- **Main folder**: worktrees go next to the main working tree (first entry of `git worktree list`, OLD `mainWorktreeFolder`), so a worktree window never nests them. `reviewUi.ts` used the window root; fixed by the same change.
- **Worktree list source**: `branchStore`'s worktrees (007) feed menus, marks and the status bar; the tracker reads the full porcelain (locked, prunable, HEAD) itself on the same triggers. Rejected widening `BranchFacts`: it is shared by the cards and does not need locked/prunable.
- **Classification inputs**: own PRs and linked PRs from `pullRequestStore`, active reviews from 009's review list, work items (with state category) from `myWorkStore`'s snapshot. Unknown input → In use.
- **Setup in the new window**: OLD's setup marker kept (file in the worktree's git dir: ids of the Details to open, files copied, setup command); the new window reads and deletes it on activation, opens the Details panels, runs `worktrees.setupCommand` in a terminal when set. `worktrees.copyFiles` is a list of globs relative to the main folder; empty by default.
- **Checkout choices**: dirty tree and `ask` → "Open in a worktree" (first), then 007's "Stash and switch" and "Bring the changes". `branch` → today's 007 flow. `worktree` → straight to Open in worktree. Review (009) reads the same mode.
- **Delete branch**: when the branch has a worktree, remove it first (OLD `removeWorktreeSafely`, dirty confirm), then 007's delete; refusal stops both.
- **Notification**: OLD `newlyStale` + `worktreesToNotify`; once per worktree path per main folder; several in one refresh → one with Clean Up…. FR-005: no merge-notification check until 028.
- **Status bar**: priority just left of 011's item; hidden without a repository or with `worktrees.showInStatusBar` off. Highlight via `statusBarItem.warningBackground`, as OLD.
- **View visibility**: `when` = a repository is open; `visibility: collapsed`. Group label shows its count (FR-004).

## Data

```ts
// src/core/worktrees/hygiene.ts (OLD shapes, renamed fields only where noted)
interface WorktreeOrigin {
  path: string;
  branch: string;
  kind: "workItem" | "task" | "myPr" | "review";
  id: number;
  createdAt: string;
}
type WorktreeClass = "removable" | "idle" | "inUse";
interface ClassifiedWorktree {
  worktree: Worktree;
  cls: WorktreeClass;
  reasons: string[];
  lastCommit?: string;
  dirty?: boolean;
  origin?: WorktreeOrigin;
}
// KnownWorkItem: { id, branchNames, closed: boolean }  // closed = Completed | Removed category (FR-002)
```

## Messages

None: no webview change beyond 013's Details button label, which comes from `core/details/actions.ts`.
