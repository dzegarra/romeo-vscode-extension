# Release planner

This guide covers the Release planner, a board of a release across your teams: one lane per team, Epics, Features, and their PBIs and Bugs on a days axis.

## Open the planner

Select **Release planner** in the sidebar title menu, or run **Romeo: Open the release planner**. Choose the teams with [`romeo-azdo.planner.teams`](settings.md#release-planner). Above the axis, one row of sprint headers per cadence names the teams that share those sprints.

The planner is locked at first. Select **Edit plan** to change anything. While you edit, the button reads **Done**, and the footer turns amber and says that changes are saved to Azure DevOps and how many minutes are left before the plan locks. If you drag a card while the plan is locked, the card stays and a hint at the pointer offers **Edit plan**.

The plan locks when you select **Done**, when the planner is hidden (another tab covers it, or you close it), and after `romeo-azdo.planner.lockAfterMinutes` minutes (5 by default) without a change. A move or sync dialog that waits for your answer closes and writes nothing; a write already started finishes. The Capacity planner has the same mode, with its own lock.

Other settings: `romeo-azdo.planner.release` picks the release it opens (default: the release of the current sprint of the first team, or that team's current iteration when it is a release itself). `romeo-azdo.planner.hideTitlePrefixes` hides prefixes such as `[Platform UI]` on cards; hover cards keep the whole title. `romeo-azdo.planner.refreshOnReturn` checks for changes when you come back to the planner. Select the label of an Epic to choose its colour, kept in `romeo-azdo.planner.epicColours`. All are listed in [Settings](settings.md#release-planner).

## Find work items

The board has one filter bar, in its header: it holds the text you search, what you filter by, and the matches. Press Ctrl + F (Cmd + F on macOS) or click it, and type at least 2 characters of an id, a title or a person's name. Capitals and accents do not matter, and `#12` is the same as `12`. An item matches when it has every word you type, in any order and in any part of a word: "mon milk" finds "Monitor milk machine". When nothing has those words, similar ones match, so a typo such as "mnitor" still finds it, and the bar says "3 similar" instead of "3 matches". The Epics, Features, PBIs and Bugs that match keep their look, with the Epics and Features that contain them, and the rest fades. What hides a match opens.

Typing never scrolls the board. Press Enter or Down for the next match, and Shift + Enter or Up for the previous one: the board goes to it when it is not in view, and it flashes. The bar shows how many match, "no match", or "not shown on this board" when the only matches are work items the board does not draw. The **×** at the end of the bar clears the text, the filters and the chain together. Esc goes one step at a time: it closes the list, then empties the text, then ends the chain, and never removes a filter. The Epics and Features the search opened stay open; the lanes and finished groups fold again once no text and no filter is left.

While you search or filter, the arrows that touch no match fade too. `romeo-azdo.planner.filterArrows` sets how the others are drawn: `resting` (default), as with no search, or `full`, as when you hover a card.

## Filter the board

The funnel in the bar, or Alt + Down, lists what you can filter by: **Type**, **State**, **Tags**, **Badges**, **Assignee** and **Effort**. Open one to see the values on the board, each with how many Epics, Features, PBIs and Bugs have it, and tick the ones you want. The list stays open while you tick; Esc, a click outside or typing in the bar closes it.

- Several values of one property match any of them. Different properties, the search text and a chain must all match.
- **None** finds the items with no value. An item whose type has no Effort never counts as one with no Effort.
- **Effort** also takes a **From** and a **To**. Both are included, and you can leave either empty.
- A list with more than 10 values has a box to search it.
- **Badges** lists the badges on the board and "No sprint". A Feature counts for a badge only when none of its PBIs has it; an Epic has none.

What matches keeps its look, with the Epics and Features that contain it, and the rest fades. Nothing moves, and no total changes. A filter opens nothing by itself: a folded Epic, Feature or lane that holds a match stays lit, and Enter or Down in the bar opens what hides the next match. The Epics and Features opened that way stay open; lanes and finished groups fold again once there is no filter and no text left.

The bar says what is filtered: one property with its values, two by name, three or more (or with little room) as their number. Point at it to read them all, and click it to open the list. In the list, each of those shows its values and **×** to stop filtering by it. Filters last until you close the planner, and choosing another release keeps them. **Show in Release planner** clears them.

### More filters

**More filters…**, at the foot of the list, adds another field of your process to it: text, picklist, person, yes/no, number, date, area or iteration. A date field takes a **From** and a **To**; a number field has its values and a range. Added fields are kept for the project, for you on this machine, and show on the Release planner, the Capacity planner and the Sprint timeline. **Remove from the list**, at the foot of a field's values, takes it out and stops filtering by it. While a field cannot be read, nothing is filtered by it; **Retry** reads it again.

## The chain of a PBI or Bug

Click a PBI or Bug card, locked or not, to see what it waits for and what waits for it. The card and its direct predecessors and successors, finished ones included, keep their look and the rest fades. What hides them opens, the board does not scroll, and only the arrows of the clicked card are at full strength. The bar shows a chip with the id of the chain. Type or [filter](#filter-the-board) to narrow the chain, and walk it with Enter and Shift + Enter.

To end it, click the card again, click the empty board, press Esc (with text in the bar, the first press empties it) or use the bar's ×, which also clears the text and the filters. Another release ends it too. Clicking the id still opens the Details panel, dragging still moves the card, and Shift + click picks cards and leaves the chain, the first pick also picking the chain's card.

The hover card of a PBI or Bug lists the chain in date order, each with its sprint and team. A link with no sprint is amber. A link in the wrong order is red, and a line under the list says so. A long chain ends in **+N more**. Click a line to go to that item on the board; the chain stays. An item the board does not draw is plain text.

## Teams without sprints

A team that works without sprints (Kanban, for example) can be planned beside the others. In its Azure DevOps settings, select the release iteration for the team, give that iteration dates, and select no dated sprint below it. The team then gets its own sprint header with the release's name and dates, and its PBIs and Bugs in that iteration span it. For every other team, items directly in the release iteration stay in "No sprint".

An iteration that long doesn't say when an item is done, so these cards get no `late` or `same` badge and don't change the Start and Target of their Feature or Epic.

## Create the next sprints

While you edit, click any projected sprint in a sprint header row; a **+** takes the place of its dates when you point at it. You can create a later sprint first: the ones you skip stay projected, and you can create them afterwards. It opens a dialog with the names and dates of the new sprint, which you can change. **Next sprint** adds the one after it. Teams that share the sprint before it share the new one; each other team gets its own. An iteration that already exists with that name and those dates is only added to the teams. Warnings, such as a gap or an overlap between sprints, do not stop you; a missing or repeated name or a wrong date does.

You can also drop a card on a projected sprint: one card, a Feature shift or several picked cards. The label says **Drop to create …**, and the dialog opens with the sprints the move needs, which you cannot leave out. After **Create**, the move goes on as usual. **Cancel** writes nothing and the card stays. If the creation does not reach every sprint and team the move needs, the move is dropped and the message says so. A drop that needs new sprints in two cadences is refused, and so is a drop on a Feature card in another lane that needs a projected sprint. The Capacity planner does not create sprints.

You need permission to create iterations in the project and to edit the settings of each team. Without the first, the creation stops and says so. Without the second for a team, that team is skipped, the rest go on, and the message names it. What was written stays; open the dialog again to finish.

**Changes** lists the creation. **Undo** deletes the new sprints that nobody uses and takes the others it added off the teams. It keeps a sprint that has work items, iterations below it or team capacity, or that was changed since, and says why. It never moves a work item.

## Move a PBI or Bug

Drag a card along its lane. The sprint under the pointer is highlighted in the lane and in its header row. A dialog lists what will be written: the card and its Proposed Tasks move, started work stays. **Changes** lists every move, and **Undo** puts it back. A move with nothing else to change is written without the dialog; a message above the footer then says where the card went, with **Undo**, for 8 seconds.

## Move a Feature

Drag a Feature card along its lane. Its unstarted PBIs and Bugs of that lane's team move by as many of the team's sprints as you dragged, with their Proposed Tasks. Started work stays and is listed in the dialog. Other lanes' cards do not change. The whole drag is refused, with the reason, if one PBI would land past the team's last sprint, created or projected. A shift into projected sprints [creates them first](#create-the-next-sprints).

## Move a Feature or an Epic to another release

While you edit, right-click a Feature or Epic card that is not finished and choose **Move to another release…**. Pick the target: any iteration of the project outside the release shown, a past one too. Nothing is chosen for you.

The dialog then lists what moves, what stays and why, the dates that change, and how many items are written and created. Unstarted PBIs and Bugs go, with their Proposed Tasks. Started and finished work never changes release:

- A Feature with finished work moves, and the finished PBIs keep their sprint under it.
- A Feature with started work is split instead: its unstarted PBIs and Bugs go to its part in the target, and the Feature stays with the rest.

**In (target)** says what stands there for each Epic and Feature that stays behind. The planner suggests an item with a Related link to the original, or else one with the same title and team. You can pick another item of the same type or **New copy**, and edit the copy's title. If several fit equally well, you have to choose. An Epic you move goes itself when it has no item there. A Feature whose Epic is not in the release shown stays under that Epic.

Red lines name work that stays and waits for something that moves later than its sprint. They do not stop you. If a child item cannot be read, the move is blocked, since it would leave that item behind.

**Move** reads everything again first. If something changed meanwhile, nothing is written and the dialog shows the new plan. The footer counts the items, and **Cancel** there stops after the current one; what was written stays. **Changes** lists the move as one group, and you can [undo it](#undo-a-move-or-a-split).

## Split a Feature into another release

While you edit, right-click a Feature card that is not finished and choose **Split into another release…**. Pick the target as for a move, then tick the PBIs and Bugs that go; none is ticked at first. Started and finished ones cannot be ticked, and each says why.

The dialog shows the result as two trees, what stays here and what goes there. The Feature stays, and the ticked items move, with their Proposed Tasks, to its part in the target. The Epic needs a part there too if it is in the release shown. Parts are suggested and chosen as for a move, so splitting the same Feature again into the same target offers the first copy. Red lines name work that stays and waits for something you move.

A new copy gets the original's type, title, team, tags and a Related link to it, and its description says which item it was split from. You can edit its title; the originals keep theirs.

**Split** is off until you pick a target and tick an item. It reads everything again first, and the footer counts the items, as for a move. **Changes** lists the split as one group.

## Undo a move or a split

Open **Changes** and select **Undo** on the group. The items get back their iteration, parent and dates. An item that someone else changed since is left as it is and named.

Nothing is deleted. A copy that has no children and that nobody changed is set to its type's Removed state. Otherwise it stays, and **Changes** says why, with a link to open it: it has children, it was changed since, or its type has no Removed state (in the Basic and CMMI processes, for example). An existing item that was joined only loses the children it was given.

## Suggestions

**Suggestions** in the header lists the problems of the plan, and its number says how many were found. It opens a sidebar beside the board. Each card has a number, and the same number is pinned on the board where the problem is. There are four kinds:

- **Dependency**: an item planned before something it waits for. Move one of the two.
- **Capacity**: a person, or the unassigned work of an activity, over capacity in a sprint. Move an item later, or give it to someone with room. Only when capacity counts the estimates of PBIs.
- **Parent**: child items in an area that no planner team owns, or in another release than their parent.
- **Release fit**: a Feature with open work in a sprint that finishes after the day work must end by. **Open Split…** opens the [split dialog](#split-a-feature-into-another-release).

Select a card to see why it is there and the ways to fix it. The one you choose lists exactly what it writes, and the board shows a preview: the card faded where it is now, and framed where it would go. You can look while the plan is locked; **Apply** needs **Edit plan**. It writes only what the card lists, as one group in **Changes** that you can undo. If something changed in Azure DevOps meanwhile, nothing is written and the card shows the new writes.

Only PBIs and Bugs that are not started are moved or given away, and only to sprints that exist. A way to fix that would make another dependency late, or put someone over capacity, is not offered. A card with no way left says why.

**Dismiss** hides a card as **Not now** or **Wrong** until what it is about changes, such as a sprint, an assignee or an estimate. The foot of the sidebar counts what you applied and dismissed in the last 30 days. Both are kept on your computer, per release.

### Set the day work must end by

Open the release menu in the header and choose **Work must end by…**. Type a day of the release, or leave it empty to clear it. The release strip marks the day. It needs no **Edit plan** and writes nothing to Azure DevOps: it is the setting [`romeo-azdo.planner.workEndsBy`](settings.md#release-planner), which a team can share in its workspace settings. With no day set, or once it is past, there are no **Release fit** suggestions.

## Keep Feature and Epic dates in step

Give the reference names of the date fields (not their display names) in `romeo-azdo.planner.dateFields`, for example `{ "start": "Microsoft.VSTS.Scheduling.StartDate", "target": "Microsoft.VSTS.Scheduling.TargetDate" }`. Empty (the default), the planner never writes dates.

With the fields named, each move also updates the Start and Target of the Features and Epics it changes. A Feature's Start is the first day of the earliest sprint of its PBIs and Bugs, and its Target the last day of the latest one. An Epic spans its Features. The dialog shows each date as old to new.

While the plan is unlocked, a **N dates to sync** button in the header counts the Features and Epics whose dates do not match their PBIs. It lists them with their old and new dates. **Sync dates** asks you to confirm, then writes them one by one as a single group; Cancel stops between items and keeps what was written, and Undo puts it back.

## Drop a PBI onto a Feature

Drop a PBI or Bug on a Feature card to make that Feature its parent; the sprint stays. The card is outlined and a label says "Parent: #id title". On a Feature in another team's lane the item also takes that team and that team's sprint for the same dates. The drop is refused, with the reason, if that team has no such sprint.

## Move several cards

Shift + click picks PBI, Bug and "No sprint" cards, in any lane; a ring marks them. Drag one to drag them all ("+N"). Each goes to the sprint of its own team that holds the day you drop on; projected sprints are [created first](#create-the-next-sprints). If one cannot land, the whole drop is refused and names it. The dialog is always shown. A plain click, Esc or another release clears the picks. With a [chain](#the-chain-of-a-pbi-or-bug) shown, the first pick adds its card too.

## Draw a link

While the plan is unlocked, hover a PBI or Bug: a handle sits on its right border. Drag it onto another card and drop. A small card offers the links the pair can get: "#A first, then #B", "#B first, then #A", a related link, or one card a duplicate of the other. An order that runs against the sprints is red. A link already there, or one that would close a dependency loop, is off and says why. Pick one to write it. Esc or a click outside closes the card. The board scrolls when the pointer reaches an edge.

## Change or delete a link

Right-click a dependency arrow, its chevron or its tag for **Make it a related link**, **Make it a duplicate link…** or **Delete link**. With **Generic links** on in the planner options (off by default), related links show as dotted lines; right-click one for **Make it a dependency…**, **Make it a duplicate link…** or **Delete link**. When the order matters, a pick list asks for it; the card whose sprint starts first is offered first. A change replaces the old link in one write on one item. If the link changed in Azure DevOps meanwhile, nothing is written and the plan is read again. The entries are not shown while the plan is locked.

Every link you draw, change or delete is a line in **Changes**, and **Undo** puts it back. If the link changed since, Undo writes nothing and says so.
