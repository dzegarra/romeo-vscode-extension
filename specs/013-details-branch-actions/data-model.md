# Data model: 013

Changes to the page models of 012 (src/webview/detailsProtocol.ts).

## BranchRowModel (extended)

| Field                  | Type                                                 | Rule                                                              |
| ---------------------- | ---------------------------------------------------- | ----------------------------------------------------------------- |
| `name`                 | string                                               | as 012                                                            |
| `repository?`          | string                                               | as 012                                                            |
| `repoId?`              | string                                               | listed items only; needed for the row actions                     |
| `checkedOut?`          | boolean                                              | as 012                                                            |
| `deleted?`             | true                                                 | `branchFacts.exists` says false                                   |
| `pullRequests?`        | `{ id, isDraft, status: string }[]`                  | active PRs from this repo and branch; `status` is 008's label     |
| `canCreatePullRequest?`| true                                                 | listed, exists known true, no active PR (FR-007)                  |
| `creating?`            | true                                                 | the row's Create PR flow is running (FR-010)                      |

Invariant (SC-003): `pullRequests` non-empty and `canCreatePullRequest` are never both set.

## ChildRowModel (tasks mode, extended)

| Field           | Type                         | Rule                                         |
| --------------- | ---------------------------- | -------------------------------------------- |
| `branches?`     | string[]                     | branch names linked to the task (`repo: branch` when the repo name is known) |
| `pullRequests?` | `{ id: number; title?: string }[]` | PRs linked to the task                |

Relations not read → both absent (no icon).

## ActionsModel

Unchanged. `DetailsActionName` gains `"newBranch"`.

## BranchesModel (new, replaces `branches: BranchRowModel[]` in the view model)

| Field          | Type               | Rule                                              |
| -------------- | ------------------ | ------------------------------------------------- |
| `rows`         | BranchRowModel[]   | as above                                          |
| `canNewBranch` | boolean            | the item is listed (FR-003)                       |

The Branches section is shown when `rows` is non-empty or `canNewBranch`.

## Repository choice (extension host only)

`{ repo: GitRepository; inWorkspace: boolean | undefined; preselected: boolean }` — `undefined` when the remotes could not be read (no mark).
