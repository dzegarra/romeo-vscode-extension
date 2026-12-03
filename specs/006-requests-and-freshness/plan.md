# Implementation Plan: Requests, caching and freshness

**Spec**: [spec.md](spec.md) · **Architecture**: [../../docs/architecture.md](../../docs/architecture.md) · **Status**: Draft

## Technical context

- All requests through `azdo/gateway.ts` (001 plan): concurrency limit 6 per organization (FR-004), throttling state per organization from `Retry-After` / 429 / `X-RateLimit-*` (API-LIM-1), one retry for 5xx reads (FR-010), a record per request with `X-RateLimit-Cost` (API-LIM-4).
- Refresh cycles:
  - **fast** (default 120 s, while a view is visible): the 004 query plus `AND [System.ChangedDate] >= '<asOf>'` with `timePrecision=true`, then a batch of the changed ids (API-WIQL-6);
  - **slow** (default 10 min): ids-only query (items that left or were moved/deleted, API-DEL-1, API-DEL-3) and relations of the listed items (link-only changes, tag renames: API-WI-5, API-WI-13).
- 022 FR-020: Whole team reads the state history of each colleague's Done item in the chosen iterations once (same read and cache as Mine's rows).
- Caches in memory only in phase one (process 24 h, teams 1 h); a disk cache for immutable answers is deferred until a feature reads history.

- **Shared fetch between windows** (FR-014..FR-017): worktrees mean several windows, each its own extension host process, on one project. Each window keeps its own `RefreshSchedule`; the `run` of a cycle goes through `sharedFetch`, which reads the **shared record** (a JSON file in `context.globalStorageUri`, atomic write by rename), and fetches under a lock only when the record is older than one interval. One record file per organization, project and cycle kind; the throttling pause is one file per organization, since throttling is per organization (API-LIM-1). A file watcher brings other windows' answers in at once. No leader election. The existing cacache disk cache is not used: it keeps answers that cannot change, and this record is a live answer that lives for one interval.
- Lock (T021, checked 2026-11-16): `proper-lockfile` 4.1.2 has had no release since January 2021, so no new dependency. `core/freshness/dirLock.ts` is a `mkdir` lock: the holder touches it every 10 s, a lock untouched for 30 s is stale and taken over. `broadcast-channel` was rejected earlier (leader election and messaging we do not need). Known gap: two windows that find the same stale lock at once may both fetch once.

## Constitution check

IV is this feature. VII: the record type has no field for headers other than rate limits; a test asserts no `Authorization` value or title reaches the log.

## Modules

| Module                           | Responsibility                                                                                 | Tests                                            |
| -------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `azdo/gateway.ts`                | limits, retries, throttling pause, records                                                     | 429 + Retry-After, 503 retry, no retry on writes |
| `core/freshness/schedule.ts`     | which cycle runs when (visibility, intervals, throttling, wake from sleep)                     | fake clock                                       |
| `core/freshness/watermark.ts`    | per query shape, from the server's `asOf`                                                      |                                                  |
| `core/freshness/sharedRecord.ts` | the record's shape, version, freshness test, atomic read/write through an injected file system | corrupt, old version, stale, fresh               |
| `core/freshness/dirLock.ts`      | the `mkdir` lock: take, held, stale after 30 s, touched while held                             | fake fs, fake timers                             |
| `core/freshness/sharedFetch.ts`  | fresh → use; stale → lock, fetch, write; lock held → wait; no folder → alone                   | fake fs and lock                                 |
| `core/freshness/follow.ts`       | another window's newer record passed on once; the shared throttling pause                      | fake fs, fake gateway                            |
| `store/listSnapshot.ts`          | the sprint list in the record: items without rich text, for one user and one set of sprints    | via `myWorkStore.shared.test.ts`                 |
| `vscode/sharedRecordStore.ts`    | the real folder, lock and watchers (`globalStorageUri`), Clear cache                           | temp folder; F5 with two windows                 |
| `views/usageReport.ts`           | **Show Azure DevOps usage**: per feature, per minute, errors, throttling, cost                 |                                                  |

## Settings

`romeo-azdo.refresh.intervalSeconds` (120, min 30), `romeo-azdo.refresh.slowIntervalMinutes` (10).

## Order of work

1. Gateway limits and records (with 001). 2. Schedule + watermark. 3. Usage report. 4. Shared fetch between windows (T019–T026). 5. Measure SC-001/SC-002/SC-005 against the test organization, with two worktree windows open.
