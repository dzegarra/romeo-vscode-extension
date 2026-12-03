---
description: "Tasks of 013: branches, pull requests and header actions in the details panel"
---

# Tasks: Branches, pull requests and header actions in the details panel

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/messages.md](contracts/messages.md), [quickstart.md](quickstart.md)

**Tests**: included (spec clarification: unit tests of the pure rules, FR-011). A test task comes before its implementation and must fail first.

**Organization**: by user story. US1 (header) is the MVP; US2 (new branch) and US3 (workspace sign) are the other P1s; US4 (row PR) is P2; US5 (task icons) is P3.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 … US5
- **[UI:new] / [UI:variant]**: the path from the plan's UI table. Per docs/design-system.md every path is drafted on the canvas and approved by the owner before its code: **T002 blocks every UI task**. Each UI task loads the `frontend-design` skill, reads docs/design-system.md, names its reference, uses tokens only, writes stories for every state of the plan's UI table, and ends with "Self-check: ui-check".
- Paths are from the repository root. Tests sit next to their module.
- Details panel only: the sidebar, the status bar item and 007's flow started outside the panel keep their behaviour.
- Commit at the end of each phase (solo project, on `main`).

---

## Phase 1: Setup

- [x] T001 In `src/webview/detailsProtocol.ts`: add `"newBranch"` to `DetailsActionName` and `DETAILS_ACTIONS`; extend `BranchRowModel` with `repoId?: string`, `deleted?: true`, `pullRequests?: { id: number; isDraft: boolean; status: string }[]`, `canCreatePullRequest?: true`, `creating?: true`; add `BranchesModel { rows: BranchRowModel[]; canNewBranch: boolean }` and make the view model's `branches` a `BranchesModel`; extend `ChildRowModel` with `branches?: string[]` and `pullRequests?: { id: number; title?: string }[]`; add the page message `{ type: "branchAction"; action: "createPullRequest" | "openPullRequest"; repoId: string; branch: string; prId?: number }` to the union and to `parseDetailsMessage` (`repoId` ≤ 64 chars, `branch` ≤ 250 chars, `prId` a positive integer and required for `openPullRequest`). Tests in `src/webview/detailsProtocol.test.ts`: each limit, a missing `prId` for open, an unknown action → `undefined`. No visual change. Fix the compile errors this causes with the smallest change (`branches.rows` in `App.tsx`, `buildBranches` returning `{ rows, canNewBranch: false }`).

---

## Phase 2: Foundational (blocks every UI task)

- [x] T002 Design on the Sprint sidebar canvas (<https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL>), page **Details panel**, with `/ui-design`, **with Opus** (a sub-agent doing it runs with `model: opus`), at 640 and 1100 px, dark and light, generic data. Starting from the approved 012 boards and the 012 Storybook, cover every row of the plan's UI table: the header with See in Azure DevOps followed by the next-step button, Checkout and ⋯ (listed, not listed, narrow with overflow, running); the Branches section with New branch, rows with a Draft and a published PR badge, a Create PR button, a deleted branch, an unlisted item, a creating row, and the section with no branch yet; task rows with the branch icon, the PR icon, both, none, and the tooltip listing several; and the repository quick pick (workspace repositories first with the window's preselected, a separator, the others with the "not in this workspace" sign; remotes unknown: no sign; a single repository outside) and the success message with no Check out. The owner approves explicitly; record here the board names and the canvas link. **No UI task starts before this approval.** _Approved by the owner on 2026-11-27. Canvas: Sprint sidebar (<https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL>), page **Details panel** (`#page-details`), row "Spec 013". Boards: `explore-013-dark` and `explore-013-light` (sections 1 header, 2 Branches, 3 task icons, 4 repository picker). Read a board's source with the Artifact tool (`read`, `path: project/explore-013-dark.dc.html`). Decisions: the actions sit on the header's type line after See in Azure DevOps, Checkout keeps its split button (accent when it is the next step); the Track box loses its button row; New branch is a text button (link colour, `+`) on the Branches heading; a row's Create PR is a 22 px outlined mini button with the PR icon, its PR a `Badge` with the `git-pr` icon and 008's status label, clickable; a deleted branch is struck through and muted; task icons are 14 px, branch muted and PR in link colour, before the assignee; the picker groups "in this workspace" and "other repositories of the project", the latter with a warning icon and "not in this workspace" in warning colour, and the name step repeats it._

**Checkpoint**: designs approved.

---

## Phase 3: User Story 1 - The main actions in the header (Priority: P1) 🎯 MVP

**Goal**: FR-001, FR-002. **Independent test**: quickstart step 2.

- [x] T003 [P] [US1] Test first in `src/core/details/actions.test.ts`: a pure `headerOverflow(actions: ActionsModel, narrow: boolean)` returns the buttons shown in the header and those moved into ⋯; narrow keeps only the highlighted one (primary, or Checkout when `checkout.primary`) beside See in Azure DevOps, the rest go into ⋯ in their order; wide moves nothing; ⋯ never lists a button twice. Then write it in `src/core/details/actions.ts`.
- [x] T004 [US1] [UI:variant] Add an `actions` slot to `DetailsHeader` (`src/webview/components/DetailsHeader/DetailsHeader.tsx`, its CSS module, README and stories), rendered after See in Azure DevOps on the same line. Reference: T002's header boards. Stories: listed, not listed, narrow, running. Self-check: ui-check.
- [x] T005 [US1] [UI:variant] In `src/webview/details/App.tsx` and `page.css`: pass the `ActionBar` into the header's slot, using `headerOverflow` with the panel's narrow width rule of 012 T065; remove `next-box-actions` and `next-bar` from the body (the track stays). Update `src/webview/details/Screens.stories.tsx` and `App.browser.test.tsx` (the buttons are in the header, none in the body; a click still sends `action`). In the same change (constitution VIII), correct 012's spec: 012 story 3 and FR-009 say the buttons are in the header (013/FR-001). Reference: T002's page boards. Self-check: ui-check.

**Checkpoint**: commit "013 US1".

---

## Phase 4: User Story 2 - A new branch for an item that already has some (Priority: P1)

**Goal**: FR-003. **Independent test**: quickstart step 3.

- [x] T006 [P] [US2] Test first in `src/core/details/branches.test.ts`: `buildBranches` returns `canNewBranch: true` for a listed item with zero, one or several branches, `false` for an unlisted item; rows unchanged otherwise. Then update `src/core/details/branches.ts`.
- [x] T007 [US2] Host side: in `src/views/detailsPanels.ts` and `src/views/detailsTargets.ts` (+ their tests), route `action: "newBranch"` to `createBranch(id)` for the shown item; in `src/extension.ts`, wire it to 007's flow (`createBranchFlow`) as today. T010 adds the option `{ pick: "always", workspace }` and passes it from this route. After the flow, the panel refreshes its branches (the flow's `changed` already invalidates the refs; the details store re-reads the item's relations).
- [x] T008 [US2] [UI:variant] In `src/webview/components/BranchList/` (tsx, CSS, README, stories) and `App.tsx`: show the Branches section when `rows.length > 0 || canNewBranch`, with a **New branch** text `Button` (disabled while its flow runs), sending `{ type: "action", action: "newBranch" }`. Stories: no branch yet, several branches, running. Reference: T002's Branches boards. Self-check: ui-check.

**Checkpoint**: commit "013 US2".

---

## Phase 5: User Story 3 - The repository outside the workspace (Priority: P1)

**Goal**: FR-004, FR-005, FR-006. **Independent test**: quickstart step 4.

- [x] T009 [P] [US3] Test first in `src/core/branches/workspace.test.ts`: `inWorkspace(repo: { org, project, name }, targets: { org, project, repo }[] | undefined): boolean | undefined` (case-insensitive on all three; `undefined` targets → `undefined`; another org or project → false; a repository reached by two remotes or cloned twice → true, listed once); `orderForPicker(repos, targets, windowRepo)` returns workspace repositories first (window's first and `preselected`), then the others, each with `inWorkspace`. Then write `src/core/branches/workspace.ts` (no `vscode` import).
- [x] T010 [US3] In `src/vscode/gitRemotes.ts`: add `workspaceRepos(): Promise<{ org; project; repo }[] | undefined>` reading the remotes of every repository the git extension has open, parsed with `parseRemoteUrl` (`src/core/connection/remoteUrl.ts`); `undefined` when git is not ready. In `src/vscode/branchActions.ts` (+ `branchActions.test.ts`): `createBranch(deps, id, { pick: "always", workspace })` makes `chooseRepository` always call `ui.pickRepository(ordered)` with `orderForPicker`, also for a single repository; without the option, 007's choice is unchanged (test both); after a branch created in a repository with `inWorkspace === false`, the success message has no Check out button; when the chosen name is a branch already linked to the item in that repository, `addArtifactLink` is not called again (spec story 2, scenario 3; test it). Pass this option from T007's `newBranch` route (and from the panel's Create branch) in `src/extension.ts`.
- [x] T011 [US3] [UI:new] In `src/vscode/branchUi.ts`, `pickRepository` shows the ordered items as T002's quick pick board: workspace repositories, a separator, the others with `$(warning)` and the description "not in this workspace", the preselected one active; `inWorkspace === undefined` shows no sign. Depends on T002. Reference: T002's repository picker board. Self-check: ui-check (screenshot the quick pick in the Extension Development Host, as the stories cannot render it).

**Checkpoint**: commit "013 US3".

---

## Phase 6: User Story 4 - A pull request button on each branch (Priority: P2)

**Goal**: FR-007, FR-008, SC-003. **Independent test**: quickstart step 5.

- [x] T012 [P] [US4] Test first in `src/core/details/branches.test.ts`: for a listed item, each row gets `repoId`; `deleted` when `branchFacts.exists` says false; `pullRequests` = the active PRs (`prFacts.mine` and `prFacts.linked`) of that repo and source branch, each with `status` from `prStatus` (`src/core/pullRequests/status.ts`), two PRs → two entries; `canCreatePullRequest` only when exists is known true, the PR facts (`mine` and `linked`) are both known, and no active PR; PR facts unknown or in error → neither badge nor button (spec FR-007); completed or abandoned PRs only → the button, no badge; never both badge and button (SC-003); unlisted item → neither. Then update `src/core/details/branches.ts`.
- [x] T013 [US4] In `src/vscode/pullRequestActions.ts` (+ test): split `createPullRequest` into the checked-out entry (unchanged behaviour, its tests pass) and `createPullRequestFor(deps, { repoId, branch })`, which shares the open-PR check, the title, draft or publish and Change target, and skips the push step and the window-repository check (research R4); refuse the repository's default branch as 008 does.
- [x] T014 [US4] Host side: in `src/views/detailsPanels.ts`, `detailsTargets.ts` (+ tests) and `src/extension.ts`, handle `branchAction`: check that `repoId` and `branch` are a row of the shown item (otherwise ignore), then run `createPullRequestFor` or open the PR as Open PR #N does; mark the row `creating` while the flow runs; refresh the PR facts after it.
- [x] T015 [US4] [UI:variant] In `src/webview/components/BranchList/` (tsx, CSS, README, stories) and `App.tsx`: at the end of each row, the PR `Badge` (status label; Draft; click sends `openPullRequest`) or a small **Create PR** `Button` (disabled while `creating`), or neither. Stories: draft PR, published PR, two PRs, no PR, deleted, unlisted, creating. Reference: T002's Branches boards. Self-check: ui-check.

**Checkpoint**: commit "013 US4".

---

## Phase 7: User Story 5 - Tasks show their branches and PRs (Priority: P3)

**Goal**: FR-009. **Independent test**: quickstart step 6.

- [x] T016 [P] [US5] Test first in `src/core/details/children.test.ts`: in tasks mode, a task's relations give `branches` (`repo: branch` when the repo name is known from the facts, else the branch) and `pullRequests` (`id`, `title` when held in the PR facts), via `parseArtifactLink`; a task with no relations → both absent; children mode → absent. Then update `src/core/details/children.ts`.
- [x] T017 [US5] In `src/store/detailsStore.ts` (+ test): in `load`, a task child of an item in tasks mode is asked with relations (`need(id, true)`) in the batch already sent, so a task the sidebar holds without relations is read with them; the request count of opening an item does not change (test it with the recorded fixtures: one batch).
- [x] T018 [US5] [UI:variant] In `src/webview/components/TaskRow/DetailsTaskRow.tsx` (CSS, README, `TaskRow.stories.tsx`) and `App.tsx`: the `git-branch` and `git-pr` icons of `icons.tsx` after the title, each with a `Tooltip` listing what is linked. Stories: branch, PR, both, none, several. Reference: T002's task row boards. Self-check: ui-check.

**Checkpoint**: commit "013 US5".

---

## Phase 8: Polish

- [x] T019 Update `docs/` and the READMEs touched (DetailsHeader, BranchList, TaskRow).
- [x] T020 Run `npm test`, the type check and the lint; run the `ui-check` agent on the changed stories against T002's boards; then the owner's Storybook fidelity check (quickstart step 7). _2026-11-27: checks pass (2954 tests, typecheck, lint, format, build); ui-check run per story. 2026-12-03: the owner's Storybook check passed._

---

## Dependencies

- T001 → everything. T002 → every UI task (T004, T005, T008, T011, T015, T018).
- US1 (T003–T005) first: the header holds the moved buttons.
- US2 → US3 (T010 extends the flow T007 calls). US4 and US5 depend only on T001 and T002.
- Within a story: the test task, then its module, then host wiring, then UI.

## Parallel opportunities

- T003, T006, T009, T012, T016 (pure modules and their tests) can run together after T001.
- T013 (PR flow) alongside T010 (branch flow): different files.
- UI tasks touch `App.tsx` in turn: run them one at a time.

## Implementation strategy

MVP: T001–T005 (header). Then US2 + US3 together (the branch flow), then US4, then US5. A few tasks per session (CLAUDE.md); Sonnet sub-agents implement, the main chat reviews and runs the checks.
