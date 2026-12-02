# Getting started

This guide takes you from installing Romeo to seeing your sprint work in VS Code.

## Install Romeo

Romeo is published on [Open VSX](https://open-vsx.org/extension/dzegarra/romeo-azdo). You need VS Code 1.95 or newer.

- **VSCodium and other editors that use Open VSX**: open the Extensions view (`Ctrl+Shift+X`), search for "Romeo" and select **Install**.
- **VS Code**: download the `.vsix` file from Open VSX or from the [GitHub releases](https://github.com/dzegarra/romeo-vscode-extension/releases). In the Extensions view, select **…** > **Install from VSIX…** and pick the file.

Romeo adds a **Romeo** icon to the activity bar. Select it to open the **My sprint work** view. This is the sidebar. You can open it without any folder. Until you sign in and choose a project, it shows "Sign in to Azure DevOps" or "Choose a project".

## Sign in with your Microsoft account

The account must have access to your Azure DevOps organization.

1. In the sidebar, select **Sign in**. You can also run **Romeo: Sign in** from the Command Palette.
2. VS Code shows its account picker. Choose the Microsoft account you use for Azure DevOps, or add another one.
3. A browser window opens for the Microsoft login. Finish it there.

You do not enter a password in Romeo. Romeo asks you to sign in only when you ask for it. Background refreshes never open a sign-in window.

If your account is not listed, the login fails or you close the dialog, nothing changes and you can try again. See [Troubleshooting](troubleshooting.md).

## Choose the organization and project

A cloned folder is not required. If you open a folder cloned from Azure DevOps, Romeo reads its git remote and finds the organization and project itself. Otherwise the sidebar says "Choose a project", and you choose it yourself:

1. Select **Choose project…** in the sidebar, or run **Romeo: Choose project…** from the Command Palette.
2. If the organization is unknown, enter its name. It is the part after `https://dev.azure.com/`. For `https://dev.azure.com/example-org` the name is `example-org`. In the older form `https://example-org.visualstudio.com` it is also `example-org`.
3. Pick your project in the list, for example "My project".

Romeo saves your choice in the settings `romeo-azdo.organization` and `romeo-azdo.project`. To edit them by hand, open Settings (`Ctrl+,` or `Cmd+,`) and search for "romeo-azdo". These two can be set in your user settings or in the workspace settings. In a workspace you do not trust, Romeo ignores the workspace values and does not read git remotes, so use your user settings or trust the workspace. Of the other Romeo settings, only `romeo-azdo.states.colors` can also be set per workspace; the rest are user settings.

## Check that it works

After sign-in and project choice, the sprint strip and the items assigned to you in your current sprint appear in the sidebar.

## Choose your teams

Romeo shows the current sprint of each team you follow. By default it follows the teams you belong to.

To change this, run **Romeo: Choose teams…**, tick the teams and confirm. Your own teams are listed first. A team marked "not set up" has no sprints, area or backlog iteration in Azure DevOps.

If you belong to no team, the sidebar says "Pick the teams you work with". If no followed team has a current sprint, it says "No sprint running". In both cases select **Choose teams…**, or see [Troubleshooting](troubleshooting.md).

## Use a personal access token instead

Use a personal access token (PAT) only if Microsoft sign-in is not possible for your organization.

A token needs these scopes. Without one, the matching feature fails and the rest keeps working.

| Scope                      | What it serves                                                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Work Items (Read & write)  | Reading work items, sprints and the process. Writing: moving a state, adding a task, linking a branch.                         |
| Code (Read & write)        | Pull requests, reviews and policies. Writing: create and delete branches, create, publish, complete and vote on pull requests. |
| Build (Read)               | CI status and "Why did the CI fail?".                                                                                          |
| Project and Team (Read)    | Listing projects and teams, and connecting at all.                                                                             |
| Graph (Read), optional     | People's photos. Without it Romeo shows initials.                                                                              |
| Analytics (Read), optional | Whole-sprint counts in sprint headers. Without it Romeo counts with three queries per sprint.                                  |

To create the token:

1. In Azure DevOps, open User settings, then Personal access tokens, then **New Token**.
2. Choose your organization (not "All accessible organizations") and a short expiry.
3. Under Scopes, choose **Custom defined** and tick the scopes in the table.
4. Create the token and copy it.
5. In VS Code, run **Romeo: Use a personal access token…** and paste it.

Romeo stores the token in VS Code's secret storage, per organization. While a token is stored for an organization, Romeo uses it instead of your Microsoft session. To go back to Microsoft sign-in, run **Romeo: Remove personal access token**.

## Next steps

- [The sidebar](sidebar.md)
- [Troubleshooting](troubleshooting.md)
- [Settings](settings.md)
- [Privacy](privacy.md)
