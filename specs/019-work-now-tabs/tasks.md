---
description: "Tasks of 019: Work and Now tabs"
---

# Tasks: Work and Now tabs

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Tests**: `src/core/` modules test first (constitution VI) on the four projects' fixtures; pages extend `src/webview/myWork/App.browser.test.tsx`.

**Organization**: by story; US1 is the MVP. Reference of every UI task: board "Work and Now tabs (spec 019)" on the Sprint sidebar page of <https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL> (`#artboard-work-now-019-dark` / `-light`, canvas v196, "the board"). `OLD = /home/dzegarra/Projects/vscode-azdo-workitems/src`, `OW = OLD/views/sidebar/webview`; port = copy and adapt, not rebuild.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallel (other files, no dependency on an unfinished task)
- **[UI:port] / [UI:variant] / [UI:new]**: plan UI path. UI tasks: tokens only, generic stories per state (loading, empty, error, disabled), both themes and densities; reference: the board; each ends with Self-check: ui-check against the board.
- Paths from the repository root; tests next to their module.

---

## Phase 1: Setup

- [x] T001 Design (plan UI, FR-012): `/ui-design`, approved by the owner 2026-12-01 after 3 rounds; final boards "Work and Now tabs (spec 019)" dark and light (canvas v196).
- [x] T002 Settings `romeo-azdo.workingOn.ignoreFilters`, `.showWorktrees`, `.includeLinked` (boolean, default true, FR-007) in `package.json` and `docs/guide/settings.md` (`check:settings-doc`).

---

## Phase 2: Foundational (blocks every story)

- [x] T003 Request budget, tests first, in `src/store/myWorkStore.test.ts`: the sidebar refresh pins `total: 26` with one sprint count request (Analytics path); a new case where Analytics answers 403 pins 29 (the refused request + 3 WIQL counts), 28 on the next refresh, and a second refresh of the same store sends no Analytics request (refusal remembered for the session) (FR-011, SC-002). Red until T005.
- [x] T004 [P] Test first, then `sprintCounts` in new `src/azdo/endpoints/analytics.ts` (+ test): OData `WorkItems?$apply=filter(iteration, team areas)/groupby((StateCategory),aggregate($count as Count))` on `analytics.dev.azure.com` (API-ANA-1); 401/403 surface as a typed refusal.
- [x] T005 Sprint counts in `src/store/myWorkStore.ts` (built there: the store that reads; + test): one `sprintCounts` per shown sprint; on refusal, for that sprint 3 `queryIds` (iteration, team areas, `[System.State] IN` the category's process states; count = ids) and a session flag so later refreshes go straight to WIQL; failure or no data → no counts (II). `src/core/sidebar/viewModel.ts` exposes them per group (FR-014). Depends on T003, T004.
- [x] T006 `src/webview/protocol.ts` (plan Data, Messages): `FilterSet` gains `hiddenStates`, `hiddenPriorities`, `hiddenWaiting`, `hiddenDuplicates`; `FilterPanelModel` groups; `UiState` `tasksOpen`, `tasksClosed`, `foldedWorking`; page → host `retry` with `source`. Stored-set migration in `src/store/sidebarStore.ts` (+ test): a missing key reads as empty, old sets still load (FR-003).
- [x] T007 [UI:port] Fold and SidebarCards: port `OW/components/Fold.tsx` to `src/webview/components/Fold/` (motion tokens of `src/webview/motion.tsx`, none under reduced motion) and `OW/components/SidebarCards.tsx` `SidebarWorkItemCard` to new `src/webview/myWork/SidebarCards.tsx`, the one card wrapper of both tabs (density, task list, state pill, PR chips; FR-010); PR wrappers stay for 020. Self-check: ui-check.

---

## Phase 3: User Story 1 - The Work tab in a useful order, with every filter (P1) 🎯 MVP

**Independent Test**: Scrum, two in-progress items in different states, one with an open predecessor: order follows the workflow; hiding "Waiting: open predecessors" hides it and "1 hidden by filters" appears.

- [x] T008 [P] [US1] Test first, then new `src/core/sidebar/sort.ts`: port `sortWorkItems` of `OLD/rules/priority.ts` and `stateRank` of `OLD/rules/states.ts` (FR-001): category order of 004/FR-016, then state index in the type's process states (unknown state last in its category), then priority from `romeo-azdo.cards.priorityField` (numbers ascending, then text, then none), then backlog order; no severity. Tests on the four fixtures.
- [x] T009 [P] [US1] Test first, then `src/core/sidebar/filters.ts`: port `isVisible` (`OLD/views/sidebar/viewModel.ts`), `isCardVisible`, `toggledFilter` (`OW/workList.ts`) and the counting of `OW/components/Filters.tsx`: groups Type, State (process names, "State not in the process"), Pull request (018's five chip states + `none`), Priority (only with the setting), Waiting (`open` / `none`, only when a predecessor is known; unknown in neither), Duplicates (only when one is listed; link type reference names only); search before filters (FR-002, FR-004).
- [x] T010 [US1] `src/core/sidebar/viewModel.ts` and `src/core/myWork/viewModel.ts` (`ordered()` → `sort.ts`) (+ tests): sorted groups, PR status per card (`prStatusOf`), filter panel model with counts, hidden count per group; extend `src/core/timeline/noProcessNames.test.ts` to `sort.ts` and `filters.ts` (SC-001). Depends on T008, T009.
- [x] T011 [P] [US1] [UI:port] FilterPanel and FilterChip: port the groups of `OW/components/Filters.tsx` into ours `src/webview/components/{FilterPanel,FilterChip}/`: State chips coloured by category, PR chips with the card's chip marker, Priority, Waiting, Duplicates; counts; groups 12 px apart, labels in a left column, sentence case (FR-002, FR-013). Self-check: ui-check.
- [x] T012 [P] [US1] [UI:variant] WorkItemCard Normal head (018 card, `src/webview/components/WorkItemCard/`): id, team, avatar, priority, then here mark and state pill at the end; tags on their own line (FR-013). Stories updated. Self-check: ui-check.
- [x] T013 [US1] [UI:variant] WorkItemCard Compact (018 card): id, avatar, title, then here mark and state dot; Compact keeps the avatar (FR-013). Self-check: ui-check. Depends on T012.
- [x] T014 [P] [US1] [UI:variant] SprintGroup header and empty (ours `src/webview/components/{SprintGroup,SprintGroupHeader}/`, header from `OW/components/WorkTab.tsx`): edges and progress bar aligned with the cards; whole-sprint bar by state category with the user's share solid in front, count "12/40", tooltip with both; no counts → the user's bar alone; every card hidden → dashed "Every card of this sprint is hidden by filters." then "N hidden by filters" (FR-013, FR-014). Self-check: ui-check.
- [x] T015 [US1] [UI:variant] Sticky Work toolbar and sprint header (010's toolbar, `SprintGroup`, `src/webview/myWork/page.css`): toolbar sticks; current header (collapsed too) sticks under it until the next pushes it up, scroll only; while stuck only: page background, hairline, card shadow; layers toolbar and open filter panel > header > cards (FR-015). Self-check: ui-check. Depends on T014.
  - Covers only while stuck (toolbar ::before, header shadow): seam scan 0 of 684 shots at DPR 1, 1.25, 1.5; ui-check 56 of 56 images, no mismatch. Panel height: T029.
- [x] T016 [US1] `src/webview/myWork/WorkTab.tsx` on `SidebarCards` (T007) with T010–T015; "N hidden by filters" opens the panel. Browser tests: US1 scenarios 1–4, sticky header. Depends on T007, T010–T015.

---

## Phase 4: User Story 2 - What I am working on stays in sight (P1)

**Independent Test**: check out the source branch of a PR linked to an item: its card shows the here mark and stays when its group is collapsed.

- [x] T017 [US2] Test first, then `src/core/sidebar/workingOn.ts`: port `workItemsOfBranch`, `workingOnLevels`, `splitWorkingOn` of `OLD/rules/workingOn.ts` on top of 007's `itemsOfBranch`: an active PR of `pullRequests.mine` or `linked` whose repository id and source branch equal the current (here) or a worktree branch (worktree) marks its linked items; here wins; `includeLinked` off drops PR and id-in-name matches, `showWorktrees` off drops the worktree level; no repository → none (FR-005, FR-007).
- [x] T018 [US2] Exemption (+ tests) in `src/core/sidebar/{filters,viewModel}.ts`: working-on items skip every group but Type and the search, unless `ignoreFilters` is off; a collapsed group keeps its working-on cards (FR-006). `src/views/` reads the three settings and refreshes on change. Depends on T017.
- [x] T019 [US2] [UI:port] Here mark pulse: port the pulse CSS of `OW/components/WorkTab.tsx` onto the here mark (board 5: only it, not the Compact dot) of `src/webview/components/WorkItemCard/`; none under reduced motion (Q3). Self-check: ui-check. Depends on T018.
- [x] T020 [US2] [UI:variant] Collapsed SprintGroup header (ours `src/webview/components/SprintGroup/`) with the working-on cards listed under it. Browser tests: US2 scenarios 1–3, SC-003. Self-check: ui-check. Depends on T018.

---

## Phase 5: User Story 3 - Open or close every task list at once (P2)

**Independent Test**: Expand all, reload: every list is open; close one, refresh: it stays closed.

- [x] T021 [US3] Test first, then UiState helpers in `src/webview/myWork/`: port `isTasksOpen` (`OW/taskRows.ts`), `expandedTasks`, `collapsedTasks`, `flipCard`, `MAX_FLIPPED_CARDS` (`OW/sidebarState.ts`) and `setTasksExpanded` (`OW/sidebar.tsx`): `tasksOpen` / `tasksClosed`, 200 each, closed by default; `TasksLine` takes `open` and `onToggle` (controlled) (FR-008).
- [x] T022 [US3] [UI:port] Expand all / Collapse all tasks (`OW/components/WorkTab.tsx`): two icon buttons after a hairline, between the density switch and the funnel; hidden under 340 px; disabled with no card with tasks; Compact cards open once unfolded. Browser tests: US3 scenarios, SC-004 (reload). Self-check: ui-check. Depends on T021.

---

## Phase 6: User Story 4 - The Now tab as in the old sidebar (P3)

**Independent Test**: a finish item on the checked-out branch shows once; a failed reviews read offers Retry.

- [x] T023 [US4] Now dedupe and Retry (+ tests): port the queue dedupe of `OW/components/NowTab.tsx` into `src/core/sidebar/viewModel.ts` (an item in the queue is not repeated under "Working on"); `retry` in `src/views/` re-runs only that source's store read, on click (FR-009, FR-011).
- [x] T024 [US4] [UI:variant] NeedsYouQueue Retry (ours `src/webview/components/NeedsYouQueue/`, from `EmptyMessage` of `OW/components/NowTab.tsx`): Retry on each failed source line, busy while reading. Self-check: ui-check. Depends on T023.
- [x] T025 [US4] [UI:variant] Now "Working on" cards (`src/webview/myWork/NowTab.tsx` on `SidebarCards`): a click on the head folds to Compact and back, remembered in `foldedWorking`. Browser tests: US4 scenarios 1–2. Self-check: ui-check. Depends on T007, T023.

---

## Phase 7: Approved additions (board 2, 6)

- [x] T029 [UI:variant] FilterPanel option B (board 2, FR-002, FR-013, FR-015): a line per group, one open, `aria-expanded`; cap 50% of the view, actions pinned; choice in App memory. Browser tests: keys, one open, cap, reload. Self-check: ui-check.
- [ ] T030 [UI:variant] NeedsYouQueue "Retrying…" (board 6, FR-009): under 340 px only the glyph, tooltip and screen-reader text; own container width. Self-check: ui-check.

---

## Phase 8: Polish

- [ ] T026 Live check on the test org dzegarra.visualstudio.com (free to use), plan Checks 1–7; Check 7: sprint counts with the Microsoft sign-in, a PAT with `vso.analytics`, and one without (WIQL, then no Analytics request); results in plan.md.
  - 2026-12-01, Check 7 in part: `sprintCounts`'s URL (`_odata/v4.0-preview/WorkItems`, `$apply`, `api-version=7.1`) answers 200 with a full-scope PAT (Scrum, one sprint: counts per category); `api-version` is accepted, not needed; a bad PAT answers 401 (refusal). No change.
- [x] T027 `npm run check` (oxlint, types, tests); T003 passes at 26, 29 and 28; `npx oxfmt` on changed files.
- [x] T028 `npm run design:build`; boards for the designer to refresh (canvas not edited): `Main`, `agile-*`, `scrum-*`, `custom-*` (sorted cards, new head row, sprint bar), `work-*` (filter groups), `parts-*`, `motion-*` (card head, SprintGroup header); `states-*` unchanged.

---

## Dependencies & Execution Order

- Setup → Foundational → stories. T003 red until T005.
- US1 first; US2 needs T010 and T014; US3 needs T007; US4 needs T007.
