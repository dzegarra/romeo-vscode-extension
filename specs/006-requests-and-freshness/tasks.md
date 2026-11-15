# Tasks: Requests, caching and freshness

**Input**: [spec.md](spec.md), [plan.md](plan.md). Format and rules: see [001 tasks](../001-connection-and-sign-in/tasks.md).

**Depends on**: 001 Phase 1–2 (`gateway.ts` exists). Phase 2 here must be done before 002–004 make real requests.

## Phase 2: Foundations (the gateway, blocking 002–004)

- [x] T001 [P] Test `src/azdo/gateway.limits.test.ts`: at most 6 requests in flight per organization (FR-004); 429 or `Retry-After` pauses every request to that organization until the time passed (SC-004); `X-RateLimit-Remaining` low → slow down
- [x] T002 [P] Test `src/azdo/gateway.retry.test.ts`: a GET answering 5xx is retried once after a short wait; a POST/PATCH write is never retried (FR-010); `wiql` POST counts as a read
- [x] T003 [P] Test `src/azdo/requestLog.test.ts`: a record has time, method, URL without query values, status, duration, feature, rate-limit headers and `X-RateLimit-Cost` only; a test feeds a request with a token and a work item title and asserts neither is in the log (SC-003) [FR-001]
- [x] T004 Implement the limits, retries, throttling state and request log in `src/azdo/gateway.ts` and `src/azdo/requestLog.ts`
- [x] T005 `withFeature(name, fn)` helper: every entry point (view refresh, command, poller) names its feature (FR-002)
- [x] T006 [P] Test + implement `src/azdo/batch.ts`: split ids by 200, `errorPolicy: "omit"`, `fields` xor `$expand` (FR-003, API-WI-1, API-WI-2)

## Phase 3: User Story 1, fresh without hammering the server (P1)

**Independent test**: change a state in the web UI; the card updates within the interval; the log shows 1 query + 1 batch, and 1 query per idle cycle.

- [ ] T007 [P] [US1] Test `src/core/freshness/watermark.test.ts`: the next "changed since" uses the server's `asOf` of the previous answer, per query shape; a full refresh resets it
- [ ] T008 [P] [US1] Test `src/core/freshness/schedule.test.ts` (fake clock): fast cycle only while a view is visible; slow cycle every 10 min; pause while throttled; one refresh on wake, not the missed ones; Refresh runs a full cycle and clears 002/003 caches [FR-006]
- [ ] T009 [US1] Implement `watermark.ts`, `schedule.ts` [FR-007]
- [ ] T010 [US1] `src/core/myWork/query.ts` gains the "changed since" clause (with `timePrecision=true`, API-WIQL-6) — coordinate with 004 T004
- [ ] T011 [US1] Slow cycle in `src/store/myWorkStore.ts`: ids-only query (items moved, deleted or reassigned, API-DEL-1, API-DEL-3) and relations of the listed items (link-only changes, tag renames, API-WI-5, API-WI-13) [FR-007, FR-009]
- [ ] T018 [US1] Test: a "changed since" refresh that returns an item changed by someone else marks it changed (004/FR-017) with no extra request; the seen revisions in global state hold only ids and revisions (FR-013) — with 004 T024
- [ ] T012 [US1] Settings `ado.refresh.intervalSeconds` (120, min 30), `ado.refresh.slowIntervalMinutes` (10)

## Phase 4: User Story 2, throttling and failures handled quietly (P1)

- [ ] T013 [US2] Throttled state in the view model while the gateway is paused, drawn as the `Banner` throttled ("Azure DevOps asked to slow down. Refreshing again at <time>.")
- [ ] T014 [US2] Stale state on the model after a failed refresh (keep the last data), drawn as the `Banner` stale with Retry

## Phase 5: User Story 3, see what the extension costs (P2)

- [x] T015 [US3] Command `ado.showUsage`: a read-only document (Markdown) with requests per feature, per minute (last hour), failures with status, throttling events, cache hits, total `X-RateLimit-Cost` (FR-012)

## Phase 6: Polish

- [ ] T016 Measure SC-001 and SC-002 on the test organization with two followed teams; write the numbers in docs/phase-one-validation.md [FR-008]
- [ ] T017 [NEEDS CLARIFICATION: one poller per window, or shared between windows?] Decide before T009 is merged; record the decision in the spec

## Dependencies

T004 before any real request in 002–004. T009 → T011. T010 needs 004 T004.

FR-005's disk cache is built (`src/azdo/diskCache.ts` on cacache, pruned weekly, `ado.clearCache`, setting `ado.cache.maxSizeMB`) but no phase-one read uses it yet: the answers it keeps (histories, closed PRs) come in later phases. FR-011 (writes) has nothing to build until a feature writes.
