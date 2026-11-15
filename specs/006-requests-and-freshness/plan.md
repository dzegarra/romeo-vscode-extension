# Implementation Plan: Requests, caching and freshness

**Spec**: [spec.md](spec.md) · **Architecture**: [../../docs/architecture.md](../../docs/architecture.md) · **Status**: Draft

## Technical context

- All requests through `azdo/gateway.ts` (001 plan): concurrency limit 6 per organization (FR-004), throttling state per organization from `Retry-After` / 429 / `X-RateLimit-*` (API-LIM-1), one retry for 5xx reads (FR-010), a record per request with `X-RateLimit-Cost` (API-LIM-4).
- Refresh cycles:
  - **fast** (default 120 s, while a view is visible): the 004 query plus `AND [System.ChangedDate] >= '<asOf>'` with `timePrecision=true`, then a batch of the changed ids (API-WIQL-6);
  - **slow** (default 10 min): ids-only query (items that left or were moved/deleted, API-DEL-1, API-DEL-3) and relations of the listed items (link-only changes, tag renames: API-WI-5, API-WI-13).
- Caches in memory only in phase one (process 24 h, teams 1 h); a disk cache for immutable answers is deferred until a feature reads history.

## Constitution check

IV is this feature. VII: the record type has no field for headers other than rate limits; a test asserts no `Authorization` value or title reaches the log.

## Modules

| Module                        | Responsibility                                                                 | Tests                                            |
| ----------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------ |
| `azdo/gateway.ts`             | limits, retries, throttling pause, records                                     | 429 + Retry-After, 503 retry, no retry on writes |
| `core/freshness/schedule.ts`  | which cycle runs when (visibility, intervals, throttling, wake from sleep)     | fake clock                                       |
| `core/freshness/watermark.ts` | per query shape, from the server's `asOf`                                      |                                                  |
| `views/usageReport.ts`        | **Show Azure DevOps usage**: per feature, per minute, errors, throttling, cost |                                                  |

## Settings

`ado.refresh.intervalSeconds` (120, min 30), `ado.refresh.slowIntervalMinutes` (10).

## Order of work

1. Gateway limits and records (with 001). 2. Schedule + watermark. 3. Usage report. 4. Measure SC-001/SC-002 against the test organization.
