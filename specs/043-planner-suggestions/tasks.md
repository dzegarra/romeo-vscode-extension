# Tasks: Release planner: suggestions

**Input**: [spec.md](spec.md), [plan.md](plan.md) (Decisions, Data, Messages, UI table). OLD = `../vscode-azdo-workitems/src/views/planner` (spec "Old files"; components in `webview/components/`). Old tests are ported with their modules, on the four processes and with the old process names replaced (FR-020).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files). **[UI:port] / [UI:variant]**: path from the plan's UI table.
- Every task ends with `npm run test:changed`, `npm run lint`, type check and `npx oxfmt` on changed files.
- New components: look in `baby-ui`, then `shadcn`, then `spectrum-ui` before building.

## Phase 1: Design (blocks the variant view code)

- [x] T001 [UI:variant] Design with `/ui-design` (`ui-designer`, Opus; dark, 700 px): `SuggestionsPanel` docked beside the board, 380 px (plan Decisions "Docked panel") and `PlannerHeader`'s second row with "Suggestions N", with every state of the plan's UI table (FR-011, FR-019). Owner approves; record the boards and canvas link here. Blocks T006.
  - Approved 2027-01-02, on the [Sprint sidebar canvas](https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL), page Release planner: `planner-suggestions-docked`, `planner-suggestions-states`, `planner-header-suggestions` (deleted once built: the stories are the reference).
  - Decisions: (1) a 380 px sidebar beside the board, separated by one 1 px line; header, release strip, notes and footer keep the full width. (2) The team label column does not shrink at 700 px: the owner checks the width once built. (3) Opening and closing keep the day at the board's left edge. (4) With nothing found the button stays, without a count. (5) In words, one header row from about 1,650 px.

## Phase 2: Foundational

- [x] T002 Split `src/store/plannerWriter.ts`: new `plan…` methods behind `drop`, `assignDrop` and `dropOnFeature` that read fresh and return the plan or a refusal, and `writePlan(plan, signature)`. No behaviour change: existing writer tests pass untouched. Its own commit, before the feature (plan Decisions "Splitting the writer").
- [x] T003 New `src/core/planner/suggestions/types.ts` (plan Data), `places.ts` (FR-002, FR-003, plan "Places by days") and `loadBook.ts` (plan "Load book"), with the pool's free room moved from `src/webview/planner/capacityBoard.ts` to `src/core/planner/people/pools.ts`. Port from OLD `plannerSuggestionTypes.ts`, `plannerSuggestionLoad.ts`. Tests; add the folder to `src/core/planner/noProcessNames.test.ts`.

## Phase 3: User Story 1 - Late dependencies (P1) 🎯 MVP

**Goal**: button, panel, cards, pins, preview and apply, with the Dependency kind. **Independent Test**: spec US1.

- [x] T004 [US1] New `suggestions/dependency.ts` (FR-004), `find.ts` (order, numbers, keys, signatures, impact; FR-001, FR-015) and `pins.ts` in `src/core/planner/suggestions/`. Port from OLD `plannerSuggestions.ts`, `plannerSuggestionKinds.ts`, `webview/plannerPins.ts`. Tests; finder under 100 ms on `largeFixture.ts` (SC-006). Depends on T003.
- [x] T005 [US1] New `src/store/plannerSuggestions.ts` (list after every plan or capacity change, select, preview, apply with busy flag and signature of the writes, "Suggestion:" group) for `move` edits; `preview(edits)` in `src/store/plannerStore.ts`; messages of plan Messages and their parser in `src/webview/plannerProtocol.ts`; `suggestionsOpen` as a third `wantsCapacity` in `src/extension.ts`, `src/views/plannerPanel.ts` (FR-013, FR-014, FR-017, FR-018). Port from OLD `plannerSuggestionEditor.ts`, `plannerSuggestionWrites.ts`. Tests (nothing written when locked or changed; no requests while closed, SC-005). Depends on T002, T004.
- [x] T006 [US1] [UI:variant] `SuggestionsPanel` in `src/webview/components/SuggestionsPanel/` and the button in `PlannerHeader/`; stories (list, one kind, filtered by a pin, nothing found, reading, a kind not read, 30-day foot; header states of the UI table), dark and light. Reference: T001's boards, OLD `SuggestionsPanel`. Depends on T001. Self-check: ui-check
- [x] T007 [P] [US1] [UI:port] `SuggestionCard/`, `SuggestionPins/` and `PreviewLayer/` in `src/webview/components/`, faithful, on today's tokens and catalogue controls, with the props of plan Data in place of the old ones; stories for every state of the UI table, including secondary button, menu and change of person with both loads. Reference: OLD components of the same names. Depends on T003. Self-check: ui-check
- [x] T008 [US1] [UI:port] Wire: new `useSuggestions.ts` (late answers ignored by key, option, seq) and `useSuggestionBoard.ts` (pins, reveal, overlay; the board narrows beside the panel and keeps its place) in `src/webview/planner/`, used by `App.tsx`; panel and Changes close each other; selecting clears the chain (FR-011, FR-012). Port from OLD `webview/plannerSuggestionState.ts`, `plannerSuggestionReveal.ts`, `useSuggestionBoard.ts`. Fixtures, `Screens.stories.tsx`, browser test (SC-001). Depends on T005 to T007. Self-check: ui-check

**Checkpoint**: plan Check 1 passes.

## Phase 4: User Story 2 - Over capacity (P2)

**Goal**: move one item later or give it to someone with room. **Independent Test**: spec US2.

- [x] T009 [US2] [UI:port] New `suggestions/capacity.ts` (FR-005, PLANNER-119 by estimate; no option says why; unestimated and started never proposed) and the `assign` edit with its preview and both loads in `src/store/plannerSuggestions.ts` and `App.tsx`; no kind in Task hours or Off; one line when capacity could not be read. Port from OLD `plannerSuggestionKinds.ts`. Tests (SC-002), stories in `planner/Screens.stories.tsx`. Depends on T008. Self-check: ui-check

**Checkpoint**: plan Check 2 passes.

## Phase 5: User Story 3 - Parent mismatches (P2)

**Goal**: repair area and release against the parent. **Independent Test**: spec US3.

- [x] T010 [US3] New `suggestions/parent.ts` and `src/core/planner/parentFix.ts` (FR-006 to FR-008; `suggestPart` for option 2; `setField`, `writeRequest`, `readMoveDates`). Port from OLD `plannerSuggestionParent.ts`, `plannerSuggestionParentWrites.ts`. Tests (SC-004). Depends on T004.
- [x] T011 [US3] [UI:port] Wire Parent: `readMissingChildren` with the teams' fields for the plan's Features and Epics while open (`plannerStore.ts`); `teamValue`, `toParentIteration` and `reparent` (`dropOnFeature`'s plan, lane by lane, one group) in `plannerSuggestions.ts` and the preview; `open()` of `src/store/releaseMover.ts` takes a target for "Move to another release…". Tests, stories. Reference: OLD `SuggestionCard` (amber names, secondary button). Depends on T008, T010. Self-check: ui-check

**Checkpoint**: plan Checks 3 and 4 pass.

## Phase 6: User Story 4 - Features that end too late (P3)

**Goal**: the "Work must end by" date and the Release fit cards. **Independent Test**: spec US4.

- [x] T012 [US4] [UI:port] Date: setting `romeo-azdo.planner.workEndsBy` (release key to `YYYY-MM-DD`, bad values ignored) in `package.json`, `src/vscode/settings.ts`; "Work must end by…" in the release menu (`src/views/plannerPanelHost.ts`, as "Date range…"; empty clears; user or workspace settings as plan says); the date in `plan` and in `ReleaseStrip/`'s `marks` (FR-010). Tests, stories (no date, set, near today, past), `docs/guide/settings.md`. Depends on T005. Self-check: ui-check
- [x] T013 [US4] [UI:port] New `suggestions/fit.ts` (FR-009; none when past) and "Open Split…" through `suggestionSecondary` to 041's dialog, Dismiss only with nothing to split. Port from OLD `plannerSuggestionKinds.ts`. Tests, stories. Depends on T008, T012. Self-check: ui-check

**Checkpoint**: plan Check 5 passes.

## Phase 7: User Story 5 - Dismiss (P3)

**Goal**: "Not now" or "Wrong" holds until the problem changes. **Independent Test**: spec US5.

- [x] T014 [US5] [UI:port] New `suggestions/log.ts` (FR-016, plan Data `SuggestionLog`; applied counted only for a whole group) kept as `romeo-azdo.planner.suggestions` beside the change log; `dismissSuggestion`, the card's menu and the 30-day foot wired. Port from OLD `plannerSuggestionLog.ts`. Tests (signature changes bring a card back, a rename does not). Reference: OLD `SuggestionCard`, `SuggestionsPanel`. Depends on T008. Self-check: ui-check

**Checkpoint**: plan Check 6 passes.

## Phase 8: Polish

- [x] T015 Docs: suggestions in `docs/guide/release-planner.md`; 043's row in `specs/README.md`; `specs/035-people-capacity/spec.md` FR-019 names 043, not 039; any other earlier requirement that no longer holds is edited in place.
- [x] T016 Check FR-019's story list, SC-005 (request log) and SC-007; run plan Checks; `npm run check`; delete T001's boards from the canvas once the stories pass ui-check.

## Dependencies & Execution Order

- T001 blocks T006. T002 → T005. T003 → T004, T007. T005 to T007 → T008.
- US1 first: every other story uses its finder, host class and panel. US2, US3, US4 and US5 are independent of each other, but share `find.ts` and `plannerSuggestions.ts`, so they run one after another.

## Implementation Strategy

US1 is the MVP: the whole frame with the kind that needs no setup. Then US2, US3, US4 and US5 in order. The branch is merged after chat 3.

## Implement chats

- **Chat 1**: T001–T008 (design, writer split, core, US1). T001 waits for approval; T002 to T005 and T007 can be delegated meanwhile. If it gets heavy, stop after T005 and do T006–T008 in a new chat.
- **Chat 2**: T009–T011 (US2 and US3): both add kinds and edits to the same finder and host class.
- **Chat 3**: T012–T016 (US4, US5, polish).
