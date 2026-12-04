# Tasks: Worktrees

**Input**: [spec.md](spec.md), [plan.md](plan.md). OLD = `vscode-azdo-workitems`.

**Format**: `[ID] [P?] [Story] [UI:…] Description`. Port OLD's tests with the code. Every task ends with tests, `npm run lint` and the type check green. No test tasks beyond the ported ones.

## Phase 1: Setup

- [x] T001 Add settings and command ids in `package.json` and `src/vscode/settings.ts`: `romeo-azdo.checkout.mode` (`ask`|`branch`|`worktree`, default `ask`), `worktrees.idleDays` (14), `worktrees.notifyWhenStale` (on), `worktrees.showInStatusBar` (on), `worktrees.copyFiles` (globs, empty), `worktrees.setupCommand` (empty); no `showInSummary` (FR-001, FR-003, FR-004).

## Phase 2: Foundational

- [x] T002 Port OLD `src/worktrees/worktrees.ts` to `src/core/worktrees/worktrees.ts` with `worktrees.test.ts`: find, main folder, window worktree, removal blocker, `parseCheckoutMode`, `decideCheckout`, labels, status bar view, folder tree. Reuse `core/reviews/worktree.ts` for the path rule, do not port `worktreePath`/`branchProblem` (FR-006).
- [x] T003 Port OLD `worktreeGit.ts` and the git half of `worktreeSetup.ts` to `src/vscode/worktreeGit.ts` (list porcelain with locked/prunable/HEAD, add, remove safely with dirty check, prune, branch facts, status, copy files). Move `reviewUi.ts` `openWorktreeRepo` onto it, creating the folder next to the main working tree (plan Decisions: One git module, Main folder). Setup marker per plan: Setup in the new window.

**Checkpoint**: one git module and one pure module; 009's review flow still works.

## Phase 3: User Story 1 - Open in and remove a worktree (P1)

**Goal**: Open in worktree / Remove worktree from every menu, Details label, Delete branch removes the worktree.
**Test**: Open in worktree a task's branch: new window on the new folder; again: same folder, nothing created.

- [x] T004 [US1] Add `canOpenWorktree`, `hasWorktree`, `canRemoveWorktree` in `src/core/menu/flags.ts` and `target.ts`; Details Checkout reads **Open worktree** when another worktree has the branch in `src/core/details/actions.ts`; tests next to each.
- [x] T005 [US1] [UI:port] Add `src/commands/worktrees.ts` (Open in worktree, Remove worktree with dirty/locked confirm per AS2), wire into 017's menus in `package.json` and `src/extension.ts`; `deleteBranches` in `src/vscode/branchActions.ts` removes the worktree first, refusal stops both. Reference: OLD `worktrees.ts`, `removeWorktree.ts`, README "Worktrees". Self-check: ui-check not needed (native menus only).

## Phase 4: User Story 2 - Checkout mode (P1)

**Goal**: dirty-tree Checkout offers Open in a worktree; `checkout.mode` rules it.
**Test**: edit a file, Checkout another branch: three choices; mode `worktree`: opens the worktree without asking.

- [x] T006 [US2] [UI:port] In `src/vscode/branchActions.ts` checkout: `ask` + dirty → "Open in a worktree" first, then Stash and switch, Bring the changes; `branch` → today's flow; `worktree` → straight to open. Make `src/vscode/reviewActions.ts` Review pick follow `checkout.mode` (plan Decisions: Checkout choices). Clean tree and `ask` switches at once. Reference: OLD checkout flow in `worktrees.ts`.

## Phase 5: User Story 3 - Leftover worktrees (P2)

**Goal**: origins remembered, every worktree classified, Worktrees view, pickers, one notification.
**Test**: create a worktree for a PR, complete the PR: view shows Can be removed, one notification offers Remove Worktree.

- [x] T007 [US3] Port OLD `worktreeHygiene.ts` and `worktreeRows.ts` to `src/core/worktrees/hygiene.ts` and `rows.ts` with ported tests; work item `closed` = Completed or Removed category (FR-002); unknown PR/work item data → In use (constitution II); fixtures of the four processes for the work item side (FR-007, SC-005). Types per plan Data.
- [x] T008 [US3] Port OLD `worktreeTracker.ts` to `src/vscode/worktreeTracker.ts`: origins in `globalState` (pruned when the folder is gone), classification inputs from `pullRequestStore`, 009's review list and `myWorkStore`, git status per worktree at most every 5 minutes only while shown (FR-008), notification once per worktree path per main folder, several → one with Clean Up… (FR-005: no merge-notification check).
- [x] T009 [US3] [UI:port] Add `src/vscode/worktreesView.ts` (tree, collapsed, `when` a repository is open, viewsWelcome empty text, group label with count, inline actions, title Clean Up Worktrees… and Refresh) below My sprint work; add Remove Worktrees… and Clean Up Worktrees… pickers to `src/commands/worktrees.ts`; wire in `package.json` and `src/extension.ts`. Reference: OLD `worktreesView.ts`, `removeWorktree.ts`. Self-check: ui-check not needed (native tree view).

## Phase 6: User Story 4 - Status bar (P3)

**Goal**: main / worktree item.
**Test**: worktree window reads `$(list-tree) worktree`, highlighted; main window reads `$(repo) main`.

- [x] T010 [US4] [UI:port] Add `src/vscode/worktreeStatusBar.ts`, priority just left of 011's item, hidden without a repository or with `worktrees.showInStatusBar` off; click: show the Worktrees view (main) or open the main folder in a new window (worktree); warning background and folder-tree tooltip. Reference: OLD `worktreeStatusBar.ts`. Wire in `src/extension.ts`.

## Phase 7: Polish

- [x] T011 Run the old tests ported, `npm run lint`, format with `npx oxfmt` on changed files; check the request log shows zero new Azure DevOps requests (SC-004); update README "Worktrees" and the spec Status.

## Dependencies

T001 → T002, T003 → US1 (T004, T005) → US2 (T006). US3 (T007 → T008 → T009) needs T002, T003 only; US4 (T010) needs T002 and T009's view command. Two implement chats: A = T001–T006 (US1 + US2), B = T007–T011 (US3 + US4 + polish); one commit per story.

**MVP**: Phases 1–3 (US1).
