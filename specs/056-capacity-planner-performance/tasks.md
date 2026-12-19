# Tasks: Capacity planner performance

**Input**: [spec.md](spec.md), [plan.md](plan.md) (D1–D10). Paths are from the repo root. No new UI, so no `[UI:…]` tasks and no canvas round (FR-016). Tests are part of the stories: the measuring test (FR-003) carries the render limits.

## Phase 1: Setup

- [x] T001 Add `RenderCount` ids for the board kinds of FR-002 (`Cap.Cell`, `Cap.Group`, `Cap.Lane`, `Cap.Card`, `Cap.Person`, `Cap.Section`, `Cap.Bar`, `Cap.Meter`, `Cap.Avatar`) around those parts in `src/webview/components/PeopleBoard/PeopleBoard.tsx`, `src/webview/components/SharedCapacity/SharedCapacity.tsx` and `src/webview/components/Avatar/`; no behaviour change (plan D1).

---

## Phase 2: Foundational

**Purpose**: the page UI store that stories 2 and 3 both read.

- [x] T002 Create `src/webview/planner/capacityUiStore.ts` per plan Data/D2: Zustand store with `folds`, `openPeople`, `openRows`, `pending`, `marks`, actions (`toggleFold`, `setFolds` for fold all, `setPending`, `clearPending`, `setMark`…), and a `useCapacityUi` hook. Move the matching `useState` out of `CapacityPlanner.tsx` and `useSharedCapacity.ts` (`hours`, `marks`, `busyKeys` stay readable by the same names); keep how folds and open people are remembered (051/FR-003, FR-019). Unit test the actions in Node. **Depends on T001 only for the counts, not the code.**

**Checkpoint**: the planner behaves as before, reading folds, open people and marks from the store.

---

## Phase 3: User Story 1 - A baseline on a large project (P1) 🎯 MVP

**Goal**: repeatable numbers per view and action (FR-001–FR-004).

**Independent Test**: `npm run perf:planner` twice gives the same render counts.

- [x] T003 [US1] Write `src/webview/planner/largeFixture.ts` (`largeCapacityFixture(seed)`, plan Data): seeded, 5 teams, 30 people (some in two teams), 5,000 items, sprints, activities, capacities, days off, remaining work, in the shapes of the host's planner messages (FR-001). Node test: same seed gives equal output; sizes match.
- [x] T004 [US1] Add large-fixture stories for By team, By person and Members capacity in `src/webview/planner/Screens.stories.tsx` (FR-016, story 1 scenario 2).
- [x] T005 [US1] Write `src/webview/planner/CapacityPlanner.perf.browser.test.tsx` (plan D1): per view, time and render counts per kind for open, fold and unfold one group, fold all, switch view, 10 wheel steps on one bar, leave the bar; prints a table; times a fold or unfold until its Motion animation ends, not when the DOM attributes flip (they flip at the start): wait for the animated wrapper (`PeopleBoard.tsx` lanes, `SharedCapacity.tsx` person rows) to keep the same height for two frames, and report both the first-frame time and the settled time; asserts the render limits of FR-005–FR-008 (these fail until stories 2–4, so mark them `test.fails`/skipped with a link to T009, T012, T016 and unmark there). Add the `perf:planner` script to `package.json` running only this test. Also record the Release planner's render counts (FR-014, D8).
- [x] T006 [US1] Run `npm run perf:planner` on the owner's machine, paste the table in spec.md "Baseline". **Owner gate**: the owner sets SC-001–SC-003 from it before T007 starts.

**Checkpoint**: baseline written, targets set.

---

## Phase 4: User Story 2 - A wheel step redraws one bar (P1)

**Goal**: a gesture step redraws that bar only (FR-005, FR-006).

**Independent Test**: 10 wheel steps render `Cap.Bar` 10 times and no other kind; leaving the bar renders only that person's dependents.

- [x] T007 [US2] In `src/webview/components/SharedCapacity/SharedCapacity.tsx`, make `SprintBarView` `memo`'d and read its own `pending[barKey]` from `useCapacityUi`; wheel, drag and key steps (045/FR-006–FR-009) call `setPending` only; meters, totals and builders read written hours only (plan D3). Remove the `heldHours` ref.
- [x] T008 [US2] In `src/webview/planner/useSharedCapacity.ts`, make the write on leave (051/FR-010) take the value from `pending`, clear it, and keep the marks of 051/FR-012 in the store; a written result redraws only the person's bars, meters and totals (FR-006). Edge cases: write in flight while a new step lands; resync during a gesture keeps the pending edit shown.
- [x] T009 [US2] Switch on the render limits for 10 wheel steps and for leaving the bar in T005's test; run `npm run test:changed`. FR-006 (leave bar) stays `test.fails` until T013: the model rebuilds every person.

**Checkpoint**: story 2 acceptance scenarios 1–3 pass.

---

## Phase 5: User Story 3 - Folding redraws only what it shows (P1)

**Goal**: fold or unfold redraws one header and mounts or unmounts its rows (FR-007).

**Independent Test**: fold one activity on the large fixture: only its header renders; other groups, lanes and bars render zero times.

- [x] T010 [US3] In `src/webview/components/PeopleBoard/PeopleBoard.tsx`, `memo` `TeamBand`, group, lane and card; each group reads `folds[key]` itself; handlers become stable (one per board taking the key, or store actions). By person: the person row reads its own fold (051/FR-002). Keep rows windowed (037/FR-006).
- [x] T011 [US3] In `src/webview/components/SharedCapacity/SharedCapacity.tsx`, `memo` the person section, `DayColumn` and `OffBandView`; each section reads `openPeople[key]` itself (051/FR-019). Fold all and view switch: one `setFolds` and `startTransition` (plan D6).
- [x] T012 [US3] Switch on the fold, unfold, fold-all and switch-view limits in T005's test; run `npm run test:changed`. Fold all and switch view stay `test.fails` until T013 (every lane model rebuilds).

**Checkpoint**: story 3 acceptance scenarios 1–4 pass. Stories 2 and 3 touch the same two components: do them in one chat.

---

## Phase 6: User Story 4 - Components read their own data (P2)

**Goal**: person pieces and item slices read by key; photos in Members capacity (FR-008, FR-010, FR-011, FR-017–FR-019).

**Independent Test**: deliver one person's photo: only that person's avatars render; one item's remaining work changes: only its bars, cards and meters render.

- [x] T013 [US4] In `src/webview/planner/CapacityPlanner.tsx`, stop selecting the whole model (`page.usePage((m) => m)`, line 76): select slices; split the builders of `capacityBoard.ts` and `sharedBoard.ts` per team and per person with a `WeakMap` memo on the input slice (plan D5, constitution VI); Node tests for the split builders (same output as before; unchanged group keeps its object). Then switch on FR-006 (leave bar) and FR-007 fold all and switch view in T005's test. Built: whole-board rebuild kept equal per part by `replaceEqualDeep` (`stableModel.ts`), see D5. FR-007 switch view stays `test.fails` (three draws per switch), carried to T017.
- [x] T014 [US4] Add `PersonAvatar({ person, size })` (and the person card by the same pattern) in `src/webview/components/Avatar/`: reads the person by key and the photo with `usePhoto`; `Avatar` stays presentational (D4). Use it in `SharedCapacity.tsx` (FR-011; fixes the call near line 1237) and in `PeopleBoard.tsx`. Story: photo and no-photo states in both themes at 700 px.
- [x] T015 [US4] Extract `createWantList(kind, post)` from `src/webview/avatars.tsx` into `src/webview/wants.ts` (D9b): reference counted, one flush per microtask, chunks, never re-ask a held or posted key. Move avatars onto it; unit test it. Behaviour of avatars unchanged.
- [x] T016 [US4] In `src/store/data/reader.ts`, give `Reader.want` a collect window (one macrotask, ~5 ms) that merges pending asks per shape into batches of 200, then resolves each caller (D9c, FR-019, 006/FR-003); Node test: 50 asks of one id each cost one request. Then switch on the photo-arrives and item-changes limits in T005's test.

**Checkpoint**: story 4 scenarios 1–3 pass; request log shows batches (plan Checks 5).

---

## Phase 6b: Owner's findings after Chat C

- [x] T020 In T005's test, time a step until its first change is painted (FR-003: the frame after it is drawn, e.g. a `setTimeout(0)` from the frame callback), then re-measure the baseline on the code before any fix (`6bd0734`, in a worktree) and replace spec.md "Baseline"; report the current numbers next to it.
- [x] T021 Fold and unfold within SC-001 (60 ms) By team and By person, and their height animation without stutter as in Members capacity: measure where the time goes (board build, React, layout during the animation), then fix the slowest part; the fold limits of FR-007 stay on. Done: paint containment per band and person row, `useMoveMotion` reads once per pass; all folds within 60 ms except By team unfold (~67 ms: mounting 7 lanes and 84 cards in dev React). Open: owner to choose drawing cards a frame later or a smaller overscan (037/FR-006), or accept.
- [x] T022 The day bars of a person's header follow the pending value during a bar edit again (FR-005, lost in T007): only that person's day columns read the pending hours of their bars; update the FR-005 limit in T005's test.

- [x] T023 A fold, unfold or Members capacity person toggle (051/FR-001, FR-002, FR-019) changes only the UI store: the page sends the kept keys to the host (debounced), the host saves them without posting the state again (no plan, capacity, changes or mismatch messages), and the page takes the host's folds only on open and view switch, never from an echo. Owner (2026-12-19): after each fold the whole board rebuilt one or more times (page `setMessage` copy, then the host's whole plan and capacity again), slow for about a second and racing when folding in quick succession. Tests: host Node test (fold options post nothing), perf test with a host that echoes the plan: a fold renders no other piece for 1 s after it.

- [x] T024 Show more / Show less of a lane (By team a person's lane, By person a team's lane, more than 2 cards in a cell; and By person's Unassigned) within SC-001, under FR-007: the open rows leave the board build (`open`, `unassignedOpen` out of `capacityBoard.ts`'s input and its cache key), the board reads them from `useCapacityUi` and sizes each lane from its own open state, so a toggle redraws that lane (its cards mounted or unmounted) and moves the lanes below without drawing them again. Perf test: toggle one lane per view, time and render limits. Done: By team Show more ~62 ms (mounting its cards), accepted by the owner (2026-12-19).
- [x] T025 By person's Unassigned Show/Hide (folded when it has many items) leaves the board build as the folds did (T010): the model always carries the Unassigned lanes, the board hides them while the section is closed, reading `unassignedOpen` from `useCapacityUi`; a toggle redraws only that section. Perf test: Show and Hide on By person, time and render limits. Done: Show ~46 ms, Hide ~69 ms (lanes entering the window as the board shrinks).

## Phase 7: User Story 5 - Opening within its target (P3, only if the baseline misses SC-003)

- [x] T017 [US5] Opening and switching views (SC-003): split the time into data wait and the page's part (board build, first draw) and bring the page's part within SC-003: draw only what is in view and in open rows (037/FR-006), components that read their own data from the store instead of props, smaller components; show that data is being collected while it is. Make a view switch one draw (FR-007, D6: derive the new view's folds and options in the same render, page store update inside the transition; unmark the `test.fails` in T005's test); re-run `npm run perf:planner`. Done: board build cached per team and sprint (`capacityBoard.ts`), People board windowed past 16 lanes (`BOARD_VIRTUAL_THRESHOLD`), Members model built only when shown, a switch is one draw (local view pick in the transition). By team open 495–530 ms (cold start of the first test): accepted by the owner (2026-12-19).

---

## Phase 8: Polish

- [x] T018 Write `docs/data-flow.md` per FR-020 and D10, from the code as built, with one Mermaid diagram; link it from `CONTRIBUTING.md` and `docs/architecture.md`, whose "Data flow" and "Page side" sections keep their reference lists and point to it.
- [x] T019 Edit earlier specs in place where this one changes them (specs-current-only): 037, 051 and 016 requirements that no longer hold (037/FR-006: the People board's threshold is 16 lanes); no "replaced by" notes. Check the Release planner's render counts against T005's record (FR-014). Run the Checks of plan.md and `npm run check`; ask the owner to confirm SC-004. Done: SC-004 confirmed by the owner (2026-12-19).

---

## Dependencies & Execution Order

- T001 → T002 → stories. T003 → T004, T005 → T006 (owner gate) → T007 onward.
- US2 and US3 depend on T002 and share files; US4 depends on T002 and on the board split not clashing with US3's memo (do after US3). T015–T016 are independent of T013–T014 and can go to a parallel sub-agent.
- T020 first (the numbers the others are judged by); T021, T022 and T017 need SC-001–SC-003. T018–T019 come last.

## Implementation Strategy

MVP is US1: the baseline, because every later claim is judged against it. Then US2 and US3 (the owner's two complaints), US4, US5 only if needed.

## Implement chats

1. **Chat A: T001–T006** (setup, store, US1). Ends with the owner setting SC-001–SC-003. T002 can move to chat B if this one gets heavy.
2. **Chat B: T007–T012** (US2 + US3): same two components and the same store, so one chat.
3. **Chat C: T013–T016** (US4). If heavy, move T015–T016 (wants list, host gathering) out to their own chat; they touch other files.
4. **Chat D: T020–T022** (measure until painted and re-take the baseline, folds within SC-001, header day bars): the same test and the same two components.
5. **Chat E: T017** (opening and view switch, SC-003).
6. **Chat F: T018–T019** (docs, spec edits, final check).

Each chat delegates its tasks to Sonnet sub-agents and commits at its end with the tasks ticked.
