# Implementation Plan: CI and coverage

**Branch**: `main` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Summary

Port OLD's CI (OLD = `vscode-azdo-workitems`): watched-branch areas at the top of the sidebar with the break alert (status bar item, modal, siren, activity bar badge), PR run following (card foot, CI status bar item, finish notification with personal best and streak), and the watched-branch timeline lanes. Pure decisions go to `src/core/ci/` and `src/core/branches/` with OLD's tests; reads go through new build and commit endpoints on 006's shared fetch; PR runs ride 019b's project builds read. "Develop" names become "branch" names (FR-001, FR-003).

## Technical Context

Only what this feature adds to docs/architecture.md:

- **Dependencies**: none new. The siren is synthesized with Web Audio in the webview (OLD `fun/sounds.ts` `alarm` notes), no audio file.
- **Storage**: `globalState` (all windows): "modal shown" per break, "notified" per finished PR run, coverage records (FR-012). Disk cache (006/FR-005): finished runs of past sprints and the merges of a finished run.
- **Performance Goals** (FR-007 to FR-009, SC-004): per watched branch, 1 runs read a minute, +1 timeline read a minute while one of its runs is going, +1 commits read per new finished run. PR runs: 0 extra while idle (019b's project read every `idlePollIntervalSeconds`), 1 `buildIds` read per `pollIntervalSeconds` while one is going, 1 succeeded-runs read per pipeline an hour (expected end), side reads (manual and post-merge runs, `branchRunsHours`) every 2 min while going and 115 s idle as OLD. Shared by windows through `SharedFetch`.
- **Scale**: up to about 5 repositories × 3 watched branches; 100 runs per branch over 14 days.

## Constitution Check

- I: no "develop", no branch or pipeline name in code (FR-001, FR-003); merge PR id read from the squash message only when it has that form.
- II: a branch whose runs or commits fail to read has no area, lane or badge count; a pipeline silent 14 days or ignored never breaks; only a success of the same pipeline clears.
- III: no Azure DevOps write. "Hide branch status" writes a VS Code setting on a click.
- IV: cost above; no read when the alert, the areas and the lanes are all off; finished runs and merges cached.
- V: FR-006: T1 verifies the branch-runs, `buildIds`, succeeded-runs, manual/push runs and commits reads on the test org and records API-BLD-9 to 12 and API-GIT-9 before any code.
- VI: health, break, merges, timing, worst run, tooltip, status bar order, poll delays, coverage records and watched-repository resolution are pure, with OLD's tests on recorded data of the four projects.
- IX UI: faithful ports, no canvas round (FR-010); tokens only; native status bar, modal and badge.

**Gate**: passes.

## Project Structure

```text
src/azdo/endpoints/builds.ts   # + branchBuilds (API-BLD-9), buildsByIds (-10), succeededPrBuilds (-11), manualBuilds/pushBuilds (-12)
src/azdo/endpoints/git.ts      # + branchCommits between two dates, paged (API-GIT-9)
src/core/ci/                   # OLD src/ci pure parts, each with *.test.ts
  pipelines.ts runsPolling.ts activeRuns.ts worstRun.ts ciTooltip.ts coverageRecords.ts runFoot.ts
src/core/branches/             # OLD src/branches pure parts, renamed
  branchHealth.ts (baseBranchHealth) branchMerges.ts (baseBranchMerges) branchStatus.ts (developStatus)
  branchAlert.ts (decisions of baseBranchAlert) watched.ts (new: FR-014, FR-015)
src/core/statusBar/order.ts    # OLD statusBarOrder
src/store/branchRunsStore.ts   # OLD store/developRuns + pipelineWatcher, per watched repository × branch
src/store/prRunsStore.ts       # OLD pullRequestRunsSync + RunsPoller + activeRuns loader, on pullRequestStore
src/vscode/watchedRepos.ts     # folders → Azure Repos repositories of the connected project (gitRemotes)
src/vscode/branchAlert.ts      # modal, break status bar item
src/vscode/ciStatusBar.ts      # OLD pipelineStatusBar
src/vscode/activityBadge.ts    # one badge, counts by source (024 now, 028 later)
src/vscode/runNotifications.ts # finish notification, personal best, streak
src/vscode/coverageRecordsStore.ts, settings.ts
src/commands/ci.ts             # Show What Broke…, Pick CI Run, Hide Branch Status, open run
src/views/myWorkView.ts, timelinePanel.ts; src/webview/protocol.ts, timelineProtocol.ts
src/webview/components/        # BranchStatus (+ BranchRunList, BranchRunRow, BranchRunCard, RunPerson), MergeBadges,
                               # RunTimesChart, RunTimeBar, BranchLane; PullRequestCard run foot
src/webview/myWork/App.tsx, siren.ts; src/webview/timeline/App.tsx
src/extension.ts, package.json # wiring, settings, commands, menus
```

**Structure Decision**: OLD's split (pure / store / VS Code / webview) in the new layout. Base-branch logic sits in `core/branches` beside 007's branch modules; run logic in `core/ci` beside 021's `failure.ts`.

**UI**:

| Component / screen                    | Path | Reference                                           | States                                                                          |
| ------------------------------------- | ---- | --------------------------------------------------- | ------------------------------------------------------------------------------- |
| BranchStatus area (+ list, row, card) | port | OLD `DevelopStatus`, `DevelopRun*`, `DevelopPerson` | calm, running, broken, broken by me, fixed, unfolded, stacked, two repositories |
| MergeBadges                           | port | OLD `MergeBadges`                                   | mine (amber), others, none                                                      |
| RunTimesChart, RunTimeBar             | port | OLD shared components                               | no runs, failures, coverage                                                     |
| PullRequestCard run foot              | port | OLD `pullRequestRunFoot.ts` (PRCARD-8)              | running, waiting for an agent, unknown end                                      |
| BranchLane (timeline)                 | port | OLD `DevelopRow.tsx` (TIMELINE-38)                  | green, red span with merge, no runs                                             |
| Break item, CI item, modal, badge     | port | OLD `baseBranchAlert.ts`, `pipelineStatusBar.ts`    | one broken, several (+N), hidden by setting                                     |

## Decisions

- **Badge carrier (FR-013)**: the Worktrees view's `TreeView.badge`; it exists from activation, and the badge only matters when a repository is open, which is also the view's `when`. T1 checks on VS Code 1.95 that a collapsed view's badge reaches the activity bar; if not, a one-line native view "Branch status" carries it. Rejected a new view by default: clutter. `activityBadge.ts` sums counts by source so 028 adds its own.
- **Watched repositories (FR-015)**: `watchedRepos.ts` walks `workspaceFolders` in order, takes each folder's git repository as `gitRemotes` does for the first, keeps remotes of the connected org and project (007's parser), dedupes by repository (first folder's settings win). Id and default branch from 007's repository read (API-GIT-1). Settings read with `getConfiguration("romeo-azdo", folder.uri)`; package.json marks `ci.baseBranch`, `ci.watchedBranches`, `ci.showBranchStatus` `resource` scope.
- **Branch runs (FR-007)**: `branchBuilds(repositoryId, refs/heads/<b>, minTime = now − 14 d, $top 100)` once a minute per branch through `SharedFetch`, keyed by org/project/repository/branch. An empty answer (branch absent or no runs) → no area (scenario 2): no refs read. The expected end of a branch run is the median of its pipeline's last succeeded runs in the same answer.
- **Running step**: build timeline (API-BLD-5), at most once a minute per going run (OLD `STEP_TTL_MS`), for branch and PR runs alike.
- **Merges**: OLD `getBranchCommits` between the previous and this run's queue times, read once per finished run and cached on disk by run id; "Merged PR n" parsed per FR-003.
- **PR runs (FR-008)**: OLD `PullRequestRunsSync` on 019b: the idle read _is_ pullRequestStore's project builds read (API-BLD-8), so no second read; while a run is going, `buildsByIds` in chunks every `pollIntervalSeconds`. Usual duration per pipeline from `succeededPrBuilds`, cached 60 min (OLD `USUAL_TTL_MS`). Manual and post-merge runs from OLD's manual/push reads when `branchRunsHours` > 0.
- **Once only**: modal key = repository + branch + first failed run id of the break; notification key = run id; both in `globalState`, written before showing, so a second window skips (SC-002, SC-003).
- **Areas in every tab**: the sidebar `App` renders the areas above the tab content, so one instance serves all tabs; fold state per repository + branch in webview state. Hidden with `showBranchStatus` off; Hide writes it at the Global target and shows a message naming the setting (FR-016).
- **Siren**: OLD `alarm` notes ported to `webview/myWork/siren.ts`; plays while the view is visible, a branch is broken and `baseBranchAlarmSound` is on; stops on fix or hide.
- **Status bar**: OLD `statusBarOrder`: break item leftmost priority; CI item just right of 011's item, 026's worktree item keeps its place.
- **Timeline lanes (FR-009)**: the controller takes runs and merges from `branchRunsStore` for the current sprint; a past sprint reads `branchBuilds` with its `minTime`/`maxTime` once and caches it on disk.
- **Coverage records (FR-012)**: OLD `coverageRecords.ts` as is (last 100 PRs, re-run replaces), fed by 021's coverage values; streak only with `coverage.target`.

## Data

```ts
// src/core/ci/pipelines.ts (OLD BuildRun, kept)
interface Run {
  id: number;
  pipeline: { id: number; name: string };
  branch: string;
  reason: string;
  status: string;
  result?: string;
  queueTime: string;
  startTime?: string;
  finishTime?: string;
  requestedFor?: { id: string; displayName: string };
  sourceVersion?: string;
  webUrl: string;
}
// src/core/branches/watched.ts (new)
interface WatchedBranch {
  repository: { id: string; name: string };
  branch: string;
  isBase: boolean;
}
// src/core/branches/branchHealth.ts (OLD shape): per pipeline last finished, break { firstFailed, mergedBefore? }, going, fixedAt
// src/core/ci/coverageRecords.ts (OLD): { perPr: { prId, runId, pct }[]; best?: number; previousBest?: number }
```

## Messages

- Host → sidebar: `branchAreas { areas: BranchAreaView[], showRepositoryNames, siren: boolean }`; PR card view gains `runFoot?`.
- Sidebar → host: `openRun { url }`, `showWhatBroke { repositoryId, branch }`, `hideBranchStatus`.
- Host → timeline: `branchLanes { lanes: BranchLaneView[] }`.
- Commands: `romeo-azdo.showWhatBrokeBaseBranch`, `romeo-azdo.pickCiRun`, `romeo-azdo.hideBranchStatus`.
- Settings: FR-002's list, `ci.watchedBranches` (FR-014), `ci.showBranchStatus` (FR-016).

## Checks

1. Agile: fail the default-branch pipeline: red area, one modal, break item names the PR, badge 1; reload: no second modal.
2. Green run: area "Fixed by run …" for 10 min; item and badge clear.
3. `release/2.0` in `ci.watchedBranches`: second area, lane and badge count; a branch with no run or absent from the repository: an area "No runs yet" only (no lane, no badge).
4. Multi-root with two repositories: an area set per repository under its name; Hide branch status hides all, alert stays.
5. Push to a PR with a build policy: card foot step, `CI ↻ 1`, one finish notification with tests, coverage, personal best.
6. Request log, idle with sidebar hidden: 1 runs read a minute per watched branch + 019b's PR read only.
