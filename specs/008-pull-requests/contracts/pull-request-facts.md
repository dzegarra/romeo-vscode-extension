# Contract: what the read slice of 008 gives and takes

## Gives

- **`PullRequestFacts`** (to 010 and 007), the shape of [specs/010-sidebar/contracts/inputs.md](../../010-sidebar/contracts/inputs.md) §3, with `sourceBranch` (added by 007's plan) and `author` filled.
- **The active list of the project** (to 009): `PullRequestStore.active` is the last answer of the project's active list (`Known`), with each PR's details when read, so 009 picks the PRs where the user is a reviewer without another request. 009 asks the store to keep the details of its PRs fresh (`watch(predicate)`, a test on the active list's PRs, applied in the same cycle), the same way as 008's own.
- **`prStatus`** (`core/pullRequests/status.ts`): status id and label, for 010's PR card and filter (statusIds of data-model.md).

## Takes

- From 004: the cards' `pullRequestRefs` (which PRs are linked) and their ids (`workItemIds`).
- From 001: the connection (organization, project, project id) and the user's id.

## Promises

- One active-list request per project and cycle, whatever 008, 009 and 010 need (research R2).
- A PR's details are read only when it changed, or every 60 s at most while an evaluation runs (FR-003).
- Nothing is read while the sidebar is hidden (010 FR-011): the store refreshes only when asked.
- `core/pullRequests/` imports neither `vscode` nor `src/azdo`.
