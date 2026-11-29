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

## Write slice (phase two, step 5)

See plan.md, "Write slice". Tests first. The test organization may be written to; throwaway PRs in `playground` of `My Agile Project`.

- [x] T012 Verify on the test organization and record in docs/azure-devops-api.md: the merge-strategy policy (type id, `settings.allowSquash`…), complete with a stale `lastMergeSourceCommit` (the error), cancel auto-complete (`autoCompleteSetBy: null`?), the build timeline and log line range (`…/logs/{id}?startLine&endLine`)
- [x] T013 [P] [US2] Test + implement `src/core/pullRequests/create.ts`: title from the linked item (the first linked card), else the branch name; target the default branch; work items linked to the branch; draft from the setting
- [x] T014 [P] [US3] Test + implement `src/core/pullRequests/complete.ts`: allowed strategies from the policies (none → all four), defaults, the open-children warning from the sprint list, the effects text
- [x] T015 [P] [US4] Test + implement `src/core/pullRequests/ciLog.ts` on a recorded failed timeline and log of the seed (record them in `test/fixtures/` if missing)
- [x] T016 [US2] Endpoints create and update in `src/azdo/endpoints/pullRequests.ts`; timeline and log in a builds endpoint; tests with the fake gateway
- [x] T017 [US2] `src/vscode/pullRequestActions.ts`: `romeo-azdo.createPullRequest` (push when needed, title input, confirmation pick, setting `romeo-azdo.pullRequests.createAsDraft`), `romeo-azdo.publishPullRequest` (modal); menu entries with context keys on the PR card [FR-004]
- [x] T018 [US3] `romeo-azdo.completePullRequest` and `romeo-azdo.autoCompletePullRequest` as the three-step quick pick of plan.md; `romeo-azdo.cancelAutoComplete`; the last merge source commit the user saw is sent [FR-004]
- [x] T019 [US4] `romeo-azdo.showCiFailure`: read-only `romeo-azdo-ci:` document, **Open run in browser** [FR-005]
- [x] T020 After each write the PR store re-reads the PR and the sidebar refreshes; check on `playground`: create draft, publish, complete with squash and delete source, auto-complete, a failed CI log; record in docs/phase-one-validation.md
