# Feature Specification: Requests, caching and freshness

**Feature**: `006-requests-and-freshness` · **Created**: 2026-11-14 · **Status**: Draft · **Phase**: 1

**Input**: The extension reads a shared service that throttles. It must read in batches, keep what cannot change, ask only for what changed, stop when nobody looks, survive throttling and transient failures, and let anyone see how many requests each feature costs.

## User Scenarios & Testing

### User Story 1: Fresh without hammering the server (Priority: P1)

The sidebar shows changes made in the web UI within a couple of minutes, while an idle refresh costs one request.

**Why this priority**: a view that is stale is not trusted, and one that polls hard gets the user throttled (and annoys the organization's administrators).

**Independent Test**: change the state of one of my items in the web UI; within the refresh interval the card shows the new state; the request log shows 1 query + 1 batch of 1 item for that refresh, and 1 query for each idle refresh.

**Acceptance Scenarios**:

1. **Given** the sidebar is visible, **When** the refresh interval passes, **Then** the extension asks for the items of my sprints changed since the previous answer's server time (API-WIQL-6) and reads only those.
2. **Given** no view of the extension is visible, **When** the interval passes, **Then** nothing is requested.
3. **Given** the user presses Refresh, **When** it runs, **Then** everything of the view is read again, the caches of 002 and 003 included.

### User Story 2: Throttling and failures handled quietly (Priority: P1)

**Acceptance Scenarios**:

1. **Given** an answer with `Retry-After` or HTTP 429 (API-LIM-1), **When** it arrives, **Then** the extension waits the time asked (or backs off) before any new request to that organization, and the view says "Azure DevOps asked to slow down" with the time.
2. **Given** a read answers 5xx (API-LIM-2), **When** it fails, **Then** it is retried once after a short wait; a second failure keeps the last data on screen, marked as not up to date.
3. **Given** a batch contains an id that cannot be read (API-WI-2), **When** it is read, **Then** the rest of the batch still arrives (`errorPolicy: omit`).

### User Story 3: See what the extension costs (Priority: P2)

A command shows the requests of the session: per feature, per minute, errors, throttling, and the requests saved by the cache.

**Acceptance Scenarios**:

1. **Given** the user runs **Show Azure DevOps usage**, **When** the report opens, **Then** it lists the requests per feature (sprint list, process model, teams…), per minute for the last hour, the failures with status, throttling events and cache hits.
2. **Given** the report, **When** it is shared, **Then** it contains no token, no work item title and no personal data other than the organization name.

### User Story 4: Windows of one project share the fetch (Priority: P1)

With worktrees, a developer has several windows open on the same organization and project. Together they cost what one window costs.

**Why this priority**: each window is its own process; without sharing, three windows triple the requests and the chance of throttling.

**Independent Test**: open two windows on worktrees of the same project, both with the sidebar visible; the request logs of both together show one query per interval; close the window that was fetching and the other takes over at the next interval.

**Acceptance Scenarios**:

1. **Given** another window fetched less than one interval ago, **When** this window's cycle comes, **Then** it uses that answer and sends nothing.
2. **Given** another window is throttled (story 2), **When** this window's cycle comes, **Then** it also waits until the time asked.
3. **Given** the shared folder cannot be used, **When** a cycle runs, **Then** the window fetches alone and shows no error.

### Edge Cases

- Several VS Code windows on the same organization and project (worktrees, FR-014): each keeps its own timers, but only one of them fetches per interval; the others use its answer (FR-014, FR-015).
- The window that was fetching closes or crashes: its lock goes stale after a short time and the next window to need data fetches (FR-015).
- A window that cannot reach the shared folder (some remote setups) or finds a damaged record: it fetches alone, as if it were the only window.
- The computer sleeps: on wake, one refresh, not the missed ones.
- A link between work items changes without any field change (API-WI-5): the "changed since" query does not see it (FR-009). Comments and development links do raise the revision (API-WI-11, API-DEV-3).
- A tag renamed or deleted at project level changes the items without raising their revision (API-WI-13): only a full read (slow cycle) catches it.
- An item moved to another project or deleted no longer matches the query (API-DEL-1, API-DEL-3): only the full id query of FR-007 notices that it left.
- The changed-since query hits the cap of a WIQL answer: fall back to a full read.
- A clock skew between the computer and the server: the watermark is the server's `asOf`, never the local clock.

## Requirements

### Functional Requirements

- **FR-001**: Every request to Azure DevOps MUST go through one module that records method, shortened URL (no query values), status, duration, the feature that asked and the rate-limit headers (API-LIM-1), and nothing else (constitution VII). The one request to another host, the calendar download ([061](../061-my-calendar-days-off/spec.md) FR-012), has its own module with no credentials, and records no address. _Amended by 037/FR-012–FR-014 (2026-12-07): also the answer's size, cache lines with their source, and an opt-in bodies log._
- **FR-002**: Every entry point (view, command, poller) MUST name its feature for the record.
- **FR-003**: Work items MUST be read with the organization-level batch (API-WI-1), at most 200 ids per request, with `errorPolicy: omit`; with `fields` when relations are not needed and with `$expand=relations` when they are (the two cannot be combined).
- **FR-004**: At most 6 requests MAY run at the same time per organization.
- **FR-005**: Process models and team data MUST be cached as written in 002/FR-011 and 003/FR-010. Answers that cannot change MAY be kept on disk (a work item read `asOf` a past moment, the updates of an item up to a revision, API-WI-5, API-WI-6), under a size limit, never with tokens. WIQL answers MUST NOT be cached, apart from the shared record of FR-014, which lives for one refresh interval. _Amended by 036/FR-014–FR-017 (2026-12-07): the shared copy of current data (work items, links, query ids, watermarks) MAY also be saved to disk and loaded at the next start, then checked with "changed since"._
- **FR-006**: Polling MUST run only while a view that needs the data is visible, at a configurable interval (default 120 s, minimum 30 s), and MUST pause on throttling (story 2). The one exception is 052/FR-013's PR poll, which also runs while the sidebar is hidden; its visible surface is the activity bar badge and the status bar.
- **FR-007**: A refresh MUST be "changed since": the query of 004/FR-001 with `[System.ChangedDate] >= '<asOf of the previous answer>'` and `timePrecision=true` (API-WIQL-6), then a batch of the changed ids only. Items that left the sprint or are no longer mine are found by a full query of ids (no fields), which MAY run less often (default every 10 minutes).
- **FR-008**: An idle refresh (nothing changed) MUST cost 1 request.
- **FR-009**: Because link changes do not move `ChangedDate` or `rev` (API-WI-5), the links of the listed items MUST be refreshed by a full read of their relations on the slow cycle of FR-007, or by the reporting links endpoint (API-WI-7) since the last watermark. [NEEDS CLARIFICATION: the reporting endpoint is project-wide and could be large in busy projects; measure before choosing.]
- **FR-010**: Reads that fail with 5xx MUST be retried once; writes (later phases) MUST NOT be retried automatically.
- **FR-011**: Writes are out of phase one. Any later write MUST be a user action, MUST be confirmed when it changes someone else's data, and MUST send a revision test so a concurrent change is refused (constitution III).
- **FR-012**: The usage report (story 3) MUST be built from the records of FR-001 only.
- **FR-013**: The revisions the user has seen (004/FR-017) MUST be kept per organization in the extension's global state, only as item id → revision, pruned to the items still listed, and never sent anywhere. The "changed" flag MUST come from the fields already read by FR-007 (`System.Rev`, `System.ChangedBy`) and MUST NOT add a request.

- **FR-014**: Windows of the same user on the same organization and project MUST share one fetch per refresh cycle. A window about to run a fast or slow cycle first reads the **shared record**; if it was written less than one interval ago, the window uses it and sends nothing. The record is a file in the extension's global storage folder, written atomically, and holds the answer of the cycle: the server's `asOf`, the ids and the changed items. It has a format version; an unreadable or older-version record is a miss.
- **FR-015**: When the record is stale, the window MUST take a lock on the folder before fetching, so two windows do not fetch together. A window that finds the lock held waits a short time and reads the new record; if none comes, it fetches alone. A lock left by a crashed window MUST expire by itself. No window is elected leader and none depends on another being open.
- **FR-016**: The throttling state of an organization MUST be written to the shared folder (one pause per organization, for all its projects), so a 429 or `Retry-After` seen by one window pauses the others for the same time (story 2).
- **FR-017**: A window MUST update at once when another writes a newer record (a file watcher), without waiting for its own timer. The Refresh command (story 1.3) ignores the age of the record and fetches in full. The record holds no token, is removed by **Clear cache** (`romeo-azdo.clearCache`) and only holds what the disk cache of FR-005 may hold or what the view already shows.

### Key Entities

- **RequestRecord**: time, method, short URL, status, duration, feature, rate-limit headers, served from cache (yes/no).
- **Watermark**: server time of the last answer of a query, per query shape.
- **SharedRecord**: the answer of the last cycle for one organization and project, with the time it was written, the server's `asOf` and the throttling state, shared by the windows (FR-014..FR-017).
- **SeenRevisions**: item id → the revision the user last saw, per organization (004/FR-017). Not a watermark: it moves only when the user looks at an item.

## Success Criteria

- **SC-001**: A cold start of the sidebar on a test project with two followed teams costs at most 15 requests (teams 1, per team 3, process model up to 3, query 1, batches up to 3).
- **SC-002**: An hour with the sidebar visible and no change costs at most 30 requests (default interval) plus the slow cycle.
- **SC-003**: The request log of a whole session contains no token and no work item title (checked by a test on the recorder).
- **SC-005**: Three windows on the same project, all visible, cost in an hour no more requests than one (at most 30 plus the slow cycle, plus the cold start of each window).
- **SC-004**: With a stubbed 429 answer, no request is sent before the `Retry-After` time.

## Assumptions

- Default intervals (2 minutes for lists, 10 minutes for slow-changing data) are a starting point, to tune with the usage report of story 3.
