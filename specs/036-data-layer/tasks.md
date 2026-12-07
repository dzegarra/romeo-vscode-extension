# Tasks: Shared data layer

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Prerequisites**: plan.md, spec.md. No UI in this spec (plan: "No UI"), so no `[UI:…]` tasks and no canvas.

**Tests**: Pure modules in `src/core/data/` are tested (constitution VI); stores keep their existing tests green and gain tests for what changes. Each task runs `npm run check`-level checks (tests, `npm run lint`, type check) and formats with `npx oxfmt`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency)
- Cite the spec and plan (FR-003, plan Decisions) instead of restating them

## Phase 1: Setup (gate)

- [x] T001 Gate (plan Decisions "Gate on Node"): add `@tanstack/db` and `@tanstack/query-core` to package.json; make the CJS host bundle take `dist/cjs` (esbuild config); write `src/store/data/tanstackGate.test.ts` running a custom-sync collection, a live query, `createOptimisticAction` and a rollback, then do the same once in the Extension Development Host. **If it fails, stop and bring it back to the owner** (fallback in plan).

---

## Phase 2: Foundational (blocks every story)

- [x] T002 [P] Pure modules in `src/core/data/` with tests: `merge.ts` (rev rule, field merge, `fieldsRead`, link-only same-rev merge: FR-002, API-WI-26), `gaps.ts` (missing ids and fields, batches of 200: FR-003), `links.ts` (link rows from relations and from reporting links: FR-010). Types from plan "Data".
- [x] T003 Data layer in `src/store/data/`: `collections.ts` (workItems, links, queries; custom sync begin/write/commit through `merge.ts`: FR-001, FR-004), `dataLayer.ts` (one per organization, `QueryClient`, clear on sign-out / change of account / "Clear the cache": FR-017 first half) with tests. Depends on T001, T002.
- [x] T004 `src/store/data/reader.ts`: `want(ids, fields)` reads only the gaps, `$expand: relations` when relations are wanted (API-WI-1), shares reads in flight, records each saved request for the asking feature (FR-003, FR-008); wire it to the gateway and the usage report. Tests. Depends on T003.

**Checkpoint**: data layer reads and holds items; no store uses it yet.

---

## Phase 3: User Story 1 - One copy of each work item (P1) 🎯 MVP

**Goal**: every view reads work items from the shared copy.

**Independent Test**: sidebar loaded, open Details on one of its items: only missing fields/relations are asked for (SC-002); a deleted item leaves every view.

- [x] T005 [US1] Move `myWorkStore.ts` and `teamWorkStore.ts` onto the reader and collections (queries held as ids + `asOf`, FR-004; items left out of a batch removed silently, FR-005); keep public API and tests green; drop their own item copies.
- [x] T006 [US1] Move `detailsStore.ts`, `linkedItemsStore.ts`, `plannerStore.ts`, `timelineStore.ts`, `capacityStore.ts`, `rulesStore.ts` (work item reads only) and `sidebarStore.ts` onto the reader; Details pushes nothing to other stores any more (they read the same rows). Each view host subscribes with `subscribeChanges` and rebuilds once per microtask (plan "Rebuilding view models"): `src/views/*Host.ts`. Depends on T005.
- [x] T007 [US1] Row eviction after 10 minutes for rows no open view or held query uses (FR-006) in `dataLayer.ts`, with test; confirm the 006/FR-005 disk cache of final answers still feeds the reader.

**Checkpoint**: story 1 testable alone (checks 2 and 4 of plan, by hand on the change-free path).

---

## Phase 4: User Story 2 - One "what changed" check per project (P1)

**Goal**: one poll per project replaces the per-store polls.

**Independent Test**: sidebar, Details and Timeline visible, nothing changing: one request per fast cycle (SC-001).

- [x] T008 [P] [US2] `src/core/data/changeFeed.ts` with tests: ids to re-read from a changed-since answer, held queries to re-run only for a project with changes (FR-009), watermark from the server's `asOf` (API-WIQL-6).
- [x] T009 [US2] `src/store/data/changeFeed.ts`: fast and slow cycles per project, shared record between windows (FR-009, FR-011, 006/FR-006, 006/FR-014–FR-017); remove the per-store polls from `myWorkStore.ts` and its siblings; keep `myWorkStore.cycles.test.ts` and `.shared.test.ts` passing (updated). Check on the four projects that a project-wide `[System.TeamProject] = @project AND [System.ChangedDate] >= asOf` WIQL works, and write the fact in `docs/azure-devops-api.md` (constitution V). Drop the `force: true` re-reads that T005/T006 kept on the slow cycle, Refresh and team loads (the feed now finds changes). Depends on T005, T008.
- [x] T010 [US2] Link changes through the reporting links endpoint since the link watermark, on the slow cycle and after Refresh; update held items on both ends (FR-010, API-WI-7) in `src/store/data/changeFeed.ts`, with test. Depends on T009.

---

## Phase 5: User Story 3 - Optimistic writes everywhere (P1)

**Goal**: one write path for state, fields, assignment, iteration, links and children.

**Independent Test**: stub a 412 on a state move from the sidebar: card moves, moves back, notification, item read again.

- [x] T011 [US3] `src/store/data/writes.ts`: `createOptimisticAction` (apply, send with `test /rev`, apply the answer's rev, or undo + notification naming item and reason + reader re-read), per-item promise chain taking the previous answer's rev (FR-013, plan "Writes"); tests for refusal and for two writes in a row (Acceptance 3.3). Depends on T006.
- [x] T012 [US3] Move the existing writers onto it: Details' optimistic update in `detailsStore.ts`, `plannerWriter.ts` (Planner Undo builds its inverse write through the same path: 032/FR-014; Changes list keeps working), sidebar state/assignment commands, link and child-task writes (link-only write keeps rev, API-WI-26). Keep their tests green. Depends on T011.
- [x] T013 [US3] Shared-folder write files: after an answered write, write the row to `writes/<org>/<window id>-<n>.json`; other windows' watcher applies it through `merge.ts` and ignores its own files; remove files older than 10 minutes (FR-013 last sentence, plan "Save-sharing"). Tests with two data layers. Depends on T011.

---

## Phase 6: User Story 4 - Pull requests, builds and team data (P2)

**Goal**: PRs, builds and team data on the same layer with today's freshness rules.

**Independent Test**: PRs tab and Timeline open together read the active PR list once.

- [x] T014 [P] [US4] Add PR, policy, thread, build and run rows to `collections.ts`, keeping 019b's keys and ages as row metadata; move `pullRequestStore.ts`, `prRunsStore.ts`, `branchRunsStore.ts`, `branchStore.ts` and the PR/run reads of `timelineController.ts` onto it (FR-012, FR-001). Tests green.
- [x] T015 [P] [US4] Move members, sprints, days off, process models, field and form metadata onto the `QueryClient` with today's times to live (FR-007, 002/FR-011, 003/FR-010, 015, 022): `teamStore.ts`, `teamPeopleStore.ts`, `daysOffStore.ts`, `processStore.ts`, `glossaryStore.ts`, `timelineIterations.ts`. Remove `TtlCache` from `src/store/cache.ts` (keep the disk-cache part). `avatarStore.ts` stays as is.

---

## Phase 7: User Story 5 - Start where the last session stopped (P2)

**Goal**: views draw from the saved copy at once, then read only what changed.

**Independent Test**: use the sidebar, close VS Code, change one item in the web UI, restart: cards appear before any answer; log shows one change check, the sidebar's query and one batch (SC-004).

- [ ] T016 [P] [US5] `src/core/data/saved.ts` with tests: is a saved copy usable (format, 7-day age, org/project), what to save (synced rows only, no token, no pending writes), row-by-row merge with another window's copy (FR-014, FR-015).
- [ ] T017 [US5] `src/store/data/savedCopy.ts`: one cacache entry per organization and project, saved at most once a minute after a change and on `deactivate` (`src/extension.ts`), read-merge-write; load at start through the sync path with `fromDisk`; delete on "Clear the cache", sign-out and change of account, stop using on a change of organization; counted in `romeo-azdo.cache.maxSizeMB` (FR-014, FR-017). Unreadable copy = miss. Tests. Depends on T003, T016.
- [ ] T018 [US5] First check after a load: change feed starts from the saved watermarks and re-runs each visible view's query once to drop deleted items (FR-015, FR-005); view models carry `settled: false` until it ends and the builders in `src/core` leave out alerts, waiting lists and "changed since you saw it" meanwhile (FR-016, constitution II). Tests for the builders and the start sequence. Depends on T009, T017.

---

## Phase 8: Polish

- [ ] T019 Update `docs/architecture.md` (rows Caching and Optimistic updates, section Data flow, Runtime dependencies), `docs/azure-devops-api.md` if not done in T009, and 006/FR-005 note (amended by owner decision 4). The user guides are 037's.
- [ ] T020 Run the Checks of plan.md (1–7) on the test organization; run `npm run check`, `npm run lint`, all stories in dark and light (FR-018); confirm no request budget of an earlier spec went up (SC-005); report findings.

---

## Dependencies & Execution Order

- T001 gates everything. Phase 2 blocks all stories. US1 → US2 and US3 (both need the moved stores); US4 needs only Phase 2 and can run beside US2/US3; US5 needs US2 (T009) and Phase 2.
- Within a story: pure module → store → views.

## Implementation Strategy

MVP is US1 (T001–T007). Then US2 (the largest request saving), US3, US4, US5. T001 failing stops the spec.

## Implement chats

1. **Chat A: T001–T004** (gate, pure modules, data layer, reader). Small, new files only. If T001 fails, stop here.
2. **Chat B: T005–T007** (US1): store moves touching the same files as later stories.
3. **Chat C: T008–T010** (US2): change feed; shares `myWorkStore.ts` with B, so after it.
4. **Chat D: T011–T013** (US3): writes; touches `detailsStore.ts`, `plannerWriter.ts`; after B.
5. **Chat E: T014–T015** (US4): independent files (PR, build, team stores); can start after A, any time.
6. **Chat F: T016–T020** (US5 + Polish): saved copy needs C; ends with docs and the Checks.

If a chat gets heavy, move T006 (views) out of B, or T013 out of D. Each chat delegates its tasks to Sonnet sub-agents, ticks them in the same commit as the work and commits at its end.
