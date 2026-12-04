# Sidebar migration inventory

What the old project's sidebar (`vscode-azdo-workitems`, `src/views/sidebar/` and `src/webview-shared/`) has that this one lacks, for the six features the owner asked for on 2026-11-30. Port classes are the ones of [design-system.md](design-system.md#old-project-port-source). "Have" means this project already has an equal piece.

## 1. Choose teams

| Piece                                                               | Status                                                                                                                                             |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Followed teams per org/project (`romeo-azdo.teams.followed`)        | Have (003/FR-002)                                                                                                                                  |
| Picker (`romeo-azdo.chooseTeams`, `src/commands/teams.ts`)          | Have                                                                                                                                               |
| The picker in the sidebar's title bar (old: an `organization` icon) | **Missing**. Today it shows only in the empty states (`core/myWork/viewModel.ts`) and the Command Palette. One `view/title` entry in package.json. |

The old project worked the same way: it read each team's own sprints (`teamsettings/iterations?$timeframe=current`) and merged them by path.

## 2. Parallel sprints: SprintStrip + sprint header

| Piece                                 | Old                                          | Here                                                                      |
| ------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------- |
| One strip for one sprint at a time    | SprintTitle (all sprints merged)             | `SprintStrip`: the current sprint that ends first, "· M with other dates" |
| Per-sprint header with state progress | Iteration header in WorkTab                  | `SprintGroupHeader` + `Progress` (done / in progress / total)             |
| Switch between sprints                | SprintSwitch (port and generalize)           | none in the sidebar (`IterationPicker` is the timeline's)                 |
| Teams of a sprint                     | SprintTeams, TeamBadge (port and generalize) | text in the header subtitle                                               |

Dropped (owner, 2026-12-03): no spec 023. The sprint headers with state progress (019), the strip's removal (021) and the timeline's merged sprints and iteration picker (022) cover it; no time bar in the header. SprintSwitch goes with the Track board (027).

## 3. Base-branch status (old DevelopStatus)

| Piece                                                                       | Class               |
| --------------------------------------------------------------------------- | ------------------- |
| DevelopStatus, DevelopRunList, DevelopRunRow, DevelopRunCard, DevelopPerson | Port and generalize |
| RunTimesChart, RunTimeBar                                                   | Port as-is          |
| CoverageBadge                                                               | Port as-is          |
| MergeBadges                                                                 | Port and generalize |

Generalize: the branch name comes from a setting. With no setting, it is the repository's default branch (`defaultBranch` of the Git repository). Which pipeline runs on it and the coverage thresholds come from settings or the runs. It belongs to the phase-three "CI and coverage" spec (base-branch alert, timeline lane).

**Status**: built in spec 024 (areas, alert, PR run foot, CI status bar, notifications, timeline lanes); live checks on the test org pending.

## 4. Shared context menus

| Piece                                                   | Old                                                    | Here                                                                       |
| ------------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------- |
| Target model                                            | `shared/contextMenu.ts`: workItem, pullRequest, branch | `src/webview/contextMenu.ts`: workItem, pullRequest                        |
| Entry catalogue                                         | `actions/actionCatalog.ts` (one list, every view)      | entries in package.json, `when` on `webviewId == 'romeo-azdo.myWork'` only |
| Views with menus                                        | sidebar, Track board, Details, planner                 | sidebar only (Details, timeline: none)                                     |
| Task rows, branch rows, linked items, PR rows in a card | yes                                                    | **Missing**                                                                |

A spec of its own: port the old target model and catalogue, generalized (types from the process), for every webview.

## 5. Only PRs where I am a required reviewer

The data is there: each review says `required` (`core/reviews/reviews.ts`), and required reviews are sorted first. Missing: a toggle in the PRs tab (`[UI:variant]` of `FilterChip` or `ScopeToggle`) and the old divider between required and optional reviews. Small: it can go with item 6.

## 6. Work item and PR cards

This project rebuilt both cards (`WorkItemCard`, `PullRequestCard`). Under the port-first rule ([design-system.md](design-system.md#old-project-port-source)), the card spec ports the old cards (WorkItemCard, WorkCard, PullRequestCard, cardParts, cardModels) and generalizes them, rather than adding their content to the rebuilt ones. The tables below list what the port brings that this project lacks.

### Work item card

| Old element                                                                                                                                | Here                               | Class                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------- | ----------------------------------------------------------- |
| Type, id, state colour (RefBadge, TypeTag, WorkId)                                                                                         | `TypeMarker`, `StateMarker`, `#id` | Have                                                        |
| Parent line                                                                                                                                | breadcrumb                         | Have                                                        |
| Tasks bar and task rows (TasksBar, TasksLine)                                                                                              | tasks mini-bar, `TaskRow`          | Have                                                        |
| Effort                                                                                                                                     | effort pill                        | Have                                                        |
| Branch checked out here (HereIcon)                                                                                                         | `workingOn`                        | Have                                                        |
| Waits on predecessors                                                                                                                      | waiting chip and tooltip           | Have                                                        |
| Density Normal / Compact                                                                                                                   | same                               | Have                                                        |
| **PR rows under the card**: each PR, what holds it, a status icon that opens the CI run, Tests page or PR; "N merged"; the "no PR yet" row | only a development link count      | **Missing**: port and generalize                            |
| State pill that opens a state picker (StateButton)                                                                                         | state as text                      | Missing: port and generalize                                |
| Team badge (TeamBadge)                                                                                                                     | none                               | Missing: port and generalize                                |
| Priority                                                                                                                                   | none                               | Missing (Basic has none: show only when the process has it) |
| Asleep badge (ZzBadge)                                                                                                                     | none                               | Port as-is                                                  |
| "Needs you" pill on the card (YouPill)                                                                                                     | only in the Now queue              | Port as-is (check against `NeedsYouQueue`)                  |
| Blocker lines (alert, tag)                                                                                                                 | chips                              | Partly                                                      |
| Hover card with the dependency chain (Popover)                                                                                             | none                               | Port and generalize                                         |
| MiniTrack                                                                                                                                  | `Track`                            | Don't bring over                                            |

### Pull request card

| Old element                                                                          | Here               | Class                                       |
| ------------------------------------------------------------------------------------ | ------------------ | ------------------------------------------- |
| Status, tone, draft, waiting time, overdue                                           | same               | Have                                        |
| Required / Optional, my vote                                                         | chip               | Have                                        |
| **Reviewer line**: every reviewer's avatar and vote                                  | author avatar only | Missing: port                               |
| Status icon that opens the CI run, Tests page or PR                                  | none               | Missing (shared with the WI card's PR rows) |
| Notes: unresolved comments, warnings, to verify                                      | none               | Missing: port and generalize                |
| Foot: CI run progress, failure cause (opens the run), tests count, coverage, PR size | none               | Missing; needs the CI data of item 3        |
| Work item of the PR in the head, with its team                                       | linked `#id` chips | Partly                                      |

### Sidebar-level pieces

| Old                                                      | Here                                                   |
| -------------------------------------------------------- | ------------------------------------------------------ |
| NowTab, Clean row                                        | Have (`NeedsYouQueue`, `CleanRow`)                     |
| WorkTab groups, filters (Filters)                        | Have (`SprintGroup`, `FilterPanel`)                    |
| Alerts banner "N items with problems · show only them"   | Have (spec 025, opt-in rules)                          |
| PRs tab: per-panel layout button, reviewed-period select | Partly (one density for all; "Reviewed recently" fold) |
| Banners, Fold, Tabs, motion                              | Have                                                   |
