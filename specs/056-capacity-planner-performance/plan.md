# Implementation Plan: Capacity planner performance

**Branch**: `056-capacity-planner-performance` | **Date**: 2026-12-18 | **Spec**: [spec.md](spec.md)

## Summary

Measure the three Capacity planner views on a generated 5,000-item project (story 1), let the owner set the timing targets, then make each interaction redraw only what it touches: pending bar edits held per bar (story 2), folds read per key (story 3), person pieces and item slices read from the store by key (story 4), and the opening path only if the baseline says so (story 5).

Where the redraws come from today:

- [CapacityPlanner.tsx:76](../../src/webview/planner/CapacityPlanner.tsx) selects the **whole model** (`page.usePage((m) => m)`), so 037's slice reading never helps: any new model redraws the whole view.
- Folds (`open`, `foldedKeys`), open people, editing, marks and about 15 other values are `useState` at the top of `CapacityPlanner`; `useSharedCapacity` keeps `hours`, `marks`, `busyKeys` and `membership` as top-level state too. Each change re-runs the board builders (`useMemo(board)`, `pending`) and redraws every mounted row.
- `PeopleBoard` (906 lines) and `SharedCapacity` (2,032 lines) have no `memo`; their inner parts (`TeamBand`, `SprintBarView`, `DayColumn`, `OffBandView`…) get new props objects and callbacks on every render.
- [SharedCapacity.tsx:1237](../../src/webview/components/SharedCapacity/SharedCapacity.tsx) draws `Avatar` without `person` (FR-011).

## Technical Context

**Primary Dependencies**: no new one: Zustand 5 (037), `replaceEqualDeep` (037), TanStack Virtual (037/FR-006), React 19 Profiler (`RenderCount`).

**Testing**: Vitest browser tests (Chromium) for the measuring test and the render limits; stories for the large fixture.

**Performance Goals**: SC-001–SC-003 from the baseline; render limits of FR-005–FR-008 checked in CI.

**Constraints**: no visible change (FR-013); the Release planner page (`planner/App.tsx`) only takes shared pieces and must not regress (FR-014).

**Scale/Scope**: 5 teams, 30 people, 5,000 items (FR-001).

## Constitution Check

- I Any process: the fixture uses generated level, type and state names through the process model, never one process's names. ✅
- II Unknown means silent: no change in what is shown. ✅
- III Read first: writes unchanged (051/FR-010, FR-011). ✅
- IV Request budget: none added (FR-015). ✅
- VI Pure logic: board builders stay pure (`capacityBoard.ts`, `sharedBoard.ts`), now split per group so a slice can be rebuilt alone; tested in Node. ✅
- VIII/IX UI: no new visual piece; the only visible change is the photos of FR-011, an existing component's behaviour (016). No canvas. ✅

## Project Structure

```text
docs/data-flow.md                      # NEW: maintainers' page (FR-020), last implement chat
src/store/data/reader.ts               # collect window for want() (D9, FR-019)
src/webview/
├── pageStore.ts                       # RenderCount unchanged; maybe a keyed-selector helper (D2)
├── wants.ts                           # NEW: per-kind want list, from avatars.tsx (D9)
├── planner/
│   ├── largeFixture.ts                # NEW: seeded generator (FR-001)
│   ├── CapacityPlanner.perf.browser.test.tsx   # NEW: measuring test + render limits (FR-003)
│   ├── capacityUiStore.ts             # NEW: folds, open people, open rows, pending edits, marks (FR-009)
│   ├── CapacityPlanner.tsx            # selects slices; state moves to capacityUiStore
│   ├── useSharedCapacity.ts           # hours/marks/busy into the store; writes unchanged
│   ├── capacityBoard.ts, sharedBoard.ts   # builders split per group/person (memoised per key)
│   └── Screens.stories.tsx            # large-fixture stories (FR-016)
└── components/
    ├── PeopleBoard/PeopleBoard.tsx    # groups/lanes/cards memo'd, read their own fold
    ├── SharedCapacity/SharedCapacity.tsx  # person sections, bars memo'd; bar reads its pending edit; Avatar gets person
    └── Avatar/                        # PersonAvatar by key (D4)
```

**Structure Decision**: the UI store sits beside the planner page (it is page state, 037/FR-005); components stay generic and receive a key plus a store hook through context, so their stories can feed them a fixture store.

**UI**: No new UI. `SharedCapacity` person rows show photos (FR-011): existing `Avatar` behaviour, no design round.

## Decisions

- **D1 Measuring**: `RenderCount` around each component kind of FR-002 (ids like `Cap.Bar`, `Cap.Lane`); the browser test turns measuring on directly (module call, not the host message), runs each action and reads `performance.now()` around it, waiting two animation frames for the paint. Folds animate their height with Motion (JS, so no `transitionend`), and `aria-expanded` and similar flip before the animation runs: a fold is timed until the wrapper's height is stable for two frames, and both the first frame and the settled time are reported. CI asserts render counts only; timings print and are compared with SC-001–SC-003 on the owner's machine (`npm run perf:planner`, a script that runs just this test). Rejected React DevTools profiling: not repeatable, not in CI.
- **D2 Store shape**: one Zustand store per Capacity planner page for UI state (`folds: Record<key, true>`, `openPeople`, `openRows`, `pending: Record<barKey, hours>`, `marks: Record<barKey, BarWrite>`), separate from the page model store, so UI changes never touch model selectors. Components read with `useCapacityUi((s) => s.folds[key])`: a boolean, so only that key's component redraws. Rejected keeping `useState` + `memo` only: every callback and derived set would need stabilising by hand and breaks easily; rejected one store for model and UI: a fold would create a new state object seen by model selectors.
- **D3 Pending edits**: a wheel, drag or key step writes `pending[barKey]` only; `SprintBarView` reads its own pending value. Meters, totals and the board builders read **written** hours only, so steps redraw one bar (FR-005). On leave, the existing write path (051/FR-010) takes the value from the store and clears it; the written result arrives as a model change and redraws its slice (FR-006). The `heldHours` ref goes: `store.getState()` is current at once.
- **D4 Person pieces by key**: `PersonAvatar({ person, size })` reads the name from the model by key and the photo with `usePhoto` (016's per-key store, already right); `Avatar` stays the presentational piece. Same pattern for the person card. Rejected render props (`<UserDetails render=…>`): the same subscription with an extra layer and harder to read; composition alone does not narrow subscriptions.
- **D5 Model slices**: `CapacityPlanner` stops selecting the whole model (selects `plan`, `options`, `footer`, `teamPalette`); the board and the Members capacity model are rebuilt whole, then `keepBoard`/`keepShared` (`stableModel.ts`, `replaceEqualDeep`) hand back the previous object for every group, lane, cell, card or person that is equal, and builders reuse one callback per target (`stableFn`), so an unchanged group keeps its object; `memo` on `TeamBand`, lane, card, person section, `SprintBarView`, `DayColumn`, `OffBandView` then skips them (FR-008). Rejected splitting the builders per team/person with a `WeakMap`: a larger rewrite of closure-based builders for the same render counts.
- **D6 Fold all / view switch**: one store update (`setState` of the whole folds record) and `startTransition` for the view switch, so the board updates in one step (story 3, scenario 4).
- **D7 Opening (story 5)**: only if the baseline misses SC-003. Measure the three parts separately first (host build time and message size already in 037's Views report; first draw from the test); likely fixes in that order: send changes only (037/FR-004) for the planner model, virtual threshold lower for the first draw. Decided in the story 5 chat with the numbers.
- **D9 Reads by key (FR-017–FR-019)**: three layers. (a) **Prefetch per view**: the planner host already reads the whole release up front in batches of 200 and sends it; components only select from the page store, so drawing triggers no read. (b) **Page-side want lists**: `src/webview/wants.ts`, a generic `createWantList(kind, post)` extracted from `avatars.tsx` (register a key, reference counted; flush once per microtask; chunks; never re-ask a held or posted key); avatars move onto it, and person cards and any later on-demand kind use it. (c) **Host-side gathering**: `Reader.want` (`src/store/data/reader.ts`) today shares only identical reads in flight, so 50 calls of one id each send 50 requests; it gets a short collect window (one macrotask, ~5 ms) that merges every pending ask's missing ids and fields per shape into batches of 200, then resolves each caller (DataLoader pattern). Rejected "load everything always": the shared copy already holds what views read; the gap is only the uncollected asks. Rejected a per-component fetch hook: it puts reads in the render path.
- **D10 Maintainers' page (FR-020)**: written last, from the code as built, in `docs/` beside `architecture.md` (`docs/guide/` is for users). One Mermaid diagram (GitHub renders it): Azure DevOps → gateway → cacache / TanStack DB / QueryClient → view model → page channel → page store → components by key, with the want lists going back. Rejected a section in `architecture.md`: that file is a reference of modules and is already 33 KB.
- **D8 Release planner**: shares `pageStore.ts` and nothing else changes in `planner/App.tsx`; its existing render counts are recorded in the baseline and checked again at the end (FR-014).

## Data

```ts
// planner/largeFixture.ts
export function largeCapacityFixture(seed = 1): {
  plan: PlanMessage;
  capacity: CapacityMessage;
  shared: SharedData;
};

// planner/capacityUiStore.ts
interface CapacityUi {
  folds: Record<string, true>; // 051/FR-001, FR-002 keys
  openPeople: Record<string, true>; // 051/FR-019
  openRows: Record<string, true>;
  pending: Record<string, number>; // barKey → hours during a gesture
  marks: Record<string, BarWrite>; // 051/FR-012
}
```

## Checks

1. `npm run perf:planner` prints the baseline table; paste it into spec "Baseline".
2. Large-fixture story, Members capacity: 10 wheel steps over a bar; React DevTools "highlight updates" shows only that bar.
3. Fold an activity By team and a person By person: no stutter, only the group flashes.
4. Members capacity on the test org shows people's photos.
5. With the request log on, open the Capacity planner on the test org: item reads appear as batches (no run of one-id requests); avatars as one or a few `avatarsWanted` batches.
6. Release planner: open, move a card, fold: behaves as before.
