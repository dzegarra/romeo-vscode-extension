# Implementation Plan: Requests, caching and freshness

**Spec**: [spec.md](spec.md) · **Architecture**: [../../docs/architecture.md](../../docs/architecture.md) · **Status**: Draft

## Technical context

- All requests through `azdo/gateway.ts` (001 plan): concurrency limit 6 per organization (FR-004), throttling state per organization from `Retry-After` / 429 / `X-RateLimit-*` (API-LIM-1), one retry for 5xx reads (FR-010), a record per request with `X-RateLimit-Cost` (API-LIM-4).
- Refresh cycles:
  - **fast** (default 120 s, while a view is visible): the 004 query plus `AND [System.ChangedDate] >= '<asOf>'` with `timePrecision=true`, then a batch of the changed ids (API-WIQL-6);
  - **slow** (default 10 min): ids-only query (items that left or were moved/deleted, API-DEL-1, API-DEL-3) and relations of the listed items (link-only changes, tag renames: API-WI-5, API-WI-13).
- Caches in memory only in phase one (process 24 h, teams 1 h); a disk cache for immutable answers is deferred until a feature reads history.

- **Shared fetch between windows** (FR-014..FR-017): worktrees mean several windows, each its own extension host process, on one project. Each window keeps its own `RefreshSchedule`; the `run` of a cycle goes through `sharedFetch`, which reads the **shared record** (a JSON file in `context.globalStorageUri`, atomic write by rename), and fetches under a `proper-lockfile` lock only when the record is older than one interval. A file watcher brings other windows' answers in at once. No leader election. The existing cacache disk cache is not used: it keeps answers that cannot change, and this record is a live answer that lives for one interval.
- New dependency: `proper-lockfile` (exact version, with its types), the only one. Chosen over `broadcast-channel` (leader election and messaging we do not need) and over a hand-written lock (stale-lock handling is easy to get wrong). Check version and maintenance before adding it.

## Constitution check

IV is this feature. VII: the record type has no field for headers other than rate limits; a test asserts no `Authorization` value or title reaches the log.

## Modules

| Module                           | Responsibility                                                                                 | Tests                                            |
| -------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `azdo/gateway.ts`                | limits, retries, throttling pause, records                                                     | 429 + Retry-After, 503 retry, no retry on writes |
| `core/freshness/schedule.ts`     | which cycle runs when (visibility, intervals, throttling, wake from sleep)                     | fake clock                                       |
| `core/freshness/watermark.ts`    | per query shape, from the server's `asOf`                                                      |                                                  |
| `core/freshness/sharedRecord.ts` | the record's shape, version, freshness test, atomic read/write through an injected file system | corrupt, old version, stale, fresh               |
| `core/freshness/sharedFetch.ts`  | fresh → use; stale → lock, fetch, write; lock held → wait; no folder → alone                   | fake fs and lock                                 |
| `vscode/sharedRecordStore.ts`    | the real folder, lock and watcher (`globalStorageUri`)                                         | F5 with two windows                              |
| `views/usageReport.ts`           | **Show Azure DevOps usage**: per feature, per minute, errors, throttling, cost                 |                                                  |

## Settings

`ado.refresh.intervalSeconds` (120, min 30), `ado.refresh.slowIntervalMinutes` (10).

## Order of work

1. Gateway limits and records (with 001). 2. Schedule + watermark. 3. Usage report. 4. Shared fetch between windows (T019–T026). 5. Measure SC-001/SC-002/SC-005 against the test organization, with two worktree windows open.
