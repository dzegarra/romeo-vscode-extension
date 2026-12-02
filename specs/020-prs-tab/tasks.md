---
description: "Tasks of 020: PRs tab"
---

# Tasks: PRs tab

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Tests**: `src/core/` modules test first (constitution VI) on the four projects' fixtures; the page extends `src/webview/myWork/App.browser.test.tsx`.

**Organization**: by story; US1 is the MVP. Reference of every UI task: boards `prs-020-1-dark` / `-light` and `prs-020-2-dark` / `-light` (and `cards-018-*` for the PR glyph) on the Sprint sidebar page of <https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL> (canvas v211, "the boards"). `OLD = /home/dzegarra/Projects/vscode-azdo-workitems/src`, `OP = OLD/pullRequests`, `SB = OLD/views/sidebar/webview/components`; "hist." = the file at `6a446f7^` in the old repository (`git show 6a446f7^:<path>`). Port = copy and adapt, not rebuild.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallel (other files, no dependency on an unfinished task)
- **[UI:port] / [UI:variant]**: plan UI path. UI tasks: tokens only, generic stories per state (loading, empty, error, disabled), both themes and densities; reference: the boards; each ends with Self-check: ui-check against the boards.
- Paths from the repository root; tests next to their module.

---

## Phase 1: Setup

- [x] T001 Design (plan UI, FR-013): `/ui-design`, approved by the owner 2026-12-02; final boards `prs-020-1-dark/-light`, `prs-020-2-dark/-light`, PR glyph on `cards-018-*` (canvas v211, <https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL>).
- [ ] T002 Settings `romeo-azdo.reviews.includeOptional` (false), `romeo-azdo.reviews.reviewedPeriod` ("hidden" | "active" | "day" | "week" | "fortnight", default "hidden"), `romeo-azdo.pullRequests.completedPeriod` ("hidden" | "day" | "week" | "fortnight", default "day"), `romeo-azdo.pullRequests.showDrafts` (true) in `package.json` and `docs/guide/settings.md` (`check:settings-doc`) (FR-005, FR-009).
- [ ] T003 API check (constitution V, plan Check 4), test org dzegarra.visualstudio.com: on a throwaway PR of `playground`, `PATCH …/pullrequests/{id} { mergeStatus: "queued" }` (start from `OLD/azdo/azdoPullRequests.ts` `restartPullRequestMerge`); record status, answer and the merge rerun as a new API-PR fact in `docs/azure-devops-api.md` (date, project) and drop "[not verified]" from FR-002. Blocks T014.

---

## Phase 2: Foundational (blocks every story)

- [ ] T004 Request budget, tests first, `src/store/myWorkStore.test.ts` (pin 26) and `src/store/pullRequestStore.test.ts`: first refresh = 26 + 1 branch-stats read per (repository, target) of my active PRs; a second refresh with nothing changed adds 0; a changed source commit re-reads that pair only; a completed PR's threads read once (FR-012, SC-002). Red until T006.
- [ ] T005 [P] Test first, then `branchStats(repo, target)` in `src/azdo/endpoints/git.ts` (+ test): `…/stats/branches?baseVersionDescriptor.version=<target>&baseVersionDescriptor.versionType=branch`, no `name` (API-GIT-5); returns `behindCount` per branch.
- [ ] T006 `src/store/pullRequestStore.ts` (+ test): behind part on 019b `CachedPart` (key = the source commits; again after 10 min only while the PRs tab is shown), port of the behind cache of `OP/myPullRequestsWatcher.ts` (one read per pair, not per PR); completed-PR threads once (cannot change); repository default branch (API-GIT-1) kept for retarget. Unknown → absent (II). Depends on T004, T005.
- [ ] T007 `src/webview/protocol.ts` (plan Data, Messages): `PrBoxModel`, `PullRequestCardModel` fields (`next`, `behind`, `retarget`, `clock`, `notes`, `verify`, `phases`), `UiState.prLayout`; page → host `setPrOption`, `restartMerge`, `retarget`. `src/views/sidebar.ts` reads and writes T002's settings, refreshes on change.
- [ ] T008 [UI:variant] RefBadge PR glyph (FR-016, board `cards-018-*`): `src/webview/components/RefBadge/RefBadge.tsx` draws git-pr for every PR state but draft and abandoned; check every PR use: `PullRequestCard` head, PR fold chips (`WorkItemCard`, `src/webview/myWork/SidebarCards.tsx`), timeline PR rows (`TimelineRow/parts.tsx`, `TimelineLegend`), Details branch list (`BranchList`). Stories and `cards.browser.test.tsx` updated. Self-check: ui-check.
- [ ] T009 [UI:port] PrBox: port `SB/PrPanels.tsx` `Panel` to new `src/webview/components/PrBox/` (title · count, sub line, options row slot; loading, empty line, failed line with 019's Retry); `src/webview/myWork/PrsTab.tsx` draws two boxes (reviews, mine), a failed box does not hide the other; the tab toolbar goes. Self-check: ui-check. Depends on T007.
- [ ] T010 [UI:variant] Card states (FR-015, 018 `src/webview/components/PullRequestCard/`): no fading anywhere; completed: 2 px green frame; ready: 1 px green edge and tint (`src/webview/myWork/prCardDesign.ts`). Self-check: ui-check.

---

## Phase 3: User Story 1 - My PRs say what is next (P1) 🎯 MVP

**Independent Test**: Scrum, my PR with a failed build policy and one reviewer at "waiting for author": Next reads "Answer User 2's feedback · Fix the build".

- [ ] T011 [US1] Test first, then new `src/core/pullRequests/next.ts`: port `nextStep`, `feedbackReviewers`, `countApprovals`, `lacksFirstApproval` of `OP/myPullRequestSteps.ts` (FR-001): draft, conflicts, rejected / waiting-for-author names, unsatisfied blocking evaluations (API-PR-3, API-PR-10), missing approvals; none when evaluations unknown, ready or auto-complete; no "Fix the warnings" (023). Then the mine order in `src/core/sidebar/prs.ts` (FR-014): need attention (Next, behind, failed CI), waiting for approval, drafts, oldest first. Extend `src/core/timeline/noProcessNames.test.ts` to `next.ts` (SC-001).
- [ ] T012 [US1] [UI:variant] Next line on `PullRequestCard` (018; old `OP/pullRequestCard.ts` `next`): blocked; none when ready, auto or unknown. Browser tests: US1 scenarios 1–4. Self-check: ui-check. Depends on T009–T011.

---

## Phase 4: User Story 2 - Behind or orphaned branches, fixed from the card (P1)

**Independent Test**: push to the target of my PR: "1 commit behind"; Restart merge, confirm: the merge reruns, the note goes at 0.

- [ ] T013 [P] [US2] Test first, then `src/core/pullRequests/behind.ts` (port `behindCount` of `OP/myPullRequests.ts`; none on a PR in conflict) and `retarget.ts` (port `retargetWarnings` of `OP/myPullRequestWarnings.ts`): target not the base, and a completed PR of the repository had it as source or the branch is gone (API-PR-11); base unknown → none (FR-002, FR-003).
- [ ] T014 [US2] Test first, then `restartMerge` and `retarget` in `src/azdo/endpoints/pullRequests.ts` (+ `pullRequestWrites.test.ts`): T003's PATCH; `PATCH { targetRefName }` (API-PR-11). Port `OLD/azdo/azdoPullRequests.ts`. Depends on T003.
- [ ] T015 [US2] Commands `romeo-azdo.restartPullRequestMerge`, `romeo-azdo.retargetPullRequest` in `src/commands/pullRequests.ts` (port `OLD/commands/restartPullRequestMerge.ts`, `retargetPullRequest.ts`); 017 flags `canRestartMerge`, `canRetarget` in `src/core/menu/flags.ts` and `package.json` menus; modal naming the PR and the change, re-read (`pullRequestById`), refuse on a changed `targetRefName` (Retarget) or `lastMergeSourceCommit` (both), box refresh after (FR-004). Tests: no write without confirm, refusal (SC-003). Depends on T013, T014.
- [ ] T016 [US2] [UI:variant] Behind + Restart merge and retarget + Retarget notes on `PullRequestCard` (hist. `SB/MyPullRequestCard.tsx` Notes, Warnings): busy, refused; messages wired in `src/views/sidebar.ts`. Browser tests: US2 scenarios. Self-check: ui-check. Depends on T015.

---

## Phase 5: User Story 3 - Reviews by urgency (P1)

**Independent Test**: a PR published 3 working days ago with a 2-day review time: red bar, "overdue since Mon 10:00", counted in the head.

- [ ] T017 [US3] Test first, then new `src/core/reviews/clock.ts`: port `splitOptional`, `waitingMs`, `timeLeftMs`, `reviewUrgency`, `countLate` (`OP/reviewRequests.ts`), `describeDue` and bar texts (`OP/reviewDue.ts`), `addWorkingMs` (`OLD/rules/workingTime.ts`); working ms in `src/core/reviews/waiting.ts` (009 working days, Mon–Fri when unknown). Due = publication + `overdueAfterDays` × 24 h working; due soon from 24 h before; 0 = no clock; no clock while a PR CI run is queued or running; only required reviews late (FR-006; SC-004 on the four fixtures, weekend). Then the reviews box in `src/core/sidebar/prs.ts`: required only unless `includeOptional`, required first then time waited, optional under a divider, head "2 overdue · 1 due soon"; required only through a group is not required (FR-005).
- [ ] T018 [US3] [UI:port] Review clock row (old `OLD/webview-shared/components/PullRequestCard` Clock): fresh, due soon, overdue, CI running; compact keeps 48 px, due text replaces the status text (amber, red); box head counts; Show optional (N) and "Optional" divider (`SB/PrPanels.tsx` ReviewList). Browser tests: US3 scenarios. Self-check: ui-check. Depends on T009, T017.

---

## Phase 6: User Story 4 - Review notes (P2)

**Independent Test**: only the required-reviewers policy unsatisfied, only me pending: "Your approval completes it" shows.

- [ ] T019 [US4] Test first, then new `src/core/reviews/reviewNotes.ts`: port `approvalCompletes`, `myCommentsLine`, `workItemsToVerify`, the auto-complete note (`OP/reviewCard.ts`) and `OP/reviewThreads.ts`: "completes it" only with known evaluations and every unsatisfied blocking policy a reviewer policy lacking exactly me or one approval, no unvoted required group, "Require a merge strategy" ignored (FR-007); verify = linked items in `Microsoft.RequirementCategory` / `Microsoft.BugCategory` (FR-008); unknown threads → no comment note (II). Extend `noProcessNames.test.ts` (SC-001).
- [ ] T020 [US4] [UI:variant] Review notes on `PullRequestCard` (old PullRequestCard notes, hist. `SB/ReviewCard.tsx`); "Verify the acceptance criteria of #12, #15": a click sends `openWorkItem` (Details). Browser tests: US4 scenarios. Self-check: ui-check. Depends on T019.

---

## Phase 7: User Story 5 - Periods, drafts and a layout per box (P2)

**Independent Test**: reviews box to compact: mine stays normal; reload keeps both.

- [ ] T021 [US5] Test first, then in `src/core/sidebar/prs.ts`: Completed and Reviewed periods filter the PRs held (14-day windows of 008, 009), port `isCompletedWithin`, `completedWindowMs`, `phaseTotals` (`OP/myPullRequests.ts`) and `ReviewedPeriod` (`OP/reviewedRequests.ts`); drafts filter; hidden counts (drafts, completed, optional); reviewed PRs under "Reviewed · N" in the reviews box (FR-009, FR-015). New `src/core/pullRequests/phases.ts`, `phaseLayout.ts`: port `OP/pullRequestPhases.ts`, `OP/phaseLayout.ts`, `pullRequestStamps` of `OP/pullRequestTimeline.ts`; segments and events from system threads (API-PR-4) in working time; no threads → none (FR-011).
- [ ] T022 [US5] [UI:port] Options rows (`SB/PrPanels.tsx` PeriodSelect, ReviewedList, LayoutButton): new `src/webview/components/PeriodSelect/`, Show drafts, "Reviewed · N" divider at full strength, each box's `DensityToggle` stored in `UiState.prLayout` (default normal; Work density separate); `setPrOption` writes the setting; 009's "Reviewed recently" fold in `PrsTab.tsx` goes (FR-009, FR-010). Browser tests: US5 scenarios, reload. Self-check: ui-check. Depends on T009, T021.
- [ ] T023 [US5] [UI:port] PhaseTimeline: port hist. `SB/MyPullRequestCard.tsx` PhaseTimeline to new `src/webview/components/PhaseTimeline/` on a completed card: bands, vote and push marks, total ("1 d 6 h"); no threads: hidden. Self-check: ui-check. Depends on T021.

---

## Phase 8: Polish

- [ ] T024 Live check on the test org dzegarra.visualstudio.com (free to write), plan Checks 1–6 (Check 4 done in T003): Next and notes on the four projects, request log (pin + 1 stats read per pair, idle 0), push to a target then Restart merge, Retarget and its refusal, a weekend review; results in plan.md.
- [ ] T025 `npm run check` (oxlint, types, tests), T004's pins; `npx oxfmt` on changed files; `npm run design:build` and refresh the PR boards (`prs-020-*`, `cards-018-*`).

---

## Dependencies & Execution Order

- Setup → Foundational → stories. T004 red until T006. T003 before T014.
- US1 first; US2 needs T006, T009; US3 needs T009; US4 needs T017's box; US5 needs T009 and T006 (threads).
