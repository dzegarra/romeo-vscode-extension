# Contributing to Romeo

Thanks for helping. This page explains how to build, run and test Romeo. To use the extension, read the [user guides](docs/guide/README.md).

## Requirements

- Node 22 (see `.nvmrc`).
- VS Code 1.95 or newer.

```sh
npm install
npm run check     # typecheck, tests, lint, format check, build, package check, settings doc check
```

## Scripts

| Script                       | What it does                                                                                                                                                                                                |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run build`              | Bundles `src/extension.ts` into `dist/extension.js` and the webviews (Vite)                                                                                                                                 |
| `npm run watch`              | The same, rebuilding on change                                                                                                                                                                              |
| `npm run typecheck`          | TypeScript, types only                                                                                                                                                                                      |
| `npm test`                   | Vitest: unit tests, the webview pages and every story, the last two in Chromium                                                                                                                             |
| `npm run lint`               | Oxlint with type-aware rules                                                                                                                                                                                |
| `npm run format`             | oxfmt (`format:check` only checks)                                                                                                                                                                          |
| `npm run check:settings-doc` | Checks that `docs/guide/settings.md` matches the settings of `package.json`                                                                                                                                 |
| `npm run check`              | Everything above, plus the package check, in one go                                                                                                                                                         |
| `npm run package`            | Builds a `.vsix`                                                                                                                                                                                            |
| `npm run record-fixtures`    | Re-records the test fixtures from the test organization (see below)                                                                                                                                         |
| `npm run storybook`          | Storybook on <http://localhost:6006>: every component and its states, in each VS Code theme (`storybook:build`: a static copy)                                                                              |
| `npm run docs:images`        | Rebuilds Storybook and screenshots the stories tagged `readme` into `docs/images/`, then rewrites the README between its `docs:images` markers. A tagged story needs `parameters: { readme: { alt: "…" } }` |

## Run the extension

Open the folder in VS Code and press **F5** (launch configuration "Run Extension"). Install the recommended Oxc extension for lint and format on save.

## Before you open a pull request

- Format the files you changed with `npx oxfmt <files>`, or everything with `npm run format`. Never use Prettier: this project does not use it and its output differs.
- Lint with `npm run lint`.
- Run `npm run check`. It must pass.
- If you add or change a setting, update `docs/guide/settings.md`. `npm run check:settings-doc` fails when it does not match.

## How the project works

Romeo is built with spec-driven development: every feature has a specification, a plan and a task list before code is written.

- [.specify/memory/constitution.md](.specify/memory/constitution.md): the principles every change follows (any process, unknown means silent, small request budget, secrets stay secret…).
- [specs/](specs/README.md): the features, in build order, each with `spec.md`, `plan.md` and `tasks.md`.
- [docs/architecture.md](docs/architecture.md): the stack, the modules and their rules.
- [docs/data-flow.md](docs/data-flow.md): how data reaches a component and the rules for keeping redraws small.
- [docs/azure-devops-api.md](docs/azure-devops-api.md): verified facts about the Azure DevOps REST API.
- [docs/boards/](docs/boards/README.md): how Azure Boards works.
- [docs/design-system.md](docs/design-system.md): read it before any UI work.

## Tests and fixtures

Pure logic lives in `src/core/` and is tested with real, anonymized answers of a test organization, stored in `test/fixtures/` (one folder per project and process).

To re-record them you need your own test organization and an organization-scoped personal access token with read access to Work Items and Project and Team. Copy `.env.example` to `.env` and fill in `AZURE_DEVOPS_EXT_PAT`. `.env` is git-ignored and the recorder never prints the token. It replaces every identity, e-mail and display name with placeholders, and `test/fixtures/privacy.test.ts` fails if one is left. Never commit real names, organizations or tokens.

## CI and releases

CI (`.github/workflows/ci.yml`) runs on every push to `main` and every pull request. On Linux it runs `npm run check` (type check, tests including the browser and story tests, lint, format, build, package check, settings doc and notices) and keeps the VSIX as an artifact. Windows and macOS run the same checks without the browser tests, whose screenshot references are recorded on Linux. A separate job, `npm run check:words`, scans the whole history for words kept in repository secrets; it prints only where a match is, never the word.

To release, run `npm run release` on `main` and answer the prompts (or `npm run release -- <version>`). Pre-releases use an odd minor (0.1.x, 0.3.x). [release-it](https://github.com/release-it/release-it) runs `npm run check`, shows the changelog entries, bumps `package.json`, writes the `## <version>` section of `CHANGELOG.md`, commits, tags `v<version>` and pushes. `scripts/changelog.mjs` builds the section from the commits on `main` since the last tag, one entry per commit and per merged pull request (by its title); entries written by hand under `## Unreleased` replace them. Add `--dry-run` to see the steps without changing anything.

A release is cut by pushing a tag `v<version>` that matches `package.json`. The workflow builds and checks the VSIX, then publishes it at once (the `release` environment has no required reviewers) to the Visual Studio Marketplace and Open VSX and creating the GitHub release from the matching `CHANGELOG.md` section. The Marketplace steps are commented out until the Marketplace approves the extension; when they are on, a Marketplace refusal does not block Open VSX and the GitHub release, and the workflow fails to show it.

## License

By contributing you agree that your work is released under the [MIT license](LICENSE).
