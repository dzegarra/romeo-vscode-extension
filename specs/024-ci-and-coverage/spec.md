# Feature Specification: CI and coverage

**Feature Branch**: `main`

**Created**: 2026-12-03

**Status**: Draft

**Input**: "spec 024": migration spec 024 (specs/README.md), port first. Needs 018, 019, 019b (keyed freshness), 021 (failure cause, tests and coverage on PR cards: already built). Owner's answers (2026-12-03): the CI status bar item, run-finished notifications and run polling are in this spec; the base-branch alert keeps everything the old one had, siren included; the areas sit at the top of every sidebar tab; personal best and streak are in; +1 on the activity bar badge per broken watched branch; more branches to watch by setting (e.g. a release branch); in a multi-root workspace, one set of areas per Azure DevOps repository, with folder-scoped settings.

## Old files (port source)

Old project `vscode-azdo-workitems`, README "CI pipelines", "When develop is broken", "The develop area", settings "CI & Coverage"; rules DEVELOP-\*, BASE-CI-\*, PRCARD-8, TIMELINE-38 (the behaviour this spec keeps unless listed below):

- `src/ci/`: `pipelines.ts`, `runsPolling.ts`, `pipelineWatcher.ts`, `activeRuns.ts`, `pullRequestRunsSync.ts`, `runDetails.ts`, `runDetailsLoader.ts`, `worstRun.ts`, `ciTooltip.ts`, `coverage.ts`, `coverageRecords.ts`, `coverageRecordsStore.ts`, `failureLog.ts` (021 ported the failure part).
- `src/branches/`: `developStatus.ts`, `baseBranchHealth.ts`, `baseBranchMerges.ts`, `baseBranchAlert.ts`; `src/store/developRuns.ts`.
- `src/pullRequests/pullRequestRunFoot.ts`: the run going (PRCARD-8).
- `src/views/statusbar/pipelineStatusBar.ts`, `statusBarOrder.ts`.
- Webview: `DevelopStatus`, `DevelopRunList`, `DevelopRunRow`, `DevelopRunCard`, `DevelopPerson`, `MergeBadges`, `developTones.ts`, `Develop.module.css`; shared `RunTimesChart`, `RunTimeBar`, `CoverageBadge` (021 has it); timeline `DevelopRow.tsx`.
- Tests to port: the `.test.ts(x)` beside each file above.

Not brought over: the green streak (Fun, left out); `buildNotes*`, `integrationBuild.ts` (025 or out); the Summary view and its rows (FR-013 keeps the badge).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Watched-branch areas and alert (Priority: P1)

At the top of every sidebar tab, one old develop area per watched branch of each watched repository (FR-015; repositories in workspace folder order, each headed by its name when there are several; in each, the base branch first, then FR-014's, in their order) shows that branch: calm, running (step, expected end, progress bar), broken, or fixed for 10 minutes; the RunTimesChart of the last runs with the newest coverage; unfolded, the run going, the one waiting, the last 15 by day, each with its merges (MergeBadges, the user's in amber), who started it, its wait and run bar. When one breaks: the red status bar item first on the left (one item; several broken: the first named, "+N"), +1 on the activity bar badge, a modal once per break of each branch ("Your merge broke …" when it was the user's PR), the red breathing area, the siren while the sidebar is open, and **Show What Broke the Base Branch**.

**Why this priority**: a broken base branch (or release branch) blocks the whole team; it is the main gap of item 3 of docs/migration-inventory.md.

**Independent Test**: on the test org, make a pipeline on the default branch fail: the area turns red, the modal shows once, the item names the PR, the badge shows 1; a green run clears them and the area says "Fixed by run …" for 10 minutes.

**Acceptance Scenarios**:

1. **Given** a reload or a second window during the same break, **Then** the modal does not show again; a new break after a green run shows it.
2. **Given** a watched branch with no runs, or not in the repository, **Then** it has no area, item or badge count.
3. **Given** `release/2.0` added to `ci.watchedBranches`, **Then** a second area for it appears below the base branch's, with its own alert, badge count and lane.
4. **Given** a multi-root workspace with two folders on repositories of the connected project, **Then** each has its base-branch area under its repository's name; `release/2.0` set for the workspace shows only under the repository that has that branch.
5. **Given** Hide branch status in an area's menu, **Then** every area disappears from every tab, a message says how to bring them back, and the alert, status bar item and badge stay (FR-016).

---

### User Story 2 - CI runs of the user's PRs (Priority: P1)

The runs of the user's PRs (and of the PRs of their work items) are followed: a PR card's foot shows the run going (step, elapsed, expected end, as PRCARD-8); the old **CI status bar item** (`CI ❌ 1 ↻ 1 ✅ 2`, coloured by the checked-out branch's runs, tooltip per PR, click to pick a run); one notification when a run finishes (result, tests and coverage, PR, linked work items), with the user's coverage **personal best** and **streak** of PRs at or above the target when the run sets or extends them ("New personal best!"). Runs after the merge of the user's PRs and manual runs on their branches in the last 24 h count too, as in the old project.

**Independent Test**: push to a PR with a build policy: the card foot shows the step going and the item shows `↻ 1`; when it ends, one notification with the result and the item turns green or red.

**Acceptance Scenarios**:

1. **Given** no run queued or running, **Then** only the idle look for new runs is made (FR-008).
2. **Given** a failed run, **Then** the notification says why (021's failure cause).

---

### User Story 3 - Watched-branch lanes on the timeline (Priority: P2)

One lane per watched branch of each watched repository ("Pipelines on <repository>: <branch>" when there are several repositories), the old timeline row "Pipelines on <branch>": green and red spans of its runs over the sprint days, a tick per merged PR and the PR merged before each red span (TIMELINE-38), below the work rows.

**Independent Test**: open the timeline on a sprint with a red run on the base branch: a red span with the merge before it named in its tooltip.

### Edge Cases

- A watched branch's runs or commits could not be read: its area, lane and badge count are not shown (unknown means silent).
- A pipeline with no run on that branch for 14 days, or listed in the ignore setting: never breaks the branch.
- Only a success of the same pipeline clears a break (not a running, re-run or canceled run).
- A workspace folder whose repository is not on Azure DevOps, or is in another project than the connected one: no area (connecting to several projects is out of this spec).
- Two folders on the same repository (a worktree, a second clone): one set of areas for that repository.

## Requirements _(mandatory)_

### What changes from the old project

- **FR-001**: A repository's base branch is `romeo-azdo.ci.baseBranch` when set for its folder; else its default branch (API-GIT-1). Never "develop" in the code (constitution I).
- **FR-002**: Settings and commands take the `romeo-azdo.` prefix: `ci.baseBranchAlert` (on), `ci.baseBranchIgnoredPipelines` (none), `ci.baseBranchAlarmSound` (on), each for every watched branch; `ci.showInStatusBar` (on), `ci.notifyOnFinish` (on), `ci.pollIntervalSeconds` (15), `ci.idlePollIntervalSeconds` (60, 0 off), `ci.branchRunsHours` (24, 0 off). Coverage colours use 021's `coverage.*` (no colour when unset).
- **FR-003**: Text says "the base branch" or the branch's name, never "develop"; "Merged PR n" is read from the squash commit only when the message has that form, else no merge is named (a team convention, not a rule).
- **FR-004**: Coverage, tests and failure cause reuse 021's reads and modules; this spec adds none of its own for PR runs.
- **FR-005**: Decisions (health, break, merges between runs, run timing, worst run, tooltip text, status bar order) are pure modules with the old tests (constitution VI).
- **FR-006**: The calls the old project used for base-branch runs (builds of a branch, all reasons), a run's current step (API-BLD-5) and the commits of the base branch are verified on the test organization before the code, and recorded as API ids.

### Request cost

- **FR-007**: Per watched branch of each watched repository: one read a minute of its recent runs while the alert, the areas or the lanes are on (all three off: no read at all); while one of its runs is going, one more a minute for its step; one commits read per new run (the merges). Finished runs and their merges are cached (they cannot change).
- **FR-008**: PR runs: while a run is queued or running, only those runs every `pollIntervalSeconds`; otherwise one project-wide read of PR builds (API-BLD-8) every `idlePollIntervalSeconds`. Through 019b's keyed freshness, shared with the sidebar (no second read of the same runs).
- **FR-009**: The timeline lanes reuse the runs and merges held; a past sprint reads them once and caches them.

### UI

- **FR-010**: Faithful ports, no canvas round: DevelopStatus and its parts, RunTimesChart, RunTimeBar, MergeBadges, the run foot and DevelopRow. Stories: calm, running, broken, broken by me, fixed, unfolded, two areas stacked, two repositories; foot running and waiting for an agent; lane with a red span. Both themes, 300 px (the timeline at its own width).
- **FR-011**: The status bar items are native: the break item first on the left, the CI item beside 011's item, ordered as the old `statusBarOrder`.
- **FR-012**: Personal best and streak (owner, 2026-12-03): kept per machine from the latest successful run of each of the user's PRs (a re-run replaces that PR's value), as `coverageRecords`; the streak needs `coverage.target`, so with no target only the personal best is said. No request: they reuse the coverage already read (FR-004).
- **FR-013**: Activity bar badge (owner, 2026-12-03): +1 per broken watched branch, tooltip naming them, shown from startup with the sidebar never opened. VS Code takes the activity bar badge from a view of the container, and a webview view has none until it is opened (the reason the old Summary view existed), so a native view of the container carries it; the plan picks which (026's Worktrees view or a small one). Off with `ci.baseBranchAlert`; 028 may add its own counts to the same badge.
- **FR-014**: `romeo-azdo.ci.watchedBranches` (owner, 2026-12-03): branch names watched besides the base branch (empty by default; the base branch itself, if listed, is ignored). Each gets the base branch's area, alert, badge count and lane. A branch with no run (or absent from the repository) still shows its area with "No runs yet", and nothing else (owner, 2026-12-10). Committed in a repository's `.vscode/settings.json`, a team shares it during a release.
- **FR-015**: Watched repositories (owner, 2026-12-03): every workspace folder whose git remote is a repository of the connected organization and project (001, 007), not only the first folder. `ci.baseBranch` and `ci.watchedBranches` are folder-scoped (VS Code resource scope): a folder's value applies to its repository; a workspace or user value applies to every repository, and a branch shows only where it exists. No repository name is written in a setting. The alert, modal, status bar item and badge name the repository with the branch when there are several ("web: release/2.0 broken").
- **FR-016**: Hiding the areas (owner, 2026-12-03): `romeo-azdo.ci.showBranchStatus` (on) shows or hides the areas in the sidebar, in every tab, for every repository. **Hide branch status** in an area's right-click menu (017) turns it off, user-wide, and a message names the setting to turn it back on. It does not touch the alert, the status bar item, the badge or the timeline lanes: `ci.baseBranchAlert` turns those off (the lanes stay while either is on). Folder-scoped like FR-015, so one repository's areas can be hidden alone.

### Key Entities

- **Run**: pipeline, branch, reason, state and result, queue, start and finish times, who started it, current step, tests and coverage when known.
- **Branch health** (per watched repository and branch): per pipeline the last finished run, the break (first failure after the last green, what broke it), the run going, the fix.
- **Coverage records**: per PR its latest successful run and percent (last 100 PRs), the best and the one before it.
- **Base merge**: PR id, merge commit, time; the PRs between two runs of a pipeline.

## Success Criteria _(mandatory)_

- **SC-001**: A break of a watched branch shows in its area, the status bar, the badge and the modal within one poll (about a minute) of the run's end.
- **SC-002**: The modal shows exactly once per break of each branch across reloads and windows.
- **SC-003**: A finished run of the user's PR is notified within one poll interval, once.
- **SC-004**: With nothing running and the sidebar hidden, the feature costs at most one read a minute per watched branch, across all watched repositories, plus one for PR runs (request log).
- **SC-005**: The old tests pass, ported, on recorded data of the test org's four projects.

## Assumptions

- The "once per break" mark and the coverage records are kept in the extension's global state, shared by all windows.
- The siren plays from the sidebar webview, so only while it is open and visible, and respects the setting.
- The test org has a pipeline on a default branch that can be made to fail; one is added if not.
