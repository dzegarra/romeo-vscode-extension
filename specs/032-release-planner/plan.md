# Implementation Plan: Release planner, part 1 (Teams view and moving PBIs)

**Branch**: `main` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

## Summary

Port OLD (= `vscode-azdo-workitems`) `src/views/planner` (model, writes, Teams webview) into `src/core/planner` (pure), a store, a panel host and `src/webview/planner`. What is rebuilt is the column model: OLD columns (`plannerColumns.ts`) become **cadences** and a **day-based geometry** (FR-003 to FR-005), and everything that was keyed by a column index (spans, packing, arrows, drop targets, the backdrop, virtualization) is keyed by day ranges instead. The rest is ported and generalized (levels, tone, effort from the process: FR-006 to FR-008).

## Technical Context

Only what this feature adds to docs/architecture.md:

- **Performance Goals** (006 budget, FR-015, FR-016):
  - Open or change release: the iteration tree (API-TEAM-20, 1 request, kept as team metadata); per planner team its settings, team field values and sprints (API-TEAM-4, -6, -7; already cached by `teamStore`); one WIQL; the revision read of the ids in batches of 200 (API-WI-1), then a full read only of what changed since the disk copy (OLD `plannerLoader`); parents and link ends outside the set, batched. About 18 small requests on a warm reload of 3,000 items (OLD measure).
  - Refresh on return: the changed-since query and the link changes (API-WI-7), 2 requests; a reload only when they touch the plan.
  - Move: 1 batch read of the item and its Tasks, 1 PATCH per item. Undo: 1 PATCH per item.
  - Nothing while the panel is hidden.
- **Scale/Scope**: OLD's real release: about 35 sprints, 430 Features, 2,500 PBIs, 3,000 work items; 2 to 8 teams, 1 to 3 cadences.

## Constitution Check

- I: levels from `backlogconfiguration` (API-PROC-1), effort from the Effort role (API-PROC-3), tone from state categories, team ownership from each team's team field (API-TEAM-6), bugs from `bugsBehavior` (API-TEAM-4). No OLD type, state, tag or `Custom.*` name is ported; a `noProcessNames` test like `core/timeline`'s guards it.
- II: a team that cannot be read is left out with PLANNER-191's line; a sprint without dates is not drawn; an unknown iteration gives no badge; a failed load keeps the last plan with an error and Try again.
- III: writes only while unlocked, from a drop, behind the dialog when there are side effects, with `test /rev`; the host checks the lock and the drop again.
- IV: Performance Goals. V: API-TEAM-20 verified for this plan (2026-12-05); the PATCH and revision test are API-WI-22's pattern.
- VI: release, cadences, geometry, placement, packing, arrows, badges, drop targets, write plans, change log and undo are pure in `src/core/planner`, tested on the four processes' recorded data (fixtures recorded during implement, with a third, 3-week team added to the Scrum project).
- IX UI: one variant group (cadence axis, lane sprint lines, drop highlight) gets a canvas design and approval before its code; the rest are faithful ports (FR-017).

**Gate**: passes.

## Project Structure

```text
src/azdo/endpoints/wit.ts            # + iterationTree (API-TEAM-20)
src/core/planner/                    # new; ports of OLD src/views/planner/*.ts and webview/planner*.ts
  release.ts      # FR-002: nodes with sprints, range, default (OLD plannerRelease, plannerSprints)
  cadences.ts     # FR-003: group teams by sprint dates, projected sprints, header names (timeline/sprintMerge)
  geometry.ts     # FR-004/005: day <-> x, zoom steps, sprint span, insets by level, view window (OLD plannerGeometry)
  levels.ts       # FR-006: card and group levels, names, types
  query.ts, items.ts, lanes.ts, model.ts   # FR-006: levels, team of an item, placement by sprint dates
  progress.ts, laneStats.ts, risks.ts, colours.ts, dates.ts
  packing.ts, layout.ts, arrows.ts, routes.ts, noSprint.ts, stripFlags.ts, flash.ts
  drop.ts         # FR-012: sprint under the pointer per lane, refusals (OLD plannerDrag + plannerMove checks)
  move.ts, writes.ts, pending.ts, changes.ts, undo.ts, lock.ts   # FR-011, 013, 014
  noProcessNames.test.ts
src/store/plannerStore.ts            # load, revision cache on disk (store/cache.ts), refresh on return
src/store/plannerWriter.ts           # one action at a time, change log in globalState
src/views/plannerPanel.ts, plannerPanelHost.ts   # panel, lock, messages
src/commands/                        # romeo-azdo.planner.open (+ sidebar title menu)
src/webview/planner/                 # App, main, page.css, fixtures, Screens.stories.tsx
src/webview/components/              # Planner* components below, each with README and stories
package.json                         # command, menu, six settings (FR-001)
docs/guide/release-planner.md        # user guide page
```

**Structure Decision**: as the timeline (014): pure logic in `core/planner`, a store and a controller-like writer, a thin panel host, a page and shared components. OLD webview helpers that are pure (`plannerGeometry`, `plannerPacking`, `plannerArrows`, `plannerRoutes`…) move into `core/planner` so they are tested in Node.

**UI**:

| Component / screen                                    | Path    | Reference                                                                                  | States                                                                   |
| ----------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| PlannerAxis (one header row per cadence, date row)    | variant | OLD `PlannerAxis` + 014 stacked brackets (`TimelineAxis`); canvas board, approval required | one cadence, three cadences, projected, current, eagle view, drop target |
| Lane sprint lines and current band                    | variant | OLD `PlannerCells` backdrop + PLANNER-197; same board                                      | one cadence, mixed cadences, gap between sprints                         |
| Drop highlight (lane sprint + header)                 | variant | OLD `DragLayer` (PLANNER-70); same board                                                   | allowed, refused with reason, projected                                  |
| PlanCard, PlanCardItem, PlanBadge                     | port    | OLD components; 018 `RefBadge`                                                             | Epic, Feature, PBI, Bug; tones; pending; not planned; eagle              |
| LaneLabel, TeamsBoard, PlannerBoard                   | port    | OLD components                                                                             | folded, unfolded, no sprints, not read                                   |
| ArrowLayer                                            | port    | OLD component                                                                              | rest, hover, long link stubs, roll-up                                    |
| Hover card                                            | port    | OLD `HoverCardHost` on 018 `Popover`                                                       | PBI, Feature, Epic                                                       |
| MoveDialog, ChangeLogPanel, EpicColourPicker          | port    | OLD components                                                                             | with side effects, conflict, partly applied, undone                      |
| ReleaseStrip, PlannerHeader, Toolbar, Legend, Options | port    | OLD components (release menu adds "Date range…")                                           | locked, editing, loading                                                 |
| PlannerSkeleton, footer                               | port    | OLD `PlannerSkeleton`; `TimelineFooter`                                                    | loading, up to date, writing, partly loaded, error                       |

## Decisions

- **Day geometry**: a day is a UTC day number (OLD `plannerDates`, nearest-midnight rule of PLANNER-76); a sprint spans `[start, finish + 1)`; x = (day − release start) × pxPerWeek / 7. Weekends keep their width: the axis is calendar, working days are only text ("8 wd", `core/sprints/workingDays`). Rejected: compressing weekends, because teams' working days differ.
- **Cadence key**: the ordered list of (start, finish) of a team's dated sprints in the release range; equal keys share a row. Teams whose sprints match only partly are separate cadences (rare; a row each is honest). Overlapping sprints of one team: the later one starts at the earlier one's end (spec edge case).
- **Placement**: an item's span is its iteration's dates from the iteration tree (so another team's sprint places it too, with the `sprint` badge); a Feature/Epic spans its children's day ranges in the lane. The "No sprint" line holds items in the release node itself or in an undated iteration.
- **Packing and arrows by days**: OLD first-fit and rails keep their rules with day intervals. A vertical rail runs in the inset gap at the source card's sprint boundary; cross-lane links are long (PLANNER-60), stubs at rest, so a hovered route may cross another lane's card: accepted. Arrow kind by dates (FR-009).
- **Virtualization**: OLD "columns in view ± 2" becomes the visible day range ± 14 days, in 7-day buckets; rows as OLD (240 px buckets).
- **Levels**: `core/planner/levels.ts` builds them from the first planner team's `backlogconfiguration` (portfolio levels by rank, types per level, category or `Custom.<guid>` id: API-PROCX-5), ignoring `backlogVisibilities`; types map to levels by that table, never by name. The parent chain is read through `System.Parent` (API-WI-3) up to the chosen levels; ancestors outside the release are read in the batch of parents. Rejected: fixed Epic and Feature levels (OLD), which breaks Basic and custom levels.
- **Team field**: ownership uses each team's own team field and values (API-TEAM-6) with `includeChildren`, so area path is the common case, not an assumption.
- **One project**: planner teams of another project than the connection's are left out with a quiet line.
- **Write path**: OLD `plannerWriter` on the gateway's PATCH with `test /rev` (API-WI-22 pattern); Feature and Epic dates are not written (FR-013).
- **Change log key**: the node path, or `range:<start>..<end>`.
- **Design gate**: the variant board (axis, lane lines, drop highlight) is drawn with `/ui-design` and approved before any of those three is coded; ports start at once.

## Data

```ts
type Release = { kind: "node"; path: string } | { kind: "range"; start: Day; end: Day };
type TeamSprint = {
  team: string;
  path: string;
  name: string;
  start: Day;
  end: Day;
  projected?: true;
};
type Cadence = { key: string; teams: string[]; sprints: CadenceSprint[] }; // names merged per 022
type Level = { id: string; name: string; rank: number; types: string[] };
type Levels = { requirement: Level; card?: Level; group?: Level; portfolio: Level[] }; // portfolio: for Options > Levels
type PlanItem = {
  id;
  rev;
  level: "group" | "card" | "requirement" | "bug";
  lane?: string;
  span?: [Day, Day];
  iterationPath;
  tone;
  effort?: number;
  parentId?;
  badges;
};
type DropTarget = { lane: string; sprint?: TeamSprint; refused?: string };
type ChangeGroup = {
  id;
  at;
  title;
  lines: { id; field; old; new; rev }[];
  state: "applied" | "partly" | "undone";
  error?;
};
```

## Messages

- Command `romeo-azdo.planner.open` (optional work item id: PLANNER-157 line when not on the board).
- Settings `romeo-azdo.planner.teams`, `.release`, `.lockAfterMinutes`, `.epicColours`, `.hideTitlePrefixes`, `.refreshOnReturn`.
- Webview → host: `ready`, `chooseRelease`, `refresh`, `setOptions`, `lock`/`unlock`, `drop {id, lane, day}`, `confirmMove`, `cancelMove`, `undo {group}`, `setEpicColour`, `openItem`. Host → webview: `plan`, `loading`, `pending`, `writeProgress`, `changes`, `lockState`, `error`.

## Checks

1. Scrum project with Team A and B (2 weeks, same dates) and Team C (3 weeks): two header rows; C's PBI spans its sprint.
2. A cross-cadence predecessor ending after its successor starts: red arrow, `late` badge.
3. Locked: no drag. Edit plan, drag C's PBI to its next sprint: dialog lists the Proposed Tasks; Iteration of the PBI and those Tasks changed in Azure DevOps.
4. Changes → Undo: back; change the PBI in the web UI first and Undo again: conflict line.
5. Drop over a gap or a projected sprint: refused with the reason, nothing written.
6. Basic (Epics → Issues, no group level), Agile and CMMI (no Bug cards) and the inherited project (Options > Levels: Initiatives → Epics) open with no error.
