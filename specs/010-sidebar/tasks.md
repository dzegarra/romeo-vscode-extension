---
description: "Tasks of 010: the sidebar (Now, Work, PRs)"
---

# Tasks: The sidebar: Now, Work and PRs

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/inputs.md](contracts/inputs.md), [contracts/view-model.md](contracts/view-model.md), [quickstart.md](quickstart.md)

**Tests**: included. Constitution VI asks for pure logic tested on the four processes and the inherited one, and FR-021 asks for tests on every process. A test task comes before its implementation and must fail first.

**Organization**: by user story, in the order of the plan's slices rather than strict priority:

- **Slice A**: US1 and US4, on 004's data.
- **Prerequisites of slice B**: seeding and the read parts of 007–009.
- **Slice B**: US2, US3 and US6.

US6 is P1, but it checks US2 and US3 on every process, so it comes after them. US5 is withdrawn.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1, US2, US3, US4, US6
- Paths are from the repository root. Tests sit next to their module (`*.test.ts`, `*.browser.test.tsx`, `*.stories.tsx`).

## Phase 1: Setup

**Purpose**: the new area, its inputs and the seed script's frame.

- [x] T001 Create `src/core/sidebar/inputs.ts` with the types of contracts/inputs.md: `Known<T>` (`status` "known" with `value` and `asOf`, "unknown", "failed" with `reason` "auth" | "throttled" | "network" | "server" | "forbidden"), `BranchFacts`, `PullRequestFact`, `PullRequestFacts`, `ReviewFact`, `ReviewFacts`. Plain data only; no import of `vscode` or `src/azdo` (the lint rule of docs/architecture.md).
- [x] T002 [P] Create `src/core/sidebar/testing/facts.ts`: builders for hand-made `PullRequestFact`, `ReviewFact` and `BranchFacts` values (defaults: active, published, CI succeeded, nothing blocks, no auto-complete). Add a header comment saying these are not API answers (research R10), plus a helper that loads 004's built list for a `ProjectSlug` of `test/fixtures/index.ts`.
- [x] T003 [P] Create the frame of `scripts/seed-pull-requests.mjs`:
  - It reads `.env` into its own `process.env`, takes `--part 1|2` and `--dry-run`, and refuses any organization other than `https://dzegarra.visualstudio.com`.
  - It never prints a token: errors show method, shortened URL and status only (constitution VII).
  - Every write is idempotent, keyed by branch name.
  - It calls Azure DevOps with `fetch` and Basic auth from `AZURE_DEVOPS_EXT_PAT` (part 1) or `AZURE_DEVOPS_EXT_PAT_2` (the reviewer's writes of part 2).
  - Add `"seed:pull-requests": "node scripts/seed-pull-requests.mjs"` to `package.json`.

---

## Phase 2: Foundational (blocks every story)

- [x] T004 [P] Check V1 in `src/core/process/processModel.test.ts`: on the fixtures of basic, agile, scrum, cmmi and agile-custom, each type keeps its states in the order of the answer (API-PROC-9), and `firstInProgressState(type)` returns the first state of category `InProgress`. Expected: Basic Issue "Doing"; Agile User Story "Active" and Bug "Active"; Scrum Product Backlog Item and Bug "Committed"; CMMI Requirement and Bug "Active"; Agile Custom User Story "Active" (before the custom "In Review"). Spike gets the first `InProgress` state its fixture lists. The test names these only as expected fixture values, never in the code under test.
- [x] T005 Implement `firstInProgressState` (and keep the order of states) in `src/core/process/processModel.ts` until T004 passes; record the result of V1 in research.md R3.
- [x] T006 [P] Test in `src/core/myWork/buildList.test.ts`: each card carries `branchRefs` and `pullRequestRefs` from the ArtifactLinks of the item **and** of its task-level rows (API-DEV-1, parsed with `src/core/links/devLinks.ts`). Cases: Agile #17 links branch `feature/16-store-cards` of `playground`; a bug row inside a card (Agile #21 in #12) gives its links to the card (spec FR-019); no links gives empty arrays, not undefined.
- [x] T007 Implement T006 in `src/core/myWork/buildList.ts` and `src/core/myWork/model.ts` (no new request: the relations are already read, 004/SC-002).
- [x] T008 [P] Extend `src/webview/protocol.ts` with `SidebarViewModel`, `TabCount`, `SprintStripModel`, `FilterPanelModel`, `NeedsYouEntryModel`, `PullRequestCardModel` and `TrackModel` as contracts/view-model.md defines them:
  - `HostMessage` adds `{ type: "reveal"; id }`.
  - `PageMessage` adds `setSearch { text }`, `setFilters { filters }`, `resetFilters { clearSearch }`, `openPullRequest { key }` and `openCleanup`.
  - `PAGE_COMMANDS` gains `romeo-azdo.sidebar.revealWorkItem`.
  - Extend `isPageMessage`, with tests in `src/webview/protocol.test.ts`: each new message is accepted with valid fields and refused with a wrong type, a missing field, an unknown category or a non-string key.
- [x] T009 [P] Test `src/core/sidebar/viewModel.test.ts`: on the five fixtures, `buildSidebarViewModel` wraps 004's view model so that `work.groups` equals 004's groups, `now` and `prs` are `undefined` (slice A), and `viewState` and `banner` pass through unchanged.
- [x] T010 Implement `src/core/sidebar/viewModel.ts` (T009), reusing `src/core/myWork/viewModel.ts`.
- [x] T011 Create `src/store/sidebarStore.ts` with `src/store/sidebarStore.test.ts`:
  - It listens to `myWorkStore` and `teamStore`, and holds the optional fact sources of 007–009 as `Known` values that start `unknown`.
  - It keeps filter choices in `globalState` under `sidebar.filters:<org>/<project>`, and never in workspace settings (FR-009).
  - It emits one change per input change.
  - Tests: switching project loads that project's filters; no request is made by the store itself (the gateway stub records 0 calls).
- [x] T012 Change `src/views/myWorkView.ts` to post `SidebarViewModel` from `sidebarStore`, and to route the new validated messages: `setFilters` and `resetFilters` go to the store; `setSearch` rebuilds the view model; `openPullRequest` opens the PR URL in the browser; `openCleanup` runs 007's command when it is registered and is ignored otherwise.

**Checkpoint**: the sidebar draws exactly what 004 drew, from the new view model.

---

## Phase 3: User Story 1 - Three tabs under a sprint strip (Priority: P1) 🎯 MVP

**Goal**: tabs Now, Work and PRs, with counts, under a sprint strip. Only Work has content until slice B.

**Independent Test**: spec story 1. On the Agile test project, the strip shows "Iteration 2" with its days left and segments. The Work tab lists 004's cards. After PRs is selected and the window reloaded, PRs is still selected.

### Design (before the page code, constitution VIII)

- [x] T013 [P] [US1] Create `src/webview/components/SidebarTabs/` (`SidebarTabs.tsx`, `SidebarTabs.module.css`, `README.md`, `SidebarTabs.stories.tsx`):
  - WAI-ARIA tabs with roving tabindex, ←/→, Home/End and automatic activation (research R6). Props: `tabs` (id, label, `count?`, `highlight`, `accessibleLabel`), `selected` and `onSelect`.
  - Stories: each tab selected; count 0 (no number); highlighted; "reviews · mine"; unknown count; 260 px.
  - Add its line in `design/previewMeta.ts`.
- [x] T014 [P] [US1] Create `src/webview/components/SprintStrip/` (tsx, module.css, README, stories) with props from data-model.md SprintStrip: `name`, `days` (`"past" | "today" | "left"`), `daysLeft`, `lastDay`, `urgent`, `teams`, `otherDates` and `tooltip`, plus a `skeleton` variant.
  - Stories: mid sprint, last day, ≤ 2 days left highlighted, teams on other dates, a long team list cut with "…", and the skeleton.
  - Text is exposed as "<name>, N days left" (FR-014).
  - Add its line in `design/previewMeta.ts`.
- [x] T015 [US1] Add the screens of the Work tab under the tabs and strip, at 260, 300 and 340 px with Agile, Scrum and Custom data, in `design/data.ts` and `design/canvas.ts`. Run `npm run design:build` and `npm run design:render`, then check the screenshots in dark and light. Owner approval, then both artifacts republished together (design/README.md).

### Tests for User Story 1

- [x] T016 [P] [US1] Test `src/core/sidebar/strip.test.ts`:
  - Picks the current sprint with both dates that ends first among the followed teams.
  - `days` has one entry per working day of the first team of the sprint (003/FR-006), with past days `past`, today `today` and the rest `left`.
  - "Last day" on the last day, and `urgent` when `daysLeft <= 2`.
  - A current sprint whose finish date has passed (Scrum Sprint 2 on 14–15 November, API-TEAM-11): `ended` with the next sprint's start, every day `past`, not `urgent`.
  - Scrum default team and Team B in different current sprints: the one with both dates that ends first, with `otherDates` 1.
  - CMMI with overlapping Iteration 1 and 2: one strip, for the sprint the recorded answer marks current.
  - No dated current sprint: no strip. 003 still loading: skeleton.
  - The name is the iteration's own, never a made-up "Sprint" label.
- [x] T017 [P] [US1] Test `src/core/sidebar/tabs.test.ts`:
  - Work counts the cards after filters.
  - Now and PRs are `undefined` while their sources are `unknown` (slice A).
  - PRs reads "reviews · mine" with a 0 part left out; a `failed` source hides its part rather than showing 0 (FR-003).
  - `accessibleLabel` is in words ("Now, 3 need you").

### Implementation for User Story 1

- [x] T018 [US1] Implement `src/core/sidebar/strip.ts` (T016) from 003's `SprintGroup` and `src/core/sprints/workingDays.ts`.
- [x] T019 [US1] Implement `src/core/sidebar/tabs.ts` (T017), and add `strip` and `tabs` to `src/core/sidebar/viewModel.ts`.
- [x] T020 [US1] Split the page into `src/webview/myWork/App.tsx` (strip, tabs, the selected tab only) and `src/webview/myWork/WorkTab.tsx` (004's list, unchanged).
  - Keep the selected tab in webview state, `now` on first open (FR-001). While `now` and `prs` are `undefined`, only the Work tab is drawn, and a saved `now` or `prs` falls back to `work`.
  - Motion for the tab switch with the presets of `src/webview/motion.tsx` (FR-016).
- [x] T021 [US1] Create `src/commands/sidebar.ts` with `romeo-azdo.sidebar.revealWorkItem` (id): it reveals the view and posts `reveal { id }`. Register it in `src/extension.ts` and `package.json` (title "Show Work Item in Sidebar", category "Azure Boards", hidden from the palette).
  - The page then switches to Work, sets `revealId` so the item passes every filter until the next filter change, scrolls to the card and flashes it with `src/webview/flash.ts`.
- [x] T022 [US1] Browser tests in `src/webview/myWork/App.browser.test.tsx`: tablist roles and names; ←/→, Home/End; the tab survives a re-mount from saved state; reveal switches to Work and flashes the card; no animation on a re-posted identical model; nothing moves with reduced motion; 260 and 340 px with no horizontal scroll; dark, light and both high contrast themes.
- [x] T023 [US1] Check V4 on F5: select PRs, run **Developer: Reload Window**, and see whether the webview state of `romeo-azdo.myWork` survives. If not, move `tab` and `density` to `globalState` in `src/store/sidebarStore.ts`. Record the result in research.md R7.

**Checkpoint**: US1 works alone. The sidebar is 004's list under a strip and a tab bar.

---

## Phase 4: User Story 4 - Find and filter my work items (Priority: P2)

**Goal**: search, filters by type, state category and PR status, Show all and Reset, and the Normal | Compact density.

**Independent Test**: spec story 4. On the CMMI test project, typing an id leaves one card, and hiding `Proposed` removes the not-started cards and shows the badge 1.

### Design

- [x] T024 [P] [US4] Create `src/webview/components/SearchBox/` and `src/webview/components/FilterChip/` (tsx, module.css, README, stories each), each with its line in `design/previewMeta.ts`.
  - SearchBox states: empty, typed, no match.
  - FilterChip states: shown, hidden (grey and dashed), keyboard focus.
  - Each chip states in its accessible name whether its value is shown or hidden (FR-014).
- [x] T025 [P] [US4] Create `src/webview/components/FilterPanel/` (tsx, module.css, README, stories) with its line in `design/previewMeta.ts`.
  - Props: the funnel button with its badge, groups Type, State and PR of FilterChips, "N values hidden", **Show all** and **Reset to default**.
  - Stories: closed with a badge, open, values hidden, and a process with no Resolved (Basic data).
- [x] T026 [P] [US4] Create `src/webview/components/DensityToggle/` (one "Compact cards" icon toggle button, `aria-pressed`; the owner preferred it to a Normal | Compact switch, which took too much room at 260 px) with stories and its line in `design/previewMeta.ts`.
  - Add a `density` prop to `src/webview/components/WorkItemCard/WorkItemCard.tsx`. Compact is the title line and one line of signals (state, tasks bar). Update its README and stories with Compact and "Compact unfolded".
- [x] T027 [US4] Add the screens of the Work tab with the filter panel open, a search with no match and the Compact density to `design/data.ts` and `design/canvas.ts`. Rebuild, render and get owner approval as in T015.

### Tests for User Story 4

- [x] T028 [P] [US4] Test `src/core/sidebar/filters.test.ts` on the five fixtures:
  - **Search**: matches id, title or a linked branch name, case-insensitive; empty groups and sections dropped (FR-010).
  - **Values present**: `valuesPresent` lists only types, categories and PR statuses some card has. Basic offers no `Resolved` or `Removed`, Scrum no `Resolved` (FR-020).
  - **Task rows**: never filtered.
  - **Badge**: `hiddenInUse` counts only hidden values that are present (Edge Cases).
  - **Pass-through**: a card in `WorkingOn` skips the category and PR status filters but not type or search; `revealId` skips every filter.
  - **Reset**: the default hides nothing; Show all also clears the search.
  - **Note**: `hiddenByFilters` counts the cards hidden.
  - **Time**: building 200 cards takes under 20 ms.

### Implementation for User Story 4

- [x] T029 [US4] Implement `src/core/sidebar/filters.ts` (T028) with the FilterSet of data-model.md: `hiddenTypes`, `hiddenCategories` (the five categories plus `Unknown` only, never state names), and `hiddenPrStatuses` (008 status ids plus `none`). Until 008's facts exist, every card's PR status is `none`, and the PR group is not shown.
- [x] T030 [US4] Wire the filters into `src/core/sidebar/viewModel.ts` (`work.filters`, `work.hiddenByFilters`, filtered `work.groups`) and `src/store/sidebarStore.ts` (`setFilters`, `resetFilters`, search text kept in memory per view).
- [x] T031 [US4] Page: create `src/webview/myWork/WorkTab.tsx` toolbar with SearchBox (posts `setSearch` debounced 150 ms), FilterPanel (posts `setFilters` and `resetFilters`), DensityToggle, and the "N hidden by filters" note that opens the panel.
  - Density, the panel open state and the unfolded cards are kept in webview state (data-model.md SidebarState; unfolded keys pruned to the listed cards, at most 200).
  - A click on a Compact card unfolds it, and a click on the top part of a Normal card folds it; Enter and Space do the same (FR-013).
- [x] T032 [US4] Browser tests in `src/webview/myWork/App.browser.test.tsx`: search narrows the list; chips are keyboard operable and announce shown or hidden; the badge and the note match the view model; Show all and Reset post the right message; density and unfolded cards survive a re-mount.

**Checkpoint (slice A)**: US1 and US4 work on 004's data. This is the first release of 010.

---

## Phase 5: Prerequisites of slice B (seeding and the read parts of 007–009)

**Purpose**: the data US2, US3 and US6 need. These tasks block Phases 6–8.

- [x] T033 Implement part 1 of `scripts/seed-pull-requests.mjs` (research R10), in each of the five projects (Basic, Agile, Scrum, CMMI, Custom):
  - Initialise the default repository with a commit on `main`. In Agile reuse `playground`.
  - Add a YAML pipeline whose step passes, fails or sleeps depending on a file of the branch (API-BLD-1).
  - Add a build validation policy and a minimum-reviewers policy (1) on `main`.
  - Then, per project, on the seeded requirement R1 and its tasks and bugs:
    - a draft PR;
    - three published PRs with a failing, a running and a passing build;
    - a completed PR on an item whose tasks are closed, left in its first `InProgress` state;
    - a copy moved to a later `InProgress` state ("Resolved" in Agile and CMMI, "In Review" in Custom);
    - a completed PR whose branch still exists;
    - in Agile, a PR linked to bug #21 inside #12.
  - Run it with `--dry-run` first, then for real.
- [x] T034 Check V2 with the seeded data: does one paged list of a project's active pull requests (`searchCriteria.status=active`) carry the fields of `PullRequestFact` for pull requests the user did not create, so linked pull requests need no read per id? Write the verified answer to `docs/azure-devops-api.md` as API-PR-7, with the date and projects, and update research.md R4.
- [x] T035 Implement part 2 of `scripts/seed-pull-requests.mjs` with `AZURE_DEVOPS_EXT_PAT_2`, per project:
  - a PR authored by the second identity with the owner as required reviewer and no vote;
  - the same with the owner as optional reviewer;
  - the owner's PR with a "waiting for author" (-5) vote by the second identity;
  - the owner's PR approved (10) by the second identity, without auto-complete;
  - the same with auto-complete set (API-PR-6).
- [x] T036 Extend `scripts/record-fixtures.mjs` to record, per project, the pull request lists, policy evaluations (API-PR-3), PR builds (API-BLD-2) and refs (API-GIT-2) the read slices of 007–009 use, into `test/fixtures/<project>/pullRequests/`. Anonymise them with the existing privacy step, then run `npx vitest run test/fixtures/privacy.test.ts`.
- [x] T037 Check V3: whether the git extension API of the current VS Code lists worktrees. Record the answer in research.md R5. If it does not, keep `git worktree list --porcelain` with the git extension's `git.path`.
- [x] T038 [P] Run `/speckit-plan` for `specs/007-branches-for-work-items/`, limited to story 1, story 3 and the detection of story 4, producing `BranchFacts` of contracts/inputs.md. Then `/speckit-tasks` and `/speckit-implement` for that scope.
- [x] T039 [P] Run `/speckit-plan` for `specs/008-pull-requests/`, limited to story 1 and linked pull requests (API-PR-7 from T034), producing `PullRequestFacts`. Then `/speckit-tasks` and `/speckit-implement` for that scope.
- [x] T040 [P] Run `/speckit-plan` for `specs/009-reviews/`, limited to story 1, producing `ReviewFacts`. Then `/speckit-tasks` and `/speckit-implement` for that scope.
- [x] T041 Connect the fact sources of T038–T040 to `src/store/sidebarStore.ts`, each as a `Known` value. While the sidebar is visible, their pollers run whatever the tab; while it is hidden, nothing is polled (FR-011, 006/FR-006). Test in `src/store/sidebarStore.test.ts` that a tab switch makes no request.

**Checkpoint**: the stores of 007–009 produce the inputs of contracts/inputs.md on the seeded test projects.

---

## Phase 6: User Story 2 - "Needs you" (Priority: P1)

**Goal**: the Now queue (review, unblock, finish, ship, clean) and the PRs tab.

**Independent Test**: spec story 2. On the Scrum test project with the part 2 seed, the Now tab shows three cards under review, unblock and ship, in that order, and its count is 3.

### Design

- [x] T042 [P] [US2] Create `src/webview/components/PullRequestCard/` (tsx, module.css, README, stories) with its line in `design/previewMeta.ts`.
  - Mine: draft, waiting, changes requested, conflicts, CI failed, ready, completed (faded).
  - Review: required, optional, overdue.
  - Normal and Compact densities, with the same click and keyboard behaviour as WorkItemCard (FR-013).
- [x] T043 [P] [US2] Create `src/webview/components/NeedsYouQueue/` and `src/webview/components/CleanRow/` (tsx, module.css, README, stories each), each with its line in `design/previewMeta.ts`.
  - NeedsYouQueue states: each verb alone, all verbs, empty ("Nothing needs you right now"), a failed source ("Couldn't load reviews").
  - CleanRow: "1 branch can go" and "N branches can go".
- [x] T044 [US2] Add the screens of the Now and PRs tabs at 260, 300 and 340 px with Agile, Scrum and Custom data to `design/data.ts` and `design/canvas.ts`, including the empty Now tab and a failed source. Rebuild, render and get owner approval as in T015.

### Tests for User Story 2

- [x] T045 [P] [US2] Test `src/core/sidebar/finish.test.ts` with the five fixtures and hand-built facts:
  - **Finish holds** when every linked PR is `completed`, every task-level child is `Completed` or `Removed`, and the item is in a `Proposed` state or its type's first `InProgress` state (research R3).
  - **No finish** at a later `InProgress` state: Agile User Story "Resolved", CMMI Requirement "Resolved", Custom "In Review".
  - **A `Resolved` child** (bug inside a card) does not count as closed.
  - **Unknowns**: an unknown PR, child or state order means no finish (FR-005).
  - **Not mine**: a context card (not assigned to the user, 004/FR-004) is never listed under finish.
- [x] T046 [P] [US2] Test `src/core/sidebar/queue.test.ts`:
  - **Order**: verbs in the order review, unblock, finish, ship, clean.
  - **Review**: in 009's order.
  - **Unblock**: only the user's published active PRs with changes requested, conflicts, failed CI or unresolved comments; drafts and completed never.
  - **Ship**: nothing blocks and no auto-complete.
  - **Clean**: one row with the count of `BranchFacts.deletable`.
  - **Deduplication**: each subject once, under its first verb; a work item whose own PR is under unblock is not repeated.
  - **Missing sources**: a `failed` or `unknown` source adds no entries and is listed in `missing`.
  - **Count**: excludes clean.

### Implementation for User Story 2

- [x] T047 [US2] Implement `src/core/sidebar/finish.ts` (T045) using `firstInProgressState` of T005.
- [x] T048 [US2] Implement `src/core/sidebar/queue.ts` (T046) with NeedsYouEntry of data-model.md: `verb`, `subject` (`pr` key, `workItem` id, or `branches` count), `reason`, `order`.
- [x] T049 [US2] Fill `now.queue`, `now.missing` and `prs` (sections "Waiting for your review" and "My pull requests", each a section or `{ failed }`) in `src/core/sidebar/viewModel.ts`, and the Now and PRs counts in `src/core/sidebar/tabs.ts`. Extend `src/core/sidebar/viewModel.test.ts` with the five fixtures plus the recorded pull requests of T036.
- [x] T050 [US2] Page: create `src/webview/myWork/NowTab.tsx` (the queue as compact cards that unfold on a click, the clean row posting `openCleanup`, the empty and failed states) and `src/webview/myWork/PrsTab.tsx` (the two sections with the density toggle). Remove the slice A fallback of T020, so all three tabs are drawn.
- [x] T051 [US2] Browser tests in `src/webview/myWork/App.browser.test.tsx`:
  - The Now count matches the queue without clean, and a failed source shows its message instead of the empty state.
  - Each card is on the page once (only the selected tab is drawn, FR-001).
  - PR cards have the `pullRequest` context menu (`data-vscode-context`).

**Checkpoint**: US1, US4 and US2 work. The Now tab answers "what needs me".

**Phase 6 notes (2026-11-15)**:

- Owner review pending: the Screens/Sidebar stories `Now*` and `Prs*`, and Cards/PullRequestCard, Rows/NeedsYouQueue, Rows/CleanRow. Design feedback is fixed in a later chat.
- T044 was done as Storybook Screens stories, not the canvas (design/README.md).
- Now and PRs are drawn as soon as the list is: before the first read of 008/009 they show "Loading" and no count, never an empty state. Unknown branches (no repository open) add no line; only a failed read does.
- Overdue reviews follow the user's `romeo-azdo.reviews.overdueAfterDays` (FR-022, default 2, 0 = off).
- Open: the pull request web link `_git/<repoId>/pullrequest/<id>` used by Open and Copy link is not verified yet (constitution V).

---

## Phase 7: User Story 3 - The track, and what I am working on (Priority: P2)

**Goal**: the six-station track on every card, and "Working on" under the queue.

**Independent Test**: spec story 3. On the Agile test project, check out #12's branch (its PR has a failing build). #12 is listed under "Working on", with Branch and Pull request passed, CI as your move, and a caption naming CI.

### Design

- [x] T052 [P] [US3] Create `src/webview/components/Track/` (tsx, module.css, README, stories) with its line in `design/previewMeta.ts`.
  - Full and compact (six segments) variants. Each station state has a distinct shape, not only a colour (FR-015), and an accessible name with its state (FR-014).
  - Stories: every station state; draft; CI failed, running and passed; Finished in flight with a state name; removed; "+N PRs".
- [x] T053 [P] [US3] Add `track` and `workingOn` (`"here" | "worktree"`, a branch icon or a worktree icon) props to `src/webview/components/WorkItemCard/WorkItemCard.tsx`, with README and stories for both densities.
- [x] T054 [US3] Add "Working on" and the tracks to the Now screens of `design/data.ts` and `design/canvas.ts`. Rebuild, render and get owner approval as in T015.

### Tests for User Story 3

- [x] T055 [P] [US3] Test `src/core/sidebar/track.test.ts` against the station table of data-model.md:
  - **Each station**: every row of the table.
  - **Station to look at**: `lookAt` is the first `yourMove`, else the first not `passed`.
  - **Followed PR**: the PR of the open repository, else the most recent active, else the most recent completed (research R4); "+N PRs" with two or more open.
  - **Started items without a PR**: "no branch yet", "local branch" or "branch pushed".
  - **Removed**: every station not reached, with "removed".
  - **Unknowns**: an `unknown` input makes its station `notReached` with no caption.
  - **Bug inside a card**: a bug row's PR counts for its card (FR-019).
  - **Someone else's PR**: CI failed, changes requested and "nothing blocks, no auto-complete" on a PR with `mine = false` are `inFlight` with "<author>'s move", never `yourMove`; a context card ("not assigned to you") never has Finished as `yourMove` (spec story 3.6).
- [x] T056 [P] [US3] Test `src/core/sidebar/workingOn.test.ts`: the items of `BranchFacts.current` go to `here`, those of `worktrees` (minus `here`) to `worktree`, using 007's branch-to-item rule. No repository open gives an empty list.

### Implementation for User Story 3

- [x] T057 [US3] Implement `src/core/sidebar/track.ts` (T055), reusing `src/core/sidebar/finish.ts` for the Finished station.
- [x] T058 [US3] (Built by 007 T012 as `src/vscode/gitState.ts`, with the parser in `src/vscode/porcelain.ts`: this task only wires it.) Create `src/vscode/worktrees.ts`: this window's branch from the git extension API (`repository.state.HEAD`), and the other worktrees from `git worktree list --porcelain` run with the git extension's `git.path` (unless T037 found an API).
  - Read on start, on a HEAD change, and at most once a minute while the sidebar is visible. Read-only.
  - It hands `{ repoId, branch, path }[]` to `BranchFacts.worktrees`.
  - Test the porcelain parser in `src/vscode/worktrees.test.ts`.
- [x] T059 [US3] Implement `src/core/sidebar/workingOn.ts` (T056), and add `track` on every card and `now.workingOn` (Normal cards, `here` first) to `src/core/sidebar/viewModel.ts`. Mark the Work tab's cards that are being worked on with `workingOn`.
- [x] T060 [US3] Page: "Working on" under the queue in `src/webview/myWork/NowTab.tsx`, and the Track on cards of every tab. Browser tests in `src/webview/myWork/App.browser.test.tsx`: the station names are read out, the compact segments have their tooltip, and the station states differ in high contrast.

**Checkpoint**: US1–US4 all work on the seeded data.

**Phase 7 notes (2026-11-15)**:

- Owner review pending (Storybook): Rows/Track (every station state, compact variants), Cards/WorkItemCard `WithTrack`, `WorkingHere`, `WorkingInWorktree`, `FinishYourMove`, `CompactWithTrack`, `CompactWorkingHere`, and the Screens/Sidebar `Now*` stories (Working on under the queue, tracks on Work cards). Design feedback is fixed in a later chat. T054 was done as Screens stories, as in phase 6.
- T058 needed no new file: 007's `src/vscode/gitState.ts` and `src/store/branchStore.ts` already hand `BranchFacts.current` and `worktrees` to the sidebar, with the porcelain parser tested in `src/vscode/gitState.test.ts`.
- Review passes on "approvals in", which 008 did not carry: `PullRequestFact.approvals` (`waiting`, `in`, `unknown`) comes from the reviewers policy, else from the votes (an approving vote and no request for changes), in `core/pullRequests/status.ts`.
- A started item with no PR says "no branch yet", "local branch" (this window's or a worktree's branch belongs to it by 007's rule) or "branch pushed" (a linked branch). With git unknown it says nothing.
- No track is attached before the first read of the linked PRs (the Now and PRs tabs are loading then); after a failed read the stations that depend on it are not reached, with no caption.
- Working on cards stay Normal and a click opens the item; the items being worked on pass the category and PR filters (story 4.5).

---

## Phase 8: User Story 6 - The same sidebar in every process (Priority: P1)

**Goal**: spec story 6, scenarios 1–5, hold on Basic, Agile, Scrum, CMMI and Custom.

**Independent Test**: the scenario tests pass on the five fixtures, and the by-hand rows of quickstart.md hold on the five test projects.

- [x] T061 [P] [US6] Create `src/core/sidebar/processes.test.ts`, one `describe` per project (basic, agile, scrum, cmmi, agile-custom), with the recorded fixtures of T036:
  - **Basic**: #2 has a track, filters offer no Resolved or Removed, and Finished is passed only at the `Completed` state.
  - **Agile**: #21 is a row without a track and its PR counts for #12; #20 is a card whose "Resolved" passes Finished; #12 in "Resolved" is not under finish and its Finished is in flight.
  - **Scrum**: #33 is a card with a track, no Resolved filter, and #24 in "Committed" is under finish.
  - **Scrum** also: the default team and Team B give one strip with "· 1 with other dates".
  - **CMMI**: #36 in "Resolved" is not under finish, and with the overlapping iterations one strip is shown, for the sprint the recorded answer marks current.
  - **Custom**: #51 in "In Review" is in flight; Spike #56 has a track and a type chip; a Bug in "Released" passes Finished and is folded.
- [x] T062 [P] [US6] Create `src/core/noProcessNames.test.ts` (if 002/FR-010's scan does not exist yet): fail when a source file under `src/` (tests and `test/fixtures` excepted) contains a type or state name of docs/process-matrix.md as a string literal. Make sure it covers `src/core/sidebar/`. (Already covered by `test/noProcessNames.test.ts`, which scans all of `src/`, `src/core/sidebar/` included.)
- [x] T063 [US6] Run quickstart.md by hand on F5 on the five test projects. Record each story's result in a new "010" section of `docs/phase-one-validation.md`, project by project (SC-001).

**Checkpoint**: every story holds on every process.

---

## Phase 9: Polish and cross-cutting concerns

- [x] T064 [P] Check SC-002 on F5: with **Show request log** after 10 minutes idle with the sidebar visible, about 3 requests per cycle; none while hidden; none on tab switches. Record it in `docs/phase-one-validation.md`.
- [x] T065 [P] Update `docs/architecture.md` Modules (`core/sidebar/`, `vscode/worktrees.ts`, `store/sidebarStore.ts`, `commands/sidebar.ts`) and the `specs/README.md` status of 010.
- [x] T066 [P] Update `docs/boards/open-questions.md` and research.md with what V1–V4 found, and correct spec.md where the code had to differ (constitution VIII). (spec.md needed no correction; the worktrees adapter is `vscode/gitState.ts`, plan.md fixed.)
- [x] T067 Screenshots of the three tabs in `src/webview/myWork/App.browser.test.tsx`, at 260 and 340 px in dark, light and both high contrast themes, as baselines (FR-015). (24 baselines in `src/webview/myWork/__screenshots__/`.)
- [x] T068 Run `npm run check` (typecheck, test, lint, format, build); 0 problems.
- [x] T069 [P] Check SC-003 on F5: with a warm cache, measure the time from the page's `ready` to the first drawn Now queue (the request log's timings and a `performance.mark` in the page, development builds only). Expected: under 2 seconds. Record it in `docs/phase-one-validation.md`.
- [x] T070 Grep `specs/010-sidebar`, `src/core/sidebar`, `scripts/seed-pull-requests.mjs` and the new fixtures for anything that names another extension, an employer or a real person (the fixtures' privacy step covers identities); none may remain.

---

## Dependencies and execution order

### Phases

- **Setup (1)**: none.
- **Foundational (2)**: after Setup. It blocks every story.
- **US1 (3)**: after Foundational.
- **US4 (4)**: after Foundational. Its page tasks (T031, T032) follow T020, the page split of US1.
- **Prerequisites of slice B (5)**:
  - T033–T037 can start any time after Setup (T003).
  - T038–T040 depend on T033 and T036. T039 also depends on T034.
  - T041 depends on T038–T040.
- **US2 (6)**: after Phase 5. Its design (T042–T044) can start any time.
- **US3 (7)**: after Phase 5. It reuses T047 (finish). Its design (T052–T054) can start any time.
- **US6 (8)**: after US2 and US3.
- **Polish (9)**: after the stories in scope.

### Within a story

Design (approved) before the page code; tests before implementation (they must fail first); core before view model before page.

### Parallel opportunities

- T002, T003, then T004, T006, T008 and T009 in parallel.
- The design tasks of every story: T013, T014, T024–T026, T042, T043, T052 and T053 (each its own component folder).
- The core test tasks: T016, T017, T028, T045, T046, T055 and T056.
- T038, T039 and T040 (three specs).
- T061 and T062.

## Parallel example: User Story 1

```text
Task: "T013 SidebarTabs component and stories in src/webview/components/SidebarTabs/"
Task: "T014 SprintStrip component and stories in src/webview/components/SprintStrip/"
Task: "T016 Test src/core/sidebar/strip.test.ts"
Task: "T017 Test src/core/sidebar/tabs.test.ts"
```

## Parallel example: User Story 2

```text
Task: "T042 PullRequestCard in src/webview/components/PullRequestCard/"
Task: "T043 NeedsYouQueue and CleanRow in src/webview/components/"
Task: "T045 Test src/core/sidebar/finish.test.ts"
Task: "T046 Test src/core/sidebar/queue.test.ts"
```

## Implementation strategy

### MVP (US1)

Phases 1–3: the sidebar keeps 004's list under a sprint strip and a tab bar. Validate story 1 on Agile and CMMI, then stop and review.

### Slice A release (US1 + US4)

Phase 4: search, filters and density. This is the first release of 010, and it needs nothing from 007–009.

### Slice B (US2, US3, US6)

Phase 5 first: the seeding and the read parts of 007–009, each through its own spec. Then US2 (the queue and the PRs tab), US3 (track and "Working on") and US6 (every process). The writes of 007–009 come after Phase 8, attached to the cards' context menu by those specs (plan, step 9).

## Notes

- Every design task ends with the owner's review in Storybook: the components' stories and the page's screens (`Screens/Sidebar`). The page code of that story waits for the approval. The design artifacts are no longer republished per task (design/README.md).
- Requests: 010 adds none. A test failing on a new gateway call in `src/store/sidebarStore.test.ts` guards that.
- Commit after each task or logical group, only when asked.
