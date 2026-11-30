---
description: "Tasks of 017: Context menus and actions"
---

# Tasks: Context menus and actions

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Tests**: `src/core/` modules test first (constitution VI); endpoints unit-tested; pages extend `App.browser.test.tsx`.

**Organization**: by user story; US1 is the MVP, the others add entries to its menu. Design approved by the owner on 2026-11-30 (plan UI): boards "Context menus (spec 017)" on the Sprint sidebar page of <https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL> ("the board"), and the Details ⋯ on the 013 board. Old files: `OLD = /home/dzegarra/Projects/vscode-azdo-workitems/src`; port = copy and adapt (plan "Logic ported"), not rebuild.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallel (other files, no dependency on an unfinished task)
- **[UI:port] / [UI:variant]**: the path from the plan's UI table. VS Code draws menus and QuickPicks, so ui-check compares entries, order, wording, icons and states with the board.
- Paths from the repository root; tests next to their module; commit per phase on `main`.

---

## Phase 1: Setup

- [x] T001 On the test org (four system projects + an inherited one), with a throwaway script (not committed), verify: `System.AssignedTo` set and removed with `test /rev` (and the 412/400 on a stale rev), and a `System.LinkTypes.Dependency-Forward`/`-Reverse` relation added with `test /rev`, including the answers for its own id, an existing link and the reverse link. Record both as new API-WI entries in `docs/azure-devops-api.md`. **Blocks T019 and T025.**

---

## Phase 2: Foundational (blocks every story)

- [x] T002 [P] Test first, then `src/core/menu/target.ts`: port `OLD/shared/contextMenu.ts` (pure part): `MenuLevel`, `MenuTarget` (plan Data), the `ado*` keys and their parse; level from the category ids and the team's backlog config (FR-001, FR-004); planner keys dropped.
- [x] T003 [P] [UI:port] Test first, then `src/core/menu/catalog.ts`: port `OLD/actions/actionCatalog.ts` (+ test): every entry of FR-005–FR-013 plus the existing entries of 004/007/008/009/012/013 (ids kept), with title, group, order and condition by level and flags; `when` for the three `webviewId`s. The test compares `package.json` commands and `webview/context` menus, and `UPDATE_MENUS=1` rewrites them (plan Decisions); commands hidden from the palette. Renames of plan UI. Reference: board section 1. Self-check: ui-check.
- [x] T004 [P] Test first, then `src/core/menu/flags.ts`: port `OLD/branches/menuStates.ts` and `menuStatesOf`/`taskFacts` of `OLD/commands/contextMenu.ts`; inputs from `sidebarFacts`, `branchStore`, `pullRequestStore` and the timeline's items (Open in the timeline); an unknown level, state list, team, branch or default branch gives no flag (constitution II, spec Edge Cases); another project's item: Open and Copy only.
- [x] T005 Extend `src/webview/contextMenu.ts` (+ test) to the target model: every key written on every target, `data-id`, `data-pr-key`, `data-branch` (FR-001). Depends on T002.
- [x] T006 [P] `menuFlags` keyed `kind:id` host → pages and `{ type: "allActions" }` Details → host in `src/webview/{protocol,detailsProtocol,timelineProtocol}.ts` (+ tests; plan Messages). Depends on T004.
- [x] T007 `src/commands/menu.ts` (+ test): port `registerContextMenuCommands` and `runEntry` of `OLD/commands/contextMenu.ts`: one handler per catalogue entry, existing commands called, not copied; take the menu wiring out of `src/commands/{sidebar,details,pullRequests}.ts`. Shared write helper: one fresh read, one write with `test /rev`; a refusal says so and reads the item again (US2 scenario 4); success says what changed and refreshes the views showing the item (FR-014, FR-015). Register in `src/extension.ts`. Depends on T003.
- [x] T008 Compute `menuFlags` in the three view models (`src/views/myWorkView.ts`, `detailsPanelHost.ts`, `timelinePanelHost.ts`) from T004, without a request (SC-004). Depends on T004, T006.

---

## Phase 3: User Story 1 - One menu everywhere (P1) 🎯 MVP

**Independent Test**: right-click one item in the sidebar, the Details panel and the timeline: same entries, groups and order; a task row inside a card gets the task's menu.

- [x] T009 [P] [US1] Test first, then `src/core/actions/idAndTitle.ts`: port `OLD/actions/idAndTitle.ts`; the process's type name, "PR <id>: <title>" for a PR (US1 scenario 4).
- [x] T010 [US1] In `src/commands/menu.ts`: Open in Details panel, Open in the timeline (only when on it), Open in Azure DevOps, Open PR in Azure DevOps, Copy ID, Copy ID and title. Port `open`, `pickWorkItemOf` (a PR with several items asks which) of `OLD/commands/contextMenu.ts` and `copyIdAndTitle` of `OLD/commands/menuIdActions.ts`. Depends on T007, T009.
- [x] T011 [P] [US1] Targets in the sidebar: `WorkItemCard`, `TaskRow`, `PullRequestCard` and `src/webview/myWork/{WorkTab,NowTab,PrsTab}.tsx` write the full context from T005 and the flags from T008; no visual change. Depends on T005, T008.
- [x] T012 [P] [US1] Targets in Details: `DetailsHeader`, `DetailsTaskRow` (`TaskRow/`), `BranchList`, `DependencyList`, `PullRequestCard` rows in `src/webview/details/`; no visual change. Depends on T005, T008.
- [x] T013 [P] [US1] Targets in the timeline: `TimelineRow`, `TimelineChildRows` in `src/webview/timeline/`; no visual change. Depends on T005, T008.
- [x] T014 [US1] [UI:variant] Details ⋯ in `src/webview/components/ActionBar/`: "All actions…" first, enabled, dimmed and no-item states (stories, dark and light); it posts `allActions`, and the host shows a QuickPick of the item's catalogue entries (port `showActionsQuickPick` of `OLD/commands/contextMenu.ts`) in `src/commands/menu.ts` (FR-013). Reference: 013 board and board section 3. Self-check: ui-check. Depends on T007, T012.
- [x] T015 [US1] Extend `App.browser.test.tsx` of `src/webview/{myWork,details,timeline}/`: one item gives the same context in the three views; a task row never inherits its card's keys; opening a menu posts nothing (SC-001, SC-004). Depends on T011–T014.

---

## Phase 4: User Story 2 - Edit from the menu (P1)

**Independent Test**: on the four test projects, change a state, assign and add a task from the sidebar menu; a concurrent browser edit makes the write refuse.

- [x] T016 [P] [US2] Test first, then `src/core/actions/stateChoices.ts`: the states of the item's type from the process metadata, the current one marked (FR-006); from `changeState` of `OLD/commands/workItemEdits.ts`.
- [x] T017 [US2] [UI:port] Change state… in `src/commands/menu.ts`: QuickPick from T016, write with `updateState` (API-WI-16) through T007's helper. Reference: board section 2 (loading, empty, error, busy). Self-check: ui-check. Depends on T007, T016.
- [x] T018 [P] [US2] Test first, then `src/core/actions/assignChoices.ts`: port `OLD/actions/assignChoices.ts` (+ test); generalize per plan: ancestors above the requirement level, followed teams (`teamStore.followedTeams`), order and Unassigned of FR-007, each person once, current marked.
- [x] T019 [US2] `updateAssignee` in `src/azdo/endpoints/wit.ts` (+ test): json-patch with `test /rev` as recorded in T001. Depends on T001.
- [x] T020 [P] [US2] Round SVG of a photo data URI, pure in `src/core/avatars/` (+ test); `src/vscode/avatarIcons.ts` writes one file per person in globalStorage for QuickPick `iconPath`; none without a photo (plan UI).
- [x] T021 [US2] [UI:port] Assign to… in `src/commands/menu.ts`: port `assignTo` of `OLD/commands/assignTo.ts` (planner parts dropped); link queries and team members cached with team metadata (FR-015); `$(account)` until the icon of T020 is ready, items updated in place. Reference: board section 2. Self-check: ui-check. Depends on T018–T020.
- [x] T022 [US2] [UI:port] Add task… in `src/commands/menu.ts`: port `addTask` of `OLD/commands/workItemEdits.ts`; offered per FR-008 (flag from T004), task type from the task level (pick when several), `createChild` (API-WI-18) in the item's sprint and area, assigned to me. Reference: board section 2. Self-check: ui-check. Depends on T007.

---

## Phase 5: User Story 3 - Links from the menu (P2)

**Independent Test**: from the sidebar menu, link a PR to a work item and add a predecessor; both show in Details after the refresh.

- [x] T023 [P] [US3] Test first, then `src/core/actions/linkChoices.ts`: port `OLD/actions/linkChoices.ts` (+ test): my open PRs; for a PR, tasks near its linked items and my sprint work (FR-009).
- [x] T024 [P] [US3] Test first, then `src/core/actions/dependencyLink.ts`: port `OLD/actions/dependencyLink.ts` (+ test) to `System.LinkTypes.Dependency-*`; refuse its own id, an existing link, the reverse link (US3 scenario 4).
- [x] T025 [US3] `addDependency` in `src/azdo/endpoints/wit.ts` (+ test) as recorded in T001. Depends on T001.
- [x] T026 [US3] [UI:port] Link to a PR… and Link to a work item… in `src/commands/menu.ts`: port `linkWorkItemToPullRequest`, `linkPullRequestToWorkItem`, `tasksNearPullRequest`, `askNumber` of `OLD/commands/contextMenu.ts` and `OLD/commands/linkTaskPullRequest.ts`; `addArtifactLink` (API-DEV-1). Reference: board section 2. Self-check: ui-check. Depends on T007, T023.
- [x] T027 [US3] [UI:port] Link branch to a task… and Link branch to a work item…: port `OLD/commands/linkBranch.ts`, `OLD/commands/linkBranchToTask.ts`, `linkBranchToTaskOf`/`linkBranchToBacklogItem` of `OLD/commands/contextMenu.ts`; `addArtifactLink` (API-DEV-4). Reference: board section 2. Self-check: ui-check. Depends on T007, T023.
- [x] T028 [US3] [UI:port] Add a predecessor by ID… and Add a successor by ID…: port `addDependency` of `OLD/commands/menuIdActions.ts`, offered per FR-010. Reference: board section 2. Self-check: ui-check. Depends on T024, T025.

---

## Phase 6: User Story 4 - Branch actions (P2)

**Independent Test**: with a work item's branch checked out, Pull latest and Rebase over the default branch work from its menu.

- [x] T029 [US4] `src/vscode/syncBranch.ts` (+ test): port `OLD/commands/syncBranch.ts`: pull with `repository.pull()`; rebase = fetch, then `git rebase origin/<default>` through the `execFile` helper of `src/vscode/branchUi.ts`; default branch from API-GIT-1; a stopped rebase is left to Source Control with a message; nothing pushed (FR-011).
- [x] T030 [US4] Branch entries in `src/commands/menu.ts` on branch targets and items whose branch is in this workspace: Checkout (013's flow), Pull latest changes, Rebase over <base branch>, Create pull request (`romeo-azdo.createPullRequest`), Delete branch (`romeo-azdo.deleteBranches`); port `branchTargetOf`, `onBranch`, `checkout`, `deleteBranchOf`, `createFor` of `OLD/commands/contextMenu.ts`. Hidden when the repository is not open or the default branch unknown. Depends on T007, T029.

---

## Phase 7: User Story 5 - Open the last CI run (P3)

**Independent Test**: on a PR with a failed run, Open last CI run opens that run.

- [x] T031 [US5] Open last CI run: the pick (a failed one first) in `src/core/actions/` (+ test), handler in `menu.ts`, `hasRun` flag; port `runsOfPullRequest`, `runToOpen`, `openRunOf` of `OLD/commands/contextMenu.ts`; builds already held (API-BLD-2), URL per API-BLD-7 (FR-012). Depends on T007.

---

- [x] T034 [US3] `romeo-azdo.branches.alsoLinkToParent` (off): also link the task's parent (port of `OLD/commands/linkBranchToTask.ts`) (FR-009).
- [x] T035 [US5] Open last CI run on draft and completed PRs too (FR-012).

## Phase 8: Polish

- [x] T032 Grep `src/core/menu/`, `src/core/actions/`, `src/commands/menu.ts` for process type, state or field names (FR-004, SC-002); update `docs/guide/sidebar.md` and `docs/guide/work-item-details.md` with the menu.
- [ ] T033 Run plan Checks 1–5 on the test org (four projects + an inherited one); `npm test`, `npm run lint`, type check, `npx oxfmt` on changed files.

## Dependencies

Setup T001 blocks T019 and T025. Phase 2 blocks every story. US1 first (MVP); US2–US5 depend only on Phase 2 and can follow in any order.
