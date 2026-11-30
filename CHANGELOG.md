# Changelog

All notable changes to Romeo are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## 0.1.1 (pre-release) - unreleased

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
