# Data model: Pull requests of my work (read slice)

The output is `PullRequestFacts` of [specs/010-sidebar/contracts/inputs.md](../010-sidebar/contracts/inputs.md) §3. This file says how each field is computed.

## Inputs

| Input                     | From                                                                                                                          | Notes                                        |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Active PRs of the project | `{project}/_apis/git/pullrequests?searchCriteria.status=active&$top=200` (R2)                                                 | every cycle; `complete` false at 200         |
| My completed PRs          | same, `status=completed&creatorId&minTime&queryTimeRangeType=closed` (R3)                                                     | every 10 min                                 |
| A closed linked PR        | `_apis/git/pullrequests/{id}` (R4)                                                                                            | once (completed) or every 10 min (abandoned) |
| Evaluations of a PR       | `{project}/_apis/policy/evaluations?artifactId=vstfs:///CodeReview/CodeReviewId/{projectId}/{id}` (`7.1-preview.1`, API-PR-3) | by fingerprint (R6)                          |
| Threads of a PR           | `_apis/git/repositories/{repoId}/pullrequests/{id}/threads` (API-PR-4)                                                        | by fingerprint (R6)                          |
| Cards                     | 004 list, `pullRequestRefs` (010 T007)                                                                                        | which PRs are linked, and to which items     |

## PullRequestFact (built by `core/pullRequests/facts.ts`)

| Field                               | Rule                                                                                                                         |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `key`                               | `<repository.id>/<pullRequestId>` (repository id as given)                                                                   |
| `repoId`, `repoName`, `id`, `title` | from the PR                                                                                                                  |
| `sourceBranch`                      | `sourceRefName` without `refs/heads/`                                                                                        |
| `mine`                              | `createdBy.id` = me                                                                                                          |
| `author`                            | `createdBy.displayName`                                                                                                      |
| `isDraft`, `status`                 | from the PR                                                                                                                  |
| `publishedAt`                       | absent for a draft; else the last `IsDraftUpdate` thread's date, else `creationDate` (R6)                                    |
| `closedAt`                          | `closedDate` of a completed or abandoned PR                                                                                  |
| `statusId`                          | R5: `draft`, `conflicts`, `changesRequested`, `ci`, `approvals`, `policy`, `autoComplete`, `ready`, `completed`, `abandoned` |
| `ci`                                | R5; `unknown` until the evaluations are read                                                                                 |
| `changesRequested`                  | a vote of -10 or -5                                                                                                          |
| `conflicts`                         | `mergeStatus` = `conflicts`                                                                                                  |
| `unresolvedComments`                | text threads `active` or `pending`; 0 until threads are read                                                                 |
| `nothingBlocks`                     | R5; false until the evaluations are read                                                                                     |
| `autoComplete`                      | `autoCompleteSetBy` present                                                                                                  |
| `workItemIds`                       | the listed cards that link this PR (no request): the ids of the card items or task rows whose `pullRequestRefs` name it      |

`PullRequestStatus` (`core/pullRequests/status.ts`) also gives the label of the status ("Draft", "Conflicts", "Changes requested", "CI failed", "CI running", "CI queued", "Waiting for approval", the policy's name, "Will complete automatically", "Ready to complete", "Completed", "Abandoned"), which 010's PR card shows.

## PullRequestFacts (built by the store)

| Field    | Rule                                                                                                                             |
| -------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `mine`   | my active PRs (from the list) and my PRs completed in the window; `unknown` before the first list, `failed` when the list failed |
| `linked` | every PR of the cards' `pullRequestRefs` that has been read, keyed by `key`; others absent                                       |

## Fingerprint

`JSON.stringify([status, isDraft, mergeStatus, lastMergeSourceCommit?.commitId, reviewers.map(id, vote), autoCompleteSetBy?.id])`: details are read again when it changes (R6).
