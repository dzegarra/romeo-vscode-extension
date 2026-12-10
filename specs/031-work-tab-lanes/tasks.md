# Tasks: Work tab lanes

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Organization**: by user story. Tests ship inside each task (no separate test tasks). The design is approved, so there are no design tasks.

**Format**: `[ID] [P?] [Story] [UI:…] Description`. [P] = can run in parallel (different files, no open dependency).

Reference for every `[UI:variant]` task: board "Work tab · 300 px · dark" (work-dark.dc.html, page Sprint sidebar) and its note "work-about" (approved 5 Dec 2026). Light follows by tokens.

---

## Phase 1: Setup

None: no new dependency, folder or message.

---

## Phase 2: Foundational (blocks the stories)

- [x] T001 Host view model: in `src/core/myWork/viewModel.ts` `sprintHeader` adds `teams: { name, colour (0–5), override? }[]` (`teamColour`, `teamColorOverride`, as the card's TeamBadge; first team = lane colour), `status` (`running | upcoming | ended | noDates`), `dates` ("11–24 Nov") and `datesFull` (tooltip, "Mon 11 Nov – Fri 24 Nov 2026"); drop the sprint `subtitle` (Other items keeps no second line). `src/core/sidebar/viewModel.ts` stops computing `keepWhenFolded`; `src/webview/protocol.ts` removes it from `GroupModel`. Unit tests: colour override vs palette, shared sprint takes the first team and lists all, each status, no dates.
- [x] T002 [P] Pure level logic: new `src/webview/myWork/foldLevels.ts` with `foldLevels.test.ts`: `nextCollapse`, `nextExpand`, `apply(level, dir)` (returns the `UiState` patch) and the label table, per FR-011–012 and the plan's Levels decision. Visible = cards of open sprints plus closed cards when `closed:<key>` is open; actions cover every listed card or sprint; never touches `closed:` keys; reuse `allTasks` from `src/webview/myWork/taskLists.ts`. Tests: the three presses each way from mixed states, both disabled, no-match search.

---

## Phase 3: User Story 1 - Sprint lanes and the two-line header (P1)

**Goal**: framed lanes in the team colour; two-line header with hover swap. **Independent Test**: spec US1.

- [x] T003 [US1] [UI:variant] `src/webview/components/SprintGroupHeader/`: two lines (boxed fold button, name, badge; bar and count), badge `Hint` with `datesFull`, hover swap (dates replace the badge; bar and count show the whole sprint with the user's share in front; crossfade at `DURATION.fast`, opacity only with reduced motion; no counts → user's bar; no dates → badge stays), stuck one-liner (name, count, badge), loading empty track. `src/webview/components/Progress/`: width tween of the fill, none with reduced motion. README, stories (rest, hover, no counts, no dates, stuck, loading) and browser test. Self-check: ui-check. Depends on T001.
- [x] T004 [US1] [UI:variant] `src/webview/components/SprintGroup/` and `SprintTree/`: framed lane, `--lane` inline from `teams[0]` (override or `var(--team-N)`), 4 px left edge (full when running, 55 % otherwise), 8 % header tint with `color-mix`, tooltip naming every team, "Other items" as a dashed grey lane with muted title and count, gap between lanes; keep the dashed "Nothing assigned to you…" box, "Loading cards…" and the all-hidden-by-filters line. Stories: running, upcoming, ended, shared by two teams, Other items, loading, empty, all hidden. Self-check: ui-check. Depends on T003.

---

## Phase 4: User Story 2 - Folding a sprint (P1)

**Goal**: boxed button, folded lane says how many cards it hides. **Independent Test**: spec US2.

- [x] T005 [US2] [UI:variant] `SprintGroup/`: folded body is a fading "N cards hidden" (N = cards + closed; "1 card hidden"), hiding working-on cards too; remove the `kept` prop and its CSS; click, Space, ← and → on the header fold and unfold. `src/webview/myWork/WorkTab.tsx` stops passing `keepWhenFolded`. Story: folded; browser test (the working-on card folds away; keys work). Self-check: ui-check. Depends on T004.

---

## Phase 5: User Story 3 - Level-by-level fold buttons, no density switch (P2)

**Goal**: per-card compact and two level buttons. **Independent Test**: spec US3.

- [x] T006 [US3] State: `src/webview/myWork/App.tsx` `UiState` loses `density` and gains `compact?: number[]` (pruned to listed ids, no cap); `unfolded` keeps only `pr:` keys. `WorkTab.tsx`: `isCompact(id)`; click, Enter and Space always fold a card (010 FR-013); prune in the existing effect; one-time migration of a saved `density: "compact"` (every listed id except the `wi:` keys of `unfolded`, then drop `density` and those keys; read through a cast). Test of the migration and of state kept across reloads. Depends on T005.
- [x] T007 [US3] [UI:variant] Work toolbar: in `WorkTab.tsx` remove the DensityToggle (the component stays for Timeline and PRs) and add Collapse and Expand buttons from `foldLevels.ts` (label and tooltip per FR-012; disabled reads "Collapse all" / "Expand all"; both disabled with no search match); one state change per press, no `CHILD_STAGGER`. `src/webview/myWork/page.css`: drop the 319 px container query, group `work-toolbar__levels`, both buttons visible at 250 px. Update `Screens.stories.tsx` (Compact stories become per-card compact; toolbar with each of the six labels and both disabled) and rewrite the density tests in `App.browser.test.tsx` as per-card and level tests, including that the cards' exit transitions have no delay. Self-check: ui-check. Depends on T002, T006.

---

## Phase 6: Docs and checks

- [x] T008 [P] `docs/design-system.md` rows (SprintGroup, SprintGroupHeader, SprintTree; DensityToggle for Timeline and PRs only) and the READMEs of the changed components. Depends on T007.
- [x] T009 Run the Checks of plan.md (1–7) on the test org, including the request log before and after; `npm run check` and `npm run lint`; fix what fails; record the results in the commit message; tick this file. Depends on T007, T008. Harness on the test org (2026-12-05): checks 1–6 passed, requests unchanged (cold 29, warm 8, same as before), no fixes; check 7 by ui-check.

---

## Phase 7: User Story 4 - One list with no sprint lanes (P2)

- [x] T010 [US4] Host: `romeo-azdo.cards.ungrouped` in `package.json` (default true) and `docs/guide/settings.md`; `cardsUngrouped()` and `affectsSidebar` in `src/vscode/settings.ts`; passed in `src/extension.ts`; `oneGroup` in `src/core/myWork/viewModel.ts`; `work.ungrouped` in `src/core/sidebar/viewModel.ts` and `src/webview/protocol.ts`. Test: one group, order across sprints, closed fold (FR-016, FR-017).
- [x] T011 [US4] [UI:variant] Page: `WorkTab.tsx` draws the cards in `ul.work-flat` (`page.css`) with no lane; `foldLevels.ts` drops the sprint level when ungrouped. Tests in `foldLevels.test.ts` and `App.browser.test.tsx`; story `WorkUngrouped` in `Screens.stories.tsx` (FR-018). Self-check: ui-check. Depends on T010.

---

## Dependencies

- T001 → T003 → T004 → T005 → T006 → T007 → T008 → T009. T002 is independent of T001 and must be done before T007.
- T010 → T011 (US4, after T009).

## Implementation Strategy

MVP is T001–T005 (US1 and US2: lanes, header, folding). US3 follows on the same page.

## Implement chats

- **Chat 1: T001–T005 (US1, US2).** Same components (header, lane, tree) and the host view model; ui-check each UI task.
- **Chat 2: T002, T006–T009 (US3, docs, checks).** `WorkTab.tsx`, `App.tsx` and the toolbar share files; T002 is pure and can go to a sub-agent first.

Each chat delegates its tasks to Sonnet sub-agents and commits at its end, with the tasks ticked.
