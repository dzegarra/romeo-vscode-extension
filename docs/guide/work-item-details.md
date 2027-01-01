# Work item details

This guide covers the details panel: one work item in an editor tab, with its fields, tasks, branches, pull requests and activity.

## Open a work item

- Right-click a card in the sidebar and choose **Open**.
- Run **Romeo: Open work item…** and enter the item's id (digits only).
- Select the work item in the status bar.

Romeo reuses one editor tab and keeps a Back history. To keep an item in its own tab, use **Pin**. Unpinning returns it to the shared tab. Tabs are not restored when you reload the window.

## Read the header

The header shows the type, the id, the title, the assignee and the tags. **See in Azure DevOps** opens the item in your browser.

## Move the state

The state bar shows every state of the item's type, in process order. Select a state to move the item there. Romeo asks you to confirm when the new state is Completed or Removed. Change this with `romeo-azdo.details.confirmStateMove`.

If Azure DevOps refuses the move, Romeo shows the server's message about the field that blocks it.

## Follow the next step

The "Next step" box offers the main action for the item: create a branch, check it out, create a pull request, publish it, or open the pull request. The "More actions" menu has the rest, including **Reload** and **Delete branch…**.

The "⋯" menu also has **All actions…**: a list with the same actions as the right-click menu in the sidebar (change state, assign, add a task, link, open, copy). Entries that do not apply to the item are left out.

## Read the description and fields

The description shows rich text and images from your organization. Links to hosts listed in `romeo-azdo.details.designLinkHosts` (Figma by default) show as design links.

Fields follow the layout of the work item type. **Show N more fields** reveals the rest, and a History group shows who changed what.

## Check what remains before completion

**Before completion** lists what still blocks a clean finish: open predecessors, required fields that are empty, and any field or tag you list in `romeo-azdo.details.beforeCompletion.fields` and `romeo-azdo.details.beforeCompletion.tags`.

## Manage tasks and dependencies

Under Tasks, type a title to add a child task. Romeo creates it in Azure DevOps.

Dependencies lists Predecessors and Successors. A dependency is at risk when its predecessor is still open and its sprint ends after this item's sprint starts.

**Show in Release planner**, at the foot of Dependencies, opens the planner on the item, with or without dependencies. A Task stands for its parent. A PBI or Bug shows its chain; a Feature or an Epic is lit on its own. If the item is not in the release on screen, the planner changes to its release. If the item is not on the board, a message says so, with the reason when it is known.

## See branches, pull requests and activity

Branches shows linked branches, with Checkout, **Create branch for work item…**, **Create pull request for the current branch…** and **Delete branch…**. If none is linked it says "No branch linked yet."

Activity shows state changes, pull requests, reviews and CI runs. Use the chips to filter it.

## Related guides

- [Branches and pull requests](branches-and-pull-requests.md)
- [The sidebar](sidebar.md)
- [Settings](settings.md)
