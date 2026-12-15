# Tasks: PR review events

**Input**: `/specs/052-pr-review-signals/` (spec.md, plan.md). Tests: unit tests for the pure modules (VI: events, routing, status bar models) and for the stores and wrappers named in plan Project Structure; stories for the card states.

## Format: `[ID] [P?] [Story] [UI:…] Description`

- **[P]**: can run in parallel (different files, no dependency)
- UI tasks: `[UI:variant]` (card, tab label; design task blocks its implementation) and `[UI:port]` (status bar items). Every UI implementation task names its reference and ends with "Self-check: ui-check"
- Cite the spec and plan (FR-003, plan Decisions) instead of restating them

## Phase 1: Setup

No setup: no new dependency, the files are listed in plan Project Structure.

## Phase 2: Foundational

**Purpose**: what every story reads: verified facts, the design, the record, the poll, routing and the notifier base.

- [x] T001 Verify on the test organization (second identity): the `ReviewersUpdate` thread properties for added, removed, declined and required changed, and the `RefUpdate` thread after a force push (spec Assumptions, plan V). Record them as fixtures in `test/fixtures/agile/reviews/` and add to API-PR-12 and API-PR-13 in docs/azure-devops-api.md.
- [x] T002 [UI:variant] Design on the canvas with `/ui-design` (dark, 300 px): `PullRequestCard` notes (every note of FR-003/FR-004, several at once, dismiss control, dismissed, both waiting states, compact dot with native tooltip, threads unknown) and the PRs tab label count (0, 1, 9+; FR-014, plan UI table). Owner approved (15 Dec 2026): board "PullRequestCard events and PRs tab count (052)" on the Sprint sidebar page, <https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL>. Blocks T011, T012, T013, T017, T026.
- [ ] T003 Pure types and first-poll rule in src/core/pullRequests/events.ts: `PrMark`, `PrRecord`, `EventKind`, `StateKind` (plan Data), building a mark from threads, PR, evaluations and runs, moving a mark, "first poll sets card and notified with no event", record dropped after the last check (FR-001, Edge Cases). Unit test with the recorded threads of `test/fixtures/agile/reviews/`.
- [ ] T004 [P] Pure src/core/pullRequests/routing.ts: kinds, defaults, `none` still draws the card note, states only `badge`/`none`, `merged`/`digest` only `notification`/`none`, unknown or missing kind takes its default; per PR badge and notification lists (FR-009). Unit test.
- [ ] T005 `PullRequestStore.poll(covered)` in src/store/pullRequestStore.ts: the one active list, threads of covered PRs past the poll age, evaluations of my PRs only when their policy key moved, 019b/FR-008's completed read only when an active PR of mine left the list, all into the held parts; no work items, no age-driven evaluations. With `pollMinutes > 0` turn off the 10-minute thread TTL under `prsTabVisible` (FR-013, FR-015, plan Decisions "Poll path", "Tab-shown re-read"). Unit test the request counts.
- [ ] T006 src/store/prEventsStore.ts: records in global state `prEvents:<org>` (read just before comparing, written right after), the `setInterval` started on connect, restarted on a `pollMinutes` change, paused while throttled (006), `opened(key)` and `dismiss(key)`, `clearWhen` rules (FR-002, FR-013, plan Decisions "Records", "Timer", "Two marks"). Add the settings `events.clearWhen` and `events.pollMinutes` (10, min 5, 0 = off) to package.json. Unit test.
- [ ] T007 Notifier base in src/vscode/prNotifier.ts: one notification per PR, Open PR on all, hook for per-kind buttons, more than 3 per poll → one "N pull requests need you" with a picker (FR-011, MYPR-NOTIF-7). Port from the old `pullRequestNotifier.ts`. Unit test with a fake window.

**Checkpoint**: a poll writes records and returns events per PR; routing and notifier tested alone.

---

## Phase 3: User Story 1 - What changed on my PRs (P1) 🎯 MVP

**Goal**: notes on the cards of my PRs (FR-003, FR-014).

**Independent Test**: spec US1.

- [ ] T008 [US1] Events of mine in src/core/pullRequests/events.ts: newComments, openCount, reopened, vote, reviewers (from `ReviewersUpdate` threads not by me, else the list differing from the record), state waitingForReviewers; threads unknown → no comment or waiting event; my comments, system threads, edits, optional reviewers and vote 0 never count; draft PRs skipped (FR-003, Edge Cases, plan Decisions "Reviewers event"). Unit test every acceptance scenario of US1.
- [ ] T009 [US1] Wire the poll to the events in prEventsStore.ts and map them to `PullRequestCardModel.events` in src/core/sidebar/prs.ts (mine: after Next); `prs.eventCount` in the view model (FR-014, plan Data). Unit test the mapping.
- [ ] T010 [US1] Mark opened: `romeo-azdo.openPullRequest`, Open in browser on a PR target, opening a PR in Details call `prEvents.opened(key)` in src/commands/menu.ts and src/commands/pullRequests.ts; add the `dismissPrEvents` message in src/webview/myWork/App.tsx / PrsTab.tsx and the command `romeo-azdo.pullRequests.dismissEvents` (card menu, PR target) in package.json (plan Messages).
- [ ] T011 [US1] [UI:variant] Notes, dismiss control and compact dot in src/webview/components/PullRequestCard/ (no dismiss with `clearWhen` `nextRead`). Stories: each note of mine, several at once, dismissed, waiting for reviewers, compact, threads unknown; dark and light, 300 px. Reference: T002's board. Self-check: ui-check

**Checkpoint**: US1 works end to end with the card only.

---

## Phase 4: User Story 2 - What changed on the PRs I review (P1)

**Goal**: notes on the review cards and "Waiting for your feedback" (FR-004, FR-005).

**Independent Test**: spec US2.

- [ ] T012 [US2] Events of reviewing in events.ts: replied, resolved, newCommits with "since my review" = later of my `VoteUpdate` and my last comment, `RefUpdate` thread or `push` iteration dated after it (by date only, never `CodeReviewRefNewCommitsCount`: 0 on a force push, API-PR-13), fallback to the list's `lastMergeSourceCommit`; state waitingForFeedback (stays until I vote or comment); only for PRs 020/FR-005 shows with my vote not 10, 5 or -10; absorb `myComments` and `latestVoteMoment` from reviewNotes.ts and remove `myComments.replied` (FR-004, FR-005, plan Card model). Unit test every acceptance scenario of US2.
- [ ] T013 [US2] [UI:variant] Review notes in src/webview/components/PullRequestCard/ and the mapping in src/core/sidebar/prs.ts: replied, resolved, newCommits and waiting for your feedback replace 020's "answered" mark. Stories: each review note, both waiting states, compact; dark and light, 300 px. Reference: T002's board. Self-check: ui-check

**Checkpoint**: US1 and US2 independent; cards show both sides.

---

## Phase 5: User Story 3 - Ready to merge, merged (P2)

**Goal**: notifications that act: Complete… and the merged offer (FR-006, FR-007).

**Independent Test**: spec US3.

- [ ] T014 [US3] Pure in events.ts: the needsMe reasons in order (rejected, waiting for author, conflicts, CI failed or partial from 024's runs, unresolved comments) and the readyToMerge event on entering 020's `ready` with no auto-complete; the merged event when a PR of mine left the active list as completed (FR-006, FR-007). Unit test.
- [ ] T015 [US3] Buttons in src/vscode/prNotifier.ts: Complete… calls `romeo-azdo.completePullRequest` with the PR key and the poll's source commit (008/FR-004 refusal applies). Unit test.
- [ ] T016 [US3] Merged offer in prNotifier.ts: linked items from `pullRequestWorkItemIds` read on the button press only; tasks = category `Microsoft.TaskCategory` not in Completed or Removed, moved to the first state of the Completed category of their type through the work item writer with its revision test; "Delete branch" only when deletable (007 story 4); buttons "Complete tasks + delete branch", "Only complete tasks", "Open task" (MYPR-OFFER-1 to 4). Unit test.

**Checkpoint**: Checks 3 and 4 of the plan.

---

## Phase 6: User Story 4 - Review requests (P2)

**Goal**: requested, due soon, overdue, digest (FR-008).

**Independent Test**: spec US4.

- [ ] T017 [US4] Pure in events.ts: requested, dueSoon, overdue with the reminder after `reviews.remindOverdueEveryHours` working hours (0 = once, team working time from 009), digest on the first poll of a local day replacing that poll's review notifications (`lastDigestDay`), state toReview (FR-008, REVIEW-NOTIF-2 to 9). Unit test US4's scenarios.
- [ ] T018 [US4] Buttons in prNotifier.ts: Open PR, Checkout on dueSoon and on requested when the PR's repository is the open one; digest text; add `reviews.remindOverdueEveryHours` (4) to package.json. Unit test.

**Checkpoint**: Check 5 of the plan.

---

## Phase 7: User Story 5 - Routing, badges, status bar (P2)

**Goal**: choose where each event goes; the badge and two status bar items (FR-009 to FR-012).

**Independent Test**: spec US5.

- [ ] T019 [US5] Add the `romeo-azdo.pullRequests.alerts` setting (object kind → route, FR-009 defaults, enum per kind) to package.json and apply routing in prEventsStore.ts: notification list to prNotifier, badge list to the badge; the `none` kind still reaches the card.
- [ ] T020 [US5] Badge in src/extension.ts: `ActivityBadge.set("prs", count, lines)` beside `branches` and `rules`, each PR once, tooltip one line per PR (FR-010, plan Decisions "Badge"); the PRs tab count from `prs.eventCount` in src/webview/myWork/App.tsx (tab label implementation: T026).
- [ ] T021 [P] [US5] Pure src/core/pullRequests/statusBarModels.ts: port of the two old models (my PRs "N need you · R ready" with worst-reason background and per-PR tooltip, reviews "N to review" with warning when due soon, error when overdue and time left per review; hidden at 0) (FR-012). Unit test.
- [ ] T022 [US5] [UI:port] src/vscode/prStatusBar.ts: port of `myPullRequestsStatusBar.ts` and `reviewStatusBar.ts` over T021, click opens the PRs tab, order per STATUSBAR-ORDER-1 without the items Romeo lacks; settings `pullRequests.showInStatusBar` and `reviews.showInStatusBar` (true) in package.json. Reference: the old items. Self-check: ui-check is not applicable (VS Code's own); compare the tooltips and backgrounds with the old rules.
- [ ] T023 [US5] Wire the notifier, status bar and badge in src/extension.ts (dispose, connect/disconnect, settings changes). Unit test the summary picker with more than 3 events.

**Checkpoint**: Checks 1 and 6 of the plan.

---

## Phase 8: Polish

- [ ] T024 [P] Edit in place 019b/FR-004 and FR-007 and 006/FR-006 (FR-013's poll runs while the sidebar is hidden; visible surface is the badge and status bar), 020's review notes, 010's PRs tab count (US1 scenario 6) and 009's "Updated since your vote", and the 052 line in specs/README.md (FR-016); no "replaced by" notes.
- [ ] T025 Run plan Checks 1 to 6 on the test organization; `npm run check`; report the sizes of spec.md, plan.md, tasks.md against their limits.
- [ ] T026 [US5] [UI:variant] PRs tab label count (0, 1, 9+) in the sidebar tab bar component with a story, dark and light, 300 px. Reference: T002's board. Self-check: ui-check

---

## Dependencies

- T002 blocks T011, T013, T026. T003 → T008, T012, T014, T017. T005, T006 → T009. T007 → T015, T016, T018. T004 → T019. T021 → T022. T020 needs T026 only for the label.
- US1 and US2 share events.ts and PullRequestCard (US2 after US1). US3 and US4 are independent of each other once T007 exists. US5 needs routing (T004) and the events it counts.

## Implementation Strategy

MVP = Foundational + US1 (cards of my PRs, sidebar or not). Then US2, US3 and US4, then US5.

## Implement chats

1. **Design**: T001 (test organization) and T002 (`/ui-design`, Opus, owner approval). Nothing else: the next chats wait for the board.
2. **Core + cards**: T003–T013 (Foundational, US1, US2): the same files (events.ts, prEventsStore.ts, prs.ts, PullRequestCard). If heavy, move T012–T013 (US2) to their own chat.
3. **Notifications**: T014–T018 (US3, US4): both only add pure events and buttons on prNotifier.ts.
4. **Routing and status bar**: T019–T026 (US5, Polish). If heavy, move T021–T022 (status bar) to their own chat.

Each chat delegates its tasks to Sonnet sub-agents and commits at its end with the tasks ticked.
