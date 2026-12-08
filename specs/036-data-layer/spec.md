# Feature Specification: Shared data layer

**Feature Branch**: `036-data-layer`

**Created**: 2026-12-07

**Status**: Draft

**Input**: An architecture review between UI features: how the extension reads Azure DevOps, caches answers, updates its copy and feeds the views. Goals: fewer HTTP requests, optimistic updates everywhere, one copy of the data shared by every view, a fast start. Its companion [037](../037-render-and-diagnostics/spec.md) covers what the pages receive and redraw, long lists, and the usage report and request log.

**Today** (2026-12-07): every request goes through one gateway (006/FR-001), which stays. Around it, about 15 stores each keep their own copy of work items (my work, team work, Details, Planner, linked items, capacity, rules…), read with their own field sets; only Details pushes a saved item to one other store. Answers are cached whole, per request (`TtlCache`), so a work item one view read is not reused by another. Optimistic writes exist twice (Details, Planner). At each start every view reads everything again (about 15 requests for the sidebar, 006 SC-001); the disk cache keeps only answers that cannot change (006/FR-005).

Owner decisions of 2026-12-07:

1. Popular libraries, nothing written from scratch where one exists: **TanStack DB** for the host's copy of the data, **TanStack Query** (query core) for reads that only expire. (Zustand and TanStack Virtual are 037's. Not used: TanStack Store, alpha; TanStack Pacer, beta, little need.)
2. TanStack DB runs **in the extension host only**. Pages still receive view models built by the pure modules of `src/core`; they never hold Azure DevOps data of their own.
3. Scope is everything the host reads: work items, links, pull requests, builds and runs, team and process data. No visible change apart from story 5's start: views look and behave as before.
4. The shared copy is **saved to disk** (the existing cacache store) and loaded at the next start, so the extension carries on from the last session and reads only what changed meanwhile (story 5). This amends 006/FR-005, which kept only answers that cannot change.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - One copy of each work item, shared by every view (Priority: P1)

A work item read for one view is used by every other view that shows it. Opening Details on a sidebar card, or the Planner after the Timeline, reads only what is not yet held. When one view changes an item, every open view shows the change at once.

**Why this priority**: The main source of duplicate requests and of views out of step with each other.

**Independent Test**: With the sidebar loaded, open Details on one of its items and check the request log: only the fields and relations the sidebar did not read are asked for. Change the item's state from Details: the sidebar card and the Planner card change in the same moment.

**Acceptance Scenarios**:

1. **Given** the sidebar holds item 12 at rev 5, **When** Details opens on it, **Then** no read of rev 5's fields already held is sent.
2. **Given** an answer for item 12 at rev 4 arrives after one at rev 5, **When** it is applied, **Then** it is ignored.
3. **Given** a batch leaves out an item (deleted or not readable, API-WI-2, API-DEL-1), **When** it is applied, **Then** the item leaves every view silently (constitution II).

---

### User Story 2 - One "what changed" check per project (Priority: P1)

The poll asks once per project what changed since the last check, whatever views are open, and reads again only the changed items that some view holds. Link changes, which do not move `rev` or the changed date (API-WI-5, API-WI-26), have their own check.

**Why this priority**: Replaces one poll per store with one per project; idle polls become nearly free.

**Independent Test**: With the sidebar, Details and the Timeline visible on one project and nothing changing, one poll cycle costs one request.

**Acceptance Scenarios**:

1. **Given** nothing changed, **When** a fast cycle runs, **Then** it costs 1 request for the project.
2. **Given** someone else changes item 12, **When** the next cycle runs, **Then** item 12 is read again once and every view showing it updates.
3. **Given** someone adds a link between two held items, **When** the next link check runs, **Then** both items' links are updated in every view.

---

### User Story 3 - Optimistic writes everywhere (Priority: P1)

Every write the extension makes (state, fields, assignment, iteration, links, children) shows at once in every view, is sent with a revision test (constitution III), and is undone everywhere with a message when Azure DevOps refuses it.

**Why this priority**: One behaviour for every write instead of two separate ones, and the change is visible in the views that did not make it.

**Independent Test**: Stub a 412 answer to a state move from the sidebar: the card moves, then moves back, a notification says why, and the item is read again.

**Acceptance Scenarios**:

1. **Given** a state move from the sidebar, **When** it is sent, **Then** the sidebar, Details and the Planner show the new state before the answer.
2. **Given** the write is refused (412, API-WI-22), **When** the answer comes, **Then** every view shows the old value again, a notification names the item and the reason, and the item is read again.
3. **Given** two writes to the same item in a row, **When** the first is refused, **Then** the second is not sent with a stale revision.

---

### User Story 4 - Pull requests, builds and team data on the same layer (Priority: P2)

Pull requests, their policies and threads, builds and runs, teams, members, sprints, days off and process models move onto the same shared copy, with the freshness rules they have today (019b, 015, 022, 002/FR-011, 003/FR-010).

**Why this priority**: Completes the single layer; their rules do not change, so the gain is mostly sharing and fewer code paths.

**Independent Test**: The sidebar's PRs tab and the Timeline's linked PRs read the project's active PR list once between them.

**Acceptance Scenarios**:

1. **Given** the PRs tab and the Timeline are open, **When** both need the active PR list, **Then** it is read once.
2. **Given** a team's members were read 10 minutes ago, **When** another view needs them, **Then** they are not read again (1 hour, 015).

---

### User Story 5 - Start where the last session stopped (Priority: P2)

When VS Code starts, every view draws at once from the copy saved by the last session, shows its usual refreshing indicator, and then reads only what changed since: one change check, each visible view's query once (to drop deleted items), and the changed items. Warnings appear once that first check is done.

**Why this priority**: The slowest moment today is the start. It builds on stories 1 and 2.

**Independent Test**: Use the sidebar, close VS Code, change one item in the web UI, start VS Code: the sidebar shows its cards before any request answers, then updates that one item; the request log shows the change check, the sidebar's query and one batch.

**Acceptance Scenarios**:

1. **Given** a saved copy from yesterday, **When** VS Code starts, **Then** the views draw from it before any answer, with their refreshing indicator on and no warnings (alerts, waiting lists).
2. **Given** an item was deleted while VS Code was closed, **When** the first check ends, **Then** it is gone from every view.
3. **Given** a saved copy older than 7 days, or of another format, **When** VS Code starts, **Then** it is ignored and the views load as today.
4. **Given** the user ran "Clear the cache" or signed out, **When** VS Code starts, **Then** no saved copy is found.

### Edge Cases

- Sign-out, a change of account or organization, or "Clear the cache": the whole copy is dropped and every view starts again.
- A link-only write keeps `rev` (API-WI-26): applying its answer must not be rejected as "not newer".
- A view needs a field no other view read: only the missing fields of the held items are read, in batches (FR-003).
- A view closes: items no open view or query holds are dropped after a while.
- Another window of the same project fetched the cycle: its shared record feeds this window's copy (006/FR-014).
- An optimistic change waits while a poll brings a newer rev of the same item from someone else: the server's value wins, the write is refused by its revision test.
- Two windows save at once: neither copy is damaged (cacache writes atomically); rows the other window added in between may be missed until its next save.
- A window saves the copy while another window's copy holds items it never read: they are kept (FR-014 merges).
- Another window saved item 12: this window shows the new value within a second, without a request (FR-013); a window that holds an older optimistic change of item 12 keeps its own write path (its revision test refuses the stale one).
- The saved copy cannot be read (damaged, disk full, no permission): it is a miss and the views load as today.

## Requirements _(mandatory)_

### Functional Requirements

**One copy of the data**

- **FR-001**: The host MUST keep one copy per organization of the work items, their links, pull requests (with policies and threads), builds and runs, teams, members, sprints, days off and process models it has read. Every store and view reads from that copy; no view keeps its own copy of these records.
- **FR-002**: A work item is held with its `rev`, the fields read so far and when they were read, and its relations when read. An answer with a lower `rev` than the held one MUST be ignored; an answer with the same `rev` MUST be merged (it may add fields or relations, API-WI-26).
- **FR-003**: A view asks for items by id and the fields it needs. Only what is not held is read: missing items, and for held items the missing fields, in batches of 200 (006/FR-003). Two views asking at once share the read.
- **FR-004**: A query (a WIQL, a PR list) is held as its list of ids and the server's `asOf`; the items themselves live once in the copy.
- **FR-005**: A batch that leaves out a held item (API-WI-2, API-DEL-1) MUST remove it from the copy and from every view, silently.
- **FR-006**: Records no open view or held query uses MAY be dropped after 10 minutes. The disk cache of answers that cannot change (006/FR-005) stays as it is and feeds the copy.
- **FR-007**: Reads that only expire (process models, teams, members, sprints, days off, field and form metadata) MUST keep their current times to live (002/FR-011, 003/FR-010, 015, 022) and share requests in flight.
- **FR-008**: Every request the copy saves (an item or field already held, a read shared in flight, an item loaded from the saved copy) MUST be recorded as saved by cache for the feature that asked, so the usage report (006/FR-012, 037) stays right.

**What changed**

- **FR-009**: The fast cycle (006/FR-006) MUST run one "changed since" query per project that has held items, whatever views are visible, and read again only the changed ids that are held. It replaces the per-store polls; its watermark is the server's `asOf` (API-WIQL-6).
- **FR-010**: Link changes MUST be found by the reporting links endpoint since the last link watermark (API-WI-7), on the slow cycle (006/FR-009) and after a Refresh; the held items on either end are updated.
- **FR-011**: Windows of one project keep sharing one fetch per cycle (006/FR-014–FR-017); the shared record feeds the copy of each window.
- **FR-012**: Pull requests, policies, threads, builds and runs keep the freshness rules of 019b and 015 (keys, ages, visible-tab reads); they are held in the shared copy so two views never read them twice.

**Writes**

- **FR-013**: Every write MUST go through one path: apply the change to the copy at once (every view updates), send it with a revision test where Azure DevOps has one (constitution III), apply the answer (its `rev`), or on refusal undo the change in the copy, show a notification naming the item and reason, and read the item again. Writes to one item are sent one after the other, each with the revision of the previous answer. Planner Undo (032/FR-014) and the Changes list keep working. After a write is answered, the window MUST write the answered item to the shared folder (006/FR-014), so the other windows of the organization apply it at once through their file watcher (006/FR-017), with the rev rule of FR-002 and no request.

**Saved copy**

- **FR-014**: The host MUST save the shared copy per organization and project (work item rows, link rows, query ids, the change and link watermarks) to the existing disk cache, at most once a minute after a change and when the extension stops; never a token, and never pending writes (only what the server answered). Saving MUST merge with the copy already on disk (another window's), row by row with the rev rule of FR-002, so one window's save does not drop the items only another window held.
- **FR-015**: At start, a saved copy younger than 7 days and of the current format MUST be loaded before any read, and the views drawn from it with their existing refreshing indicator. The first change check (FR-009) then starts from the saved watermarks, and each visible view's query runs once so that items deleted or no longer readable leave (API-DEL-1, FR-005).
- **FR-016**: Until that first check ends, views MUST NOT show warnings that depend on freshness (alerts, waiting lists, "changed since you saw it"); they show them once it ends (constitution II).
- **FR-017**: "Clear the cache", sign-out and a change of account MUST delete the saved copies; a change of organization only stops using them. The size limit of `romeo-azdo.cache.maxSizeMB` covers them.

**Constraints**

- **FR-018**: Every story of every view keeps passing, in dark and light themes. Request budgets of earlier specs MUST NOT go up.
- **FR-019**: `src/core` stays pure (constitution VI): the libraries live in `src/store` and `src/views` only.

### Key Entities

- **Work item record**: id, `rev`, fields held (and when read), relations (when read), project.
- **Link record**: source id, target id, link type; from relations or the reporting links endpoint.
- **Query result**: shape key, ids, `asOf` watermark.
- **Pull request record**, **build/run record**, **team record** (members, sprints, days off), **process model**: as their stores hold them today, now in the shared copy.
- **Pending write**: the change applied ahead of the answer, the revision it was sent with, and how to undo it.
- **Saved copy**: per organization and project, the rows, query ids and watermarks of FR-014, with its format and the time it was saved.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: With the sidebar and the Timeline visible on one project and nothing changing, an hour costs no more than the sidebar alone did before (006 SC-002): one request per fast cycle plus the slow cycle.
- **SC-002**: Opening Details on an item the sidebar shows costs at most 1 work item read (its relations and missing fields).
- **SC-003**: A state change made in any view shows in every open view that shows the item in under 100 ms, before the server's answer.
- **SC-004**: A start with a saved copy draws the sidebar before any request answers, and costs at most 1 change check + 1 query per visible view + the batches of the changed items.
- **SC-005**: Every existing test and story passes; no request budget of an earlier spec goes up.

## Assumptions

- TanStack DB 1.0 is a release candidate (`1.0.0-rc.1.7`, 2026-12-02); its docs do not say it runs in Node. The plan's first task checks it in the extension host; if it fails, the plan comes back to the owner before going on.
- The saved copy uses today's cacache store, not TanStack DB's persistence: its adapters (IndexedDB, SQLite for browsers, Expo, Capacitor, Electron apps; `1.0.0-rc.1.7`) do not fit a Node extension host, and SQLite would need a native module or a VS Code whose Node has `node:sqlite`.
- Work item titles and fields are kept on disk in clear text in the extension's storage folder, as past item revisions and PR threads already are (006/FR-005).
- Each VS Code window has its own copy; windows share fetches through 006's shared record, not memory.
- New items created by a write (a child task) appear once Azure DevOps answers with their id; no temporary ids.
- Pages keep receiving whole view models as today until 037 changes that; this spec only changes where the data behind them comes from.
- No new UI: story 5 uses each view's existing refreshing indicator.
- The user guides for both specs are written at the end of 037 from [037's guide notes](../037-render-and-diagnostics/guide-notes.md), which also record the decisions of 2026-12-07; this spec updates `docs/architecture.md` for the data layer.
