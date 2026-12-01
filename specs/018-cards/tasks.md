---
description: "Tasks of 018: Cards"
---

# Tasks: Cards

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Tests**: `src/core/` modules test first (constitution VI) on the four projects' fixtures; pages extend `App.browser.test.tsx` of their webview.

**Organization**: by user story; US1 is the MVP. Design approved 2026-12-01 (plan UI): board "Cards (spec 018)" on the Sprint sidebar page of <https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL> (`#artboard-cards-018-dark` / `-light`, "the board"). `OLD = /home/dzegarra/Projects/vscode-azdo-workitems/src`, `OC = OLD/webview-shared/components`; port = copy and adapt (plan "Logic ported"), not rebuild.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallel (other files, no dependency on an unfinished task)
- **[UI:port] / [UI:variant] / [UI:new]**: the plan's UI table path. Every UI task: tokens only, stories with generic data per state of its UI row (FR-015), both themes and densities; reference: the board; self-check: ui-check.
- Motion: `src/webview/motion.tsx` tokens only; reduced motion gives short fades or none (FR-013).
- Paths from the repository root; tests next to their module.

---

## Phase 1: Setup

- [x] T001 Add `@radix-ui/react-popover` (exact version, notices updated) and the settings `romeo-azdo.cards.asleepAfterDays`, `romeo-azdo.cards.priorityField` (plan Messages) to `package.json` and the settings doc.
- [x] T002 Confirm, without a request, the person data of plan Decisions (FR-011): `uniqueName` in `src/core/answers.ts` (dropped by `toFact` in `core/pullRequests/facts.ts` and `person()` in `core/myWork/fields.ts`, kept in `core/team/people.ts`), followed teams, days off; note any difference in plan.md. **Blocks T029.**

---

## Phase 2: Foundational (blocks every story)

- [x] T003 Request budget: a test in `src/store/myWorkStore.test.ts` (pattern: "the request budget" of `teamWorkStore.test.ts`) pins the request count of a sidebar refresh with items, tasks, PRs, reviewers and CI before any 018 change; at the end it is equal, plus exactly the thread re-reads of T026 (FR-009, SC-002).
- [x] T004 [P] Test first, then `src/core/cards/models.ts`: port `OLD/webview-shared/cardModels.ts` and `workCardTypes.ts` (plan Logic ported, Data): level + type name, fold rows with a PR chip, your-move flag; no CI foot, rule notes, clock or size.
- [x] T005 [P] Test first, then `src/core/track/{stations,track}.ts`: port `OLD/rules/track.ts` and `OLD/shared/trackStations.ts` (+ tests); keep 010's ownership, unknown and `isFinish` rules of `src/core/sidebar/track.ts`; FR-004 (Done by category, Resolved with `resolvedCountsAsDone`); a removed item: all not reached, Done "removed"; `broken` unused.
- [x] T006 [P] Test first, then `src/core/cards/teamInitials.ts`: initials and colour from the team name; same initials → one more letter of the last word (spec Edge Cases).
- [x] T007 [P] Keep from answers already read (+ tests): `createdBy` and `reviewers[]` (identity, `uniqueName`, vote, required) in `toFact` of `src/core/pullRequests/facts.ts`; the identity's `uniqueName` in `person()` of `src/core/myWork/fields.ts`; no new request.
- [x] T008 [UI:variant] FR-014: `scrollbar-gutter: stable` on the sidebar's scroll container in `src/webview/myWork/page.css`; browser test in `src/webview/myWork/App.browser.test.tsx`: a card's left edge does not move when the list outgrows the view (SC-005).

---

## Phase 3: User Story 1 - The ported work item card (P1) 🎯 MVP

**Independent Test**: the Work tab on the four test projects shows only ported cards, in both densities, no state separators.

- [x] T009 [US1] Test first, then `src/core/cards/workItemCard.ts`: port `OLD/workItems/workItemCard.ts` (+ test): type, state category, assignee person key, here mark, parent, tags, blockers, stations from T005, team badge only with two or more followed teams (FR-006), priority only by setting (FR-012). Depends on T004–T006.
- [x] T010 [US1] `src/core/sidebar/viewModel.ts` (+ test): cards from T009, no state sections, in-progress first under the iteration header (FR-001); `core/track` instead of `core/sidebar/track.ts`. Depends on T009.
- [x] T011 [P] [US1] [UI:port] WorkCard shell: port `OC/WorkCard/` (no confetti) to `src/webview/components/WorkCard/`: skeleton, faded, selected, amber your-move tone, compact 48 px.
- [x] T012 [P] [US1] [UI:variant] StateButton: port `OC/StateButton/` to `src/webview/components/StateButton/`, replacing the state pill of ours `WorkItemCard`: border on hover or focus, background while pressed, a label when read-only (FR-007).
- [x] T013 [P] [US1] [UI:variant] Avatar `xs` and the empty avatar in ours `src/webview/components/Avatar/`.
- [x] T014 [P] [US1] [UI:variant] TeamBadge and MetaBadge: port `OC/TeamBadge/`, `OC/MetaBadge/` as variants of ours `Badge` in `src/webview/components/{TeamBadge,MetaBadge}/`; as high as RefBadge; full team name in the tooltip (FR-006).
- [x] T015 [P] [US1] [UI:port] MiniTrack and TrackBars: port `OC/MiniTrack/`, `OC/TrackBars/` to `src/webview/components/{MiniTrack,TrackBars}/`, plus the line naming the station to look at; each station state, removed.
- [x] T016 [US1] [UI:port] WorkItemCard: port `OC/WorkItemCard/` (no PR rows, no YouPill) over ours `src/webview/components/WorkItemCard/` with T011–T015 (FR-002); compact two lines, 48 px; density switch motion per the board.
- [x] T017 [US1] [UI:variant] Ours `src/webview/components/SprintGroup/` without `StatusSection`: cards in-progress first (FR-001).
- [x] T018 [US1] Swap in `src/webview/myWork/{WorkTab,NowTab}.tsx`: ported card; 017's target attributes on every part (FR-008); state pill runs `romeo-azdo.menu.changeState`. Browser tests: US1 scenarios 1–5. Depends on T010, T016, T017.

---

## Phase 4: User Story 2 - Tasks and pull requests in the fold (P1)

**Independent Test**: an item with a task whose PR is a draft and a PR on the item itself: the fold shows both rows.

- [x] T019 [P] [US2] Test first, then `src/core/cards/prChip.ts`: port `prStatusOf` of `OLD/pullRequests/pullRequestCard.ts`: the five chip states (plan Data) from the PR fact and the CI status the store holds; an unreadable repository gives no chip (Edge Cases).
- [x] T020 [US2] `src/core/cards/workItemCard.ts` (+ test): tasks line (summary, PR count, effort only with an effort role), fold rows (tasks with their PR chip, then PRs linked to no task); none → no fold. Port `OLD/webview-shared/cardActions.ts` (+ test) to `src/core/cards/actions.ts`: chip → `openPullRequest`, ID → `openDetails`. Depends on T019.
- [x] T021 [P] [US2] [UI:variant] PR chip in ours `src/webview/components/RefBadge/`: draft, in review, CI failed, ready, completed, told by icon, edge and colour; tooltip names the state (FR-003).
- [x] T022 [US2] [UI:port] TasksLine and TaskFold: port from `OC/WorkItemCard/` to `src/webview/components/WorkItemCard/`; fold motion `FOLD` + `CHILD_STAGGER`, stagger cap 4; targets on rows and chips (FR-008), the CI run only from 017's chip menu. Browser tests: US2 scenarios. Depends on T020, T021.

---

## Phase 5: User Story 3 - The ported Track (P1)

**Independent Test**: one item at each station on the four projects; sidebar card and Details panel agree.

- [x] T023 [US3] Move `src/core/details/viewModel.ts`, `src/core/details/targets.ts`, `src/core/timeline/rows.ts` to `core/track` (+ tests); delete `src/core/sidebar/track.ts` (+ test).
- [x] T024 [US3] [UI:variant] TrackSteps: variant of TrackBars (T015), starting from `OC/TrackSteps/`, in `src/webview/components/TrackSteps/`: unknown, "+N PRs"; replaces `Track` in `src/webview/details/App.tsx`.
- [x] T025 [US3] Test in `src/core/track/track.test.ts`: 10 items across the stations on the four fixtures: same stations on the sidebar card and the Details model (SC-003); US3 scenarios 1–3.

---

## Phase 6: User Story 4 - The ported pull request card (P2)

**Independent Test**: a required reviewer who approved and an optional one waiting: two rings, solid green and dashed neutral, required first.

- [x] T026 [US4] Thread TTL in `src/store/pullRequestStore.ts` (+ test): re-read about every 10 min while the PRs tab is visible; add `unresolvedComments` to `ReviewFact` (FR-009). Built: threads only, `prsTabVisible` from a page `tab` message; the count is the old `countUnresolvedThreads`, carried by `ReviewFact.pr` (no second field); budget 25, +0 threads inside the TTL beyond the 60 s poll of running evaluations, 9 after it.
- [x] T027 [US4] Test first, then `src/core/cards/pullRequestCard.ts`: port `OLD/pullRequests/pullRequestCard.ts` (+ test): from `PullRequestFact` and T007's reviewers; 016 person keys; required first; unresolved comments from T026 (FR-005). Depends on T026. `src/core/sidebar/prs.ts` uses it.
- [x] T028 [US4] [UI:port] PullRequestCard: port `OC/PullRequestCard/` (no foot, size, clock) over ours `src/webview/components/PullRequestCard/`; ring thickens on hover or focus as a CSS transition without layout shift, tooltip vote + role; swap in `src/webview/myWork/prCards.tsx`. Browser tests: US4 scenarios.

---

## Phase 7: User Story 5 - Hover cards, person cards, asleep badge (P3)

**Independent Test**: an item with an open predecessor in a later sprint: its hover card lists it in red.

- [ ] T029 [US5] Test first, then `src/core/cards/person.ts`: the PersonCard model from the data T002 found (FR-011); missing data leaves its line out. Depends on T002.
- [ ] T030 [P] [US5] [UI:variant] Avatar `lg` 44 px (photo, initials) in ours `src/webview/components/Avatar/`.
- [ ] T031 [US5] [UI:new] PersonCard (design approved on the board) in `src/webview/components/PersonCard/` on `@radix-ui/react-popover`, opened from every avatar; "Copy email" uses the webview clipboard and says "Copied" for 2 s; no photo, no email, reviewer. Depends on T029, T030.
- [ ] T032 [US5] [UI:port] Hover card: port `OC/Popover/`, `OLD/views/sidebar/webview/sidebarPopovers.ts` and `OLD/shared/{popoverPlacement,popoverDelay}.ts` (+ tests) to `src/webview/popover/` and `src/webview/components/Popover/`; chain sprints via `src/core/timeline/sprintShort.ts`, red/amber (FR-010); chain line → `openDetails`; none at ≤ 260 px (`useNarrow`).
- [ ] T033 [US5] Hover cards on the card ID and waiting chip (`WorkTab`, `NowTab`, replacing `WaitingTooltip`), `TimelineRow` and `DependencyList` from each view's data (plan Decisions). Browser tests: US5 scenarios, three webviews. Depends on T032.
- [ ] T034 [P] [US5] [UI:variant] ZzBadge: port `OC/ZzBadge/` as a variant of ours `Badge`; rule from `src/core/timeline/asleep.ts` in `workItemCard.ts` (FR-012, off at 0).

---

## Phase 8: Owner follow-ups (after US1)

- [ ] T038 [P] [UI:variant] Tasks-bar tokens: `WorkItemCard`'s tasks bar (56 × 4 px) and compact signals line (14 px) become size tokens in `design/tokens.ts` and docs/design-system.md (off Gaps); the card uses them.
- [ ] T039 [P] Team palette: TeamBadge's six colours become tokens in `design/tokens.ts`, the default team palette in docs/design-system.md; test: `teamColour(name)` (`src/core/cards/teamInitials.ts`) always picks the same index for a name.
- [ ] T040 Setting `romeo-azdo.teams.colors` (team → `#rrggbb`, case-insensitive, invalid ignored, 0 requests) in `package.json` and the settings doc (`check:settings-doc`); test first: an entry wins, a team without one keeps the palette pick. Depends on T039.
- [ ] T041 [UI:variant] TeamBadge: the override colour (inline variable) else the palette token; stories: palette, override. Depends on T040.

---

## Phase 9: Polish

- [ ] T035 Remove `Track`, `WaitingTooltip`, `StatusSection` (+ stories, `components/index.ts`); extend `src/core/timeline/noProcessNames.test.ts` to `src/core/cards` and `src/core/track` (SC-004).
- [ ] T036 `npm run check`; T003 passes unchanged; plan Checks 1–5 on the test org.
- [ ] T037 `npm run design:build`; list the canvas boards to update (work-_, Main, agile-_, scrum-_, custom-_, states-_, parts-_, motion-*) under this task for the designer run; do not edit the canvas.

---

## Dependencies & Execution Order

- Setup → Foundational → stories. T002 blocks T029; T003 runs first.
- US1 first (MVP); US2 and US3 build on its card (P1 swap, Details included); US4 needs T007; US5 and T038–T041 need US1.
