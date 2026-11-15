# Research: Pull requests of my work (read slice)

API facts are cited by id from [docs/azure-devops-api.md](../../docs/azure-devops-api.md).

## R1. Scope

**Decision**: story 1 and the linked PRs of 010 (research R1, R4), producing `PullRequestFacts`. Stories 2–4 and the view come later.

## R2. One project list per cycle (FR-001, SC-002)

**Decision**: each cycle reads `GET {project}/_apis/git/pullrequests?searchCriteria.status=active&$top=200` once. It lists every repository of the project and everyone's PRs (API-PR-7, API-PR-9). From it: **mine** (`createdBy.id` = me), **linked** active PRs (by `repository.id` and `pullRequestId` from the cards' `pullRequestRefs`) and, for 009, the PRs where I am a reviewer.

**Verified on 2026-11-15** (written as API-PR-9): the project-level list answers for all repositories; `searchCriteria.creatorId` and `searchCriteria.reviewerId` filter as named; `searchCriteria.status=completed&searchCriteria.minTime=<iso>&searchCriteria.queryTimeRangeType=closed` returns the PRs closed since that time; `GET _apis/git/pullrequests/{id}` (organization level) reads one PR without its project or repository.

**Rationale**: FR-001 asks for one request per project. One list without `creatorId` serves 008 and 009 together, so the sidebar's idle cycle costs one PR request instead of two. A project with more than 200 active PRs is cut at 200: the store marks the list incomplete, and a linked PR missing from an incomplete list is read by id (R4).

**Alternatives considered**: `creatorId` (mine) plus `reviewerId` (009): two requests per cycle, and linked PRs of others still need the full list.

## R3. Completed PRs of mine

**Decision**: every 10 minutes (006's slow cycle), `status=completed&creatorId=me&minTime=<now − 14 days>&queryTimeRangeType=closed&$top=100`. They feed the track (Finished, completed PR) and 007's branches that can go.

**Rationale**: FR-001 ("completed ones from one request with a time window"); a completed PR does not change, so 10 minutes is plenty.

## R4. Linked PRs that are not active

**Decision**: a card's PR that is not in the active list (completed, abandoned, or cut from an incomplete list) is read once by id (`GET _apis/git/pullrequests/{id}`, API-PR-9). A completed PR is kept for the session; an abandoned one for 10 minutes (it can be reactivated); an active one found this way joins the per-cycle refresh through the list.

**Rationale**: constitution IV, "cache what cannot change".

## R5. Status from the PR, its evaluations and its votes (FR-002, FR-006)

**Decision**: in this order (spec story 1, scenario 2):

1. `abandoned` → status `abandoned`; `completed` → `completed`.
2. Draft → `draft` ("Draft"); no blocking state is reported (a draft's build evaluation is `queued`, which is not a block of the draft: API-PR-3 corrected).
3. `mergeStatus` `conflicts` → `conflicts`.
4. A reviewer vote of -10 or -5 → `changesRequested`.
5. The first **blocking, enabled** evaluation that is not `approved` or `notApplicable`, ranked: `rejected` ones first, then build policies, then the others (the API lists evaluations in no meaningful order: on Agile's `playground`, with two reviewer and build policies, a waiting reviewer policy came before a failed or running build):
6. Auto-complete set → `autoComplete` ("Will complete automatically"); otherwise `ready` ("Ready to complete").

**CI** comes from the build policy's evaluation: `queued` with no `context.buildId` → `queued`; `running` → `running`; `rejected` → `failed`; `approved` → `succeeded`; no build policy → `none`; details not read → `unknown`. A partially succeeded build is reported by Azure DevOps as the evaluation's `rejected` or `approved`, so `partial` is not produced here (story 4's details can add it).

**nothingBlocks**: published, active, `mergeStatus` `succeeded`, no -5/-10 vote, and every blocking enabled evaluation `approved` or `notApplicable`.

**Seen on the seeded data**: a -5 vote also makes "Minimum number of reviewers" `rejected` (the policy forbids downvotes); minimum reviewers is `queued` with no vote (API-PR-3).

## R6. When details are read (FR-003)

**Decision**: for each PR shown (mine active, linked active, 009's reviews), the evaluations (`policy/evaluations`, `7.1-preview.1`) and threads are read when its **fingerprint** changes: `lastMergeSourceCommit.commitId`, `mergeStatus`, `isDraft`, `status`, the reviewers' votes and `autoCompleteSetBy`. While one of its evaluations is `queued` or `running`, they are read again at most every 60 s.

**Threads** give `unresolvedComments` (text threads with status `active` or `pending`) and `publishedAt`: the date of the last `IsDraftUpdate` system thread (API-PR-4), else `creationDate` (a PR created published has no such thread, seen on the seeded data).
