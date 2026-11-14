# Tasks: My work in the current sprints

**Input**: [spec.md](spec.md), [plan.md](plan.md). Format and rules: see [001 tasks](../001-connection-and-sign-in/tasks.md).

**Depends on**: 001, 002, 003, 005 (parsers), 006 Phase 2. The expected lists per project are those of [docs/phase-one-validation.md](../../docs/phase-one-validation.md).

## Phase 2: Foundations

- [ ] T001 [P] Endpoint wrappers `src/azdo/endpoints/wiql.ts` (`query(project, wiql, { timePrecision })`, returns ids and `asOf`) and `src/azdo/endpoints/workItems.ts` (`batch(ids, { fields | expand })` through 006 `batch.ts`)
- [ ] T002 [P] Domain types `src/core/myWork/model.ts`: `SprintGroup`, `WorkItemCard`, `TaskRow`, `OtherItem`, `Marker`
- [ ] T003 [P] Test `src/core/myWork/query.test.ts`: project condition always present (API-WIQL-1); sprint paths in one `IN` with quotes doubled (API-WIQL-10); no sprint → no query at all (never `1=1`); "changed since" variant (with 006 T010) [FR-001, FR-002]
- [ ] T004 Implement `src/core/myWork/query.ts`

## Phase 3: User Story 1, requirements with their tasks (P1)

**Independent test**: the Agile fixture gives #12 [#13, #14, #15, #21], #16, #20, #19 folded.

- [ ] T005 [P] [US1] Test `src/core/myWork/buildList.test.ts` — cards and rows: requirement-level items are cards; task-level items are rows of their nearest requirement-level ancestor; task-level items with no such ancestor are cards (Agile #20); same-level child is its own card with a breadcrumb (Scrum #33 under #24); Basic names (FR-003)
- [ ] T006 [P] [US1] Same file — context cards: my task under a parent not assigned to me → the parent is a card marked "not assigned to you" (FR-004); all children listed with their assignee; unreadable children counted (FR-005)
- [ ] T007 [P] [US1] Same file — Other section: types on no backlog, bugs of an `off` team, portfolio items assigned to me in a sprint; disabled types still listed (Custom project #55)
- [ ] T008 [US1] Implement `buildList.ts` (cards, rows, context, Other)
- [ ] T009 [US1] `src/store/myWorkStore.ts`: query → batch with relations → one batch for missing parents/children/predecessors/duplicates → one batch per missing ancestor level; keep model + watermark; at most the request count of SC-002

## Phase 4: User Story 2, grouped by sprint, in backlog order (P1)

- [ ] T010 [P] [US2] Tests in `buildList.test.ts`: one group per sprint (003 grouping), order by the team's Order field then id (Scrum `BacklogPriority`), empty group says "Nothing assigned to you in this sprint", team chosen per item by area then first team of the sprint [FR-006]
- [ ] T011 [US2] Implement grouping and ordering

## Phase 5: The tree view (P1, makes stories 1–2 visible)

- [ ] T012 [US1] Card model for the view: label, description (state), tooltip (breadcrumb, waiting line from 005, duplicate marks, dev link count), context value (category, level) [FR-010]
- [ ] T013 [US1] `src/views/myWorkTree.ts`: `TreeDataProvider` for sprint group → card → task rows, "N closed" node, type icon tinted with the type colour (ThemeIcon fallback), state colour; view `ado.myWork` in its own activity bar container with Refresh and Choose teams in the title [FR-010]
- [ ] T014 [US1] Click opens the item in the browser (`{org}/{project}/_workitems/edit/{id}`) (FR-012); context menu: Copy id, Copy link

## Phase 6: User Story 3, finished work out of the way (P2)

- [ ] T015 [P] [US3] Tests: Completed and Removed folded with a count; Resolved stays open; Unknown stays open-looking but neutral; "3 of 3 done" task count
- [ ] T016 [US3] Implement the fold and the counts; remember the fold state per view (`Memento`) [FR-007]

## Phase 7: User Story 4, where an item sits in the hierarchy (P2)

- [ ] T017 [P] [US4] Tests: breadcrumb Epic › Feature (Agile #12); Initiative › Epic › Feature (Custom #51); stops silently at an unreadable parent (FR-008)
- [ ] T018 [US4] Implement breadcrumbs from `System.Parent`

## Phase 8: User Story 5, items no sprint board shows (P3)

- [ ] T019 [P] [US5] Test `src/core/myWork/boardVisibility.test.ts`: Scrum #48 marked; covered by a team that selected the sprint → no marker; any team's plan unknown → no marker; area without covering team → no marker (FR-009)
- [ ] T020 [US5] Implement `boardVisibility.ts`; read areas and sprints of **all** project teams at most once an hour (003 store); setting `ado.myWork.boardVisibilityCheck` (default on)

## Phase 9: Polish

- [ ] T021 End-to-end test with the fixtures of the seven projects: the built lists equal docs/phase-one-validation.md (SC-001, SC-004) [FR-011]
- [ ] T022 F5 on the test organization: count requests of a cold load and of an idle refresh (SC-002, SC-003); record in docs/phase-one-validation.md

## Dependencies

T001–T004 → everything. T008 → T009 → T013. T011, T016, T018 extend `buildList.ts` after T008. T020 needs 003 T007.
