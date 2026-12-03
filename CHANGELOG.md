# Changelog

All notable changes to Romeo are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## 0.3.0 (pre-release) - 2026-12-03

### Added

- One context menu on every work item and pull request, in the sidebar, the timeline and Details: open in Details, the Sprint timeline or Azure DevOps, copy the ID and title, change the state, assign to someone, add a task, link to a pull request or a work item, check out, pull, rebase and open the last CI run.
- Hover cards on work item IDs and avatars: the dependency chain with sprints and team badges, and a person's card with their vote and role.
- Work tab: filters by state, pull request, priority, waiting and duplicates, cards sorted by state and priority, Expand all / Collapse all tasks, and "working on" cards from your branch, worktrees and linked pull requests (settings `romeo-azdo.workingOn.*`).
- PRs tab: a "Next" line on your pull requests, a note with Restart merge when the source is behind, Retarget when the target branch was merged or deleted, a review clock in working time, review notes, Reviewed and Completed periods, Show drafts, and a layout switch for each box.
- Pull request cards list every linked work item, show size, tests, coverage and CI failures, and mark the pull request of the branch you have checked out.
- Sprint timeline: two-line rows, pull requests to review, merged sprints with an Iterations picker, days off of past sprints and a row that flashes when you jump to it.
- New settings for team colours, sleeping cards, the priority field, coverage thresholds, review periods, optional reviews, drafts, merged sprints, reviews on the timeline and confetti.
- Request log in the Output panel (**Romeo: Show the request log**, setting `romeo-azdo.diagnostics.logRequests`).

### Changed

- The sidebar and its cards look as in the earlier Romeo: tabs with a sliding underline, the old palette and fonts.
- Pull request data stays fresher: comments and policy results are read again when they change, and every 10 minutes while the PRs tab is shown.
- The sprint progress uses Azure DevOps Analytics when it is allowed, and falls back to work item queries otherwise.

## 0.1.1 (pre-release) - 2026-11-30

### Changed

- The display name is now "Romeo: Boards & Pull Requests". The extension id `dzegarra.romeo-azdo`, settings and commands do not change.
- Install from Open VSX, or in VS Code from a VSIX file (see the README).

## 0.1.0 (pre-release) - 2026-11-30

Published on Open VSX.

First public pre-release.

### Added

- Sidebar with your sprint work from your teams' current sprints, with tasks, parents and dependencies, and a "Now" tab with the pull requests to review, the ones that are stuck and the branches to clean up.
- Work item details in an editor tab: fields, tasks, dependencies, branches and activity. Move a state or add a task.
- Branches and pull requests: create a branch from a work item, then create, publish, complete, review and vote on pull requests.
- Sprint timeline with state bars, pull request phases and CI marks, and a Whole team mode with your teammates' work and days off.
- Status bar entry with the work items of the branch you have checked out.
- Works with Basic, Agile, Scrum, CMMI and inherited processes, reading the types and states of your organization.
- Microsoft sign-in through VS Code, with a personal access token as an option for organizations where it is not possible. Tokens are kept in VS Code's secret storage.
- Dark and light themes.
- All commands are under the "Romeo" category in the Command Palette.
- Sign out deletes the personal access token stored for the current organization. The Microsoft session stays in VS Code.
- New setting `romeo-azdo.resolvedCountsAsDone` (off by default): when on, items in a Resolved state category count as done in the sprint progress, the timeline, Whole team and the dependencies. By default only Completed counts as done.
- No telemetry. Romeo talks only to Azure DevOps.

### Known limits

- Overriding the colour of a work item state is not supported yet. The timeline and the sidebar use the default colours.
- The number of requests Romeo sends for each feature has not been measured against its target yet, for example a cold load of the sidebar, the first Whole team load and photos after a reload. Use **Romeo: Show Azure DevOps usage** to see what was sent.
- Microsoft sign-in has not been tested in VSCodium and other editors that install from Open VSX. If it fails there, use a personal access token.
- A vote on a draft pull request is refused by Azure DevOps. Romeo tells you so: publish the pull request first.
