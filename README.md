# Azure Boards work items for VS Code (working name)

A VS Code extension that shows your Azure DevOps Boards work in the editor: the items assigned to you in your teams' current sprints, with their tasks, parents and dependencies.

It works with **any process**: Basic, Agile, Scrum, CMMI and inherited processes with custom types, states and backlog levels. It learns the process from Azure DevOps and contains no type or state names of its own.

> Status: in development, phase three (features from the old project). The work item details panel (012) is built; its manual check on the four test projects is pending. Not published yet.

## What it does

- **Sidebar**: your items by sprint with their tasks, parents, dependencies and pull requests, and what needs you next.
- **Details panel**: one work item in an editor tab, with its fields, activity and branches.
- **Sprint timeline** (`ado.timeline.open`): your items of the chosen iterations on a days axis, with state bars, pull request phases and marks (push, CI, review, vote, comment), the sprint chip, sections for work waiting for your review, zoom and density, a resizable label column, and an opt-in zZ mark for forgotten work (`ado.timeline.asleepAfterDays`). Read only: it writes nothing to Azure DevOps.
- **Whole team** (in the Sprint timeline): switch **Mine / Whole team** and choose with **People** the teams (their members follow when they join or leave) or the exact people to see. Each one gets a section under yours with their items, their pull requests and what waits for their review, read only. The choice is kept in the settings `ado.team.people` and `ado.team.teams` (you can edit them by hand). Days off entered on the sprint's Capacity page are hatched over the rows, and in Whole team the axis shows who is off each day.
- **Photos**: the sidebar, the Details panel and the Sprint timeline show people's Azure DevOps photos, and their initials for who has none. The setting `ado.avatars.showPhotos` (boolean, default `true`, scope application) turns them on or off: "Show people's Azure DevOps photos. Off: their initials, and the kept photos are deleted." Photos are kept on disk for 7 days (1 day for "no photo"); **Clear the cache** deletes them.

## Building and running

Requirements: Node 22 (`.nvmrc`), VS Code 1.95 or newer.

```sh
npm install
npm run check     # typecheck, tests, lint, format check, build
```

| Script                    | What it does                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `npm run build`           | Bundles `src/extension.ts` into `dist/extension.js` (Vite 8)                                                                   |
| `npm run watch`           | The same, rebuilding on change                                                                                                 |
| `npm run typecheck`       | TypeScript 7, types only                                                                                                       |
| `npm test`                | Vitest: unit tests, the webview pages and every story, the last two in Chromium                                                |
| `npm run lint`            | Oxlint with type-aware rules                                                                                                   |
| `npm run format`          | oxfmt (`format:check` only checks)                                                                                             |
| `npm run package`         | Builds a `.vsix`                                                                                                               |
| `npm run record-fixtures` | Re-records the test fixtures from the test organization (see below)                                                            |
| `npm run storybook`       | Storybook on <http://localhost:6006>: every component and its states, in each VS Code theme (`storybook:build`: a static copy) |

**Run it**: open the folder in VS Code and press **F5** (launch configuration "Run Extension"). Install the recommended Oxc extension for lint and format on save.

## How the project works

The extension is built with spec-driven development: every feature has a specification, a plan and a task list before code is written.

- [.specify/memory/constitution.md](.specify/memory/constitution.md): the principles every change follows (any process, unknown means silent, small request budget, secrets stay secret…).
- [specs/](specs/README.md): the features, in build order, each with `spec.md`, `plan.md` and `tasks.md`.
- [docs/architecture.md](docs/architecture.md): the stack, the modules and their rules.
- [docs/azure-devops-api.md](docs/azure-devops-api.md): verified facts about the Azure DevOps REST API, with ids (`API-…`) that specs and code cite.
- [docs/boards/](docs/boards/README.md): how Azure Boards works, for contributors.

## Tests and fixtures

Pure logic lives in `src/core/` and is tested with real, anonymized answers of a test organization, stored in `test/fixtures/` (one folder per project and process).

To re-record them you need an organization-scoped personal access token with read access to Work Items and Project and Team: copy `.env.example` to `.env` and fill in `AZURE_DEVOPS_EXT_PAT`. `.env` is git-ignored and the recorder never prints the token. It replaces every identity, e-mail and display name with placeholders; `test/fixtures/privacy.test.ts` fails if one is left.

## License

[MIT](LICENSE)
