# Romeo: Boards & Pull Requests

Romeo brings your Azure DevOps Boards work into VS Code: the items assigned to you in your teams, your pull requests, ones that wait for your vote, and much more. It works with any process supported by Azure Boards, including custom processes, work item types and fields.

## Main Features

- **Sidebar**: It keeps you up to date with what needs your attention: Someone is asking for your vote on their PRs or there's an observation waiting for your reply? Do you have a Work Item that is ready to be completed or maybe you got a rejection? Did you forget to fill in a required field in your Work Item?
- **Work item details**: Get a summary of the details, dependencies, and history of a single Work Item. All you need to know about it in a single page.
- **Branches and pull requests**: Assistance for creating branches and PRs linked to Work Items that follow your team's naming conventions. Monitor the state of CI pipelines linked to your PRs.
- **Worktrees**: Open a branch in its own worktree from any menu, and see which worktrees can be removed.
- **Sprint timeline**: Your sprint on a days axis, where you can see their progress over time, and the progress of their Tasks and Pull Requests. Votes received, comments, CI events, all in one chart.
- **Whole team views**: Choose the teams or teammates you want to track too. Including their days off.
- **Release planner**: A release board across your teams on a days axis that you can use not only to review the release plan, but to update it too. Drag Work Items and Features between sprints to plan them, or between people's lanes to assign them, draw dependency links, and keep Feature and Epic dates on check.
- **Capacity planner**: Each team's and person's load per sprint against their capacity, by team or by person. Define the capacity of the teams' members per iteration and let the tool do its job (supports hours, days, and Points on Backlog Items).
- **Team rules**: This extension comes with several validation rules for Work Items and Pull Requests that you can configure to enforce rules that you may have in your team. Their documentation and examples can be found in [the guides](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/team-rules.md).
- **Automatic fill of field values**: Tired of entering values by hand in certain fields of your Work Items? That probably can be automated.
- **Status bar**: See where you are and critical alerts at all times in the status bar.

## Screenshots

<!-- docs:images start: written by `npm run docs:images`, do not edit -->

<img src="https://raw.githubusercontent.com/dzegarra/romeo-vscode-extension/main/docs/images/sidebar.png" alt="The Now tab of the Romeo sidebar with pull requests to review, to unblock and to ship, and the work in progress" width="300">

![The work item details panel with description, branches, tasks, activity and fields](https://raw.githubusercontent.com/dzegarra/romeo-vscode-extension/main/docs/images/details.png)

![The sprint timeline with state bars and pull request phases](https://raw.githubusercontent.com/dzegarra/romeo-vscode-extension/main/docs/images/timeline-normal.png)

![The sprint timeline in Whole team mode, with a section for each teammate](https://raw.githubusercontent.com/dzegarra/romeo-vscode-extension/main/docs/images/timeline-whole-team-ready.png)

![Teams, areas and iterations: the sprints each team follows](https://raw.githubusercontent.com/dzegarra/romeo-vscode-extension/main/docs/images/structure.png)

![The release planner while you edit the plan: a card moving to another sprint and the list of changes](https://raw.githubusercontent.com/dzegarra/romeo-vscode-extension/main/docs/images/planner-editing.png)

![The capacity planner comparing task hours with each team's and person's capacity](https://raw.githubusercontent.com/dzegarra/romeo-vscode-extension/main/docs/images/planner-capacity-by-team-task-hours.png)

![The glossary with the work item types, states and fields of the project, ready to copy](https://raw.githubusercontent.com/dzegarra/romeo-vscode-extension/main/docs/images/glossary.png)

<!-- docs:images end -->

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
- [Team rules](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/team-rules.md)
- [Fill field values](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/fill-field-values.md)
- [Sprint timeline](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/sprint-timeline.md)
- [Release planner](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/release-planner.md)
- [People and capacity](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/people-and-capacity.md)
- [Usage and limits](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/usage-and-limits.md)
- [Settings](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/settings.md)
- [Privacy](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/privacy.md)
- [Troubleshooting](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/troubleshooting.md)

## Privacy

Romeo talks only to Azure DevOps and fetch your calendar details is you provide a link to an ICS file. It collects no telemetry.

## Links

- [Report a problem or ask a question](https://github.com/dzegarra/romeo-vscode-extension/issues)
- [Contribute](https://github.com/dzegarra/romeo-vscode-extension/blob/main/CONTRIBUTING.md)
- License: [MIT](https://github.com/dzegarra/romeo-vscode-extension/blob/main/LICENSE)

Romeo is not affiliated with, endorsed or sponsored by Microsoft.

<sub>Azure DevOps, Azure Boards and Visual Studio Code are trademarks of the Microsoft group of companies. They are used only to say what Romeo works with.</sub>

_Named for Romeo, who kept me company through every sprint._
