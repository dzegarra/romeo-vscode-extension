# Romeo: Boards & Pull Requests

<img src="https://raw.githubusercontent.com/dzegarra/romeo-vscode-extension/main/media/icon.png" alt="Romeo icon" width="128">

Romeo brings your Azure DevOps Boards work into VS Code: the items assigned to you in your teams' current sprints, with their tasks, parents, dependencies, branches and pull requests. It works with any process: Basic, Agile, Scrum, CMMI and inherited processes with custom types and states. It reads the types and states of your organization, so custom processes work.

## Features

- **Sidebar**: your sprint work, and a "Now" tab with the pull requests to review, the ones that are stuck and the branches to clean up.
- **Work item details**: fields, tasks, dependencies, branches and activity in an editor tab. Move a state or add a task.
- **Branches and pull requests**: create a branch from a work item, then create, publish, complete, review and vote on pull requests.
- **Worktrees**: open a branch in its own worktree from any menu, and see which worktrees can be removed.
- **Sprint timeline**: your sprint on a days axis, with state bars, pull request phases and CI marks.
- **Whole team**: see your teammates' work under yours, with their days off.
- **Release planner**: a release across your teams on a days axis, one lane per team. Run **Romeo: Open the release planner** (`romeo-azdo.planner.open`) to move PBIs and Features between sprints. Settings: `romeo-azdo.planner.teams`, `.release`, `.lockAfterMinutes`, `.epicColours`, `.hideTitlePrefixes`, `.refreshOnReturn` and `.dateFields`.
- **Status bar**: the work items of the branch you have checked out.
- Dark and light themes.

<img src="https://raw.githubusercontent.com/dzegarra/romeo-vscode-extension/main/docs/images/sidebar.png" alt="The Romeo sidebar with the sprint strip and the Now, Work and PRs tabs" width="300">

![The work item details panel with its state bar, next step and fields](https://raw.githubusercontent.com/dzegarra/romeo-vscode-extension/main/docs/images/details.png)

![The sprint timeline with state bars and pull request phases](https://raw.githubusercontent.com/dzegarra/romeo-vscode-extension/main/docs/images/timeline.png)

![The sprint timeline in Whole team mode, with a section for each teammate](https://raw.githubusercontent.com/dzegarra/romeo-vscode-extension/main/docs/images/whole-team.png)

## Get started in 3 steps

1. **Install** Romeo from [Open VSX](https://open-vsx.org/extension/dzegarra/romeo-azdo), then open a folder cloned from Azure DevOps. In VS Code, download the `.vsix` file from Open VSX or from the [GitHub releases](https://github.com/dzegarra/romeo-vscode-extension/releases), then in the Extensions view select **…** > **Install from VSIX…**.
2. **Sign in** with your Microsoft account: select the Romeo icon in the activity bar, then **Sign in**.
3. **Choose the organization and project** if Romeo does not find them in your git remote. Select **Choose project…** in the sidebar, or run **Romeo: Choose project…** from the Command Palette. A cloned folder is not required.

## Guides

- [All guides](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/README.md)
- [Getting started](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/getting-started.md)
- [The sidebar](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/sidebar.md)
- [Work item details](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/work-item-details.md)
- [Branches and pull requests](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/branches-and-pull-requests.md)
- [Fill field values](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/fill-field-values.md)
- [Sprint timeline](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/sprint-timeline.md)
- [Release planner](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/release-planner.md)
- [Settings](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/settings.md)
- [Privacy](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/privacy.md)
- [Troubleshooting](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/troubleshooting.md)

## Privacy

Romeo talks only to Azure DevOps and collects no telemetry.

## Links

- [Report a problem or ask a question](https://github.com/dzegarra/romeo-vscode-extension/issues)
- [Contribute](https://github.com/dzegarra/romeo-vscode-extension/blob/main/CONTRIBUTING.md)
- License: [MIT](https://github.com/dzegarra/romeo-vscode-extension/blob/main/LICENSE)

Romeo is not affiliated with, endorsed or sponsored by Microsoft.

<sub>Azure DevOps, Azure Boards and Visual Studio Code are trademarks of the Microsoft group of companies. They are used only to say what Romeo works with.</sub>

_Named for Romeo, who kept me company through every sprint._
