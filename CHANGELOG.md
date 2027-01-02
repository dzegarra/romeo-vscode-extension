# Changelog

All notable changes to Romeo are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## Unreleased

### Added

- Release planner, **Suggestions**: a sidebar lists the problems of the plan (late dependencies, people over capacity, items that do not match their parent, Features that end too late), with numbered pins on the board. Preview each fix, then apply it, or dismiss the card.
- Release planner, **Work must end by…**: set the last day of work in the release menu. The release strip marks it, and it is kept in the new setting `romeo-azdo.planner.workEndsBy`.

### Changed

- Release planner, Capacity planner and Sprint timeline: the empty filter bar shows examples of what to type, from the work items on the board.

## 0.14.0 - 2027-01-01

### Added

- Release planner, Capacity planner and Sprint timeline, **find**: press Ctrl + F (Cmd + F on macOS) and type an id, a title or a person's name. The matches stay lit and the rest fades. Enter and Shift + Enter walk the matches and open what hides them.
- Release planner, Capacity planner and Sprint timeline, **filters**: the funnel in the same bar lights the work items by type and tags, and on the two planners also by state, badges and effort. **More filters…** adds other fields of your process, such as dates, picklists and people.
- Release planner: the new setting `romeo-azdo.planner.filterArrows` sets how the arrows of the matches are drawn while you search or filter.
- Release planner, **chain**: click a PBI or Bug to see its direct predecessors and successors, with their arrows at full strength. Its hover card lists them in date order, and a line goes to that item.
- Work item details, **Show in Release planner**: the button in Dependencies opens the planner on the item, in its release. A PBI or Bug shows its chain; a Feature or an Epic is lit on its own.

### Changed

- Search on the boards, in the sidebar and in the glossary finds the words you type in any order. On the boards, a typo finds similar words when nothing matches exactly.

## 0.13.0 (pre-release) - 2026-12-31

### Added

- Release planner, **create sprints**: while editing, click a projected sprint to create it in Azure DevOps and add it to its teams, with suggested names and dates you can change. Dropping cards on a projected sprint, or shifting a Feature into one, creates the sprints it needs first. Undo from Changes removes the new sprints nobody uses.
- Release planner, **Move to another release…**: right-click a Feature or an Epic to move it with its unstarted work. The dialog shows what moves, what stays and why before anything is written. A Feature with started work is split instead.
- Release planner, **Split into another release…**: pick which PBIs and Bugs of a Feature go to another release; they move under a linked copy or an existing item there. Moves and splits can be undone from Changes.
- Capacity planner, **compare your days off with your calendar**: run **Romeo: Connect my calendar…** and paste the private ICS link of your Google, Outlook or other calendar. Your row in Members capacity marks the days off that Azure DevOps lacks, to add or ignore. Off until you connect; the link and dates stay in VS Code's secret storage, and **Romeo: Disconnect my calendar** deletes them. See [Privacy](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/privacy.md#your-calendar).

### Fixed

- Images in work item descriptions and other rich text now load in the details panel.

## 0.12.0 - 2026-12-30

- Release workflow: publish without waiting for approval
- Spec
- 057: Tailwind v4 + baby-ui foundation and the style guard
- 057: approve the catalogue design boards (T009–T012, T016)
- Delete a feature's canvas boards once its stories exist
- 057: catalogue wrappers over baby-ui and the Catalogue page (T013–T015, T017)
- 057: sidebar and shared components on the catalogue (T018–T021)
- 057: panels on the catalogue (T022–T026)
- Docs
- Small fixes
- Fixes
- 057: rest of the shared components on baby-ui (T031–T038)
- 057: hover cards on baby-ui popover (T039–T042)
- Fix
- Select ellipsis fix
- Improvement in Capacity settings
- CapacitySettings Activity rules. Use 2 lines when the Field rule is used.
- Fix spacing in view option popovers
- Using baby-ui's popover everywhere
- Lint: limit webview files to 400 lines, functions to 250
- SharedCapacity split 1/4: shared types and constants
- SharedCapacity split 2/4: small components
- SharedCapacity split 3/4: bar, lane and person section
- SharedCapacity split 4/4: board hooks
- SharedCapacity split: lint limits apply, plan file removed
- Small visual improvements
- Remove warning of bundle size
- Board consistency: spec and plan
- 058: research phase and a new proposal on each canvas board
- Table
- Spec
- T002 (a)
- T002b: shared board axis and grid on all three boards
- T005, T006a: role 3 decisions and the board part shells
- Chat 2
- T008
- Chat 3
- Fixed now-line
- Many timeline fixes
- T013d: the same fold, Today, density and zoom controls on every board
- More fixes
- Show unassigned cards as normal section header
- Updated icons
- Fix dragging slowness
- Fix dragging cursor
- Fix to create branches from Tasks
- Fixed tests
- Spec 059
- Tasks
- Fix for OOM error when multiple test suites are run simultaneously
- 059: planner edit mode and locking (T002-T012)
- 059: locked hint and "Moved" message with Undo (T013-T017)
- 059: tinted footer instead of the amber frame in edit mode
- Completed
- Fix perf problem in Capacity Planner > By people
- Improve look of the No Activity group in the capacity planner
- Fix for bug when assigning a new person to a team sprint
- More fixes for members capacity
- Fix avatars in capacity planner
- Spec
- All works
- Tests fixed
- Fix windows test

## 0.11.4 (pre-release) - 2026-12-19

- Capacity planner performance
- Browser tests: grey text anti-aliasing, 10-pixel slack on tab baselines

## 0.11.3 (pre-release) - 2026-12-18

- Stop the saved copy from leaking old cache blobs.

## 0.11.2 (pre-release) - 2026-12-18

### Fixed

- Typos and wording in the README.

## 0.11.1 (pre-release) - 2026-12-18

### Changed

- README: a new overview of the main features, new screenshots (sidebar, details, timeline, structure, release and capacity planners, glossary) and links to the Team rules, People and capacity, and Usage and limits guides.

## 0.11.0 (pre-release) - 2026-12-18

### Added

- **Romeo: Convert team capacity between hours and days**: converts each person's capacity per day on every activity, and the Remaining Work of the Tasks, in the picked teams' current and future sprints, then switches the project's time unit. One confirm, with a details list; Undo from the planner's Changes.
- Pull request review events: on your PRs, new reviewer comments, a changed count of open comments, and "waiting for the reviewers"; on PRs you review, new commits, replies and resolved threads. Shown on cards, in the status bar and as notifications.
- Snooze the alerts and warnings that team rules raise on work items and pull requests, for a few hours or days.
- Glossary panel for rules: work item types with their states, state categories and fields, and the teams, each with copy buttons for what a setting accepts.
- `romeo-azdo.rules.alertOwner`: who a rule alert is addressed to.
- Capacity planner: Activity and people rows fold (remembered), teams in the first column By team, and the view opens scrolled to today.

### Changed

- Right-click menus of work items and pull requests are shorter: frequent actions on top, the rest in native submenus.
- Pull requests waiting on their reviewers are no longer counted as "to unblock".

### Fixed

- Cards duplicated or listed in the sidebar for tasks planned on other sprints.
- Several Capacity planner fixes: adding a person to a team sprint, days off calendar and copying past days off, and rounding after a unit conversion.

## 0.9.0 (pre-release) - 2026-12-13

### Added

- **Romeo: Show teams, areas and iterations**: a read-only panel with Iterations and Areas tabs showing which team follows which sprint and owns which area, hints for set-up gaps, and links to the Azure DevOps settings pages.
- Capacity planner, **Members capacity** view: each person's hours per day per activity in every team sprint, edited on bars, with each day's total stacked by activity against a daily target. **Apply** lists the exact edits and writes them to the teams' Capacity tabs; days off are read across teams and entered as date ranges. Hold a key (`romeo-azdo.planner.repeatModifier`) to repeat a change on the person's other teams.
- `romeo-azdo.planner.activityCapacity`: a person's hours per activity are a guide (`total`, the default) or a limit (`perActivity`).
- Capacity units: count Remaining Work and capacity in hours or days, and name the estimate unit, in the project's capacity settings; the daily target follows the time unit.
- Capacity breakdown: a card on each meter, skill bar and By person piece showing how the capacity is worked out, and a "How capacity is counted" summary in the header.
- `romeo-azdo.cards.ungrouped`: list the Work tab's cards in one list, with no sprint cards.

### Changed

- A person's own days off always come out of their capacity; `romeo-azdo.planner.daysOffInMeters` is gone.
- Overlapping sprints: the Planner and Capacity views keep the same sprint every time and warn about the overlap, and sprints with the same name are labelled with enough of their path to tell them apart ("Release 1 / Sprint 6").

## 0.7.0 (pre-release) - 2026-12-08

### Added

- **Romeo: Open the release planner**: a release across your teams on a days axis, one lane per team snapping to its own sprints, with dependency arrows. Drag PBIs and Features between sprints, drop a PBI onto a Feature, pick several cards and move them together, with Changes and Undo. Feature and Epic dates can follow their PBIs (`romeo-azdo.planner.dateFields`). See the [Release planner guide](docs/guide/release-planner.md) (settings `romeo-azdo.planner.*`).
- Release planner links: draw, change and delete dependency, Related and duplicate links between cards.
- **Romeo: Open the capacity planner** and the People layout: each person's load per sprint, how the project counts capacity, task hours against capacity, skills, pools and warnings, assigning PBIs to people and editing an estimate on the card.
- `romeo-azdo.states.categories`: make a work item state count as another category in Romeo only, for example a bug in Ready-to-test counted as done.
- **Romeo: Show Azure DevOps usage**: a report of cost against the 200 TSTU limit, requests per feature across all windows, failures, throttling and the disk cache. See [Usage and limits](docs/guide/usage-and-limits.md).
- Request log: sizes, cache hits and the feature that asked; the opt-in `romeo-azdo.diagnostics.logBodies` also logs bodies.

### Changed

- Work items: one track per open pull request instead of the stations, and the next step is the most urgent action across its pull requests and its state. The Details panel drops its Track section.
- All views share one copy of the work items, saved on disk and drawn at once at the next start; each refresh asks only what changed, and VS Code windows share one fetch and the pause after throttling.
- Faster sidebar with long lists, and fixes to the sidebar, team colours and logs.

## 0.5.1 (pre-release) - 2026-12-05

### Changed

- Work tab: a sprint you open on its own drops its cards in from above, one after another; a bulk expand drops them together, and with reduced motion they only fade in.
- Branch areas: each CI run now shows its coverage and the cause of its failure.
- Glossary: lists the team names you follow, for `romeo-azdo.teams.colors`.

## 0.5.0 (pre-release) - 2026-12-05

### Added

- CI and coverage: at the top of the sidebar, an area per watched branch (the base branch first, then `romeo-azdo.ci.watchedBranches`) with its runs, an alert when it breaks and **Show What Broke the Base Branch**; a CI status bar item, the run going on pull request cards, a notification when a run of your pull requests finishes, and a lane per watched branch on the Sprint timeline (settings `romeo-azdo.ci.*`).
- Team rules, all off by default: alerts on work items (open tasks when finished, no tasks when started, duplicates, required fields, tag groups, branches and pull requests not linked, and more) and on your pull requests (reviewers, description, linked work item, files changed, title pattern, required changes, auto-complete options, open too long). An alerts banner, the activity bar badge, a status bar item and **Fix a broken team rule…** (settings `romeo-azdo.rules.*`).
- Branch and pull request names: templates with your own placeholders picked from lists (`romeo-azdo.naming.*`, `romeo-azdo.pullRequests.titleTemplate`), a pull request description from the commits and a live check of the name pattern.
- Worktrees: **Open in worktree** and **Remove worktree** from the menus, a Checkout mode that can open a worktree (`romeo-azdo.checkout.mode`), a Worktrees view that finds leftover worktrees, **Clean up worktrees…** and a status bar item (settings `romeo-azdo.worktrees.*`).
- **Fill field value…**: fills a work item field from a package's latest version, a pipeline's build number or a command, offered after a state change, and can clear a value left on a reopened item (setting `romeo-azdo.fill.fields`).
- **Romeo: Open glossary**: a panel with each type's fields (form label next to reference name), types and states, board columns, tags and values, with a search; click a name to copy it for your settings.
- Work tab lanes: each sprint is a lane in its team's colour, with a two-line header (your cards at rest, the sprint's dates and progress on hover), a boxed fold button and "N cards hidden" when folded.

### Changed

- The Normal/Compact switch is replaced by Collapse and Expand buttons that fold one level at a time: tasks, then cards, then sprints.
- New logo and activity bar icon.
- Colours follow the VS Code theme again.

## 0.3.0 (pre-release) - 2026-12-03

### Added

- One context menu on every work item and pull request, in the sidebar, the timeline and Details: open in Details, the Sprint timeline or Azure DevOps, copy the ID and title, change the state, assign to someone, add a task, link to a pull request or a work item, check out, pull, rebase and open the last CI run.
- Hover cards on work item IDs and avatars: the dependency chain with sprints and team badges, and a person's card with their vote and role.
- Work tab: filters by state, pull request, priority, waiting and duplicates, cards sorted by state and priority, Expand all / Collapse all tasks, and "working on" cards from your branch, worktrees and linked pull requests (settings `romeo-azdo.workingOn.*`).
- PRs tab: a "Next" line on your pull requests, a note with Restart merge when the source is behind, Retarget when the target branch was merged or deleted, a review clock in working time, review notes, Reviewed and Completed periods, Show drafts, and a layout switch for each box.
- Pull request cards list every linked work item, show size, tests, coverage and CI failures, and mark the pull request of the branch you have checked out.
- Sprint timeline: two-line rows, pull requests to review, merged sprints with an Iterations picker, days off of past sprints and a row that flashes when you jump to it.
- New settings for team colours, sleeping cards, the priority field, coverage thresholds, review periods, optional reviews, drafts, merged sprints, reviews on the timeline and confetti.
- Request log in the Output panel (**Romeo: Show the request log**, setting `romeo-azdo.diagnostics.logRequests`).

### Changed

- The sidebar and its cards look as in the earlier Romeo: tabs with a sliding underline, the old palette and fonts.
- Pull request data stays fresher: comments and policy results are read again when they change, and every 10 minutes while the PRs tab is shown.
- The sprint progress uses Azure DevOps Analytics when it is allowed, and falls back to work item queries otherwise.

## 0.1.1 (pre-release) - 2026-11-30

### Changed

- The display name is now "Romeo: Boards & Pull Requests". The extension id `dzegarra.romeo-azdo`, settings and commands do not change.
- Install from Open VSX, or in VS Code from a VSIX file (see the README).

## 0.1.0 (pre-release) - 2026-11-30

Published on Open VSX.

First public pre-release.

### Added

- Sidebar with your sprint work from your teams' current sprints, with tasks, parents and dependencies, and a "Now" tab with the pull requests to review, the ones that are stuck and the branches to clean up.
- Work item details in an editor tab: fields, tasks, dependencies, branches and activity. Move a state or add a task.
- Branches and pull requests: create a branch from a work item, then create, publish, complete, review and vote on pull requests.
- Sprint timeline with state bars, pull request phases and CI marks, and a Whole team mode with your teammates' work and days off.
- Status bar entry with the work items of the branch you have checked out.
- Works with Basic, Agile, Scrum, CMMI and inherited processes, reading the types and states of your organization.
- Microsoft sign-in through VS Code, with a personal access token as an option for organizations where it is not possible. Tokens are kept in VS Code's secret storage.
- Dark and light themes.
- All commands are under the "Romeo" category in the Command Palette.
- Sign out deletes the personal access token stored for the current organization. The Microsoft session stays in VS Code.
- New setting `romeo-azdo.resolvedCountsAsDone` (off by default): when on, items in a Resolved state category count as done in the sprint progress, the timeline, Whole team and the dependencies. By default only Completed counts as done.
- No telemetry. Romeo talks only to Azure DevOps.

### Known limits

- Overriding the colour of a work item state is not supported yet. The timeline and the sidebar use the default colours.
- The number of requests Romeo sends for each feature has not been measured against its target yet, for example a cold load of the sidebar, the first Whole team load and photos after a reload. Use **Romeo: Show Azure DevOps usage** to see what was sent.
- Microsoft sign-in has not been tested in VSCodium and other editors that install from Open VSX. If it fails there, use a personal access token.
- A vote on a draft pull request is refused by Azure DevOps. Romeo tells you so: publish the pull request first.
