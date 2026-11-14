# Repos, pull requests and builds (for phase two)

How branches, pull requests, reviews and CI fit with Azure Boards. Verified facts carry `API-GIT-*`, `API-PR-*`, `API-BLD-*`, `API-DEV-*` ids ([../azure-devops-api.md](../azure-devops-api.md)); the rest comes from the REST reference (`https://learn.microsoft.com/en-us/rest/api/azure/devops/git/`) and is marked "docs".

## Branches

- A branch is a ref `refs/heads/<name>`. Create without a commit through `refs`, list with `refs?filter=heads/<prefix>` (prefix match: compare exactly), ahead/behind of every branch against a base in one request (API-GIT-2, API-GIT-3, API-GIT-5).
- **Deleting ignores the `oldObjectId` guard** (API-GIT-4): read the head right before, and only delete what the user confirmed.
- Linking a branch to a work item is an `ArtifactLink` `vstfs:///Git/Ref/{project}%2F{repo}%2FGB{branch}`; it raises the item's revision (API-DEV-1, API-DEV-3). A branch link survives the branch's deletion: existence must be asked to `refs`.
- Branch policies on a target (reviewers, linked work items, build, comment resolution, merge strategy, required reviewers, status checks) block direct pushes (API-GIT-6). Policy types are listed by `GET {project}/_apis/policy/types`.

## Pull requests

- Lifecycle: `active` (draft or published) → `completed` or `abandoned` (docs; `abandoned` not exercised). A draft has no policy evaluations; publishing starts them (API-PR-3).
- Created with linked work items, reviewers and labels in one request (API-PR-1). `#<id>` in the description does not link (only `workItemRefs` and commit messages did, API-DEV-2).
- **Votes**: 10 approved, 5 approved with suggestions, 0 none, -5 waiting for the author, -10 rejected; `hasDeclined` separately (docs; 10 verified). Groups mirror their members' votes; the author cannot be a required reviewer (API-PR-2).
- **What blocks completion** is the list of blocking policy evaluations (`status`: `queued`, `running`, `approved`, `rejected`, `notApplicable`, `broken`); an unmet reviewer policy shows as `queued` (API-PR-3). Merge conflicts are `mergeStatus: conflicts`.
- History lives in threads: system threads for publish, votes, reviewer changes, pushes, auto-complete; text threads for comments, with a status (`active`, `fixed`, `wontFix`, `closed`, `byDesign`, `pending`) (API-PR-4).
- Each push is an iteration with its changed files (API-PR-5).
- Completion: merge strategies `noFastForward`, `squash`, `rebase`, `rebaseMerge` (docs; `squash` verified); options to delete the source branch and to **complete the linked work items** (moves them to their Completed state, open tasks or not: API-PR-6). Auto-complete completes as soon as the blocking policies pass.
- Lists: `GET {project}/_apis/git/pullrequests?searchCriteria.status=active|completed|all&searchCriteria.creatorId=…&searchCriteria.reviewerId=…` across all repositories of the project (docs; `status=active` per repository verified).

## Builds (CI of a PR)

- A PR build runs on `refs/pull/{id}/merge` with `reason: pullRequest` and points to the PR in `triggerInfo` (API-BLD-2). The build policy's evaluation names the build.
- A queued build can wait a long time and has no queue position (API-BLD-2). The timeline (`build/builds/{id}/timeline`) tells which task failed; its `issues` and `log.id` lead to the log lines (API-BLD-1).

## Implications for the extension

- Read policies, never guess them: whether a PR is ready is "every blocking evaluation is approved or not applicable, no conflicts, no vote of -10 or -5 from a required reviewer".
- A completed PR may already have closed its work items (`transitionWorkItems`): check the item's state before proposing to close it.
- Treat a branch as gone only after `refs` says so; treat deletion as unguarded.
