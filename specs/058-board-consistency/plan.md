# Implementation Plan: One look for boards and tables

**Branch**: `058-board-consistency` | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/058-board-consistency/spec.md`

## Summary

The board pieces are unified one role at a time, in FR-001's order. Each role is a loop: a temporary comparison story renders the real pieces of that role from the four boards side by side; the owner picks the one that stays; the choice goes into the spec's "Decisions per role"; then every board moves onto the kept piece, the others are deleted, the comparison story goes, and the role's files leave `design/style-baseline.json`. One commit per role. Separately, baby-ui's Table is the Table family and the Glossary's tables use it (done). When the baseline is empty, the baseline file and its code path in the style check go, and every finding fails (FR-008). No board engine, layout, drag or data code changes (FR-003, FR-009).

## Technical Context

**Primary Dependencies**: nothing new. baby-ui's Table is in `src/webview/components/ui/table/` (done).

**Performance Goals**: no Azure DevOps request (cost 0, constitution IV). The boards keep their render cost: no extra wrapper element per bar or cell where today's markup has none.

**Scale/Scope**: 29 baseline files (273 lengths, 58 fonts, 12 radii, 3 inline literals, 1 colour). Four boards: Release planner, Capacity planner (By team and By person in PeopleBoard; Members capacity in SharedCapacity), Sprint timeline.

## Constitution Check

- I–VII: no process names, no requests, no writes, no secrets. ✅
- VIII: the kept pieces' stories and the catalogue's Board family are the reference. No canvas board. ✅
- IX: tokens only. The baseline ends empty. Each role's choice is the owner's, from a comparison of the existing pieces. No component forked. ✅

## Project Structure

```text
design/
├── tokens.ts                  # only if a comparison shows a step breaks a board (FR-004)
└── style-baseline.json        # shrinks per role; deleted at the end (FR-008)
scripts/check-styles.mjs (+ .test.ts)   # drop the baseline path: any finding fails
src/webview/components/
├── BoardCompare.stories.tsx   # TEMPORARY: "Board / Compare / <role>", one story per open role
├── Catalogue.stories.tsx      # + Board family (kept pieces)
├── Table/, ui/table/          # done
├── (1) TimelineAxis (TimelineGrid, NowLine, DaysOffLayer), PlannerAxis (NowLine, AxisDates)
├── (2) TimelineGrid, DaysOffLayer, PlannerCells, PeopleBoard dividers, SharedCapacity lane grid
├── (3) TimelineSection, PersonSection, PeopleBoard TeamBand, SharedCapacity/PersonSection, LaneLabel, SharedCapacity/PersonLane, TimelineRow label
├── (4) TimelineRow parts (Bar, MarkView), TimelineChildRows, BranchLane, SharedCapacity/SprintBarView, SharedCapacity/DaysOffBand, ReleaseStrip
├── (5) PlanCard, PlanCardItem
├── (6) DragLayer, LinkDragLayer, ArrowLayer
├── (7) TimelineHeader, PlannerHeader, PlannerToolbar, CapacityHeader, TimelineFooter, CapacityFooter, TimelineLegend, PlannerLegend, SharedCapacityLegend, PlannerSkeleton
└── (8) StateBar, TrackBars, MiniTrack, PhaseTimeline
docs/design-system.md          # FR-011
.claude/agents/ui-check.md     # FR-011: Board and Table families
```

**Structure Decision**: the kept piece of a role stays the component it is and is used by every board. Where a board's markup cannot take a component (bars in virtualised rows, where a wrapper would add elements), the kept look is shared as a CSS module next to the kept component.

**UI**:

| Component / screen                                 | Path    | Reference                                                             | States                                         |
| -------------------------------------------------- | ------- | --------------------------------------------------------------------- | ---------------------------------------------- |
| Kept piece of each role                            | variant | the owner's choice in "Decisions per role", from the comparison story | the states its stories already have            |
| Release planner, Capacity planner, Sprint timeline | variant | the kept pieces' stories                                              | loading, empty, error as today; both densities |
| Table family, Glossary tables                      | variant | baby-ui Table (done)                                                  | header, row, hover, selected                   |

## Decisions

- **Compare real components** (owner, 2026-12-22): the comparison story mounts the existing components with their story fixtures, so what the owner judges is what ships. Each piece is captioned with its sizes (read from its CSS), the boards that use it and the nearest token step for each off-scale value. Rejected: drawing the pieces on a canvas board (the earlier rounds did not work out).
- **Snap, not new tokens** (owner, 2026-12-22): 3 → 4 px (`--space-1`), 5 → 4 or 6 px, 10/11.5 px type → the nearest `TYPE` step, 18/30/44 px axis rows → `--space-*` sums or `--row`. A board token only when FR-004's exception applies.
- **Structure matrix stays a div grid**: it scrolls both ways under a sticky header and tree column, draws gridlines and joins marks across rows; baby-ui's Table would need overrides almost everywhere (owner, 2026-12-22).
- **Time scale for T002** (from "Decisions per role" 1 and 2): one model under `src/core/board/` (pure, unit-tested): a day model with whole days plus a position inside today mapped to working hours (clamped to their start and end), optional hidden non-working days, zoom as px per day between each board's min and max, and precision from zoom (day ≥ 40 px, week ≥ about 8 px, else month). The Sprint timeline's local dates and the planners' UTC `Day` meet there. Helpers beside it build the sprint rows (grouping teams that share dates, stacking overlaps, merging same-date sprints, projected sprints, gaps) and the Sprint timeline's range. The axis and the grid only draw what they are given.
- **Role 3 architecture** (from "Decisions per role" 3): `src/webview/components/Board/` holds the shells. `SectionHeader` (`fold?`, `lead?`, `title`, `meta?`, `actions?`, `lane?` for widgets over the days and `laneLabel?`, `colour?` the section's colour, `placement: "row" | "column"`; the boards use `column`: the cell spans `children`, the first row carries `laneLabel` and `lane`, its height from `--section-lane-h`), `GroupHeader` (`fold?`, `title`, `count?`, `tone?`, `actions?`, `lane?`), `RowLabel` (`fold?`, `lead?`, `title`, `lines?`, `actions?`, `density`). `Fold` is `{ open, onToggle }` (`fold.tsx`): the shell draws `FoldChevron` in a real button (Enter, Space, ←, →, `aria-expanded`, focus ring), and a click on a header row folds it. `board.module.css` is the one pinned-column look (opaque, strong right hairline, sticky at `--pinned-left`) and states the stacking order. A section's colour tints its cell at 8 % with a 4 px bar, and its first row at 4 %. `RowLabel` is one element, so a virtualised row takes it in place of its own label cell without a wrapper. The boards keep their layout and virtualisation; a shared board body is a later spec.
- **Inline literals** (PersonSection, TimelineChildRows, TimelineSection `style-literal`): turned into CSS variables set from tokens, or `style-ok` when the value is computed at runtime.
- **Order**: one role at a time, FR-001's order. A role's code changes only after its decision is recorded. Each role's commit lowers the baseline (057/FR-010 already fails if a count is too high). The guard change and docs come after the last role.

## Checks

1. Per role: the comparison story shows every piece of the role in both themes; after the role, the story is gone, the deleted pieces have no imports or stories left, and `npm run test:changed`, lint and type check pass.
2. `npm run check` passes, and `design/style-baseline.json` no longer exists. Adding `padding: 10px` to `TimelineRow.module.css` fails the check.
3. Storybook "Design system / Catalogue" shows the Board family (kept pieces) and the Table family, in dark and light.
4. ui-check on the Release planner, Capacity planner and Sprint timeline stories (700 px), both themes: pieces of the same role match across boards.
5. In the Extension Development Host, on the test organization: drag a card in the Release planner and the Capacity planner, draw a link, resize the label column, and scroll a long board. Everything behaves as before.
