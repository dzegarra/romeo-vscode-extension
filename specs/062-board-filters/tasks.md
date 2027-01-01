# Tasks: Board filters

**Input**: [spec.md](spec.md), [plan.md](plan.md) (Decisions, Data, Messages, UI table). Tests: written with their modules, on the four processes (constitution VI).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files). **[UI:variant]**: path from the plan's UI table.
- Every task ends with `npm run test:changed`, `npm run lint`, type check and `npx oxfmt` on changed files, and leaves all four passing.
- New components: look in `baby-ui`, then `shadcn`, then `spectrum-ui` before building.

## Phase 1: Design (blocks the view code)

- [x] T001 [UI:variant] Design with `/ui-design` (`ui-designer`, Opus; dark, 700 px): the Filter button and its property list, the values of each kind (ticks with counts, search box, "None", number range, date range, not valid, reading, failed), More filters… with its states and the remove action, the filters in use, and their place in the three headers (FR-027, FR-028, plan UI table). Start from today's header stories and `BadgeFilter`, not old boards. Approved by the owner on 2027-01-01. Blocks T008, T009, T011, T014, T018.
  - Built, so their stories are the reference and their boards are deleted: the button, properties and values (`Controls/BoardFilter`) and their place in the three headers (the `Layout/…Header` and filtered `Screens` stories).
  - Second design, approved by the owner on 2027-01-01: the filters in use in the list, and the button's tooltip. Its boards and those of More filters… are deleted too.
  - Decisions: an added field is removed with "Remove from the list", at the foot of its values only; the number on the Filter button counts the properties in use, not the ticked values; no row of chips: the filters in use show in the list and in the button's tooltip, whose long values wrap inside their own column (FR-016, FR-017).

## Phase 2: Foundational (shared by the three boards)

- [x] T002 New `src/core/find/filters.ts` (does an item pass: OR within a property, AND across, "None" only for types that have the field, inclusive ranges, From after To ignored; FR-007 to FR-009) and `filterValues.ts` (values with counts, key apart from label, tags without capitals, sign-in name for two same names, order of FR-005, ticked first of FR-006, chip text of FR-017). Data of plan. Tests on the four processes.
- [x] T003 `src/core/find/query.ts`: `FindState.filters` replaces `badges` (a saved state with `badges` reads as none); update `src/webview/find/useFind.ts` (set and clear a filter, clear all; Esc and the clear button leave filters, FR-018, FR-023) and today's users of badges (`core/planner/find.ts`, `useReleaseFind.ts`, `BadgeFilter` wiring) so Badges work as before through a `badges` filter. Tests, browser test of the hook. Depends on T002.
- [x] T004 [P] New `src/store/fieldCatalogue.ts`: a project's fields (API-WI-14) and each type's (API-PROCX-20), kept an hour, moved out of `plannerStore.ts` (date fields use it unchanged); a failed read says so. Tests (FR-007, FR-026).

## Phase 3: User Story 1 - Filter the Release planner (P1) 🎯 MVP

**Goal**: Filter button, chips, matches lit, nothing opens until walked. **Independent Test**: spec US1.

- [x] T005 [US1] Values on `PlanItem` (plan Data `FilterValues`): `System.Tags` in `ITEM_FIELDS` for everyone (the capacity tag rule stops asking), state name, tags, assignee sign-in name, each type's state order and whether it has the Effort field (from T004), in `src/store/plannerStore.ts`, `core/planner/items.ts`, `snapshot.ts`, `webview/plannerProtocol.ts`. Edit 035/FR-011 in place. Tests; one batch per 200 items as today (SC-004). Depends on T004.
- [x] T006 [US1] `src/core/planner/find.ts`: filters on Epics, Features, PBIs and Bugs (FR-003, FR-013), value rows with counts, and walk targets that include matches not drawn, placed at the nearest drawn box, so count and order do not depend on folds (plan Decisions "Walking"). Tests; time it on `largeFixture.ts` (SC-002). Depends on T002, T003, T005.
- [x] T007 [US1] `src/webview/planner/useReleaseFind.ts`: text and chain open what hides matches as now; filters alone open only the match walked to, in the same added layer, closed as 042 says once no text and no filter is left (FR-011, FR-012). "Show in Release planner" clears the filters (FR-015). Browser test. Depends on T006.
- [x] T008 [US1] [UI:variant] Implement `src/webview/components/BoardFilter/` (button, property list, values, search, "None", number range; on `PickerPopover` parts) and `FilterChips/` (on `Chip`, `PlanBadge`, "Clear all", focus of FR-024), with READMEs and the stories of FR-028 except More fields and dates. Reference: T001's boards. Depends on T001, T002. Self-check: ui-check
- [x] T009 [US1] [UI:variant] Wire the Release planner: button in `components/PlannerHeader/` (replaces Badges, delete `BadgeFilter/`), chip row above the scroller without moving it (FR-016), disabled with no item, Properties of FR-002, arrows (FR-014), `webview/planner/App.tsx`. Stories in `planner/Screens.stories.tsx`, browser and performance tests (tick within 0.5 s, unchanged cards not redrawn, layout and numbers unchanged: SC-002, SC-003). `docs/guide/release-planner.md`; edit 042 in place (FR-001, FR-005, FR-007 to FR-010, stories 1 and 4 where they say badges). Reference: T001's boards. Depends on T007, T008. Self-check: ui-check

**Checkpoint**: plan Check 1, and 2 (without added fields), pass.

## Phase 4: User Story 2 - Filter the Capacity planner (P2)

**Goal**: the same button and chips on By team and By person. **Independent Test**: spec US2.

- [x] T010 [US2] `src/core/planner/people/find.ts` and `useCapacityFind.ts`: filters on PBI and Bug cards, Properties of FR-002 (no Assignee, Badges without "No sprint"), folds and "+N more" opened only by the walk (FR-011, FR-012), unsaved edits followed as the card shows them. Tests. Depends on T003, T006.
- [x] T011 [US2] [UI:variant] Button in `components/CapacityHeader/` (none in Members capacity, FR-025), chip row, `webview/planner/CapacityPlanner.tsx`. Stories, browser test, `docs/guide/people-and-capacity.md`, 042/FR-017. Reference: T001's boards. Depends on T001, T009, T010. Self-check: ui-check

**Checkpoint**: plan Check 4 passes.

## Phase 5: User Story 3 - Filter the Sprint timeline (P2)

**Goal**: Type and Tags over the timeline's rows. **Independent Test**: spec US3.

- [x] T012 [US3] Values on item and Task rows, each by its own project, and the type order by backlog level, in `src/store/timelineController.ts`, `core/timeline/rows.ts`, `types.ts`; no new request (FR-026). Tests, with two projects. Depends on T002.
- [x] T013 [US3] `src/core/timeline/find.ts`: filters on item and Task rows; pull request rows as FR-003 says (a row naming a Task stands for it; a review fades); lit headers; nothing opens but by the walk. Tests. Depends on T003, T012.
- [x] T014 [US3] [UI:variant] Button in `components/TimelineHeader/`, chip row, `webview/timeline/App.tsx` (filters saved with the search; Mine, Whole team and iterations keep them). Stories in `timeline/Screens.stories.tsx`, browser test, `docs/guide/sprint-timeline.md`, 042/FR-018, FR-021, story 5. Reference: T001's boards. Depends on T001, T008, T013. Self-check: ui-check

**Checkpoint**: plan Check 5 passes (without the added field).

## Phase 6: User Story 4 - Filter by any other field (P2)

**Goal**: More filters… adds fields, kept per project, on the three boards. **Independent Test**: spec US4.

- [x] T015 [US4] New `src/core/find/filterFields.ts` (kinds; which fields of the drawn types are offered, left-outs and same names of FR-019) and `src/store/filterFieldsStore.ts` (`globalState` `romeo-azdo.filterFields` per organization and project, change event; several projects as FR-021). Tests on the four processes. Depends on T004.
- [x] T016 [US4] Planner hosts: messages of plan Messages in `plannerProtocol.ts`, `views/plannerPanel.ts` and the Capacity planner's host, `extension.ts`; added fields join the batch, a field just added is read alone for the items held (FR-026); values, picklist order, dates as local days, reading and failed states (FR-022) on the model. Tests with request counts. Depends on T005, T015.
- [x] T017 [P] [US4] Timeline host: the same messages in `timelineProtocol.ts` and its host; `timelineController.ts` copies the added values onto the rows, no request for them. Tests. Depends on T012, T015.
- [x] T018 [US4] [UI:variant] More filters… with search, Retry and remove, and the date range (the date input of `SharedCapacity/DaysOffBand.tsx`) in `components/BoardFilter/`; the button's number filled in blue (`Badge` `count` `solid`, FR-001); the filters in use in the list and in the button's tooltip (FR-016, FR-017, FR-024), `FilterChips/` deleted with its rows on the three pages; wire the three pages. Stories (loading, empty, failed, date range, filters in use, tooltip), browser tests, the three guides. Reference: T001's boards. Depends on T001, T009, T011, T014, T016, T017. Self-check: ui-check

**Checkpoint**: plan Checks 2, 3, 5 and 6 pass.

## Phase 7: Polish

- [x] T019 062's row in `specs/README.md`; read 042 for text left about badges or the Badges button; SC-004 with the request-count tests and SC-005 with the no-process-names tests.
- [ ] T020 Plan Checks 1 to 6 by hand in VS Code on real projects, with the request log (owner). After T023.

## Phase 8: One filter bar (the three boards)

**Goal**: the search box and the Filter button become one component (FR-001, FR-016, FR-018, FR-024). **Independent Test**: spec US1 to US3.

- [x] T021 [UI:new] Design with `/ui-design`: the filter bar, its list and the three headers at 700 px. Approved by the owner on 2027-01-01. Built, so its board is deleted: the stories of `Controls/FilterBar`, the three headers and the boards are the reference.
  - Decisions: one × ends text, filters and chain; Esc goes list, text, chain and never removes a filter; typing closes the list.
  - Measures: bar 24 px high, fills its place up to 480 px, 8 px from the header's buttons (4 after the Capacity planner's view switch), and keeps its width as filters come and go. Inside, 6 px gaps. The matches take 120 px once something is filtered (count 72, right-aligned, tabular figures; arrows 2 × 24); "no match" (red) and "not shown on this board" (muted) are centred there, without arrows. List 320 px, 6 px under the bar.
  - What is filtered becomes a funnel and a number with three properties or more, or when less than 80 px would be left for the text.
- [x] T022 [UI:new] New `src/webview/components/FilterBar/` on the installed input group and `PopoverPanel`, with the list and values of `BoardFilter/` (its button and "Clear all" go; its tooltip moves to what is filtered), README, the stories of FR-028 and browser tests of the keys (FR-024), × and focus. `src/webview/find/useFind.ts`: × ends text, filters and chain together; Esc as FR-018. Reference: T021's board. Depends on T021. Self-check: ui-check
- [x] T023 [UI:variant] Wire `webview/planner/App.tsx`, `CapacityPlanner.tsx` and `webview/timeline/App.tsx` and their three headers; delete `FindBox/`, and `SearchChip` if nothing else uses it. Header and Screens stories, browser tests, `design/previewMeta.ts`, `docs/design-system.md`, the three guides, `specs/README.md`, and 042 in place (the list in the spec's "Changes to earlier specs"). Reference: T021's board. Depends on T022. Self-check: ui-check

**Checkpoint**: plan Checks 1, 2, 4 and 5 pass with the bar.

## Dependencies & Execution Order

- T001 blocks T008, T009, T011, T014, T018. T002 → T003; T004 → T005, T015.
- US1 comes first: US2 and US3 reuse its components (T008). US2 and US3 do not depend on each other. US4 needs all three boards.
- [P]: T004 beside T002; T017 beside T016.

## Implementation Strategy

US1 is the MVP: filtering on the Release planner, replacing Badges. The other boards follow, then added fields. The branch is merged after chat 4.

## Implement chats

- **Chat 1**: T001–T009 (design, foundation, US1). T001 waits for the owner's approval; T002 to T006 can be delegated meanwhile. If it gets heavy, stop after T007 and do T008–T009 in a chat of their own.
- **Chat 2**: T010–T014 (US2 and US3): both reuse US1's button and chips on the other boards.
- **Chat 3**: T015–T019 (US4 and polish): added fields touch the three boards at once.
- **Chat 4**: T022–T023, then T020: one component and its three uses, in the same files.

Each chat delegates to Sonnet sub-agents, runs `npm run check`, commits with its tasks ticked, and deletes from the canvas the boards of what it built (More fields and date range boards stay until chat 3, header boards until chat 2).
