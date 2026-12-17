# Team rules

Team rules are optional checks that point out work items and pull requests that break your team's conventions. They do not block anything and they never change anything by themselves.

Every rule is **off by default**. With all of them off, Romeo makes no request for them. Turn on the ones your team uses in `.vscode/settings.json`, so the whole team shares them. Changes apply at once, with no reload. Every setting is listed in [Settings](settings.md#team-rules).

## Work item alerts

Rules about requirements and bugs (never tasks) show as red lines on the work item's card, and first in **Before completion** in its details.

- Alerts on cards: one red line per problem. Tasks unfold by themselves when the alert is about a task. A compact card shows a count, with the messages in its tooltip.
- Banner: the Work tab says, for example, "2 work items need attention (1 hidden by filters)". **Show only these** lists just the items with alerts; **Show all** brings the rest back. `romeo-azdo.rules.alwaysShowAlerts` lets items with alerts pass your other filters.
- Whose alerts: a work item assigned to someone else is in your sidebar when one of its tasks is yours. With `romeo-azdo.rules.alertOwner` set to `shared` (the default) you get all its alerts, as its owner does. Set it to `assignee` when each item has a single owner who answers for it: you then get only the alerts about your own tasks in it. An item with no owner stays shared.
- Badge and status bar: the activity bar badge adds one per item with alerts, and the status bar shows **N to fix**. Select it to open the Work tab with Show only these on. Neither shows when there is nothing to fix.

| Setting                                                       | Flags                                                                                                                          |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `rules.tasksOpenWhenFinished`                                 | A finished requirement or bug that still has open tasks.                                                                       |
| `rules.noTasksWhenStarted`                                    | A started requirement with no tasks.                                                                                           |
| `rules.taskBranchNotLinked`, `rules.taskPullRequestNotLinked` | An open task with no branch, or a branch whose pull request is not linked.                                                     |
| `rules.pullRequestTask.enabled`                               | A pull request whose task is not in progress while it is active, or not completed once it is.                                  |
| `rules.duplicates`                                            | A duplicate whose original is in another sprint or finished (reads the original).                                              |
| `rules.notInSprintPlan`                                       | A task of an item planned in a sprint the teams that own its area do not use, such as another team's sprint (reads the teams). |
| `rules.requiredFields`                                        | A field that is empty.                                                                                                         |
| `rules.tagGroups`                                             | Two tags of a group, or a title and a tag that do not go together.                                                             |

Romeo says nothing about a rule when it has not read what the rule needs yet.

### Fix a broken team rule…

Right-click a work item with alerts and choose **Fix a broken team rule…**. Pick a fix, such as link the branch to the parent, add a task, link the pull request, change the state of an open task, or open the item. Romeo says what it will write and asks first.

When a `rules.requiredFields` alert is about a field that a `fill.fields` entry fills, the list also offers **Fill _field_**, which opens the box with the proposed value. When an item that was filled moves back to an earlier state and the entry has `clearWhenReopened`, an alert offers **Clear _field_**. Both ask first. See [Fill field values](fill-field-values.md).

### Snooze an alert

When an alert waits on something you can't change today, such as a reviewer on holiday or a field someone else fills, right-click the item and choose **Snooze a team rule alert…**. Pick one alert, or all of them, and for how long: 1 hour, 4 hours, until tomorrow, until next week, or a custom number of hours or days (up to 30 days). The alert leaves the card, the banner, the badge and the status bar count, and the card shows a faint "N snoozed" chip instead. When the time is up, the alert comes back by itself. A new alert on the same item still shows.

On your own pull request, or one you review, right-click and choose **Snooze a team rule warning…**. A snoozed warning still keeps the pull request from being "Ready to merge". Cautions can't be snoozed, because they never block anything.

To end a snooze early, right-click the item and choose **Unsnooze team rule alerts**, or run **Romeo: Show snoozed alerts** from the Command Palette and pick one. Snoozes stay on this machine and are never shared with your team.

## Pull request rules

For your own published, active pull requests, a rule that is broken shows as a warning on the card, and the pull request is not "Ready to merge" until it is fixed. A pull request you review shows one note, worded for a reviewer. Drafts and completed pull requests are never flagged.

- Warnings: `rules.pullRequests.titlePattern`, `minDescriptionLength`, `minRequiredReviewers` (reviewers marked as required), `requireLinkedWorkItem`, `autoCompleteNoBugTransition` and `autoCompleteDeleteBranch`.
- Cautions: `maxOpenDays` highlights the age of a pull request that stayed open too long, and `maxFilesChanged` highlights its file count. They never block it.
- Branch policy: if the target branch has a blocking "Minimum number of reviewers" policy, Romeo tells you how many more reviewers you need. This one needs no setting, because it only repeats your organization's own policy. When your team rule asks for more than the policy, one message shows the larger gap.

### Required changes

`rules.pullRequests.requiredChanges` checks that a pull request changes certain files, for example a changelog:

```json
{
  "romeo-azdo.rules.pullRequests.requiredChanges": [
    { "name": "changelog", "paths": "CHANGELOG.md", "skipLabel": "no-changelog" }
  ]
}
```

A pull request that changes no file matching `paths` and has no `skipLabel` label warns: `No changelog change (CHANGELOG.md) nor the label "no-changelog"`. On your own pull request, **Add label** adds the label after asking. A push that touches the file clears the warning too. `*` matches within a folder and `**` across folders (`docs/**/*.md`). The check runs only in a repository that has at least one file matching `paths`.

## A starter example

```json
{
  // Work items
  "romeo-azdo.rules.tasksOpenWhenFinished": true,
  "romeo-azdo.rules.noTasksWhenStarted": true,
  "romeo-azdo.rules.taskBranchNotLinked": true,
  "romeo-azdo.rules.requiredFields": [
    { "types": ["Bug"], "states": ["Active"], "referenceNames": ["Microsoft.VSTS.TCM.ReproSteps"] }
  ],
  "romeo-azdo.rules.tagGroups": [{ "name": "size", "tags": ["small", "medium", "large"] }],
  "romeo-azdo.rules.alwaysShowAlerts": true,
  "romeo-azdo.rules.alertOwner": "assignee",

  // Pull requests
  "romeo-azdo.rules.pullRequests.titlePattern": "^\\[\\d+\\] .+",
  "romeo-azdo.rules.pullRequests.minDescriptionLength": 30,
  "romeo-azdo.rules.pullRequests.minRequiredReviewers": 1,
  "romeo-azdo.rules.pullRequests.requireLinkedWorkItem": true,
  "romeo-azdo.rules.pullRequests.autoCompleteDeleteBranch": true,
  "romeo-azdo.rules.pullRequests.maxOpenDays": 3,
  "romeo-azdo.rules.pullRequests.maxFilesChanged": 40,
  "romeo-azdo.rules.pullRequests.requiredChanges": [
    { "name": "changelog", "paths": "CHANGELOG.md", "skipLabel": "no-changelog" }
  ],

  // Names of branches and titles (see Branches and pull requests)
  "romeo-azdo.rules.branches.namePattern": "^(feature|bugfix|hotfix)/"
}
```

Names such as `Bug`, `Active`, field reference names and tags must be the ones of your project. `referenceNames` takes reference names such as `Microsoft.VSTS.TCM.ReproSteps`, not form labels: see [Find reference names](settings.md#find-reference-names). A regular expression that is not valid turns its rule off, and Romeo logs it once. **Romeo: Open glossary** lists the exact work item type, state, state category, field, tag and team names of your project; use the copy button next to a name.

## Related guides

- [Settings](settings.md)
- [The sidebar](sidebar.md)
- [Branches and pull requests](branches-and-pull-requests.md#name-your-branches-and-pull-requests)
