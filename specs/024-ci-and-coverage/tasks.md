# Tasks: CI and coverage

**Input**: [spec.md](spec.md), [plan.md](plan.md). OLD = `vscode-azdo-workitems`.

**Format**: `[ID] [P?] [Story] [UI:…] Description`. Port OLD's tests beside each ported file. Every task ends with tests, `npm run lint`, the type check and `npx oxfmt` on changed files green. No test tasks beyond the ported ones. All UI is `[UI:port]` (FR-010): no canvas round; each ends with "Self-check: ui-check" (stories at 300 px, both themes).

## Phase 1: Setup

- [x] T001 Verify on the test org (FR-006) and record in `docs/azure-devops-api.md` as API-BLD-9 (branch runs, all reasons, `minTime`, `$top`), API-BLD-10 (`buildIds`), API-BLD-11 (succeeded PR runs), API-BLD-12 (manual/push runs) and API-GIT-9 (commits between two dates, paged): URL, params, fields used, a recorded sample of each in `src/azdo/fixtures/`. Also check on VS Code 1.95 that a collapsed Worktrees view's `TreeView.badge` reaches the activity bar (plan Decisions); if not, note the one-line "Branch status" view to add in T011. Add a failing default-branch pipeline to the test org if none exists (Assumptions).
- [x] T002 Add settings, commands and menus in `package.json` and `src/vscode/settings.ts` per FR-002, FR-014, FR-016 and plan Messages: `ci.baseBranch`, `ci.watchedBranches`, `ci.showBranchStatus` with `resource` scope; commands `showWhatBrokeBaseBranch`, `pickCiRun`, `hideBranchStatus` (the last in 017's area menu). Typed getters read per folder (`getConfiguration("romeo-azdo", folder.uri)`).

## Phase 2: Foundational

**Purpose**: reads, pure decisions and stores every story uses.

- [x] T003 [P] Add endpoints from T001 in `src/azdo/endpoints/builds.ts` (`branchBuilds`, `buildsByIds` chunked, `succeededPrBuilds`, `manualBuilds`, `pushBuilds`) and `src/azdo/endpoints/git.ts` (`branchCommits` between two dates, paged), through 006's `SharedFetch` with the plan's keys; tests on the T001 samples.
- [x] T004 [P] Port OLD `src/ci` pure parts to `src/core/ci/` (`pipelines.ts`, `runsPolling.ts`, `activeRuns.ts`, `worstRun.ts`, `ciTooltip.ts`, `coverageRecords.ts`, `runFoot.ts` from `pullRequestRunFoot.ts`) with their tests; reuse 021's `failure.ts` and coverage modules (FR-004).
- [x] T005 [P] Port OLD `baseBranchHealth.ts`, `baseBranchMerges.ts`, `developStatus.ts`, the decisions of `baseBranchAlert.ts` to `src/core/branches/` as `branchHealth.ts`, `branchMerges.ts`, `branchStatus.ts`, `branchAlert.ts` with tests: no "develop", "Merged PR n" only from the squash form (FR-003), only a success of the same pipeline clears, 14-day-silent and ignored pipelines never break. Port `statusBarOrder` to `src/core/statusBar/order.ts` with its test.
- [x] T006 [P] Add `src/core/branches/watched.ts` (`WatchedBranch`, base-branch rule FR-001, base first then `ci.watchedBranches` in order, base listed twice ignored, dedupe) and `src/vscode/watchedRepos.ts` (plan Decisions: workspace folders in order, remotes of the connected org and project through 007's parser, dedupe by repository, id and default branch from API-GIT-1, same-repository folders share one set); tests for the pure part on four-project data (SC-005).
- [x] T007 Port OLD `store/developRuns` and `pipelineWatcher` to `src/store/branchRunsStore.ts`, per watched repository × branch: 1 runs read a minute, +1 timeline read a minute per going run (at most once a minute, `STEP_TTL_MS`), +1 commits read per new finished run, finished runs and merges on the disk cache by run id; no read when the alert, areas and lanes are all off; a failed read leaves the branch unknown (Edge Cases). Depends on T003 to T006.

**Checkpoint**: the store emits per-branch health, merges and runs; nothing visible yet.

## Phase 3: User Story 1 - Watched-branch areas and alert (P1) 🎯 MVP

**Goal**: areas at the top of every sidebar tab, break alert (item, modal, siren, badge).
**Test**: fail the default-branch pipeline on the test org: red area, one modal, item names the PR, badge 1; green run: "Fixed by run …" 10 min, all clear; reload: no second modal.

- [x] T008 [US1] [UI:port] Port OLD `DevelopStatus`, `DevelopRunList`, `DevelopRunRow`, `DevelopRunCard`, `DevelopPerson`, `MergeBadges`, `developTones.ts` and CSS to `src/webview/components/` (`BranchStatus`, `BranchRunList`, `BranchRunRow`, `BranchRunCard`, `RunPerson`, `MergeBadges`) and the shared `RunTimesChart`, `RunTimeBar` (tokens only, coverage colours from 021's `coverage.*`, repository name header when several). Stories: calm, running, broken, broken by me, fixed, unfolded, two areas stacked, two repositories, no runs/failures/coverage for the chart, MergeBadges mine/others/none. Reference: OLD components and their stories. Self-check: ui-check
- [x] T009 [US1] Messages and host wiring: add `branchAreas` (host → sidebar) and `openRun`, `showWhatBroke`, `hideBranchStatus` (sidebar → host) in `src/webview/protocol.ts`; `src/views/myWorkView.ts` builds `BranchAreaView[]` from `branchRunsStore`; `src/webview/myWork/App.tsx` renders the areas above the tab content, fold state per repository + branch in webview state; "Hide branch status" in the area's right-click menu writes `ci.showBranchStatus` at the Global target and shows a message naming the setting (FR-016). Depends on T008.
- [x] T010 [US1] [UI:port] Port `src/webview/myWork/siren.ts` (OLD `fun/sounds.ts` `alarm` notes, Web Audio, no file): plays while the view is visible, a branch is broken and `ci.baseBranchAlarmSound` is on; stops on fix or hide. Reference: OLD siren. Self-check: ui-check (area state only)
- [x] T011 [US1] [UI:port] Add `src/vscode/branchAlert.ts` (break status bar item first on the left, one item, several → first named "+N", repository named when several; modal once per break keyed repository + branch + first failed run id, written to `globalState` before showing, "Your merge broke …" for the user's PR), `src/vscode/activityBadge.ts` (sums counts by source, +1 per broken watched branch, tooltip names them, from startup, off with `ci.baseBranchAlert`) on the carrier T001 chose, `src/commands/ci.ts` (Show What Broke the Base Branch, Hide Branch Status), wiring in `src/extension.ts`. Reference: OLD `baseBranchAlert.ts`. Self-check: ui-check (n/a: native items; check the modal text and item order by test).

**Checkpoint**: US1 works alone (MVP).

## Phase 4: User Story 2 - CI runs of the user's PRs (P1)

**Goal**: card foot, CI status bar item, one finish notification with personal best and streak.
**Test**: push to a PR with a build policy: foot shows the step, item shows `↻ 1`; at the end one notification and the item turns green or red.

- [ ] T012 [US2] Port OLD `pullRequestRunsSync.ts`, the `RunsPoller` use and the activeRuns loader to `src/store/prRunsStore.ts` on `pullRequestStore` (plan PR runs): idle = 019b's project builds read, no second read; while one is going `buildsByIds` every `ci.pollIntervalSeconds`; usual duration from `succeededPrBuilds` cached 60 min; manual and post-merge runs from `manualBuilds`/`pushBuilds` when `ci.branchRunsHours` > 0 (2 min going, 115 s idle); running step reuses T007's timeline read. Port `coverageRecordsStore.ts` to `src/vscode/coverageRecordsStore.ts` (`globalState`, FR-012). Depends on T003, T004.
- [ ] T013 [US2] [UI:port] Add the run foot to `PullRequestCard` in `src/webview/components/` from `core/ci/runFoot.ts` and the `runFoot?` field of the card view in `src/webview/protocol.ts` (PRCARD-8). Stories: running, waiting for an agent, unknown end. Reference: OLD `pullRequestRunFoot.ts` and its card stories. Self-check: ui-check
- [ ] T014 [US2] [UI:port] Add `src/vscode/ciStatusBar.ts` (OLD `pipelineStatusBar`: `CI ❌ 1 ↻ 1 ✅ 2`, coloured by the checked-out branch's runs, tooltip per PR from `ciTooltip.ts`, click runs `pickCiRun`; just right of 011's item, 026's item keeps its place; off with `ci.showInStatusBar`) and `src/vscode/runNotifications.ts` (one notification per finished run: result, tests, coverage, PR, linked work items, 021's failure cause on failure, "New personal best!" and streak with `coverage.target`; key = run id in `globalState`, written before showing; off with `ci.notifyOnFinish`); command `pickCiRun` in `src/commands/ci.ts`; wiring in `src/extension.ts`. Reference: OLD `pipelineStatusBar.ts`. Self-check: ui-check (n/a: native; test order and text).

**Checkpoint**: US1 and US2 work independently.

## Phase 5: User Story 3 - Watched-branch lanes on the timeline (P2)

**Goal**: one lane per watched branch on the sprint timeline.
**Test**: open the timeline on a sprint with a red run on the base branch: red span, merge before it in the tooltip.

- [ ] T015 [US3] [UI:port] Port OLD `DevelopRow.tsx` (TIMELINE-38) as `src/webview/components/BranchLane`, add `branchLanes` to `src/webview/timelineProtocol.ts`, render below the work rows in `src/webview/timeline/App.tsx`, and feed it from `src/views/timelinePanel.ts`: current sprint from `branchRunsStore`; a past sprint reads `branchBuilds` with its `minTime`/`maxTime` once and caches it on disk (FR-009); label "Pipelines on <repository>: <branch>" when several repositories. Stories: green, red span with merge, no runs; timeline at its own width. Reference: OLD `DevelopRow.tsx`. Self-check: ui-check

## Phase 6: Polish

- [ ] T016 Run the six Checks of plan.md on the test org (including the request log for Check 6 and SC-004) and fix what fails; update `docs/migration-inventory.md` item 3 and `specs/README.md` status; one short line per user-facing setting in the README settings table if the repo has one.

## Dependencies & Order

Setup → Foundational (T003 to T006 parallel, then T007) → US1 (T008 → T009; T010, T011 after T009) → US2 (T012, then T013 and T014) → US3 (T015, needs T007) → Polish. US2 and US3 do not need US1's UI, only T007/T012.

## Implementation Strategy

MVP is US1 (T001 to T011). Two implement chats (owner, 2026-12-03):

1. **Chat A**: Setup, Foundational and US1 (T001 to T011). T001 first, as nothing is coded before the API reads are recorded. Commit at the end.
2. **Chat B**: US2, US3 and Polish (T012 to T016). US3 only needs T007, so it shares the chat; commit US2 and US3 separately.
