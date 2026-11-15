---
description: "Tasks of 008, read slice: the PullRequestFacts that 010 consumes"
---

# Tasks: Pull requests of my work (read slice)

**Input**: [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/pull-request-facts.md](contracts/pull-request-facts.md), [quickstart.md](quickstart.md), [spec.md](spec.md)

**Scope**: story 1 and the linked PRs of 010. Stories 2–4 and the view are not in these tasks (plan, Summary).

**Tests**: included (constitution VI, FR-006). A test task comes before its implementation and must fail first.

## Phase 1: Setup

- [x] T001 [P] Add to `src/core/answers.ts`: `PullRequestAnswer` (`pullRequestId`, `repository { id, name, project? }`, `status`, `isDraft`, `title`, `createdBy { id, displayName }`, `creationDate`, `closedDate?`, `sourceRefName`, `targetRefName`, `mergeStatus?`, `reviewers [{ id, displayName, vote, isRequired?, hasDeclined? }]`, `autoCompleteSetBy?`, `lastMergeSourceCommit?`), `PolicyEvaluation` (`evaluationId`, `status`, `configuration { isEnabled, isBlocking, type { id, displayName } }`, `context? { buildId? }`), `PullRequestThread` (`id`, `status?`, `publishedDate?`, `lastUpdatedDate?`, `properties?`, `comments [{ commentType }]`).
- [x] T002 [P] Create `src/azdo/endpoints/pullRequests.ts` (no logic): `projectPullRequests(gateway, org, project, criteria)` (`searchCriteria.status`, `creatorId`, `reviewerId`, `minTime`, `queryTimeRangeType`, `$top`; API-PR-9), `pullRequestById(gateway, org, id)`, `policyEvaluations(gateway, org, project, projectId, prId)` (`7.1-preview.1`, API-PR-3), `pullRequestThreads(gateway, org, repoId, prId)` (API-PR-4).
- [x] T003 [P] Extend `test/support/pullRequestFixtures.ts` with `recordedEvaluations(slug, prId)`, `recordedThreads(slug, prId)` and `prByBranch(slug, branchSuffix)` over the recorded seed.

## Phase 2: User Story 1 - My pull requests and what blocks them (P1)

**Goal**: `PullRequestFacts` (mine and linked) with statuses computed from Azure DevOps data only.

**Independent Test**: quickstart.md's table holds on the five recorded projects; the store's idle cycle costs one request per project.

- [x] T004 [P] [US1] Test `src/core/pullRequests/status.test.ts`: `prStatus(pr, evaluations | undefined)` per research R5, in its order, on the recorded seed of the five projects (quickstart.md's table) plus hand-made cases: conflicts before changes requested; a non-blocking or disabled evaluation ignored; an unknown policy type named by its `displayName`; a -10 vote; no evaluations read: `ci: "unknown"`, `nothingBlocks: false`; a draft's queued build evaluation is not a block.
- [x] T005 [US1] Implement `src/core/pullRequests/status.ts` (T004): `{ statusId, label, ci, changesRequested, conflicts, nothingBlocks, autoComplete }`.
- [x] T006 [P] [US1] Test `src/core/pullRequests/facts.test.ts`: `toFact(pr, details, meId, workItemIds)` per data-model.md (`key`, `sourceBranch`, `mine`, `author`, `publishedAt` from the last `IsDraftUpdate` thread else `creationDate`, absent for a draft; `closedAt`; `unresolvedComments` = text threads `active` or `pending`); `fingerprint(pr)` changes with a vote, a push, `isDraft`, `status`, `mergeStatus` and auto-complete, and not with the title; `linkedKeys(cards)` lists the cards' `pullRequestRefs` as keys with their item ids.
- [x] T007 [US1] Implement `src/core/pullRequests/facts.ts` (T006).
- [x] T008 [P] [US1] Test `src/store/pullRequestStore.test.ts` with a fake gateway, requests counted:
  - First refresh: one active list, one completed list, details of every PR shown (mine and linked).
  - Idle refresh: one request (the active list).
  - A changed fingerprint re-reads that PR's details only; a `running` evaluation re-reads them after 60 s, not before.
  - A linked PR missing from the active list is read by id once (completed) and kept; abandoned again after 10 minutes.
  - The completed list again after 10 minutes, not before.
  - A failed active list: `mine` failed, the last `linked` kept.
  - `active` exposes the list for 009; `watch(keys)` adds PRs whose details are kept fresh.
- [x] T009 [US1] Implement `src/store/pullRequestStore.ts` (T008), feature "pull requests" on every request, `clear()` for Refresh.

**Checkpoint**: 010's track and queue have their pull request input.

## Phase 3: Polish

- [x] T010 [P] Update `docs/architecture.md` Modules (`core/pullRequests/`, `store/pullRequestStore.ts`, `azdo/endpoints/pullRequests.ts`) and `specs/README.md` (008's read slice).
- [x] T011 Run every check (typecheck, tests, lint, format of the new files, build).

## Dependencies

T001–T003 in parallel; then T004/T006/T008 tests (in parallel), each before its implementation; T009 after T005 and T007; polish last. Wiring the store is 010 T041.
