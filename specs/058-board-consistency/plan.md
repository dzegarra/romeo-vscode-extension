# Implementation Plan: One look for boards and tables

**Branch**: `058-board-consistency` | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/058-board-consistency/spec.md`

## Summary

Two `[UI:variant]` canvas rounds come before any code. The first is the Board family (FR-001, FR-002): today's axis, row, bar and track, card, lane label and layer pieces of the three board families and the sidebar tracks, next to one proposed set snapped to the token scale. The second is the Table family (FR-006), from baby-ui's Table. After approval, the shared board pieces get their own CSS on tokens. The boards then switch to them family by family, and each switch removes that family's entries from `design/style-baseline.json`. The Structure matrix moves to the Table family. When the baseline is empty, the baseline file and its code path in the style check go. From then on every finding fails (FR-008). No board engine, layout, drag or data code changes (FR-003, FR-009).

## Technical Context

**Primary Dependencies**: nothing new. baby-ui's Table installs with `npx @baby-ui/cli add table` into `src/webview/components/ui/table/` (dependencies `clsx`, `tailwind-merge`, `tailwind-variants`, all from 057).

**Performance Goals**: no Azure DevOps request (cost 0, constitution IV). The boards keep their render cost: no extra wrapper element per bar or cell where today's markup has none.

**Scale/Scope**: 29 baseline files (273 lengths, 58 fonts, 12 radii, 3 inline literals, 1 colour). One table surface.

## Constitution Check

- I–VII: no process names, no requests, no writes, no secrets. ✅
- VIII: the Board and Table catalogue stories become the reference. The boards are deleted from the canvas after ui-check. ✅
- IX: tokens only. The baseline ends empty. Two blocking `[UI:variant]` rounds (UI table). No component forked: baby-ui's Table is styled through `density`, `bordered` and `className`. ✅

## Project Structure

```text
design/
├── tokens.ts                  # only if the board round approves a board token (FR-004)
└── style-baseline.json        # shrinks per family; deleted at the end (FR-008)
scripts/check-styles.mjs (+ .test.ts)   # drop the baseline path: any finding fails
src/webview/components/
├── ui/table/                  # NEW (baby-ui source, not edited)
├── Table/                     # NEW wrapper: approved density, row states, sticky header, resizer slot; README, stories
├── board/                     # NEW shared board CSS on tokens: axis.module.css, bar.module.css, card.module.css, lane.module.css (+ README)
├── Catalogue.stories.tsx      # + Board and Table families
├── TimelineAxis, TimelineRow, TimelineChildRows, TimelineSection, TimelineCorner,
│   ArrowLayer, DragLayer      # Timeline family → shared board CSS
├── PlannerAxis, PlannerBoard, PlanCard, LaneLabel, PersonSection   # Capacity planner family
├── TeamsBoard, PeopleBoard, PhaseTimeline                          # Teams, People and Phase boards
├── StateBar, TrackBars, MiniTrack, ReleaseStrip, BranchLane        # tracks and strips (sidebar and boards)
└── StructureMatrix/           # rebuilt on Table
docs/design-system.md          # FR-011
.claude/agents/ui-check.md     # FR-011: Board and Table families
```

**Structure Decision**: the shared board pieces are CSS modules in `components/board/`, not new React components. The boards' markup is tuned for size and speed (virtualised rows, absolutely placed bars), so they compose the shared classes into the elements they already render (FR-003). A piece that already has one component used by several boards (LaneLabel, DaysOffLayer, `TimelineAxis/grid.ts`) stays that component and takes the approved look.

**UI**:

| Component / screen                                                        | Path    | Reference                                                     | States                                                                             |
| ------------------------------------------------------------------------- | ------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Board family (axis, row, bar/track, card, lane label, layers)             | variant | canvas board "Board family" (to draw, round 1)                | default, hover, selected, dragging, today, empty, disabled                         |
| Timeline, Capacity planner, Teams/People/Phase boards                     | variant | approved Board family in the catalogue                        | loading, empty, error as today; both densities                                     |
| Sidebar tracks (TrackBars, MiniTrack, StateBar, BranchLane, ReleaseStrip) | variant | approved Board family at 300 px                               | each track state already in their stories                                          |
| Table family                                                              | variant | canvas board "Table family" (to draw, round 2), baby-ui Table | header, row, hover, selected, focused cell, expandable row, sticky header, resizer |
| Structure matrix                                                          | variant | approved Table family                                         | loading, empty, error, read-only (as today)                                        |

## Decisions

- **Snap, not new tokens** (owner, 2026-12-22): 3 → 4 px (`--space-1`), 5 → 4 or 6 px, 10/11.5 px type → the nearest `TYPE` step (`caption`, `badge`, `badge-sm`), 18/30/44 px axis rows → `--space-*` sums or `--row`. The board round shows each shift. A board token only when FR-004's exception applies. Rejected: a semantic board token set, which the owner declined.
- **Shared CSS modules, not shared React pieces**: the boards place thousands of bars, and a wrapper component per bar would add elements and props to virtualised rows. Rejected: one Bar/Axis component per piece, except where one already exists (LaneLabel, DaysOffLayer).
- **Table on a real `<table>`**: baby-ui's Table renders semantic elements. The Structure matrix sets `role="treegrid"` on the table and keeps `aria-level`, `aria-expanded` and its keyboard handler. A `<table>` with a treegrid role is valid ARIA. The sticky header uses `className` on `TableHeader`, and the column resizer sits inside the first `TableHead`. Fallback (FR-007): if the sticky header or the resizer cannot work inside `<table>` layout, the `Table` wrapper renders our own div grid on the same theme, and its README says why.
- **Order**: rounds 1 and 2 run first, in parallel (owner approval). Then the shared board CSS and the catalogue Board family, then the families one at a time (tracks first: they are in the sidebar and the smallest), then the Table and the Structure matrix, then the guard change and the docs. Each family's commit lowers the baseline (057/FR-010 already fails if a count is too high).
- **Inline literals** (PersonSection, TimelineChildRows, TimelineSection `style-literal`): turned into CSS variables set from tokens, or `style-ok` when the value is computed at runtime.
- **Canvas cleanup**: once the Board and Table families pass ui-check, the implement chat deletes both boards from the canvas (CLAUDE.md).

## Checks

1. `npm run check` passes, and `design/style-baseline.json` no longer exists. Adding `padding: 10px` to `TimelineRow.module.css` fails the check.
2. Storybook "Design system / Catalogue" Board and Table families match the approved boards in dark and light.
3. ui-check on the Timeline, Capacity planner and Teams/People/Phase board stories (700 px) and the sidebar tracks (300 px), both themes: no off-catalogue piece, and pieces of the same role match across boards.
4. In the Extension Development Host, on the test organization: drag a card in the Capacity planner, draw a link in the Timeline, resize the label column, and scroll a long board. Everything behaves as before.
5. In the Structure panel: arrow keys, expand and collapse, column resize and tooltips behave as before. A screen reader announces a tree grid.
