# Release planner

This guide covers the Release planner, a board of a release across your teams: one lane per team, Epics, Features, and their PBIs and Bugs on a days axis.

## Open the planner

Select **Release planner** in the sidebar title menu, or run **Romeo: Open the release planner**. Choose the teams with [`romeo-azdo.planner.teams`](settings.md#release-planner). Above the axis, one row of sprint headers per cadence names the teams that share those sprints.

The planner is locked at first. Turn on **Edit plan** to change anything. It locks again after `romeo-azdo.planner.lockAfterMinutes` minutes without a move.

Other settings: `romeo-azdo.planner.release` picks the release it opens (default: the release of the current sprint of the first team). `romeo-azdo.planner.hideTitlePrefixes` hides prefixes such as `[Platform UI]` on cards; hover cards keep the whole title. `romeo-azdo.planner.refreshOnReturn` checks for changes when you come back to the planner. Select the label of an Epic to choose its colour, kept in `romeo-azdo.planner.epicColours`. All are listed in [Settings](settings.md#release-planner).

## Move a PBI or Bug

Drag a card along its lane. The sprint under the pointer is highlighted in the lane and in its header row. A dialog lists what will be written: the card and its Proposed Tasks move, started work stays. **Changes** lists every move, and **Undo** puts it back.

## Move a Feature

Drag a Feature card along its lane. Its unstarted PBIs and Bugs of that lane's team move by as many of the team's sprints as you dragged, with their Proposed Tasks. Started work stays and is listed in the dialog. Other lanes' cards do not change. The whole drag is refused, with the reason, if one PBI would land in a projected sprint or past the team's last created sprint.

## Keep Feature and Epic dates in step

Give the reference names of the date fields (not their display names) in `romeo-azdo.planner.dateFields`, for example `{ "start": "Microsoft.VSTS.Scheduling.StartDate", "target": "Microsoft.VSTS.Scheduling.TargetDate" }`. Empty (the default), the planner never writes dates.

With the fields named, each move also updates the Start and Target of the Features and Epics it changes. A Feature's Start is the first day of the earliest sprint of its PBIs and Bugs, and its Target the last day of the latest one. An Epic spans its Features. The dialog shows each date as old to new.

After a load, while the plan is unlocked, a bar counts the Features and Epics whose dates do not match their PBIs. **Show them** highlights them. **Sync dates** writes them one by one as a single group; Cancel stops between items and keeps what was written, and Undo puts it back.

## Drop a PBI onto a Feature

Drop a PBI or Bug on a Feature card to make that Feature its parent; the sprint stays. The card is outlined and a label says "Parent: #id title". On a Feature in another team's lane the item also takes that team and that team's sprint for the same dates. The drop is refused, with the reason, if that team has no such sprint.

## Move several cards

Shift + click picks PBI, Bug and "No sprint" cards, in any lane; a ring marks them. Drag one to drag them all ("+N"). Each goes to the sprint of its own team that holds the day you drop on. If one cannot land, the whole drop is refused and names it. The dialog is always shown. A plain click on the empty board, Esc or another release clears the picks.
