# Implementation Plan: One look for boards and tables

**Branch**: `058-board-consistency` | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/058-board-consistency/spec.md`

## Summary

A research phase comes first (FR-012–FR-014). It covers inspiration from public product pages and third-party board and grid tools, and its findings note becomes the "Research" section below and the ui-designer's brief. Then one `[UI:variant]` canvas round comes before any board code, with a new proposal drawn from the research: the Board family (FR-001, FR-002), today's axis, row, bar and track, card, lane label and layer pieces of the three board families and the sidebar tracks, next to a common set snapped to the token scale and the new proposal. After approval, the shared board pieces get their own CSS on tokens. The boards then switch to them family by family, and each switch removes that family's entries from `design/style-baseline.json`. Separately, baby-ui's Table joins the catalogue as the Table family without a round, and the Glossary's tables move onto it (FR-006, FR-007). When the baseline is empty, the baseline file and its code path in the style check go. From then on every finding fails (FR-008). No board engine, layout, drag or data code changes (FR-003, FR-009), unless the owner adopts a tool after the research. In that case this plan is amended before board code.

## Technical Context

**Primary Dependencies**: nothing new, unless the research leads to adopting a tool (FR-013). baby-ui's Table installs with `npx @baby-ui/cli add table` into `src/webview/components/ui/table/` (dependencies `clsx`, `tailwind-merge`, `tailwind-variants`, all from 057).

**Performance Goals**: no Azure DevOps request (cost 0, constitution IV). The boards keep their render cost: no extra wrapper element per bar or cell where today's markup has none.

**Scale/Scope**: 29 baseline files (273 lengths, 58 fonts, 12 radii, 3 inline literals, 1 colour). One table surface (the Glossary).

## Constitution Check

- I–VII: no process names, no requests, no writes, no secrets. ✅
- VIII: the Board and Table catalogue stories become the reference. The boards are deleted from the canvas after ui-check. ✅
- IX: tokens only. The baseline ends empty. One blocking `[UI:variant]` round (UI table). No component forked: baby-ui's Table is used through a wrapper that pins its variant and density. ✅

## Project Structure

```text
design/
├── tokens.ts                  # only if the board round approves a board token (FR-004)
└── style-baseline.json        # shrinks per family; deleted at the end (FR-008)
scripts/check-styles.mjs (+ .test.ts)   # drop the baseline path: any finding fails
src/webview/components/
├── ui/table/                  # NEW (baby-ui source, not edited)
├── Table/                     # NEW wrapper: default variant, compact, not bordered; README, stories
├── board/                     # NEW shared board CSS on tokens: axis.module.css, bar.module.css, card.module.css, lane.module.css (+ README)
├── Catalogue.stories.tsx      # + Board and Table families
├── TimelineAxis, TimelineRow, TimelineChildRows, TimelineSection, TimelineCorner,
│   ArrowLayer, DragLayer      # Timeline family → shared board CSS
├── PlannerAxis, PlannerBoard, PlanCard, LaneLabel, PersonSection   # Capacity planner family
├── TeamsBoard, PeopleBoard, PhaseTimeline                          # Teams, People and Phase boards
├── StateBar, TrackBars, MiniTrack, ReleaseStrip, BranchLane        # tracks and strips (sidebar and boards)
└── (Glossary) src/webview/glossary/App.tsx, page.css   # tables on the Table wrapper
docs/design-system.md          # FR-011
.claude/agents/ui-check.md     # FR-011: Board and Table families
```

**Structure Decision**: the shared board pieces are CSS modules in `components/board/`, not new React components. The boards' markup is tuned for size and speed (virtualised rows, absolutely placed bars), so they compose the shared classes into the elements they already render (FR-003). A piece that already has one component used by several boards (LaneLabel, DaysOffLayer, `TimelineAxis/grid.ts`) stays that component and takes the approved look.

**UI**:

| Component / screen                                                        | Path    | Reference                                      | States                                                     |
| ------------------------------------------------------------------------- | ------- | ---------------------------------------------- | ---------------------------------------------------------- |
| Board family (axis, row, bar/track, card, lane label, layers)             | variant | canvas board "Board family" (to draw, round 1) | default, hover, selected, dragging, today, empty, disabled |
| Timeline, Capacity planner, Teams/People/Phase boards                     | variant | approved Board family in the catalogue         | loading, empty, error as today; both densities             |
| Sidebar tracks (TrackBars, MiniTrack, StateBar, BranchLane, ReleaseStrip) | variant | approved Board family at 300 px                | each track state already in their stories                  |
| Table family                                                              | variant | baby-ui Table (owner decision, no round)       | header, row, hover, selected                               |
| Glossary tables                                                           | variant | Table family                                   | states (with a category spanning rows), fields             |

## Decisions

- **Snap, not new tokens** (owner, 2026-12-22): 3 → 4 px (`--space-1`), 5 → 4 or 6 px, 10/11.5 px type → the nearest `TYPE` step (`caption`, `badge`, `badge-sm`), 18/30/44 px axis rows → `--space-*` sums or `--row`. The board round shows each shift. A board token only when FR-004's exception applies. Rejected: a semantic board token set, which the owner declined.
- **Shared CSS modules, not shared React pieces**: the boards place thousands of bars, and a wrapper component per bar would add elements and props to virtualised rows. Rejected: one Bar/Axis component per piece, except where one already exists (LaneLabel, DaysOffLayer).
- **Structure matrix stays a div grid**: it scrolls both ways under a sticky header and tree column, draws gridlines and joins marks across rows. On baby-ui's Table that needs overrides of the scroll container, border model, gridlines, hover and cell padding, so it keeps its own grid (owner, 2026-12-22).
- **Research tooling**: inspiration from public product pages and design-system docs, with links (Mobbin's MCP needs a paid plan). Tools are found by web search and checked on their repo and docs: licence, React version, CSS approach, bundle size, virtualisation, keyboard and ARIA. Candidates to check include Gantt and scheduler libraries (for example Frappe Gantt, SVAR React Gantt, Bryntum, DHTMLX, react-calendar-timeline, Planby), headless grids (TanStack Table and TanStack Virtual) and open-source roadmap or planning apps. The list is a starting point, not a shortlist. Run by a Sonnet sub-agent with web access; the stage chat reviews the note.
- **Research gate**: a tool recommended for adoption is put to the owner before the Board round. If they accept, spec and plan are amended (FR-003 and the structure above) in the same chat, and the round draws on that tool's look.
- **Order**: the research runs first. Then the Board round (owner approval). The Table family and the Glossary can go at any time. Then the shared board CSS and the catalogue Board family, then the families one at a time (tracks first: they are in the sidebar and the smallest), then the guard change and the docs. Each family's commit lowers the baseline (057/FR-010 already fails if a count is too high).
- **Inline literals** (PersonSection, TimelineChildRows, TimelineSection `style-literal`): turned into CSS variables set from tokens, or `style-ok` when the value is computed at runtime.
- **Canvas cleanup**: once the Board family passes ui-check, the implement chat deletes its board from the canvas (CLAUDE.md).

## Research

**Inspiration** (public product pages; Mobbin needs a paid plan). Pages fetched and checked, except two marked as not fetchable.

- [OpenProject Gantt](https://www.openproject.org/docs/user-guide/gantt-chart/): red dotted today line, zoom levels, list and chart split.
- [Smartsheet Gantt](https://help.smartsheet.com/learning-track/gantt-chart-dependencies): Gantt and table views of one sheet, a predecessors column for links.
- [Teamwork timeline](https://support.teamwork.com/projects/tasks/timeline-view): Today button that keeps the zoom; hovering a link highlights the chain.
- [Optimizely Planner](https://docs.optimizely.com/content-marketing-platform/docs/planner): one row per person, day columns, capacity and utilization beside the name.
- [Meisterplan Team Planner](https://help.meisterplan.com/hc/en-us/articles/4410235863186): capacity histogram per zoom level, expandable person rows.
- [Atlassian Table tree](https://atlassian.design/components/table-tree): expandable tree rows, indent and chevron (client-rendered, not fetched).
- [SAP Fiori Tree table](https://www.sap.com/design-system/fiori-design-web/v1-154/ui-elements/tree-table/usage): header, selection cell and row states (403 to fetchers, not checked).
- [LeafyGreen Table](https://www.github.com/mongodb/leafygreen-ui/blob/main/packages/table): nested and expandable rows, sticky header, selectable rows.

**Tools** (npm registry data; docs and repos not read in depth, so CSP and a11y rows are unverified).

| Tool                    | Licence                                   | React 18                       | Notes                                                                              | Recommendation                                                             |
| ----------------------- | ----------------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| TanStack Table          | MIT                                       | yes (>=18)                     | headless, 121 KB unpacked, no CSS, no styles injected, we own ARIA                 | borrow an idea: column sizing, row model (we already own the tree grid)    |
| TanStack Virtual        | MIT                                       | yes                            | headless, 67 KB unpacked, no CSS                                                   | borrow an idea: windowing for long boards, only if a board needs it        |
| Frappe Gantt            | MIT                                       | no React wrapper (vanilla SVG) | 743 KB unpacked; draws its own SVG and CSS, own date model, weak keyboard and ARIA | reject: look (bar, handle, today line) is worth copying, the engine is not |
| SVAR React Gantt        | GPLv3 (sources disagree)                  | yes (18.3)                     | 522 KB unpacked, own CSS and fonts                                                 | reject: GPL does not suit a public extension that must stay permissive     |
| react-calendar-timeline | MIT                                       | yes (18 or 19)                 | beta, 1.7 MB unpacked, interactjs, lodash, own CSS                                 | reject: heavy for a read-mostly board; borrow lane labels and zoom levels  |
| Planby                  | custom licence                            | needs React 19                 | emotion (injects styles)                                                           | reject: React 19, injected `<style>` breaks the CSP                        |
| DHTMLX Gantt            | MIT on registry (check: older majors GPL) | any                            | 10 MB unpacked, own theme CSS                                                      | reject: size, own engine                                                   |
| Bryntum                 | commercial                                | yes                            | 10 MB                                                                              | reject: licence                                                            |

No tool is recommended for adoption, so there is nothing for the research gate (FR-013).

**What goes into the proposals.**

- Keep our own board engines and the Structure matrix's own grid; the sharing is in CSS and small components (FR-003).
- Take from Frappe and react-calendar-timeline: today line, bar with rounded ends and resize handles, lane label column with sticky left, zoom steps.
- From the picks: a dotted today line and a Today button; person lanes with name, capacity and utilization in a sticky left column.

## Checks

1. `npm run check` passes, and `design/style-baseline.json` no longer exists. Adding `padding: 10px` to `TimelineRow.module.css` fails the check.
2. The Research section lists at least five inspiration screens and three tools, each with a recommendation. Every departure on the approved boards names its source.
3. Storybook "Design system / Catalogue" Board family matches the approved board, and the Table family shows baby-ui's Table, in dark and light.
4. ui-check on the Timeline, Capacity planner and Teams/People/Phase board stories (700 px) and the sidebar tracks (300 px), both themes: no off-catalogue piece, and pieces of the same role match across boards.
5. In the Extension Development Host, on the test organization: drag a card in the Capacity planner, draw a link in the Timeline, resize the label column, and scroll a long board. Everything behaves as before.
6. In the Structure panel: arrow keys, expand and collapse, column resize and tooltips behave as before. A screen reader announces a tree grid.
