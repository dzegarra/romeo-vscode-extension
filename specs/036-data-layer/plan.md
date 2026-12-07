# Implementation Plan: Shared data layer

**Branch**: `036-data-layer` | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/036-data-layer/spec.md`

## Summary

Replace the per-store copies with one host data layer, using popular libraries (spec, owner decisions 1–4). Pages are 037's.

```
gateway (unchanged) → host data layer: TanStack DB collections + TanStack Query client (+ saved copy in cacache)
   → stores (thin, same public API) → view-model builders (src/core, unchanged) → view hosts post as today
```

Order: check TanStack DB in the extension host (gate), build the data layer, move the work item stores, the change feed, writes, PRs/builds/team data, then the saved copy.

## Technical Context

**Primary Dependencies** (new; reasons in Decisions): `@tanstack/db` (1.0 RC), `@tanstack/query-core`, both in the host bundle only.

**Storage**: one copy per organization in each window's memory, saved per project to the existing cacache store and loaded at start (FR-014, FR-015); the disk cache of final answers (006/FR-005) and the shared record (006/FR-014) stay and feed the copy.

**Performance Goals**: SC-001–SC-004; the idle fast cycle costs 1 request per project whatever views are visible; no earlier budget goes up (FR-018).

**Constraints**: TanStack DB and query-core only in `src/store` and `src/views`; `src/core` stays pure (FR-019); the CJS host bundle must take TanStack DB's `dist/cjs` build.

**Scale/Scope**: up to ~2,000 work items held per organization, 4 open views.

## Constitution Check

- I Any process: the change query uses `System.*` fields only. Pass.
- II Unknown means silent: FR-005 (items left out leave silently), FR-016 (no warnings from a saved copy before the first check). Pass.
- III Read first, write on purpose: FR-013 keeps the revision test, no background write. Pass.
- IV Request budget: one change query per project instead of one per store; shared reads (FR-003); a start reads only changes (FR-015). Improves.
- V Verified facts: API-WIQL-6, API-WI-1, -2, -5, -7, -22, -26, API-DEL-1 are verified. Not verified: TanStack DB under Node in the extension host (first task, a gate); a project-wide changed-since WIQL with no other condition (check on the four projects with the change feed task, write the fact in docs/azure-devops-api.md).
- VI Pure logic: merge and rev rules, field gaps, change-feed planning and saved-copy checks are pure modules in `src/core/data/`, tested.
- VII Secrets: the saved copy holds what views show and no token; cleared with the cache (FR-017).
- IX UI: no new UI. "No UI" below.
- docs/architecture.md changes in the same work: rows Caching and Optimistic updates, section Data flow, Runtime dependencies.

## Project Structure

```text
src/
├── core/data/                 # pure: merge.ts (rev rule, field merge, FR-002), gaps.ts (missing ids/fields, FR-003),
│                              #   changeFeed.ts (ids to re-read, queries to re-run, FR-009), links.ts (link rows, FR-010),
│                              #   saved.ts (is a saved copy usable: format, age, org/project; what to save, FR-014, FR-015)
├── store/data/
│   ├── dataLayer.ts           # one per organization: collections, query client, clear on sign-out/clear cache
│   ├── collections.ts         # workItems, links, queries, pullRequests, prParts, builds (custom sync: begin/write/commit)
│   ├── reader.ts              # want(ids, fields) → reads the gaps in batches of 200, shares reads in flight, records savings (FR-008)
│   ├── changeFeed.ts          # the fast and slow cycles per project (replaces myWorkStore's poll), shared record
│   ├── writes.ts              # one write path: optimistic action, per-item order, revision test, rollback, notification
│   └── savedCopy.ts           # save per project (after changes, at most once a minute, and on deactivate), load at start, delete
└── store/*.ts                 # existing stores keep their public API, read/write through store/data; TtlCache removed
```

**Structure Decision**: the data layer is a store concern (`src/store/data/`), so views and commands keep talking to stores; the stores become thin over it rather than disappearing at once, which lets each move keep its tests green.

**UI**: No UI. Story 5 uses each view's existing refreshing indicator.

## Decisions

- **TanStack DB in the host, custom sync collections**: our reads are delta reads with revisions, not "refetch a query"; a custom sync (`begin/write/commit`) lets `merge.ts` decide each row before it is written. Rejected: Query Collection (refetches whole answers, no rev rule).
- **Gate on Node**: the first task bundles `@tanstack/db` into the CJS host build and runs a collection, a live query, an optimistic action and a rollback in a unit test and in the Extension Development Host. If it fails, stop and bring it back to the owner (fallback to weigh then: Hyperfetch (hyperfetch.bettertyped.com, owner's suggestion), or query-core cache plus our own normalized map).
- **Rows**: a work item row holds `fields` and `fieldsRead` (the field refs read, with the time); `merge.ts`: lower rev ignored; same rev merges fields and relations (link-only writes keep rev, API-WI-26); higher rev replaces fields and drops `fieldsRead` not in the new answer, so a later want reads them again.
- **What is read**: `reader.want(ids, fields)` reads only gaps; when relations are wanted it uses `$expand: relations` (fields and expand cannot mix, API-WI-1), otherwise `fields` with the union of the fields wanted by the views holding those ids.
- **Change feed**: per project, `[System.TeamProject] = @project AND [System.ChangedDate] >= asOf` (time precision, API-WIQL-6), ids only; held ids in the answer are re-read in batches. Each held query (my work, team work, planner tree…) is run again only when the feed found a change in its project, so an idle cycle is 1 request. Links: reporting links since the link watermark (API-WI-7) on the slow cycle and Refresh.
- **Reads that only expire**: TanStack Query's `QueryClient` (`staleTime` = today's TTLs, shared in-flight reads) replaces `TtlCache`. Rejected: keeping `TtlCache` (owner: no home-made solution where a library exists).
- **Writes**: TanStack DB `createOptimisticAction`: `onMutate` applies the change to the rows; `mutationFn` sends the PATCH with `test /rev` and writes the answer row through sync; a throw rolls back, then `writes.ts` shows the notification and asks the reader for the item. Writes to one item wait for the previous one (a promise chain per id) and take its answer's rev. Planner Undo builds its inverse write through the same path.
- **Rebuilding view models**: each view host subscribes to collection changes (`subscribeChanges`) for the ids and queries it shows and rebuilds its model once per microtask; builders in `src/core` take plain arrays as today. Hosts keep posting whole models until 037.
- **PRs, builds, team data**: PR, policy, thread, build and run rows go into collections keyed by their ids, with 019b's keys and ages kept as row metadata; members, sprints, days off and process models go through the `QueryClient`. Avatars stay in `avatarStore` (own disk folder, 016): not moved.
- **Save-sharing between windows**: after a write is answered, `writes.ts` writes the answered row to `writes/<org>/<window id>-<n>.json` in the shared folder (the shared record's atomic write); the other windows' watcher (006/FR-017) reads it, applies it through `merge.ts` and ignores its own files; files older than 10 minutes are removed. Each window still has its own TanStack DB: one copy shared by all windows would need a separate process every window talks to, rejected as too much machinery for a gain the files give in under a second.
- **Saved copy**: one cacache entry per organization and project (`diskKey(org, project, "copy", 0)`, format `DISK_FORMAT` plus its own version), so a start reads one file per project, not one per item; written after changes settle (at most once a minute) and on `deactivate`, from the synced rows only (no optimistic state); before writing, the window reads the entry on disk and merges it row by row with `merge.ts`, so another window's items stay (all windows of one VS Code profile on one machine share the extension's global storage, so the same cacache folder). Loading fills the collections through the same sync path with a `fromDisk` flag; each view's model carries `settled: false` until the first change check of its project ends, and the builders leave out freshness warnings while it is false (FR-016). Rejected: TanStack DB persistence (no Node adapter; SQLite would need a native module or `node:sqlite`), one entry per item (thousands of reads at start).

## Data

```ts
type WorkItemRow = {
  key: string; // `${org}:${id}`
  id: number;
  project: string;
  rev: number;
  fields: Record<string, unknown>;
  fieldsRead: Record<string, number>; // field ref → epoch ms read
  relations?: Relation[];
  relationsAt?: number;
};
type LinkRow = { key: string; source: number; target: number; type: string }; // key `${org}:${source}:${type}:${target}`
type QueryRow = { key: string; ids: number[]; asOf: string };
type SavedCopy = {
  format: number;
  savedAt: number;
  org: string;
  project: string;
  items: WorkItemRow[];
  links: LinkRow[];
  queries: QueryRow[];
  asOf?: string;
  linksAsOf?: string;
};
```

## Checks

1. Leave the sidebar and the Timeline visible 10 min without changes: the request log shows one change query per fast cycle.
2. Open Details on a sidebar card: at most one work item read; the usage report counts the rest as saved.
3. Move a card's state in the sidebar: Details and the Planner change at once; stub a 412: all three go back and a notification shows.
4. Change a work item in the web UI, wait one cycle: every view showing it updates.
5. The PRs tab and the Timeline open together read the active PR list once.
6. Two windows on the same project: move a card's state in one; the other shows it within a second, with no request in its log.
7. Close VS Code, change an item and delete another in the web UI, start again: the sidebar draws before any answer with its refreshing indicator and no alerts, then shows the change and drops the deleted item; "Clear the cache" then a restart loads as today.
