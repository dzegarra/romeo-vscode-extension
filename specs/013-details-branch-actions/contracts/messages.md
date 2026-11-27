# Messages (page ↔ host), changes to 012

Validated in `src/webview/detailsProtocol.ts` (unknown or malformed → dropped).

## Page → host

| Message              | Fields                                                                       | Host does                                                                               |
| -------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `action`             | `action: "newBranch"` (added to `DetailsActionName`)                         | 007's create flow for the shown item with `{ pick: "always", workspace }` (research R3) |
| `branchAction` (new) | `action: "createPullRequest"`, `repoId` (≤ 64 chars), `branch` (≤ 250 chars) | `createPullRequestFor(deps, { repoId, branch })` (research R4)                          |
| `branchAction` (new) | `action: "openPullRequest"`, `repoId`, `branch`, `prId` (positive integer)   | opens the PR as Open PR #N does                                                         |

The host checks that `repoId` and `branch` are a branch row of the shown item before running anything.

## Host → page

`state` unchanged in shape; the view model's `branches` becomes `BranchesModel` (data-model.md).
