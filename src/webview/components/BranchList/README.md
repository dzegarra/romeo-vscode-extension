# BranchList

The branches linked to a work item, in the details panel (012 story 3). Ported from the old project's `BranchRows`, without its fixed stations, naming rules and repository names, and redrawn on the tokens.

## Props

`branches`: `BranchRowModel[]` (`name`, `repository?`, `checkedOut?`, `ahead?`, `behind?`, and 013's `repoId?`, `deleted?`, `pullRequests?`, `canCreatePullRequest?`, `creating?`), `onOpenPullRequest?(repoId, branch, prId)`, `onCreatePullRequest?(repoId, branch)`.

## States

- **Checked out**: an accent "checked out" badge.
- **Ahead / behind**: "3 ahead, 0 behind", only when a count is known.
- **Name only**: a branch that is not in the user's list: the name and its repository, nothing else.
- **None**: nothing is rendered; `BranchSection` shows its own "No branch linked yet." row (muted) when New branch is available.

- **Pull request (013 story 4)**: at the end of the row, one neutral `Badge` with the `git-pr` icon per active PR, "!57 Waiting for 1 approval" (008's status label, or "Draft"). It is a transparent button (aria-label "Open pull request !57", tooltip "Open !57 in Azure DevOps: ...") and a click calls `onOpenPullRequest`. Two PRs: two badges.
- **No active PR**: a small outlined **Create PR** (`Button` `mini` variant, `git-pr` icon) when `canCreatePullRequest`; a click calls `onCreatePullRequest`.
- **Creating**: the button gives way to the blue `Spinner` and "Creating PR…".
- **Deleted**: the name is struck through and muted, the meta reads "{repository} · deleted", no badge, no button.
- **Unlisted**: no badge, no button (the model has no such fields).

The name is monospace and is cut with an ellipsis when it does not fit (the full name is its tooltip).

## BranchSection (013 story 2)

The section: heading "Branches", the count (omitted at 0), a spacer and, at the right end, **New branch** (a `Button` `link` variant with the `plus` icon) when the item is listed (`canNewBranch`). Props: `branches`, `canNewBranch`, `creating?`, `onNewBranch?`. While `creating`, the button is replaced by the blue `Spinner` and "Creating branch…". Not listed and no branch: nothing is rendered; not listed with branches: the heading has no button.
