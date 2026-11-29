# Settings

This guide lists every Romeo setting, with its type, its default and what it does.

Open them with **Romeo: Open settings**, or search for `ado.` in the VS Code settings editor. You can also edit `settings.json`. A default is shown as JSON, so you can paste it as is.

`ado.organization`, `ado.project`, `ado.resolvedCountsAsDone` and `ado.states.colors` can differ per workspace. The others are user-wide.

## Connection

| Setting                  | Type    | Default | What it does                                                                                                                                                          |
| ------------------------ | ------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ado.organization`       | string  | `""`    | The Azure DevOps organization name, as in `https://dev.azure.com/<organization>`. Empty: Romeo reads it from the git remote. Ignored in a workspace you do not trust. |
| `ado.project`            | string  | `""`    | The project name. Empty: Romeo reads it from the git remote. Ignored in a workspace you do not trust.                                                                 |
| `ado.cache.maxSizeMB`    | number  | `100`   | The size limit of the disk cache, in MB (10 to 500). The oldest entries are removed above it, once a week. See [Privacy](privacy.md).                                 |
| `ado.avatars.showPhotos` | boolean | `true`  | Show people's Azure DevOps photos. Off: Romeo shows their initials and deletes the photos it kept.                                                                    |

## Refresh

| Setting                           | Type    | Default | What it does                                                                                                                                                 |
| --------------------------------- | ------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ado.refresh.intervalSeconds`     | integer | `120`   | Seconds between two refreshes of the sprint list while the sidebar is visible (30 to 3600). Each one asks only for what changed: 1 request when nothing did. |
| `ado.refresh.slowIntervalMinutes` | integer | `10`    | Minutes between two full reads of the sprint list (1 to 120). A full read finds items that were moved, deleted or reassigned, and changes of links and tags. |

## Teams and sprints

| Setting                    | Type    | Default | What it does                                                                                                                                        |
| -------------------------- | ------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ado.teams.followed`       | object  | `{}`    | The teams whose current sprints you follow, per `organization/project`. Empty: the teams you are a member of. Set it with **Romeo: Choose teams…**. |
| `ado.sprints.countDaysOff` | boolean | `false` | Subtract the team's days off (from the Capacity page) from the days left of a sprint. It costs one request per team and sprint.                     |

## Sprint work

| Setting                           | Type    | Default                    | What it does                                                                                                                                                                                         |
| --------------------------------- | ------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ado.dependencies.doneCategories` | array   | `["Completed", "Removed"]` | The state categories in which a predecessor no longer blocks. "Waiting for N" counts only the predecessors outside these.                                                                            |
| `ado.myWork.boardVisibilityCheck` | boolean | `true`                     | Mark items that no team's sprint board shows (their area belongs to a team that did not select their sprint). Reads the areas and sprints of the teams once an hour.                                 |
| `ado.resolvedCountsAsDone`        | boolean | `false`                    | Count the work items in a Resolved state category as done: sprint progress, the closed fold, the timeline, Whole team and the predecessors that no longer block. Off: only Completed counts as done. |
| `ado.states.colors`               | object  | `{}`                       | Your own colours for work item states. See the example below.                                                                                                                                        |

`ado.states.colors` is an object of the form `{ "<organization>/<project>": { "<work item type>": { "<state>": "#rrggbb" } } }`. Use `*` for every project or every type. For each state the most specific entry wins: project and type, then project and `*`, then `*` and type, then `*` and `*`. After that Romeo uses the colour of Azure DevOps. Names ignore case, and invalid entries are ignored. The colours apply to the sidebar, the timeline and the details panel. This setting is per window.

```json
{
  "ado.states.colors": {
    "example-org/My project": { "Bug": { "Active": "#d13438" } },
    "*": { "*": { "Blocked": "#ca5010" } }
  }
}
```

## Branches

| Setting                     | Type   | Default          | What it does                                                                                                                                                                                                                                      |
| --------------------------- | ------ | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ado.branches.nameTemplate` | string | `"{id}-{title}"` | The proposed name of a branch made from a work item. `{id}`, `{title}`, `{type}` and `{user}` are filled in, in lower case with dashes instead of other characters, at most 50 characters. You can still change the name before Romeo creates it. |

## Status bar

| Setting                  | Type    | Default | What it does                                                                                               |
| ------------------------ | ------- | ------- | ---------------------------------------------------------------------------------------------------------- |
| `ado.statusBar.enabled`  | boolean | `true`  | Show the work items of the branch you have checked out in the status bar.                                  |
| `ado.statusBar.label`    | string  | `"id"`  | What the status bar item shows for the first work item. `"id"` shows `#12`. `"idAndTitle"` adds the title. |
| `ado.statusBar.maxItems` | integer | `3`     | The most work items shown in the status bar. The others show as `+N`. Minimum 1.                           |

## Pull requests

| Setting                          | Type    | Default | What it does                                                                                                                                                      |
| -------------------------------- | ------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ado.pullRequests.createAsDraft` | boolean | `true`  | Offer **Create as draft** first when you create a pull request. Reviewers are not asked and policies do not run until you publish it. You still choose each time. |
| `ado.reviews.overdueAfterDays`   | integer | `2`     | A pull request waiting for your review shows in amber after this many working days since it was published (0 to 30). `0`: never.                                  |

## Work item details

| Setting                               | Type   | Default                | What it does                                                                                                                                      |
| ------------------------------------- | ------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ado.details.designLinkHosts`         | array  | `["figma.com"]`        | Hosts whose links in a work item description show as design links in the details panel. A host also matches its subdomains.                       |
| `ado.details.beforeCompletion.fields` | array  | `[]`                   | Field reference names (for example `Microsoft.VSTS.Common.Priority`) listed under **Before completion** while they are empty.                     |
| `ado.details.beforeCompletion.tags`   | array  | `[]`                   | Tags listed under **Before completion** while the item has them (for example `needs-review`).                                                     |
| `ado.details.confirmStateMove`        | string | `"completedOrRemoved"` | When the details panel asks you to confirm a state move: `"never"`, `"completedOrRemoved"` (only for a Completed or Removed state) or `"always"`. |

## Sprint timeline

| Setting                            | Type    | Default     | What it does                                                                                                                                                                   |
| ---------------------------------- | ------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ado.timeline.completionColour`    | string  | `"success"` | The colour of the completion badge: `"success"` or `"process"` (the colour of the process).                                                                                    |
| `ado.timeline.zoom`                | number  | `100`       | The horizontal zoom, in percent of the default width of a day (50 to 1000). The zoom buttons and the mouse wheel change it.                                                    |
| `ado.timeline.zoomModifier`        | string  | `"ctrl"`    | The key to hold with the mouse wheel to zoom: `"ctrl"` or `"shift"`. The wheel alone scrolls as usual.                                                                         |
| `ado.timeline.density`             | string  | `"normal"`  | The row density: `"normal"` or `"compact"`.                                                                                                                                    |
| `ado.timeline.groupCompleted`      | boolean | `true`      | Group the completed items in a folded section.                                                                                                                                 |
| `ado.timeline.eventsAlwaysVisible` | boolean | `false`     | Show the pull request events (failed checks, conflicts) without hovering.                                                                                                      |
| `ado.timeline.showWeekends`        | boolean | `false`     | Show the days off of the team on the timeline axis.                                                                                                                            |
| `ado.timeline.asleepAfterDays`     | integer | `0`         | Mark an in-progress item as asleep (zZ) when its fields and tasks were not updated for this many working days (0 to 60). `0`: off.                                             |
| `ado.team.people`                  | array   | `[]`        | The people whose work **Whole team** shows next to yours. The People picker writes it. You can edit it by hand. Entries without `id` or `name`, and repeated ids, are ignored. |
| `ado.team.teams`                   | array   | `[]`        | The teams whose members **Whole team** shows next to you. A team stays live: people who join or leave it follow. The People picker writes it. You can edit it by hand.         |

## Related guides

- [Sprint timeline](sprint-timeline.md)
- [Work item details](work-item-details.md)
- [Privacy](privacy.md)
