# Branches and pull requests

This guide covers creating a branch from a work item, and creating, publishing, completing, reviewing and voting on pull requests.

These actions write to Azure DevOps. With a personal access token you need the Code (Read & write) and Work Items (Read & write) scopes. See [Getting started](getting-started.md).

## Create a branch for a work item

1. Right-click a work item card and choose **Create branch for work item…**. You can also use the Command Palette.
2. Romeo picks the repository of your workspace and its default branch as the base. If the default branch is missing, it asks you for a base.
3. Edit the proposed name and press `Enter`. The name follows `romeo-azdo.branches.nameTemplate` and is checked as you type, for example "The name cannot have a space."

Romeo creates the branch on the server, links it to the work item and checks it out. If you have uncommitted changes, it asks "Switch to the branch?" and offers to stash or bring them along. Nothing is discarded.

If the branch already exists, Romeo offers to link it to the work item and check it out.

## Delete branches of finished pull requests

Run **Romeo: Delete branches of finished pull requests…**, tick the branches and confirm. Romeo deletes them on the server and locally. A branch that moved after its pull request merged is kept.

## Create a pull request

1. Check out the branch. It cannot be the default branch.
2. Run **Romeo: Create pull request for the current branch…**. If the branch is not on the server, Romeo offers to push it.
3. Enter a title. It starts as the title of the first linked work item.
4. Choose **Create as draft**, **Create and publish**, or **Change target…**. The order follows `romeo-azdo.pullRequests.createAsDraft`.

Romeo links the work items of the branch to the pull request.

## Publish a draft

Run **Romeo: Publish pull request…** or right-click the pull request. Publishing asks the reviewers and starts the policies of the target branch.

## Complete a pull request

Run **Romeo: Complete pull request…**. Romeo asks in three steps:

1. The merge strategy: Squash merge, Merge (no fast-forward), Rebase and fast-forward, or Semi-linear merge. Only the ones your policy allows appear.
2. The options: delete the source branch, and complete the linked work items.
3. A confirmation. If the pull request changed since you looked, nothing is completed.

To complete it once the policies pass, run **Romeo: Complete pull request when policies pass…**. Cancel it with **Romeo: Cancel auto-complete…**.

## Find out why the CI failed

Run **Romeo: Why did the CI fail?** on a pull request. Romeo names the failed task, shows an excerpt of the log and offers to open the run.

## Review a pull request

Run **Romeo: Review pull request…**. Choose **Check out here**, or **Open in a worktree** to review in a new window without touching your current branch. Romeo then opens the linked work items in your browser.

To vote, run **Romeo: Vote on pull request…** and choose Approve, Approve with suggestions, Wait for author, Reject or Reset vote. A comment is optional.

## Work in a worktree

From the menu of a card, a task, a branch or a pull request, **Open in worktree** opens the branch in a new window. Romeo creates the folder `<repo>.worktrees/<branch>` next to the main folder the first time, and opens the same folder after that. **Remove worktree** asks first and keeps the branch. **Delete branch** removes the branch's worktree first. A worktree with uncommitted changes is removed only after you confirm, and a locked one is skipped.

With uncommitted changes, **Checkout** offers **Open in a worktree** first, then **Stash and switch** and **Bring the changes**. The `romeo-azdo.checkout.mode` setting can make Checkout always switch the branch, or always open a worktree.

### Leftover worktrees

The **Worktrees** view, below My sprint work, sorts the repository's worktrees into **Can be removed**, **Idle** and **In use**. A worktree can be removed when its pull request is completed or abandoned, its review is over, or its work item is closed. A worktree whose pull request or work item Romeo could not read stays In use. Romeo tells you once when a worktree can be removed. **Clean Up Worktrees…** removes the ones you pick from those, and **Remove Worktrees…** lets you pick from all of them.

The status bar shows `main` in the main folder and `worktree`, highlighted, in a worktree. Select it to show the Worktrees view, or, from a worktree, to open the main folder.

## Related guides

- [The sidebar](sidebar.md)
- [Work item details](work-item-details.md)
- [Troubleshooting](troubleshooting.md)
