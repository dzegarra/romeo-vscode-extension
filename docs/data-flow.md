# Data flow: from Azure DevOps to a component

For maintainers. This page explains why a view is fast or slow and what to do when you add one. Module lists are in [architecture.md](architecture.md); this page is the path a piece of data takes and the rules that keep redraws small (056).

```mermaid
flowchart LR
  ADO[Azure DevOps] --> GW[gateway.ts<br/>auth, retries, throttling, log]
  GW --> RD[Reader<br/>collect window, batches of 200]
  RD --> DB[TanStack DB collections<br/>work items, links, PRs, builds]
  GW --> QC[QueryClient<br/>members, sprints, days off]
  DB <--> DC[(cacache disk cache<br/>and saved copy)]
  QC <--> DC
  DB --> VM[core/ view model<br/>pure, serialisable]
  QC --> VM
  VM --> CH[pageChannel<br/>model or patch, numbered]
  CH --> PS[page store<br/>Zustand, replaceEqualDeep]
  UI[UI store<br/>folds, pending hours] --> CO
  PS --> CO[components read by key<br/>memo + selectors]
  CO -. want lists: photos, items .-> RD
```

## 1. Host: from Azure DevOps to a view model

- **Gateway** (`src/azdo/gateway.ts`): the only caller of `fetch`, but for the user's calendar (`src/calendar/download.ts`, 061). Every request names its feature (006/FR-002).
- **Shared copy** (`src/store/data/`, 036): one data layer per organization. TanStack DB collections hold work items, links, held queries, PRs, builds and runs, merged by revision. `@tanstack/query-core` holds reads that only expire (members, sprints, days off, process models). The disk cache (`cacache`) keeps answers that cannot change and the saved copy of each project, so a view draws before any read.
- **Reader** (`reader.ts`): `want(ids, fields)` reads only the gaps. Asks made within one collect window (one macrotask, 5 ms) are merged per shape and sent in batches of 200, then every caller resolves: 50 asks of one id each cost one request (056/FR-019).
- **View model**: a pure module in `src/core/<view>/` turns the stores' rows into a serialisable object with everything the page draws. The host rebuilds it once per microtask when its rows change. Pages hold no business logic.

## 2. Page channel: why size matters

`views/pageChannel.ts` (one per page) numbers every post. The page gets either the **whole model** or a **patch** (`jsondiffpatch` delta, applied with Immer). A gap in the numbers makes the page post `resync` and get the whole model. Only the sidebar gets patches: its model is 68 KB, the others are under 20 KB, where a whole model is cheaper than diffing.

A post costs serialisation on the host, structured clone, and then work on the page for everything that changed. The size of the model does not matter by itself; what matters is how much of it the page treats as changed. So a smaller model is a side effect, and the real rule is the one in the next section.

## 3. Page store: unchanged parts keep their objects

`webview/pageStore.ts` (Zustand, one per page) takes a whole model through `replaceEqualDeep`: every part equal to the same part of the last model is the old object. The Capacity planner rebuilds its board and its Members capacity model whole (they are derived from several inputs) and passes them through `keepBoard` and `keepShared` (`planner/stableModel.ts`) for the same reason. Builders hand out one callback per target (`stableFn`), so an equal group stays equal. The board is cached per team and sprint (`capacityBoard.ts`).

UI state is **not** in the model store. The Capacity planner's folds, open people and rows, the hours of a gesture in progress (`pending`), the hours handed to a write (`held`) and the write marks live in their own store (`planner/capacityUiStore.ts`). A fold then never creates a new model object, and a model change never touches a fold.

## 4. Components read by key

A component selects the smallest slice it draws and is `memo`'d:

- a group reads `folds[key]` (a boolean), so folding one group redraws that header and mounts or unmounts its rows, nothing else;
- a bar reads its own `pending[barKey]`, so a wheel step redraws one bar. Meters, totals and builders read written hours only;
- `PersonAvatar({ person, size })` reads the person by key and the photo with `usePhoto`, so a photo arriving redraws that person's avatars only. `Avatar` stays presentational.

Lists past a threshold mount only the rows in view (`webview/virtual/`: 100 rows, the People board 16 lanes).

Folds also skip the host: the page sends the kept keys (debounced), the host saves them in workspace storage and posts nothing (`UI_ONLY_OPTIONS` in `plannerStore.ts`); the page takes the saved folds only on open and view switch, never from an echo. A view switch is one draw: the new view's folds and options are derived in the same render, inside `startTransition`.

## 5. Data a component needs later

A component never reads in render and never fetches. Two ways exist:

- **Prefetch per view**: the host reads what the view shows up front, in batches, and sends it in the model (the Capacity planner reads the whole release this way).
- **Want lists** (`webview/wants.ts`, `createWantList(kind, post)`): a component registers the key it draws, reference counted. The list posts once per microtask, in chunks, and never asks again for a key it holds or already posted. Avatars (016) use it: `avatarsWanted` goes to the host, the answer comes back in the channel for the keys that page asked for. On the host the ask reaches the reader's collect window above.

## Rules for a new view or component

1. Put the data in the view model, built by a pure module. Do not read in a component.
2. Select a slice (`usePage((m) => m.part)`), never the whole model; `memo` anything drawn many times.
3. UI state (folds, open rows, a gesture in progress) goes in its own store, not in the model store and not in props passed through a list.
4. Handlers passed to a `memo` child are stable: one per board taking the key, or a store action.
5. Data that arrives later (photos, items) goes through a want list, not a request in render.
6. Add a `RenderCount` id around the part and a limit in the view's perf test (`npm run perf:planner` for the Capacity planner) so a regression fails in CI.
