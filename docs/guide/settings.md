# Settings

This guide lists every Romeo setting, with its type, its default and what it does.

Open them with **Romeo: Open settings**, or search for `romeo-azdo.` in the VS Code settings editor. You can also edit `settings.json`. A default is shown as JSON, so you can paste it as is.

`romeo-azdo.organization`, `romeo-azdo.project`, `romeo-azdo.resolvedCountsAsDone`, `romeo-azdo.states.colors` and `romeo-azdo.states.categories` can differ per workspace. The others are user-wide.

## Find reference names

Settings that name a work item field take its **reference name**, such as `Microsoft.VSTS.Build.IntegrationBuild`, never the label you see on the form ("Integrated in Build"). A process can relabel a field; its reference name stays the same.

To find one:

1. Run **Romeo: Open glossary** from the Command Palette, or choose **Open glossary** in the **…** menu of the Romeo sidebar.
2. Open **Fields** and pick the work item type. Or type the label you know ("Integrated in Build") in the search box.
3. The **Label** column shows the name on the form, the **Reference name** column the value to use in settings. Click the reference name to copy it.

The glossary also lists the exact names of your project's types, states, tags and board columns. Romeo's messages and alerts name fields by their label.

## Connection

| Setting                               | Type    | Default | What it does                                                                                                                                                                                                |
| ------------------------------------- | ------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `romeo-azdo.organization`             | string  | `""`    | The Azure DevOps organization name, as in `https://dev.azure.com/<organization>`. Empty: Romeo reads it from the git remote. Ignored in a workspace you do not trust.                                       |
| `romeo-azdo.project`                  | string  | `""`    | The project name. Empty: Romeo reads it from the git remote. Ignored in a workspace you do not trust.                                                                                                       |
| `romeo-azdo.cache.maxSizeMB`          | number  | `100`   | The size limit of the disk cache, in MB (10 to 500). The oldest entries are removed above it, once a week. See [Privacy](privacy.md).                                                                       |
| `romeo-azdo.diagnostics.logRequests`  | boolean | `false` | Log every request (time, method, host and path, status, duration, feature) in the **Romeo** output channel. Never a token, a title or a query value. See [Troubleshooting](troubleshooting.md).             |
| `romeo-azdo.diagnostics.measureViews` | boolean | `false` | Developer only. Count messages, bytes and re-renders per view, for the usage report. Holds no content. See [Usage and limits](usage-and-limits.md).                                                         |
| `romeo-azdo.diagnostics.logBodies`    | boolean | `false` | Only while `romeo-azdo.diagnostics.logRequests` is on: also log each request's query values, body and answer, cut at 4 KB, never a header. They hold titles and names; Romeo warns you when you turn it on. |
| `romeo-azdo.avatars.showPhotos`       | boolean | `true`  | Show people's Azure DevOps photos. Off: Romeo shows their initials and deletes the photos it kept.                                                                                                          |

## Refresh

| Setting                                  | Type    | Default | What it does                                                                                                                                                 |
| ---------------------------------------- | ------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `romeo-azdo.refresh.intervalSeconds`     | integer | `120`   | Seconds between two refreshes of the sprint list while the sidebar is visible (30 to 3600). Each one asks only for what changed: 1 request when nothing did. |
| `romeo-azdo.refresh.slowIntervalMinutes` | integer | `10`    | Minutes between two full reads of the sprint list (1 to 120). A full read finds items that were moved, deleted or reassigned, and changes of links and tags. |

## Teams and sprints

| Setting                           | Type    | Default | What it does                                                                                                                                        |
| --------------------------------- | ------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `romeo-azdo.teams.followed`       | object  | `{}`    | The teams whose current sprints you follow, per `organization/project`. Empty: the teams you are a member of. Set it with **Romeo: Choose teams…**. |
| `romeo-azdo.sprints.countDaysOff` | boolean | `false` | Subtract the team's days off (from the Capacity page) from the days left of a sprint. It costs one request per team and sprint.                     |

## Sprint work

| Setting                                  | Type    | Default                    | What it does                                                                                                                                                                                                                                                                                         |
| ---------------------------------------- | ------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `romeo-azdo.dependencies.doneCategories` | array   | `["Completed", "Removed"]` | The state categories in which a predecessor no longer blocks. "Waiting for N" counts only the predecessors outside these.                                                                                                                                                                            |
| `romeo-azdo.myWork.boardVisibilityCheck` | boolean | `true`                     | Mark items that no team's sprint board shows (their area belongs to a team that did not select their sprint). Reads the areas and sprints of the teams once an hour.                                                                                                                                 |
| `romeo-azdo.resolvedCountsAsDone`        | boolean | `false`                    | Count the work items in a Resolved state category as done: sprint progress, the closed fold, the timeline, Whole team and the predecessors that no longer block. Off: only Completed counts as done.                                                                                                 |
| `romeo-azdo.states.colors`               | object  | `{}`                       | Your own colours for work item states. See the example below.                                                                                                                                                                                                                                        |
| `romeo-azdo.states.categories`           | object  | `{}`                       | The category a work item state counts as in Romeo, in place of its Azure DevOps category. See the example below.                                                                                                                                                                                     |
| `romeo-azdo.cards.asleepAfterDays`       | number  | `0`                        | A work item in progress that has not changed for this many working days shows the asleep badge on its card. `0`: never.                                                                                                                                                                              |
| `romeo-azdo.cards.confettiMinutes`       | number  | `60`                       | The card of a merged pull request or a finished work item keeps its confetti, fading, for this many minutes after the merge or the finish. `0`: no confetti.                                                                                                                                         |
| `romeo-azdo.cards.priorityField`         | string  | `""`                       | The reference name of the work item field shown as the priority badge on a card, for the work item types that have it. Empty: no badge. See [Find reference names](#find-reference-names).                                                                                                           |
| `romeo-azdo.cards.ungrouped`             | boolean | `true`                     | List the cards of the Work tab in one list, as if they were all in one sprint, with no sprint cards. Search and filters work as before. Off: one sprint card per sprint.                                                                                                                             |
| `romeo-azdo.teams.colors`                | object  | `{}`                       | Your own colour for a team's badge on the cards, as `#rrggbb`: `{ "<team name>": "#rrggbb" }`. The team names are listed in the Teams section of the glossary (Romeo: Open glossary). A team without an entry keeps the default palette colour. Team names ignore case; invalid entries are ignored. |
| `romeo-azdo.workingOn.ignoreFilters`     | boolean | `false`                    | Turn on to show work you are on even when a filter would hide it. Collapsed groups always keep it listed.                                                                                                                                                                                            |
| `romeo-azdo.workingOn.showWorktrees`     | boolean | `true`                     | Count a branch checked out in another git worktree as work you are on.                                                                                                                                                                                                                               |
| `romeo-azdo.workingOn.includeLinked`     | boolean | `true`                     | Count a work item linked to your branch or your active pull request as work you are on.                                                                                                                                                                                                              |

`romeo-azdo.states.colors` is an object of the form `{ "<organization>/<project>": { "<work item type>": { "<state>": "#rrggbb" } } }`. Use `*` for every project or every type. For each state the most specific entry wins: project and type, then project and `*`, then `*` and type, then `*` and `*`. After that Romeo uses the colour of Azure DevOps. Names ignore case, and invalid entries are ignored. The colours apply to the sidebar, the timeline and the details panel. This setting is per window.

```json
{
  "romeo-azdo.states.colors": {
    "example-org/My project": { "Bug": { "Active": "#d13438" } },
    "*": { "*": { "Blocked": "#ca5010" } }
  }
}
```

`romeo-azdo.states.categories` makes a state count as another category, in this extension only. Azure DevOps is not changed: its boards, queries and reports keep the categories of your process. It has the same form as `romeo-azdo.states.colors`, with a category in place of a colour: `Proposed`, `InProgress`, `Resolved`, `Completed` or `Removed`. The same rules apply: `*` for every project or type, the most specific entry wins, names ignore case and invalid entries are ignored. This setting is per window, and a change applies at once, with no reload.

For example, if your testers wait weeks for a release build, a bug in Ready-to-test is finished for its developer. With the entry below it leaves **Working on**, counts as done in sprint progress and in the timeline, and no longer blocks the items that depend on it. It takes the colour of your process's first Completed state of that type (Done), unless `romeo-azdo.states.colors` gives it one.

```json
{
  "romeo-azdo.states.categories": {
    "example-org/My project": { "Bug": { "Ready-to-test": "Completed" } }
  }
}
```

## Branches

| Setting                                | Type    | Default          | What it does                                                                                                                                                                                                                                                                                        |
| -------------------------------------- | ------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `romeo-azdo.branches.nameTemplate`     | string  | `"{id}-{title}"` | The proposed name of a branch made from a work item. `{id}`, `{title}`, `{type}` and `{user}` are filled in (any other `{name}` is asked from `naming.lists`), in lower case with dashes instead of other characters, at most 50 characters. You can still change the name before Romeo creates it. |
| `romeo-azdo.branches.typeNames`        | object  | `{}`             | The word `{type}` takes in a branch name for each work item type, e.g. `{ "Bug": "bugfix" }`. A type not listed keeps its own name. Empty is off.                                                                                                                                                   |
| `romeo-azdo.naming.lists`              | object  | `{}`             | The values of the placeholders of the branch and pull request templates that are not built in: `{ "module": ["api", "web"] }` makes `{module}` a pick list, with a choice to add a new value. A new value is saved here. Empty is off (free text).                                                  |
| `romeo-azdo.naming.valueMaps`          | object  | `{}`             | Preselects a value of a pull request template from another one read in the source branch: `{ "feature": { "from": "module", "values": { "api": "Backend" } } }`. Empty is off.                                                                                                                      |
| `romeo-azdo.branches.alsoLinkToParent` | boolean | `false`          | When you link a branch to a task, also link it to the task's parent work item. A parent that already has the branch is left as it is.                                                                                                                                                               |
| `romeo-azdo.checkout.mode`             | string  | `"ask"`          | What **Checkout** does. `"ask"` switches the branch at once when the working tree is clean, and offers a worktree when it has uncommitted changes. `"branch"` always switches the branch of this window. `"worktree"` always opens the branch in its own worktree.                                  |

## Status bar

| Setting                         | Type    | Default | What it does                                                                                               |
| ------------------------------- | ------- | ------- | ---------------------------------------------------------------------------------------------------------- |
| `romeo-azdo.statusBar.enabled`  | boolean | `true`  | Show the work items of the branch you have checked out in the status bar.                                  |
| `romeo-azdo.statusBar.label`    | string  | `"id"`  | What the status bar item shows for the first work item. `"id"` shows `#12`. `"idAndTitle"` adds the title. |
| `romeo-azdo.statusBar.maxItems` | integer | `3`     | The most work items shown in the status bar. The others show as `+N`. Minimum 1.                           |

## Worktrees

| Setting                                | Type    | Default | What it does                                                                                                                                                                               |
| -------------------------------------- | ------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `romeo-azdo.worktrees.idleDays`        | integer | `14`    | A worktree with no commit for this many days is shown as idle. `0`: never.                                                                                                                 |
| `romeo-azdo.worktrees.notifyWhenStale` | boolean | `true`  | Tell me once when a worktree can be removed because its pull request, review or work item is done.                                                                                         |
| `romeo-azdo.worktrees.showInStatusBar` | boolean | `true`  | Show in the status bar whether this window is the main folder or a worktree.                                                                                                               |
| `romeo-azdo.worktrees.copyFiles`       | array   | `[]`    | Files copied from the main folder to a new worktree, as globs relative to the main folder (for example `.env.local`, `apps/*/.env.local`). Files that already exist are never overwritten. |
| `romeo-azdo.worktrees.setupCommand`    | string  | `""`    | A command run once in a terminal of the new window of a new worktree (for example `npm ci`). Empty: none.                                                                                  |

## Pull requests

| Setting                                      | Type                                   | Default           | What it does                                                                                                                                                                                                                                                                                    |
| -------------------------------------------- | -------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `romeo-azdo.pullRequests.createAsDraft`      | boolean                                | `true`            | Offer **Create as draft** first when you create a pull request. Reviewers are not asked and policies do not run until you publish it. You still choose each time.                                                                                                                               |
| `romeo-azdo.pullRequests.titleTemplate`      | string                                 | `""`              | The title of a new pull request. `{id}`, `{title}`, `{type}` and `{user}` as for branches, `{ids}` (the ids of the linked work items, comma-separated) and `{text}` (asked as free text); any other `{name}` is asked from `naming.lists`. Empty keeps the title of the first linked work item. |
| `romeo-azdo.pullRequests.describeCommits`    | boolean                                | `false`           | Fill the description of a new pull request with the subjects of the branch's commits that are not in the target, oldest first. Off leaves the description empty.                                                                                                                                |
| `romeo-azdo.reviews.overdueAfterDays`        | integer                                | `2`               | A pull request waiting for your review shows in amber after this many working days since it was published (0 to 30). `0`: never.                                                                                                                                                                |
| `romeo-azdo.reviews.dueSoonHours`            | number                                 | `6`               | A review counts as "due soon" when this many working hours or fewer are left (0 or more).                                                                                                                                                                                                       |
| `romeo-azdo.reviews.remindOverdueEveryHours` | number                                 | `4`               | An overdue review is notified again after this many working hours (0 = only once).                                                                                                                                                                                                              |
| `romeo-azdo.coverage.minimum`                | number or null                         | `null`            | Coverage (%) of a CI run below which it is shown in red. Empty: no threshold.                                                                                                                                                                                                                   |
| `romeo-azdo.coverage.target`                 | number or null                         | `null`            | Coverage (%) the team aims for. Below it the coverage is amber, from it green. Empty: no threshold.                                                                                                                                                                                             |
| `romeo-azdo.coverage.excellent`              | number or null                         | `null`            | Coverage (%) from which a CI run is shown in gold. Empty: no threshold. With none set, the coverage has no colour.                                                                                                                                                                              |
| `romeo-azdo.reviews.includeOptional`         | boolean                                | `false`           | Show the pull requests where your review is optional in the reviews box, under an **Optional** divider. Off: only the reviews required of you, or of a group you are in alone.                                                                                                                  |
| `romeo-azdo.reviews.reviewedPeriod`          | string                                 | `"hidden"`        | Which pull requests you reviewed stay in the reviews box, under a **Reviewed** divider. `"hidden"` shows none. `"active"` the ones still open. `"day"`, `"week"` and `"fortnight"` also the ones completed in the last day, week or two weeks.                                                  |
| `romeo-azdo.pullRequests.completedPeriod`    | string                                 | `"day"`           | How long your completed pull requests stay in the box of your pull requests: `"hidden"`, `"day"`, `"week"` or `"fortnight"`.                                                                                                                                                                    |
| `romeo-azdo.pullRequests.showDrafts`         | boolean                                | `true`            | Show your draft pull requests in the box of your pull requests.                                                                                                                                                                                                                                 |
| `romeo-azdo.pullRequests.events.clearWhen`   | `openOrDismiss`, `dismiss`, `nextRead` | `"openOrDismiss"` | When the notes of what changed on a pull request leave its card: when you open it or dismiss the note, only when you dismiss it, or at the next read.                                                                                                                                           |
| `romeo-azdo.pullRequests.events.pollMinutes` | integer                                | `10`              | Minutes between two reads of your pull requests and the ones you review, while connected (5 or more; 0 turns it off).                                                                                                                                                                           |

## Work item details

| Setting                                      | Type   | Default                | What it does                                                                                                                                                                     |
| -------------------------------------------- | ------ | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `romeo-azdo.details.designLinkHosts`         | array  | `["figma.com"]`        | Hosts whose links in a work item description show as design links in the details panel. A host also matches its subdomains.                                                      |
| `romeo-azdo.details.beforeCompletion.fields` | array  | `[]`                   | Field reference names (for example `Microsoft.VSTS.Common.Priority`) listed under **Before completion** while they are empty. See [Find reference names](#find-reference-names). |
| `romeo-azdo.details.beforeCompletion.tags`   | array  | `[]`                   | Tags listed under **Before completion** while the item has them (for example `needs-review`).                                                                                    |
| `romeo-azdo.details.confirmStateMove`        | string | `"completedOrRemoved"` | When the details panel asks you to confirm a state move: `"never"`, `"completedOrRemoved"` (only for a Completed or Removed state) or `"always"`.                                |

## Sprint timeline

| Setting                                    | Type    | Default     | What it does                                                                                                                                                                   |
| ------------------------------------------ | ------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `romeo-azdo.timeline.completionColour`     | string  | `"success"` | The colour of the completion badge: `"success"` or `"process"` (the colour of the process).                                                                                    |
| `romeo-azdo.timeline.zoom`                 | number  | `100`       | The horizontal zoom, in percent of the default width of a day (50 to 1000). The zoom buttons and the mouse wheel change it.                                                    |
| `romeo-azdo.timeline.zoomModifier`         | string  | `"ctrl"`    | The key to hold with the mouse wheel to zoom: `"ctrl"` or `"shift"`. The wheel alone scrolls as usual.                                                                         |
| `romeo-azdo.timeline.density`              | string  | `"normal"`  | The row density: `"normal"` or `"compact"`.                                                                                                                                    |
| `romeo-azdo.timeline.groupCompleted`       | boolean | `true`      | Group the completed items in a folded section.                                                                                                                                 |
| `romeo-azdo.timeline.eventsAlwaysVisible`  | boolean | `false`     | Show the pull request events (failed checks, conflicts) without hovering.                                                                                                      |
| `romeo-azdo.timeline.showWeekends`         | boolean | `false`     | Show the days off of the team on the timeline axis.                                                                                                                            |
| `romeo-azdo.timeline.mergeSprints`         | boolean | `true`      | Draw the chosen sprints as one merged bracket on the timeline, instead of one bracket per sprint.                                                                              |
| `romeo-azdo.timeline.showReviews`          | boolean | `true`      | Display your PRs to review.                                                                                                                                                    |
| `romeo-azdo.timeline.asleepAfterDays`      | integer | `0`         | Mark an in-progress item as asleep (zZ) when its fields and tasks were not updated for this many working days (0 to 60). `0`: off.                                             |
| `romeo-azdo.team.people`                   | array   | `[]`        | The people whose work **Whole team** shows next to yours. The People picker writes it. You can edit it by hand. Entries without `id` or `name`, and repeated ids, are ignored. |
| `romeo-azdo.team.teams`                    | array   | `[]`        | The teams whose members **Whole team** shows next to you. A team stays live: people who join or leave it follow. The People picker writes it. You can edit it by hand.         |
| `romeo-azdo.ci.baseBranch`                 | string  | `""`        | The base branch whose runs the sidebar watches. Empty: the default branch of the repository. Set per folder, it applies to that folder's repository.                           |
| `romeo-azdo.ci.watchedBranches`            | array   | `[]`        | Branch names watched besides the base branch. A branch that does not exist in a repository, or has no run yet, shows its name with "No runs yet".                              |
| `romeo-azdo.ci.showBranchStatus`           | boolean | `true`      | Show the branch areas at the top of every sidebar tab. The alert, status bar item, badge and timeline lanes stay.                                                              |
| `romeo-azdo.ci.baseBranchAlert`            | boolean | `true`      | Alert when a watched branch breaks.                                                                                                                                            |
| `romeo-azdo.ci.baseBranchIgnoredPipelines` | array   | `[]`        | Names of pipelines that never break a watched branch.                                                                                                                          |
| `romeo-azdo.ci.baseBranchAlarmSound`       | boolean | `true`      | Play a siren while the sidebar is open and a watched branch is broken.                                                                                                         |
| `romeo-azdo.ci.showInStatusBar`            | boolean | `true`      | Show the CI runs and broken branches in the status bar.                                                                                                                        |
| `romeo-azdo.ci.notifyOnFinish`             | boolean | `true`      | Notify when a pull request run you follow finishes.                                                                                                                            |
| `romeo-azdo.ci.pollIntervalSeconds`        | integer | `15`        | Seconds between reads while a run is going.                                                                                                                                    |
| `romeo-azdo.ci.idlePollIntervalSeconds`    | integer | `60`        | Seconds between reads while no run is going. `0`: off.                                                                                                                         |
| `romeo-azdo.ci.branchRunsHours`            | integer | `24`        | Hours of manual and post-merge runs to show. `0`: off.                                                                                                                         |

## Release planner

| Setting                                | Type    | Default   | What it does                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------- | ------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `romeo-azdo.planner.teams`             | array   | `[]`      | The teams the planner draws, one lane each. Empty: the teams you follow (`romeo-azdo.teams.followed`).                                                                                                                                                                                                                                                                 |
| `romeo-azdo.planner.release`           | string  | `""`      | The iteration node the planner opens. Empty: the release of the current sprint of the first planner team.                                                                                                                                                                                                                                                              |
| `romeo-azdo.planner.lockAfterMinutes`  | number  | `10`      | The planner locks again after this many minutes without a move (1 to 240).                                                                                                                                                                                                                                                                                             |
| `romeo-azdo.planner.epicColours`       | object  | `{}`      | The colour of an Epic by its id, written by the colour picker of the Epic label.                                                                                                                                                                                                                                                                                       |
| `romeo-azdo.planner.hideTitlePrefixes` | boolean | `true`    | Cards hide the prefix of their title, such as `[Platform UI]`; hover cards keep it.                                                                                                                                                                                                                                                                                    |
| `romeo-azdo.planner.refreshOnReturn`   | boolean | `true`    | When you come back to the planner, check whether the plan changed and read it again only then.                                                                                                                                                                                                                                                                         |
| `romeo-azdo.planner.dateFields`        | object  | `{}`      | The reference names of the start and target date fields, `{ "start": …, "target": … }`. The planner keeps those dates in step with the sprints of the children. Empty: it never writes dates.                                                                                                                                                                          |
| `romeo-azdo.planner.capacity`          | object  | `{}`      | The capacity settings of the planner by project: mode, estimate field (any numeric field), conversion, time unit (hours or days), estimate unit names, daily target (8 hours or 1 day by default) and, by team, the activity source and map. Written by the Capacity settings screen. The global `planner.dailyTarget` setting is gone: the target is now per project. |
| `romeo-azdo.planner.repeatModifier`    | string  | `"ctrl"`  | `ctrl`, `alt` or `shift`: the key that, held while changing an activity's hours on a bar, repeats the same step on the other team sprints covering that day.                                                                                                                                                                                                           |
| `romeo-azdo.planner.activityCapacity`  | string  | `"total"` | `total`: a person's hours per activity are a guide and only their total hours are a limit; `perActivity`: each activity's hours are a limit, and a person over in one activity is over. Changes the meters, activity bars, free room and "no capacity" marks of the planner. See [Activity capacity](people-and-capacity.md#activity-capacity).                        |

## Team rules

Every rule is off by default. Set them per workspace, for example in `.vscode/settings.json`. The [Team rules](team-rules.md) guide explains what each one shows and gives a starter example; [Branches and pull requests](branches-and-pull-requests.md#name-your-branches-and-pull-requests) explains names and titles.

| Setting                                                     | Type    | Default                          | What it does                                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------------- | ------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `romeo-azdo.rules.tasksOpenWhenFinished`                    | boolean | `false`                          | Flag a finished requirement or bug that still has open tasks.                                                                                                                                                                                                                                    |
| `romeo-azdo.rules.taskBranchNotLinked`                      | boolean | `false`                          | Flag an open task that has no branch linked.                                                                                                                                                                                                                                                     |
| `romeo-azdo.rules.taskPullRequestNotLinked`                 | boolean | `false`                          | Flag a task with a linked branch whose pull request is not linked.                                                                                                                                                                                                                               |
| `romeo-azdo.rules.pullRequestTask.enabled`                  | boolean | `false`                          | Check the task of each pull request: it is expected in progress while the pull request is active and completed once it is completed.                                                                                                                                                             |
| `romeo-azdo.rules.pullRequestTask.titlePattern`             | string  | `"\\b(PR\u007cPull Request)\\b"` | Regular expression (case ignored) for the title of the task of a pull request that has none linked. An invalid one turns the rule off.                                                                                                                                                           |
| `romeo-azdo.rules.noTasksWhenStarted`                       | boolean | `false`                          | Flag a started requirement that has no tasks.                                                                                                                                                                                                                                                    |
| `romeo-azdo.rules.duplicates`                               | boolean | `false`                          | Flag an item whose duplicate original is in another sprint or finished. Reads the original's iteration.                                                                                                                                                                                          |
| `romeo-azdo.rules.notInSprintPlan`                          | boolean | `false`                          | Flag an item whose iteration is not among the sprints of the teams that own its area. Reads each owner team's sprints.                                                                                                                                                                           |
| `romeo-azdo.rules.requiredFields`                           | array   | `[]`                             | Fields that must be filled: a list of `{ types, states, referenceNames }`. Empty is off. See [Find reference names](#find-reference-names).                                                                                                                                                      |
| `romeo-azdo.fill.fields`                                    | array   | `[]`                             | Fill field values: a list of `{ referenceName, types, states, source }` entries. Empty is off. See [Fill field values](fill-field-values.md). See [Find reference names](#find-reference-names).                                                                                                 |
| `romeo-azdo.rules.tagGroups`                                | array   | `[]`                             | Groups of tags where only one may be set: a list of `{ name, tags, titleText? }`. With `titleText`, the title text and the tag must go together. Empty is off.                                                                                                                                   |
| `romeo-azdo.rules.alwaysShowAlerts`                         | boolean | `false`                          | Items with alerts pass the sidebar filters.                                                                                                                                                                                                                                                      |
| `romeo-azdo.rules.pullRequests.titlePattern`                | string  | `""`                             | Checks the title of your pull requests (case ignored): a warning under the title box at creation and on the card of each of your pull requests, never a refusal. Example: `^\[\d+\] .+`. It does not build the title: that is `pullRequests.titleTemplate`. Empty is off; an invalid one is off. |
| `romeo-azdo.rules.branches.namePattern`                     | string  | `""`                             | Checks a new branch name as you type (case ignored): a warning under the input box; `Enter` still creates the branch. Example: `^(feature\|bugfix\|hotfix)/`. It does not build the name: that is `branches.nameTemplate`. Empty is off; an invalid one is off and logged once.                  |
| `romeo-azdo.rules.pullRequests.minDescriptionLength`        | integer | `0`                              | Least characters of the description of your pull requests. 0 is off.                                                                                                                                                                                                                             |
| `romeo-azdo.rules.pullRequests.minRequiredReviewers`        | integer | `0`                              | Least reviewers marked as required. 0 is off.                                                                                                                                                                                                                                                    |
| `romeo-azdo.rules.pullRequests.requireLinkedWorkItem`       | boolean | `false`                          | Your pull requests need a linked requirement or bug.                                                                                                                                                                                                                                             |
| `romeo-azdo.rules.pullRequests.autoCompleteNoBugTransition` | boolean | `false`                          | Warn when auto-complete would complete a linked bug.                                                                                                                                                                                                                                             |
| `romeo-azdo.rules.pullRequests.autoCompleteDeleteBranch`    | boolean | `false`                          | Warn when auto-complete does not delete the source branch.                                                                                                                                                                                                                                       |
| `romeo-azdo.rules.pullRequests.maxOpenDays`                 | integer | `0`                              | Working days a published pull request of yours may stay open before its age is highlighted. 0 is off.                                                                                                                                                                                            |
| `romeo-azdo.rules.pullRequests.maxFilesChanged`             | integer | `0`                              | Files a pull request may change before its file count is highlighted. 0 is off.                                                                                                                                                                                                                  |
| `romeo-azdo.rules.pullRequests.requiredChanges`             | array   | `[]`                             | Changes a pull request must include: a list of `{ name, paths, skipLabel }`, `paths` a glob (`*` within a folder, `**` across). A pull request with the label `skipLabel` is excused. Empty is off.                                                                                              |

### Fill field values

`romeo-azdo.fill.fields` is a list of entries `{ referenceName, types, states, source, suffix, clearWhenReopened }`. The `source` is one of `{ "package": { "feed", "name", "protocol" } }`, `{ "pipeline", "branch" }`, `{ "command", "cwd" }` or `{ "vscodeCommand", "args" }`. For example:

```json
{
  "romeo-azdo.fill.fields": [
    {
      "referenceName": "Microsoft.VSTS.Build.IntegrationBuild",
      "types": ["Bug"],
      "states": ["Resolved"],
      "source": { "pipeline": "Build main" }
    },
    {
      "referenceName": "Custom.Release",
      "source": { "command": "git describe --tags --abbrev=0" }
    }
  ]
}
```

See [Fill field values](fill-field-values.md) for each source, the placeholders and Clear.

### Examples of the settings that take a list or an object

Generic values to copy and adapt. Names of types, states and tags must be the ones of your project, and fields are named by their reference names. **Romeo: Open glossary** lists them all; click a name to copy it. See [Find reference names](#find-reference-names).

```json
{
  // Naming: templates build the name, the pattern only checks it.
  "romeo-azdo.branches.nameTemplate": "{type}/{module}/{id}-{title}",
  "romeo-azdo.branches.typeNames": { "Bug": "bugfix", "User Story": "feature" },
  "romeo-azdo.naming.lists": { "module": ["web", "api"], "feature": ["Website", "Backend"] },
  "romeo-azdo.naming.valueMaps": {
    "feature": { "from": "module", "values": { "web": "Website", "api": "Backend" } }
  },
  "romeo-azdo.pullRequests.titleTemplate": "[{ids}] {feature}: {text}",
  "romeo-azdo.rules.branches.namePattern": "^(feature|bugfix)/",

  // A bug in the Active state must have repro steps (reference names; empty types or states match any).
  "romeo-azdo.rules.requiredFields": [
    { "types": ["Bug"], "states": ["Active"], "referenceNames": ["Microsoft.VSTS.TCM.ReproSteps"] }
  ],

  // Only one size tag; a "[Spike]" title and the spike tag go together.
  "romeo-azdo.rules.tagGroups": [
    { "name": "size", "tags": ["small", "medium", "large"] },
    { "name": "spike", "tags": ["spike"], "titleText": "[Spike]" }
  ],

  // Every pull request changes the changelog, or carries the label that excuses it.
  "romeo-azdo.rules.pullRequests.requiredChanges": [
    { "name": "changelog", "paths": "CHANGELOG.md", "skipLabel": "no-changelog" },
    { "name": "docs", "paths": "docs/**/*.md", "skipLabel": "no-docs" }
  ]
}
```

## Related guides

- [Sprint timeline](sprint-timeline.md)
- [Work item details](work-item-details.md)
- [Team rules](team-rules.md)
- [Privacy](privacy.md)
