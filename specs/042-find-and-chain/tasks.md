# Tasks: Find and the chain

**Input**: [spec.md](spec.md), [plan.md](plan.md) (Decisions, Data, Messages, UI table). OLD = `../vscode-azdo-workitems/src/views/planner` (files in spec "Old files"; components in `webview/components/`). Tests: written or ported with their modules, on the four processes (constitution VI).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files). **[UI:new] / [UI:port] / [UI:variant]**: path from the plan's UI table.
- Every task ends with `npm run test:changed`, `npm run lint`, type check and `npx oxfmt` on changed files.
- New components: look in `baby-ui`, then `shadcn`, then `spectrum-ui` before building.

## Phase 1: Design (blocks the variant view code)

- [x] T001 [UI:variant] Design with `/ui-design` (`ui-designer`, Opus; dark, 700 px): `FindBox`, `BadgeFilter`, their place in the three headers, and the lit, faded and current looks of cards, rows and group headers, with every state of the plan's UI table (FR-021, FR-022). Blocks T005, T007, T013, T015, T017.
  - Approved 2026-12-31, on the [Sprint sidebar canvas](https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL). `FindBox` and `BadgeFilter` are built: their stories are the reference (T013, T015, T017 too). Page Release planner: `find-planner-header`, `find-planner-looks` (board), `find-planner-cards`. Page Capacity planner: `find-capacity`. Page Sprint timeline: `find-timeline`.
  - Decisions: (1) in the Release planner's two rows, "Capacity planner" and "Changes" are icons with tooltips; one row from about 1530 px of header. (2) The current match has a 2 px `--fg` ring outside the picked ring, not blue. (3) The timeline's tools go to a second row at 700 px; one row from about 870 px. (4) The Badges button is always 112 px; ticked, it shows the worst badge and "+N".

## Phase 2: Foundational (shared by the three boards)

- [x] T002 [P] New `src/core/find/query.ts` (matcher on id, title and person, ignoring case and accents, `#12` as `12`, `MIN_QUERY` 2) and `walk.ts` (current match kept or dropped, next, previous, count text, "not shown on this board") (FR-001, FR-002, FR-006, Edge Cases). Port from OLD `webview/plannerSearch.ts`. Tests; add `src/core/find` to the folders scanned by `src/core/planner/noProcessNames.test.ts` (SC-005).
- [x] T003 New `src/webview/find/useFind.ts`: typed text and text settled after 200 ms, ticked badges, chain, Ctrl/Cmd + F, Esc (plan Decisions "Esc"), saved with `vscode.setState`, the walk (FR-002, FR-003, FR-005). Port from OLD `webview/usePlannerSearch.ts`. Browser test; add `src/webview/find` to the same process-name scan (SC-005). Depends on T002.

## Phase 3: User Story 1 - Find work on the Release planner (P1) 🎯 MVP

**Goal**: box and Badges filter, matches lit, the rest faded, hidden matches opened, walk. **Independent Test**: spec US1.

- [x] T004 [US1] New `src/core/planner/find.ts`: `findMatches` (`FindResult` of plan Data), `badgeCounts`, walk targets in FR-002's order, folds to open and to keep (FR-001, FR-006 to FR-008; title `[prefix]` still matches). Port from OLD `webview/plannerSearch.ts`. Tests; time it on `largeFixture.ts` (SC-002). Depends on T002.
- [x] T005 [US1] [UI:variant] Implement `FindBox` (on `SearchField` of components/TextField/; count announced to screen readers, arrows, chip, clear) and `BadgeFilter` (on `PopoverPanel`, `PlanBadge`) in `src/webview/components/FindBox/` and `BadgeFilter/`; search slot in `PlannerHeader/` (two rows, 059/FR-006); stories for FR-022. Reference: T001's boards, OLD `PlannerSearch`, `PlannerBadgeFilter`. Depends on T001. Self-check: ui-check
- [x] T006 [US1] [UI:port] Arrow strengths in `src/webview/components/ArrowLayer/` (FR-009, FR-010: 10 % faded, resting, full) and the setting `romeo-azdo.planner.filterArrows` in `package.json`, `src/vscode/settings.ts`, `PlanOptionValues` of `src/webview/plannerProtocol.ts`, filled by `options` in `src/store/plannerStore.ts`. Reference: OLD `ArrowLayer`, today's tokens. Stories; `check:settings-doc` passes. Self-check: ui-check
- [x] T007 [US1] [UI:variant] Lit, faded and current looks in `PlanCard/`, `PlanCardItem/`, `TeamsBoard/`, `Board/`; wire `src/webview/planner/App.tsx`: the "finding" attribute, the added fold layer, scroll and flash with `goTo`/`flashItem` after layout, the view held with `usePlannerAnchor` (FR-004, FR-007, plan Decisions "Fading by exception" to "Keeping the view still"). Only cards whose lit state changes redraw. Delete `src/core/planner/flash.ts` and its test. Stories in `planner/Screens.stories.tsx`, browser test, and a browser performance check on the 3,000 items of `largeFixture.ts` (like `CapacityPlanner.perf.browser.test.tsx`): result within 0.5 s of the last key, unchanged cards not redrawn (SC-002). Reference: T001's boards. Depends on T001, T003 to T006. Self-check: ui-check
- [x] T008 [US1] Docs: Find and the setting in `docs/guide/release-planner.md` and `settings.md`.

**Checkpoint**: plan Checks 1 and 2 pass.

## Phase 4: User Story 2 - See the chain of a PBI (P1)

**Goal**: a click lights a card's direct links; the hover card lists them and goes to them. **Independent Test**: spec US2.

- [x] T009 [US2] New `src/core/planner/chain.ts`: `chainOf(items, id)` and the hover card's `HoverChain` by 032/FR-009's dates (order, amber, red, 8 links then "+N more"); optional "more" line in `src/core/cards/hoverCard.ts` (FR-010, FR-012). Port from OLD `webview/plannerChain.ts`, `plannerTipChain.ts`, `plannerFocus.ts`. Tests.
- [x] T010 [US2] [UI:port] Wire the chain: plain click on `onSelect`, "Chain of #id" chip, narrowing by text and badges, the ways to end it, picks (FR-010, FR-011) in `src/webview/planner/App.tsx` and `usePlannerPicks.ts`; chain lines in `components/Popover/WorkItemHover.tsx` (own line callback, plain lines, "more") that go to the item (FR-012, FR-013). Reference: 018's chain list, OLD `usePlannerFocus.ts`. Edit 018/FR-010 and 033/FR-009 in place where they no longer hold. Stories, browser test. Depends on T007, T009. Self-check: ui-check
- [x] T011 [US2] Docs: the chain in `docs/guide/release-planner.md`.

**Checkpoint**: plan Check 3 passes.

## Phase 5: User Story 3 - Show in Release planner (P2)

**Goal**: from Details, the planner opens on the item, in its release. **Independent Test**: spec US3.

- [x] T012 [US3] New `src/core/planner/show.ts` (release of an iteration; why an item is not on the board: Removed, no release, no planner area, unknown) with tests; `releaseFor` in `src/store/plannerStore.ts`; `open(id)` of `src/views/plannerPanel.ts` reads the item, replaces a Task by its parent (by task category), changes release and sends `focus { id, chain }` after the plan holds it; `showInPlanner` in `detailsProtocol.ts`, `detailsPanels.ts`, `extension.ts`; `romeo-azdo.planner.open` takes the same path and `NOT_ON_BOARD` goes (FR-014 to FR-016, FR-020, plan Messages). Tests. Depends on T010.
- [x] T013 [US3] [UI:port] "Show in Release planner" button in `src/webview/components/DependencyList/`, with and without dependencies; the planner page handles `focus` (chain, or lit alone with a "#id" chip); stories. Reference: OLD Dependencies card, catalogue `Button`, T001's chip. `docs/guide/work-item-details.md`. Depends on T001, T012. Self-check: ui-check

**Checkpoint**: plan Check 4 passes.

## Phase 6: User Story 4 - Find work on the Capacity planner (P2)

**Goal**: the same box, without badges, on By team and By person. **Independent Test**: spec US4.

- [x] T014 [US4] New `src/core/planner/people/find.ts`: matches, groups and "+N more" rows to open (`folds`, `rows`), walk targets; a team that could not be read has none (FR-017). Tests. Depends on T002, T004.
- [x] T015 [US4] [UI:variant] Search slot in `components/CapacityHeader/` (no box in Members capacity), looks in `PeopleBoard/` and `TeamsBoard/`; wire `src/webview/planner/CapacityPlanner.tsx` with the unsaved fold layer and the walk; no chain, no badges: leave out the Badges button of the `find-capacity` board (FR-005, FR-017). Stories in `planner/Screens.stories.tsx`, browser test, `docs/guide/people-and-capacity.md`. Reference: T001's boards. Depends on T001, T007, T014. Self-check: ui-check

**Checkpoint**: plan Check 5 passes.

## Phase 7: User Story 5 - Find work on the Sprint timeline (P2)

**Goal**: the same box, without badges, over the timeline's rows. **Independent Test**: spec US5.

- [x] T016 [US5] New `src/core/timeline/find.ts`: matching rows (work item, Task, pull request; in Whole team a person's name), lit headers, the path to open for one row (FR-001, FR-018, FR-019, Edge Cases). Tests. Depends on T002.
- [x] T017 [US5] [UI:variant] Search slot in `components/TimelineHeader/`, looks in `TimelineRow/`, `TimelineSection/` and `Board/` (bars and load meters fade, axis and days off do not); wire `src/webview/timeline/App.tsx`: typing opens nothing, the walk uses `jump`, which learns to open the item around a Task or pull request row (FR-004, FR-018, FR-019). Stories in `timeline/Screens.stories.tsx`, browser test, `docs/guide/sprint-timeline.md`. Reference: T001's boards. Depends on T001, T003, T005, T016. Self-check: ui-check

**Checkpoint**: plan Check 6 passes.

## Phase 8: Polish

- [x] T018 042's row in `specs/README.md`; check SC-004 in the request log and SC-005 with the no-process-names tests; run plan Checks.
  - Done: the README row; SC-005's tests; SC-004 in the code (the search sends nothing to the host). Left for the owner, in VS Code: the request log and the plan Checks.

## Dependencies & Execution Order

- T001 blocks T005, T007, T013, T015, T017. T002 → T003, T004, T014, T016.
- US1 → US2 → US3. US4 needs US1's components and card looks. US5 needs only Phase 2 and T005.
- [P]: T002; T006 and T009 touch files no other open task does.

## Implementation Strategy

US1 is the MVP, US2 completes P1. The branch is merged after chat 3.

## Implement chats

- **Chat 1**: T001–T008 (design, foundation, US1). T001 waits for the owner's approval; T002 to T004 and T006 can be delegated meanwhile.
- **Chat 2**: T009–T013 (US2 and US3): both build on the planner page and its `focus`.
- **Chat 3**: T014–T018 (US4, US5, polish): the other two boards, reusing chat 1's parts.

Each chat delegates to Sonnet sub-agents, runs `npm run check`, commits with its tasks ticked, and deletes from the canvas the boards of what it built (header and look boards stay until chat 3).
