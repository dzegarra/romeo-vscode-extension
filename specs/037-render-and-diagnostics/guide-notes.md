# Guide notes: Shared data layer, rendering and diagnostics

The source for the documentation of [036](../036-data-layer/spec.md) and [037](spec.md), kept with the spec so the last implement chat of 037 writes the docs from it without re-reading the specify chat of 2026-12-07. Part 1 is the record of what was decided and why; part 2 is what each guide gets. The rules themselves are in the two specs: cite them, don't copy them. The docs task of 037's last implement chat:

- writes the new guide `docs/guide/usage-and-limits.md` and the changes to the guides listed in part 2, in the voice of the other guides (task-oriented, second person, short);
- adds the page side (page channel, page store, virtual lists) to `docs/architecture.md`, next to the data layer that 036 wrote there, from part 1;
- corrects these notes first where the build differs from them (constitution VIII), then deletes nothing here: the notes stay as the record.

## Part 1: What was decided, and why

### The problem (state of 2026-12-07)

- One gateway sends every request (good, kept). Around it, about 15 stores each kept their own copy of work items, read with their own fields; a work item read by the sidebar was read again by Details or the Planner. Caches kept whole answers per request, so nothing was shared between views.
- After a save in one view, the others stayed stale until their own poll. Optimistic updates existed twice (Details, Planner).
- Each start read everything again (about 15 requests for the sidebar).
- The host sent each page its whole view model on every change. VS Code copies a message twice (extension host process → VS Code window as JSON → the page's iframe), so the page gets all-new objects and React re-renders everything.

### The design: three layers

```
Azure DevOps
  ↓ gateway (one module, unchanged): auth, limits, retries, request log
Host data layer: TanStack DB (one copy per organization) + TanStack Query (reads that only expire)
  ↓ saved to disk (cacache) and loaded at the next start
View-model builders (src/core, pure and tested): turn the data into what one screen draws
  ↓ page channel: numbered messages; only the changes where it pays
Page store: Zustand, one per webview; unchanged parts keep the same objects
  ↓ selectors
React components: re-render only when their slice changes (TanStack Virtual for long lists)
```

Writes go the other way: the page posts an action, the host applies it to the copy at once (every view updates), sends it with a revision test, and rolls it back everywhere with a notification when Azure DevOps refuses it.

### Libraries: chosen and not chosen

The owner asked for popular libraries rather than code of our own (2026-12-07). Versions checked on npm that day.

| Library                     | Version        | Use                                                                          | Why                                                                                                                                 |
| --------------------------- | -------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| TanStack DB                 | 1.0.0-rc.1.7   | the host's copy: collections, live queries, optimistic actions with rollback | normalized data shared by every view; rollback built in. A release candidate, and Node is not in its docs: the first task checks it |
| TanStack Query (query core) | 5.108.6        | reads that only expire (process, teams, members, sprints)                    | replaces our own `TtlCache`; `replaceEqualDeep` also gives pages structural sharing                                                 |
| Zustand                     | 5.1.0          | one store per page, read by selectors                                        | stable, small, React 18 (we have 18.3.1)                                                                                            |
| TanStack Virtual            | 3.14.32        | long lists (Planner, Capacity, Timeline, whole team)                         | stable; measured row heights                                                                                                        |
| jsondiffpatch, Immer        | –              | patches: diff on the host, apply on the page                                 | Immer keeps untouched parts as the same objects                                                                                     |
| cacache                     | already used   | the saved copy on disk                                                       | npm's own cache: atomic writes, safe with several windows, already wired to the size limit and Clear the cache                      |
| TanStack Store              | 0.11.3 (alpha) | not used                                                                     | same job as Zustand, less mature                                                                                                    |
| TanStack Pacer              | 0.23.1 (beta)  | not used                                                                     | React 18 already batches; selectors, not timing, cut re-renders                                                                     |
| TanStack DB persistence     | 1.0.0-rc.1.7   | not used                                                                     | adapters for browsers, Expo, Capacitor and Electron apps only; SQLite in an extension needs a native module or `node:sqlite`        |

### Where TanStack DB runs: in the host only (option A)

- Option A (chosen): the copy lives in the extension host; pages get view models, as today. Keeps "the view model is the contract": the logic stays in tested pure modules, pages hold no Azure DevOps data.
- Option B (rejected): a copy in every page too, fed with row changes, components using live queries. Finer updates, but it moves logic into the pages and keeps one copy per open panel.

### Revisions, and their catch

- Every work item has `rev`, raised by each change. An older answer never overwrites a newer one; an answer with the same `rev` is merged (it may bring other fields or relations).
- **Links between work items do not raise `rev` or the changed date** (API-WI-5, API-WI-26): a "changed since" query never sees them. Link changes come from the reporting links endpoint (API-WI-7), on the slow cycle and after Refresh.
- Azure DevOps can return only some fields (`fields` in the batch read, API-WI-1); the copy asks for the union of what the views need, and only for what it does not hold.

### One "what changed" check per project

One query per project per fast cycle, whatever views are open: idle costs 1 request. Changed items that a view holds are read again; each view's query runs again only when something changed in its project.

### Start where you stopped (the saved copy)

- The copy is saved per organization and project (at most once a minute after a change, and when VS Code closes) and loaded at the next start: the views draw at once, then ask only what changed since the saved watermark.
- Deleted items do not show in "changed since" (API-DEL-1), so each visible view's query runs once at start to drop them.
- Ignored when older than 7 days or of an older format. Warnings (alerts, waiting lists) wait until the first check ends, so old data never raises a false alarm (constitution II).
- Titles and fields are on disk in clear text in the extension's storage folder, as past revisions and PR threads already were; never a token. Clear the cache, sign-out and a change of account delete it.

### Several VS Code windows

- Each window is its own extension host process, so each has its own TanStack DB copy; memory cannot be shared. One copy for all windows would need a separate background process: rejected.
- What they share instead, through files: one fetch per cycle (the shared record, 006), the throttling pause, the saved copy (one cacache folder per VS Code profile and machine; each save merges with what another window saved), the usage totals (037), and every answered write, which other windows apply within a second through their file watcher, with no request (036/FR-013).
- A remote window (SSH, WSL, containers) runs its extension host on the remote machine, so it has its own storage and shares with the windows on that machine only.

### What pages receive

- Measure first (037 story 1): message sizes, build times and renders per view.
- Every message is numbered; a page that misses one asks for the whole model. Patches are sent where a model is over 20 KB or updates often; otherwise whole models, which the page merges so unchanged parts stay the same objects. As built: only the sidebar gets patches (`PATCH_VIEWS` in `pageChannel.ts`; its model is 68 KB, the others are under 20 KB).
- Binary messages were considered and dropped: we would have to encode and decode the model ourselves, swapping one copy for another.

### Usage report and request log

- Admins worry about Azure DevOps's limit: **200 TSTUs per user in any 5 minutes** (API-LIM-1); every answer says what it cost (API-LIM-4; a query costs about 0.07). The report's headline is the highest 5-minute cost against 200.
- One plain Markdown report with every range (5 minutes, last hour, today, 7 days), across every VS Code window of the user, kept across restarts: function over looks, it is opened now and then.
- The request log shows each request with its size, and the answers served from cache with their source. Bodies only with a second setting, off by default: they hold private content and would flood the log (amends constitution VII).

## Part 2: What each guide gets

### New: `docs/guide/usage-and-limits.md` (for admins and users)

- What the limit is (200 TSTUs per user per sliding 5 minutes, delays then 429 when over) and what Romeo does about it: batch reads, one change check per project, the shared copy, the saved copy, pausing when throttled, windows sharing one fetch.
- How to run **Romeo: Show Azure DevOps usage** and read it: the 5-minute peak and its share of 200, the per-feature table and its ranges, "saved by cache", failures and throttling.
- What it does not count: requests outside Romeo; a window that could not write its totals. Where to see the user's full consumption in Azure DevOps (not named: the page is unverified, API-LIM-5, and the report does not name it).
- A short worked example with real numbers from the test organization (as built: derived from the measured costs of API-LIM-4 and the default settings, not from a live usage report; see the guide).

### `docs/guide/troubleshooting.md`

- "See the requests Romeo sends": the size column, cache lines and their sources, the data layer's lines (saved copy loaded, check results); the bodies setting, with the warning that the log then holds private content and should not be pasted into a public issue as is.
- New: "Views show old data for a moment after start": the saved copy, warnings held until the first check (no refreshing indicator was built); Refresh or Clear the cache to start clean.
- "Use the usage report and the cache": link to the new guide.

### `docs/guide/privacy.md`

- "What is stored on disk": add the saved copy (titles and fields of the items your views showed, per project, up to 7 days) and the usage totals (counts and costs per feature, no content).
- "Clear the cache": it now also deletes the saved copies and the usage totals.
- "See what Romeo sent": the bodies setting is the only one that logs content.

### `docs/guide/settings.md` (Connection)

- `romeo-azdo.diagnostics.logBodies` (boolean, false): replaces `romeo-azdo.diagnostics.logAnalytics` (remove that row).
- The views measuring setting (developer use; name from 037's plan).

## Corrections after the build (2026-12-08)

- Patches: only the sidebar is patched; Details, Planner and Timeline get whole models (under 20 KB). The page merges whole models with `replaceEqualDeep`.
- No "refreshing" indicator exists. After start the views show the saved copy; alerts, waiting lists and "changed" dots wait for the first check (`settled`).
- Virtual lists (over 100 rows, `src/webview/virtual/`): the Timeline (people sections, whole team) and the Capacity planner's people board. The Planner board keeps its own `renderWindow`.
- The report's peak is added per whole minute (5 whole minutes), not Azure DevOps's sliding window; it shows highest today, highest in 7 days and the current 5 minutes, each with its share of 200. Ranges (5 minutes, hour, today, 7 days) are summed over all windows; the per-feature table for 60 minutes and the session is this window only.
- Clear the cache, a change of Microsoft account and sign-out of the organization delete the saved copy; the totals go with Clear the cache only.
- The worked example has no live-organization numbers: the costs are API-LIM-4's measurements (test organization, Agile).
