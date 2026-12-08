---
description: "Tasks for 037: rendering and diagnostics"
---

# Tasks: Rendering and diagnostics

**Input**: [spec.md](spec.md), [plan.md](plan.md), [guide-notes.md](guide-notes.md); builds on [036](../036-data-layer/tasks.md).

**Branch**: kept on `036-data-layer` (owner exception, 2026-12-07: 036 and 037 are closely related).

**Tests**: unit tests for the pure modules and browser tests for re-renders and virtual lists, as the spec's Independent Tests ask. Every existing test and story stays green (FR-015, SC-005).

**UI**: none (plan "UI"). No `[UI:*]` tasks; virtual lists keep each row's look, and the existing stories are the reference.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup

- [x] T001 Add `zustand`, `immer`, `jsondiffpatch`, `@tanstack/react-virtual` (webview) and `jsondiffpatch` (host) to package.json; check that the webview bundle takes `@tanstack/query-core`'s `replaceEqualDeep` alone, and that none of them injects styles under the CSP (`src/webview/csp.test.ts`). Settings in package.json: add `romeo-azdo.diagnostics.measureViews` (developer, false) and `romeo-azdo.diagnostics.logBodies` (false); remove `diagnostics.logAnalytics` (plan "Messages").

---

## Phase 2: Foundational (blocks every story)

- [x] T002 `src/views/pageChannel.ts` with tests: keeps the last model and `seq` per page, posts `model { seq, model }`, answers `resync` with the whole model, sends the whole model when a discarded page comes back (FR-003, plan "Data", "Messages"). Whole models only for now; patches come in T007. Depends on T001.
- [x] T003 `src/webview/pageStore.ts` with tests: a Zustand store factory per page; `model` goes through `replaceEqualDeep`, a gap in `seq` posts `resync` (FR-002, FR-003, plan "Page store"). Add both message types to `src/webview/protocol.ts`. Depends on T001.

**Checkpoint**: channel and store exist; no view uses them yet.

---

## Phase 3: User Story 1 - Measure the views (P1) 🎯 MVP

**Goal**: the report's Views section, as the baseline for story 2.

**Independent Test**: setting on, open sidebar, Details and Planner, run the report: the Views section lists the three.

- [x] T004 [US1] Measures in `pageChannel.ts` (count, bytes as `JSON.stringify` length, largest, model build time) and render counts in `pageStore.ts` through a small `Profiler` wrapper, posted as `renders` every 10 s; all only while `measureViews` is on (FR-001, plan "Measuring"). Views section in `src/azdo/usageReport.ts`, no content (FR-016). Tests. Depends on T002, T003.
- [x] T005 [US1] Every view host posts through `pageChannel` and every page reads through `pageStore`, still with whole models: `src/views/myWorkView.ts`, `detailsPanelHost.ts`, `plannerPanelHost.ts`, `timelinePanelHost.ts`, `glossaryPanelHost.ts` and their `src/webview/*/main.tsx`/`App.tsx`; replace each view's own `state`/`model` message in `*Protocol.ts`. Then record the baseline (plan Check 1) for sidebar, Details, Planner, Timeline in a "Baseline" note at the end of this file. Depends on T004.

---

## Phase 4: User Story 2 - Pages redraw only what changed (P1)

**Goal**: only the changed parts arrive and only their components re-render.

**Independent Test**: browser test of the sidebar with 50 cards: change one card, only that card re-renders.

- [x] T006 [US2] Components read slices: selectors (`useShallow` for lists) and `memo` rows in `src/webview/myWork/` (`SidebarCards.tsx`, `prCards.tsx`, tabs), `details/`, `planner/`, `timeline/`, `glossary/` (FR-002, FR-005). Browser test in `src/webview/myWork/SidebarCards.browser.test.tsx`: 50 cards, one changed, render counts show one card (Acceptance 2.1). Depends on T005.
- [x] T007 [US2] Patches: `jsondiffpatch` with `objectHash` by `id`/`key` in `pageChannel.ts`, `patch { seq, base, delta }`; applied in `pageStore.ts` inside Immer's `produce`; a `base` the page does not hold posts `resync` (FR-003, FR-004, edge case). The pure choice of which views get patches (from T005's baseline: model over 20 KB or updates more often than once per poll) is tested. Check SC-001 against the baseline and add the numbers after it. Depends on T005, T006.

---

## Phase 5: User Story 4 - A usage report admins can trust (P1)

**Goal**: the 5-minute peak against 200 TSTU, every range, every window, 7 days.

**Independent Test**: two windows and a restart: today and 7 days include both windows and the earlier session; the peak shows a share of 200.

- [x] T008 [P] [US4] Pure `src/core/usage/totals.ts` (per-minute roll-up of 60 min, per-hour of 168 h, merge of windows' files, pruning) and `src/core/usage/peak.ts` (highest sliding 5 whole minutes) with tests; types `UsageTotals`, `Count` from plan "Data" (FR-007, FR-009).
- [x] T009 [US4] `src/store/usageTotals.ts`: writes `usage/<org>/<window id>.json` through `src/vscode/sharedRecordStore.ts`'s atomic write at most once a minute and on `deactivate` (`src/extension.ts`), reads every window's file of the organization (this window's from memory), removes files untouched for 7 days; "Clear the cache" removes them (FR-009, FR-011). The shared folder unusable: this window only, and says so (edge case). Tests with two windows. Depends on T008.
- [x] T010 [US4] `src/azdo/usageReport.ts`: limit section (peak 5 min, today, 7 days, current 5 min, TSTU and share of 200: FR-007), per-feature table for 5 min, hour, today, 7 days with sent, failed, saved by cache, cost (FR-008; 036's saves under their feature, Acceptance 4.3), and the "not counted" section (FR-010). First check Azure DevOps's own usage page and path on the test organization and record it in `docs/azure-devops-api.md` (constitution V); leave it out if not found. Tests. Depends on T009.

---

## Phase 6: User Story 3 - Long lists draw only what is on screen (P2)

**Goal**: over 100 rows, only visible rows (plus margin) are mounted.

**Independent Test**: Planner with 500 items: fewer than 100 rows mounted; End shows and focuses the last row; arrows to off-screen items point right.

- [x] T011 [US3] Planner: no `@tanstack/react-virtual` (owner, 2026-12-08). The board is 2D, not a row list, and already mounts only what `renderWindow` (`src/core/planner/geometry.ts`) puts in view; arrows come from the pure `arrowScene.ts`. Browser test with 500 items: fewer than 100 cards mounted, an arrow to an off-screen card still drawn toward its layout position (Acceptance 3.1, 3.2). It has no End, up/down or filter, so those cases apply to T012's lists only.
- [x] T012 [US3] `@tanstack/react-virtual` above 100 rows (sticky headers, Home/End and arrows via `scrollToIndex`, drag auto-scroll, reveal kept: FR-006) in `src/webview/planner/CapacityPlanner.tsx` (`useCapacityDrag.ts`) and `src/webview/timeline/App.tsx` (team and whole-team scope, `useDragPan.ts`), with `measureElement` where rows vary; browser tests with 500 rows (fewer than 100 mounted, End focuses the last row).

---

## Phase 7: User Story 5 - See each request as it happens (P2)

**Goal**: sizes, cache lines, data-layer steps, opt-in bodies.

**Independent Test**: log on, open Details on a sidebar card: a cache line for the held fields and one request line with its size.

- [x] T013 [US5] `src/azdo/requestLog.ts`: size in bytes on each line (FR-012); cache line with time, feature, ids count, path and source (FR-013); data-layer step lines. Emit them from 036's `src/store/data/reader.ts`, `changeFeed.ts`, `savedCopy.ts` and from `src/azdo/diskCache.ts` hits. Tests; the default log holds no title, name or query value (FR-016).
- [x] T014 [US5] Bodies: `src/azdo/gateway.ts` passes body and answer text to the log only while `logBodies` and `logRequests` are both on; each cut at 4 KB, never a header; a warning when `logBodies` is turned on (FR-014). Move the Analytics filter-and-counts lines (`requestLog.ts`, the old `logAnalytics` path) into the bodies log. Tests. Depends on T013.

---

## Phase 8: Polish

- [x] T015 User docs of 036 and 037 from [guide-notes.md](guide-notes.md) (FR-017): correct the notes where the build differs, then write `docs/guide/usage-and-limits.md` (with real numbers for the worked example), the changes to `docs/guide/troubleshooting.md`, `privacy.md`, `settings.md`, and the page side of `docs/architecture.md` (page channel, page store, virtual lists, new runtime dependencies).
- [ ] T016 Run the Checks of plan.md (1–6), `npm run check`, and confirm no request budget of an earlier spec went up (SC-005).

---

## Dependencies & Execution Order

- T001 → T002, T003 → US1 (T004–T005) → US2 (T006–T007) → US3 (T011–T012, needs T006's slice reads).
- US4 (T008–T010) and US5 (T013–T014) depend only on T001 and 036: they can run at any point.
- T015–T016 last.

### Parallel Opportunities

- T002 and T003 (different files).
- T008 with any story-1/2 task (new pure files).
- US4 and US5 with each other, except both edit `usageReport.ts`/`requestLog.ts` lightly: run one after the other in the same chat if they share one.

## Implementation Strategy

MVP is T001–T005: the channel, the store and the measures, giving the baseline. Then US2 (the point of the rendering half), US4 (the admin report), US3 and US5, then docs.

## Implement chats

1. **Chat A: T001–T005** (Setup, Foundational, US1): channel, store and measures, every view moved onto them; ends with the baseline numbers.
2. **Chat B: T006–T007** (US2): slices and patches; needs A's baseline.
3. **Chat C: T008–T010** (US4): usage totals and report; independent of A/B, any time.
4. **Chat D: T011–T012** (US3): virtual lists; after B (same page files).
5. **Chat E: T013–T016** (US5 + Polish): log, then docs and the Checks; last.

If a chat gets heavy, move T005's view moves into two halves (sidebar + Details, then Planner + Timeline + Glossary), or T012 out of D. Each chat delegates its tasks to Sonnet sub-agents, ticks them in the same commit as the work and commits at its end.

## Baseline

Size of the largest fixture or story model of each view, as the `model` message (`JSON.stringify` of `{ type, seq, model }`), whole, before patches (T005, plan Check 1):

| View     | Fixture used                                                | Message bytes |
| -------- | ----------------------------------------------------------- | ------------- |
| Sidebar  | `src/webview/myWork/Screens.stories.tsx` `WorkFiltersStuck` | 68768         |
| Details  | `design/data.ts` `DETAILS.scrum`                            | 9405          |
| Planner  | `src/webview/planner/fixtures.ts` `THREE_CADENCES`          | 7382          |
| Timeline | `src/webview/timeline/fixtures.ts` `WHOLE_TEAM_DAY_BAND`    | 16834         |

Messages per poll and render counts are to be read from the report with `measureViews` on in the running extension (not yet recorded).

### After patches (T007, SC-001)

Sidebar `WorkFiltersStuck`, one card's title changed: `patch` message 274 bytes against the 68768-byte whole model (0.4%). Patches go to the sidebar only (`PATCH_VIEWS`, from the baseline; `wantsPatches` is the tested rule); Details, Planner, Timeline and Glossary stay on whole models. Slices (T006): sidebar, Timeline rows and Details task/child rows are `memo`; Planner rows are rebuilt by `buildCapacityBoard` (left to T011–T012), Glossary is small and static. `AnimatePresence` gets `presenceAffectsLayout={false}` everywhere: its default gave every motion child a new context on each render, so `memo` cards still redrew.
