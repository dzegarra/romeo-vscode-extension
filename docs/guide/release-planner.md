# Release planner

This guide covers the Release planner, a board of a release across your teams: one lane per team, Epics, Features, and their PBIs and Bugs on a days axis.

## Open the planner

Select **Release planner** in the sidebar title menu, or run **Romeo: Open the release planner**. Choose the teams with [`romeo-azdo.planner.teams`](settings.md#release-planner). Above the axis, one row of sprint headers per cadence names the teams that share those sprints.

The planner is locked at first. Turn on **Edit plan** to change anything. It locks again after `romeo-azdo.planner.lockAfterMinutes` minutes without a move.

Other settings: `romeo-azdo.planner.release` picks the release it opens (default: the release of the current sprint of the first team). `romeo-azdo.planner.hideTitlePrefixes` hides prefixes such as `[Platform UI]` on cards; hover cards keep the whole title. `romeo-azdo.planner.refreshOnReturn` checks for changes when you come back to the planner. Select the label of an Epic to choose its colour, kept in `romeo-azdo.planner.epicColours`. All are listed in [Settings](settings.md#release-planner).

## A team that works on the release node

When a team selects the release node itself as its iteration (for example `MVP R3`), the planner shows that node as one sprint of the team, with its items and capacity. Items of other teams parked on that node stay in "No sprint".

## A team with nested iterations

When a team selects a node and one of its children (for example `MVP R3` and `MVP R3\Sprint 127`), the planner reports an error naming the team and both paths. That team has no sprints or bars, drops on its lane are refused, and the hours/days conversion skips it. Other teams are not affected. To fix it, change the team's iterations in Azure Boards (Project settings, Team configuration, Iterations) so it keeps only one of the two, then refresh.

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

## Draw a link

While the plan is unlocked, hover a PBI or Bug: a handle sits on its right border. Drag it onto another card and drop. A small card offers the links the pair can get: "#A first, then #B", "#B first, then #A", a related link, or one card a duplicate of the other. An order that runs against the sprints is red. A link already there, or one that would close a dependency loop, is off and says why. Pick one to write it. Esc or a click outside closes the card. The board scrolls when the pointer reaches an edge.

## Change or delete a link

Right-click a dependency arrow, its chevron or its tag for **Make it a related link**, **Make it a duplicate link…** or **Delete link**. With **Generic links** on in the planner options (off by default), related links show as dotted lines; right-click one for **Make it a dependency…**, **Make it a duplicate link…** or **Delete link**. When the order matters, a pick list asks for it; the card whose sprint starts first is offered first. A change replaces the old link in one write on one item. If the link changed in Azure DevOps meanwhile, nothing is written and the plan is read again. The entries are not shown while the plan is locked.

Every link you draw, change or delete is a line in **Changes**, and **Undo** puts it back. If the link changed since, Undo writes nothing and says so.
