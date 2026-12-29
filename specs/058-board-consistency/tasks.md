# Tasks: One look for boards and tables

**Input**: `/specs/058-board-consistency/` (spec.md, plan.md)

**Tests**: no new test tasks. Existing tests pass unchanged (FR-009); kept pieces keep their stories.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependencies)
- Each role is two tasks: **compare** (a temporary story; the owner decides; the decision goes into spec.md "Decisions per role") and **apply** (every board on the kept piece, the others deleted with their stories, the comparison story removed, the role's files out of `design/style-baseline.json`, the kept piece in the catalogue's Board family). The apply task starts only after the decision is recorded. One commit per role.

## Phase 1: Roles (US1, US2, P1)

**Independent Test** per role: its comparison story showed every piece in both themes; afterwards the boards use the kept piece, its files are out of the baseline, and `npm run test:changed`, lint and type check pass.

- [x] T001 [US1] Compare (1) axis and today line: `TimelineAxis` (with `NowLine`) vs `PlannerAxis` (with its `NowLine`, `AxisDates`) in `src/webview/components/BoardCompare.stories.tsx`, 700 px, dark and light, sizes and snapped values captioned (FR-002). Owner decides.
- [x] T002 [US2] Apply (1) and (2) together, after T003 (owner, 2026-12-22: the axis and the grid share one time scale). Two steps: (a) the model in `src/core/board/` (done): time scale (zoom limits per board, precision by zoom, hidden weekends, working hours, the `romeo-azdo.workingHours` setting), the sprint-row helpers (rows, merged and projected sprints, gaps) and the Sprint timeline's range, pure and unit-tested; (b) the new axis and grid components with their stories, put straight into the boards (Release planner, Capacity planner, Sprint timeline), deleting the old pieces (FR-003, FR-004, FR-005). The branch may be broken between the two.
- [x] T003 [US1] Compare (2) background grid and days off: `TimelineGrid` + `DaysOffLayer`, `PlannerCells`, PeopleBoard's sprint dividers, `SharedCapacity`'s lane grid (with its past shading and release-end line), in the same story file. Owner decides.
- [x] T005 [US1] Compare (3) group header and row or lane label: `TimelineSection`, `PersonSection`, PeopleBoard's `TeamBand`, `SharedCapacity/PersonSection`; `LaneLabel`, `SharedCapacity/PersonLane`, `TimelineRow`'s label. Owner decides.
- [x] T006a [US2] [UI:variant] The role 3 shells in `src/webview/components/Board/` (plan "Role 3 architecture"): `SectionHeader`, `GroupHeader`, `RowLabel`, `fold.tsx` (`FoldChevron`), `board.module.css`, with stories and README; and a temporary "Board / Preview / Headers and labels" story that puts every board's section headers, group headers and row labels (their real content and widgets) in the shells, 700 px, dark and light. Owner approves the preview. Self-check: ui-check
- [x] T006b [US2] Apply (3), after T006a's approval: every board on the shells (Sprint timeline, Release planner, Capacity planner's three views); the frosted strip, the blurred labels, the ▸▾ carets and the replaced header and label CSS go; the comparison and preview stories go; the shells join the catalogue's Board family. Inline literals in `PersonSection` and `TimelineSection` become CSS variables or `style-ok`.
- [x] T007 [US1] Compare (4) bars: `TimelineRow` parts (`Bar`, `MarkView`), `TimelineChildRows`, `BranchLane`, `SharedCapacity/SprintBarView`, `SharedCapacity/DaysOffBand` (an editable bar, not background), `ReleaseStrip`. Owner decides.
- [x] T008 [US2] Apply (4). Inline literal in `TimelineChildRows` as in T006. Also: the Sprint timeline's two-line row labels are 54 px in 48 px rows since T006b (`RowLabel` padding), so the bars sit 3 px low; and the literals left in files of applied roles (`PersonSection`, `PeopleBoard` with `SprintPeople`, `TimelineCornerFrame`, `TeamsBoard`; drag and drop outlines wait for T012).
- [x] T009 [US1] Compare (5) card on the board: `PlanCard` and `PlanCardItem`, today vs snapped. Owner decides.
- [x] T010 [US2] Apply (5).
- [x] T011 [US1] Compare (6) layers: `DragLayer`, `LinkDragLayer`, `ArrowLayer`. Owner decides.
- [x] T012 [US2] Apply (6).
- [x] T013 [US1] Ask the owner whether (7) board chrome and (8) sidebar tracks are in scope (FR-001). If so, compare and apply each as above (add tasks here); if not, record it in "Decisions per role" and leave their baseline entries for a later spec (then T016 keeps the baseline file for them). (Owner, 2026-12-28: 7 out, 8 in.)
- [x] T013a [US1] Compare (8) sidebar tracks: `StateBar` (700 px), `TrackBars` with `TrackCaption`, `MiniTrack` with `PrTracks`, `PhaseTimeline` (300 px), today vs snapped. Owner decides.
- [x] T013b [US2] Apply (8).
- [x] T013c [US2] [UI:variant] Folded sections as tall as their first row, on every board (spec "Decisions per role" 3, Section headers; design approved 2026-12-29): `SectionHeader`'s folded layout, then `PeopleBoard`, `SharedCapacity`, `TeamsBoard` with `core/planner/layout.ts`, `PersonSection`; their stories and READMEs. Self-check: ui-check
- [x] T013d [US2] [UI:variant] The same controls on every board (spec "Decisions per role" 7; design approved 2026-12-29): `BoardCorner`, `BoardZoom` and `DensityToggle` on the Sprint timeline, the Release planner (`PlannerToolbar` goes) and the Capacity planner, which gets Compact; fold levels in `core/planner/`; stories and READMEs. Self-check: ui-check

**Checkpoint**: every in-scope board file has zero findings; drag, link, scroll and label-column resize behave as before.

---

## Phase 2: One table look (US3, P2)

- [x] T014 [US3] [UI:variant] Install baby-ui's Table into `src/webview/components/ui/table/` (not edited). Add the `src/webview/components/Table/` wrapper (default variant, compact, not bordered; README, stories) and the Table family to `Catalogue.stories.tsx` (FR-006). Self-check: ui-check
- [x] T015 [US3] [UI:variant] `src/webview/glossary/App.tsx` states and fields tables on the wrapper; `page.css` keeps only fixed column widths, reference-name wrapping and the category cell's alignment (FR-007). Self-check: ui-check

---

## Phase 3: Guard and docs

- [ ] T016 Delete `design/style-baseline.json` and its code path in `scripts/check-styles.mjs` (and `scripts/check-styles.test.ts`): any finding fails (FR-008). Confirm that adding `padding: 10px` to `TimelineRow.module.css` fails `npm run check`.
- [ ] T017 [P] Update `docs/design-system.md` (remove the "Gaps" note and the baseline sentence; name the Board and Table families; State bars points to the catalogue for geometry) and `.claude/agents/ui-check.md` (compare board stories against the Board family and tables against the Table family) (FR-011). Edit 057's spec in place where it mentions the baseline.
- [ ] T018 ui-check on the board stories (700 px, both themes); run the Checks of plan.md; `npm run check` once before the commit.

---

## Dependencies

- Roles run in order: each compare task needs the previous role applied; each apply task needs its decision recorded. T016 needs every in-scope role applied. T017 and T018 need T016.

## Implement chats

Roles are done one at a time with the owner, so one chat can carry several roles while it stays light. Start a new chat when the current one grows long; spec.md "Decisions per role" and this file carry the state.

1. **Axis and grid**: T001–T003, then T002.
2. **Headers, labels and bars**: T005, T006a, T006b, T007, T008.
3. **Card, layers, scope of chrome and tracks**: T009–T013.
4. **Guard and docs**: T016–T018.
