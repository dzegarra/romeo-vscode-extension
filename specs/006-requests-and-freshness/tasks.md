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

- [x] T007 [P] [US1] Test `src/core/freshness/watermark.test.ts`: the next "changed since" uses the server's `asOf` of the previous answer, per query shape; a full refresh resets it
- [x] T008 [P] [US1] Test `src/core/freshness/schedule.test.ts` (fake clock): fast cycle only while a view is visible; slow cycle every 10 min; pause while throttled; one refresh on wake, not the missed ones; Refresh runs a full cycle and clears 002/003 caches [FR-006]
- [x] T009 [US1] Implement `watermark.ts`, `schedule.ts` [FR-007]
- [x] T010 [US1] `src/core/myWork/query.ts` gains the "changed since" clause (with `timePrecision=true`, API-WIQL-6) — coordinate with 004 T004; the fast cycle of `myWorkStore.ts` sends it, watermark per sprint-path shape
- [x] T011 [US1] Slow cycle in `src/store/myWorkStore.ts`: ids-only query (items moved, deleted or reassigned, API-DEL-1, API-DEL-3) and relations of the listed items (link-only changes, tag renames, API-WI-5, API-WI-13) [FR-007, FR-009] — `MyWorkStore.cycle("fast" | "slow")`, tests in `myWorkStore.cycles.test.ts`; `RefreshSchedule` wired in `extension.ts` with fixed 120 s / 10 min until T012. The WIQL cap of the fallback (20 000) is not verified
- [x] T018 [US1] Test: a "changed since" refresh that returns an item changed by someone else marks it changed (004/FR-017) with no extra request; the seen revisions in global state hold only ids and revisions (FR-013) — with 004 T024
- [x] T012 [US1] Settings `romeo-azdo.refresh.intervalSeconds` (120, min 30), `romeo-azdo.refresh.slowIntervalMinutes` (10) — `core/freshness/intervals.ts` (slow never shorter than fast); a change starts a new schedule

## Phase 4: User Story 2, throttling and failures handled quietly (P1)

- [x] T013 [US2] Throttled state in the view model while the gateway is paused, drawn as the `Banner` throttled ("Azure DevOps asked to slow down. Refreshing again at <time>.") — the view is drawn again when the pause ends
- [x] T014 [US2] Stale state on the model after a failed refresh (keep the last data), drawn as the `Banner` stale with Retry

## Phase 5: User Story 3, see what the extension costs (P2)

- [x] T015 [US3] Command `romeo-azdo.showUsage`: a read-only document (Markdown) with requests per feature, per minute (last hour), failures with status, throttling events, cache hits, total `X-RateLimit-Cost` (FR-012)

## Phase 6: Polish

- [x] T016 Measure SC-001, SC-002 and SC-005 (two worktree windows) on the test organization with two followed teams; write the numbers in docs/phase-one-validation.md [FR-008]
- [x] T017 Decided: windows share one fetch per interval through a shared record and a lock (FR-014..FR-017, Phase 7). Each window keeps its own `RefreshSchedule`.

## Phase 7: User Story 4, windows of one project share the fetch (P1)

Model for this phase: Opus (`/model opus`); cross-process file and lock handling is where the mistakes are. One phase per chat.

**Independent test**: open two windows on worktrees of the same project, both with the sidebar visible; the request log of both together shows 1 query per interval, not 2; close the window that fetched and the other fetches at the next interval.

- [x] T019 [P] [US4] Test `src/core/freshness/sharedRecord.test.ts` (fake file system): write then read returns the record; the write is atomic (temp file and rename; a failed write leaves the old record); a corrupt file, an older format version or a missing file is a miss; fresh means written less than one interval ago on the local clock; records of other organizations or projects are separate [FR-014]
- [x] T020 [P] [US4] Test `src/core/freshness/sharedFetch.test.ts` (fake file system, lock and clock): fresh record → no fetch; stale → lock, fetch, write, unlock; lock held → wait, then use the new record; no record after the wait → fetch alone; a lock of a crashed window expires; no shared folder or a failing lock → fetch alone, never an error; Refresh ignores the record's age [FR-014, FR-015, FR-017]
- [x] T021 [US4] Pick and add the lock dependency: check `proper-lockfile`'s current version and maintenance, add it exact-pinned with its types, and write the choice in plan.md; if it is unmaintained, write a small lock (`mkdir` + mtime) instead and test the same cases — unmaintained (last release 2021): `dirLock.ts`
- [x] T022 [US4] Implement `sharedRecord.ts` and `sharedFetch.ts` in `src/core/freshness/` (no `vscode` import; the file system, lock and clock are injected) [FR-014, FR-015]
- [x] T023 [US4] Implement `src/vscode/sharedRecordStore.ts`: the folder under `context.globalStorageUri`, the real lock and the atomic write; **Clear cache** (`romeo-azdo.clearCache`) removes the record [FR-017]
- [x] T024 [P] [US4] Test + implement the file watcher: a newer record written by another window reaches this window at once, once (no echo of its own write) [FR-017] — `RecordFollower` and `SharedRecordStore.follow`; nobody follows yet (T026)
- [x] T025 [P] [US4] Test + implement the shared throttling state: a 429 or `Retry-After` in one window is written to the record, and the others pause until that time (`throttledUntil` of `RefreshSchedule`, the pause of `gateway.ts`) [FR-016, SC-004]
- [x] T026 [US4] Wire the cycles of `src/store/myWorkStore.ts` through `sharedFetch` (the watermark of T007 also comes from the record); update the comment of `schedule.ts` — depends on T011 — records `list-fast` and `list-slow` hold a `ListSnapshot` (`store/listSnapshot.ts`: items without rich text, for one user and one set of sprints); a full read writes both; the watcher calls `MyWorkStore.adopt`; Refresh passes `force`; tests in `myWorkStore.shared.test.ts`
- [x] T027 [US4] F5 check with two worktree windows on the test organization: the log shows one query per interval for both together; closing the fetching window hands the fetch to the other; record the numbers (SC-005) in docs/phase-one-validation.md — measured on 2026-11-16 with two Node processes running the extension's stores (not F5): 1 query per interval for both, hand-over works; it found and fixed a lone window skipping every other cycle (`DUE_AT`). The owner takes the F5 run as passing (2026-11-16)

## Dependencies

T004 before any real request in 002–004. T009 → T011. T010 needs 004 T004. Phase 7: T019, T020 can start now; T022 needs T019–T021; T023 and T025 need T022; T026 needs T011 and T022–T025; T027 is last.

FR-005's disk cache is built (`src/azdo/diskCache.ts` on cacache, pruned weekly, `romeo-azdo.clearCache`, setting `romeo-azdo.cache.maxSizeMB`) but no phase-one read uses it yet: the answers it keeps (histories, closed PRs) come in later phases. FR-011 (writes) has nothing to build until a feature writes.
