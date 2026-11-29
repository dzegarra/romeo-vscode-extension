# Tasks: My work in the current sprints

**Input**: [spec.md](spec.md), [plan.md](plan.md). Format and rules: see [001 tasks](../001-connection-and-sign-in/tasks.md).

**Depends on**: 001, 002, 003, 005 (parsers), 006 Phase 2. The expected lists per project are those of [docs/phase-one-validation.md](../../docs/phase-one-validation.md).

## Phase 2: Foundations

- [x] T001 [P] Endpoint wrappers `src/azdo/endpoints/wiql.ts` (`query(project, wiql, { timePrecision })`, returns ids and `asOf`) and `src/azdo/endpoints/workItems.ts` (`batch(ids, { fields | expand })` through 006 `batch.ts`)
- [x] T002 [P] Domain types `src/core/myWork/model.ts`: `SprintGroup`, `WorkItemCard`, `TaskRow`, `OtherItem`, `Marker`
- [x] T003 [P] Test `src/core/myWork/query.test.ts`: project condition always present (API-WIQL-1); sprint paths in one `IN` with quotes doubled (API-WIQL-10); no sprint → no query at all (never `1=1`); "changed since" variant (with 006 T010) [FR-001, FR-002]
- [x] T004 Implement `src/core/myWork/query.ts`

## Phase 3: User Story 1, requirements with their tasks (P1)

**Independent test**: the Agile fixture gives #12 [#13, #14, #15, #21], #16, #20, #19 folded.

- [x] T005 [P] [US1] Test `src/core/myWork/buildList.test.ts` — cards and rows: requirement-level items are cards; task-level items are rows of their nearest requirement-level ancestor; task-level items with no such ancestor are cards (Agile #20); same-level child is its own card with a breadcrumb (Scrum #33 under #24); Basic names (FR-003)
- [x] T006 [P] [US1] Same file — context cards: my task under a parent not assigned to me → the parent is a card marked "not assigned to you" (FR-004); all children listed with their assignee; unreadable children counted (FR-005)
- [x] T007 [P] [US1] Same file — Other section: types on no backlog, bugs of an `off` team, portfolio items assigned to me in a sprint; disabled types still listed (Custom project #55)
- [x] T008 [US1] Implement `buildList.ts` (cards, rows, context, Other)
- [x] T009 [US1] `src/store/myWorkStore.ts`: query → batch with relations → one batch for missing parents/children/predecessors/duplicates → one batch per missing ancestor level; keep model + watermark; at most the request count of SC-002

## Phase 4: User Story 2, grouped by sprint, in backlog order (P1)

- [x] T010 [P] [US2] Tests in `buildList.test.ts`: one group per sprint (003 grouping), order by the team's Order field then id (Scrum `BacklogPriority`), empty group says "Nothing assigned to you in this sprint", team chosen per item by area then first team of the sprint [FR-006]
- [x] T011 [US2] Implement grouping and ordering

## Phase 5: The webview (P1, makes stories 1–2 visible; after the design is agreed)

- [x] T012 [P] [US1] Test + implement `src/core/myWork/viewModel.ts`: the serialisable view model from the built list, the connection state (001) and the freshness state (006): groups with header texts (days left, dates, teams), status sections (FR-016), cards (title, type and state with colours from the process, breadcrumb, markers in design order, open predecessors for the waiting tooltip, effort, up to two tags and "+N", task summary with tasks folded when all are done, dev link count, changed flag), task rows (no avatar for "You", a name or "Unassigned"), closed fold counts, the ViewState kind when there is nothing to list; tested on the fixtures of the 7 projects and every connection state [FR-010, FR-011, FR-013]
- [x] T013 [US1] `src/views/myWorkView.ts` (`WebviewViewProvider` for `romeo-azdo.myWork`, HTML shell with the strict CSP of docs/architecture.md, posts the view model on every store change) and `src/webview/myWork/` (the page: mounts the components of `src/webview/components/`, already written and shared with the design artifacts (docs/architecture.md, Design), from the view model; roving focus and the keys of FR-014); remove the temporary scaffolding (viewsWelcome, the empty TreeDataProvider, the `romeo-azdo.connection` context key) [FR-013, FR-014, FR-015]
- [x] T014 [US1] Message protocol `src/webview/protocol.ts`: page → host `open { id }` (browser, FR-012), `copyLink { id }` (FR-020), `seen { id }` (FR-017), `toggle { key }`, `refresh`, `command { id }`; host → page `state { model }`; the host validates every message; context menu (Copy id, Copy link) through `data-vscode-context`; test of the validation
- [x] T015 [P] [US3] Tests: Completed and Removed folded with a count; Resolved stays open; Unknown stays open-looking but neutral; "3 of 3 done" task count (in the view model tests) [FR-007]
- [x] T016 [US3] (fold state and selection with `setState`, browser-mode tests of the keys, roles, folds, messages, theme and the right-click menu in `src/webview/myWork/App.browser.test.tsx`; screenshot baselines of the Now, Work and PRs tabs at 260 and 340 px in the four themes are the ones of 010 T067, in `src/webview/myWork/__screenshots__/`) Fold state (groups, cards, closed rows) saved by the page with `vscode.setState` and restored on reload; browser-mode tests of FR-014 (keys, roles, names) and screenshots at 260 and 340 px in dark, light, high contrast dark and high contrast light [FR-007, FR-014, FR-015]

- [x] T023 [P] [US2] Test + implement `src/core/myWork/sections.ts`: the status sections of FR-016 on the fixtures (Scrum Sprint 2: In progress #24, #32; Not started #28, #33, #48); Unknown section for Custom #52; empty sections dropped
- [x] T024 [P] [US1] Test + implement `src/core/myWork/seen.ts` and `src/store/seenStore.ts`: first load records without dots; a higher revision by someone else → dot; by me → no dot; `seen { id }` and **Mark all as seen** (`romeo-azdo.myWork.markAllSeen`) clear it; entries of items no longer listed are pruned [FR-017] — done with 006 T018: the page posts `seen { id }` when a card is selected; the dot is the approved `changed` of `WorkItemCard`; **Mark all as seen** is in the view's `…` menu
- [x] T025 [P] [US1] Batch fields: `System.Rev`, `System.ChangedBy`, `System.Tags` and the Effort role's field in the reads of T009, predecessors' title and state in its step 3; tests that no request is added (SC-002) [FR-018, FR-019]
- [x] T026 [US1] Page: quick actions (FR-020), waiting tooltip with Radix (FR-019), motion of FR-021 (diff by id and revision; nothing on an identical model; reduced motion), with browser-mode tests

## Phase 6: User Story 3, finished work out of the way (P2)

Covered by T015, T016 (fold rules in the builder and view model; fold state in the page).

## Phase 7: User Story 4, where an item sits in the hierarchy (P2)

- [x] T017 [P] [US4] Tests: breadcrumb Epic › Feature (Agile #12); Initiative › Epic › Feature (Custom #51); stops silently at an unreadable parent (FR-008)
- [x] T018 [US4] Implement breadcrumbs from `System.Parent`

## Phase 8: User Story 5, items no sprint board shows (P3)

- [x] T019 [P] [US5] Test `src/core/myWork/boardVisibility.test.ts`: Scrum #48 marked; covered by a team that selected the sprint → no marker; any team's plan unknown → no marker; area without covering team → no marker (FR-009)
- [x] T020 [US5] Implement `boardVisibility.ts`; read areas and sprints of **all** project teams at most once an hour (003 store); setting `romeo-azdo.myWork.boardVisibilityCheck` (default on)

## Phase 9: Polish

- [x] T021 End-to-end test with the fixtures of the seven projects: the built lists equal docs/phase-one-validation.md (SC-001, SC-004) [FR-011]
- [ ] T022 F5 on the test organization: count requests of a cold load and of an idle refresh (SC-002, SC-003); record in docs/phase-one-validation.md

## Dependencies

T001–T004 → everything. T008 → T009 → T012 → T013. T013 waits for the agreed design (constitution VIII). T023–T025 feed T012; T026 follows T013. T011, T018 extend `buildList.ts` after T008. T020 needs 003 T007.
