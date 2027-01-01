# The sidebar

This guide explains the **My sprint work** view: the sprint strip, the three tabs and the buttons.

Open it with the **Romeo** icon in the activity bar.

## Read the sprint strip

The strip at the top shows the name of the current sprint and one segment per working day. Next to it you see how much is left: "5 days left", "Last day", or "Ended · next starts 16 Nov". Other teams that run on the same dates are listed too.

The current sprint is the one Azure DevOps reports. A sprint whose end date has passed stays current until Azure DevOps moves on, and the strip shows it as ended.

To subtract your team's days off from the days left, turn on `romeo-azdo.sprints.countDaysOff`.

## Use the buttons

The view title has three actions:

- **Open the sprint timeline**: see [Sprint timeline](sprint-timeline.md).
- **Refresh**: clears Romeo's memory and reads everything again.
- **Mark all as seen**, in the "…" menu: clears the "changed since you last looked" dots.

Romeo also refreshes by itself every 2 minutes while the sidebar is visible.

## See what needs you on the Now tab

**Now** is the first tab. It lists what needs you, in this order:

- **Review**: pull requests waiting for you ("Updated since your vote", "Required review", "Optional review").
- **Unblock**: your pull requests that are stuck ("Changes requested", "Conflicts", "CI failed", "CI partly failed", unresolved comments). A reviewer's "waiting for author" vote stops counting once you pushed after it and resolved every thread that reviewer opened: the move is theirs then, and the card says "Waiting for reviewers".
- **Finish**: work to close ("PR merged · every task closed").
- **Ship**: pull requests that are ready ("Nothing blocks").
- **Clean**: finished branches that can be deleted. Select the row to start **Delete branches of finished pull requests…**.

**Working on** lists the work items of the branch you have checked out. When nothing needs you, the tab says "Nothing needs you right now".

The number on a tab is shown only when Romeo knows it. A missing source shows a note such as "Couldn't load reviews", never a false zero.

## Browse your work on the Work tab

**Work** lists the items assigned to you in the current sprints of your teams, grouped by sprint. Inside a sprint, items are grouped by state category: In progress, Not started, Resolved, and a folded row for closed items.

A card shows the item, its tasks, its parent and its branch and pull request progress (Branch, PR, CI, Review, Merge, Done). A "waiting" chip means open predecessors block the item. Hover it to see them. A dot means the item changed since you last looked.

To find an item, type in the search box: an id, a title or a branch. A card stays when it has every word you type, in any order; capitals and accents do not matter. Press `Esc` to clear it. The **Filters** panel narrows the list by Type, State and Pull request. The "Compact cards" toggle makes cards smaller. Filters are kept per project.

Right-click a card, a task, a branch or a pull request for the actions that apply. Entries that do not apply are left out. The same menu appears in the sprint timeline.

- **Open**: in the Details panel, in the sprint timeline (only when the item is on it) or in Azure DevOps. On a pull request, the same three open its work item.
- **Copy**: the ID and title, the ID, or the link.
- **Change state…** (when the item's type has states) and **Assign to…**.
- **Add task…**, on items that can have child tasks.
- **Create branch for work item…** and **Create pull request**, when they are possible for the item or branch.
- **Checkout branch**, **Pull latest changes**, **Rebase over the default branch** and **Delete branch…**, on the branches they fit.
- **Link to a PR…**, **Link to a work item…**, **Link branch to a task…**, **Link branch to a work item…**, and **Add a predecessor by ID…** or **Add a successor by ID…**.

By default, **Link branch to a task…** links only the task. To also link the task's parent, turn on `romeo-azdo.branches.alsoLinkToParent`.

A sprint lists only the items its sprint board shows: those whose area belongs to one of the teams that have it as current sprint. An item assigned to you in a release that a Kanban team uses as its iteration, but in another team's area, is not listed until it is planned in a sprint.

## Follow pull requests on the PRs tab

**PRs** has three sections: "Waiting for your review", "My pull requests" and a folded "Reviewed recently". A review that waits longer than `romeo-azdo.reviews.overdueAfterDays` working days turns amber.

Right-click a pull request for the actions that apply to it. See [Branches and pull requests](branches-and-pull-requests.md).

**Open last CI run** opens the latest run of a pull request whose runs Romeo knows, whether it is a draft, open or completed.

## Related guides

- [Work item details](work-item-details.md)
- [Branches and pull requests](branches-and-pull-requests.md)
- [Settings](settings.md)
