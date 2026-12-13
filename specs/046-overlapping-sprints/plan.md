# Implementation Plan: Overlapping sprints

**Branch**: `045-shared-capacity` (owner's choice) | **Date**: 2026-12-11 | **Spec**: [spec.md](./spec.md)

## Summary

Three small changes over data already read: (US1) a stable order and winner in `teamSprintsInOrder`, and capacity matched by full path; (US2) one pure helper that gives each sprint in view the shortest unique path end, used by the Timeline axis, the Planner cadences and lanes, and the Capacity texts; (US3) a pure overlap finder whose result travels in the plan snapshot to one warning in the Planner and Capacity pages (new UI, design first).

## Technical Context

**Performance Goals**: zero added requests (FR-010); the helpers are O(n log n) over a release's sprints (tens).

**Scale/Scope**: up to ~10 planner teams × ~10 sprints per release; the Timeline's chosen sprints.

## Constitution Check

- I Any process: paths and names only; nothing process-specific. Pass.
- II Unknown means silent: undated sprints never take part in an overlap (FR-009). Pass.
- III Read first: no write (FR-008). Pass.
- IV Request budget: no request (FR-010). Pass.
- VI Pure logic: ordering, labels and overlaps in `src/core`, unit-tested; the four test projects in the manual checks. Pass.
- IX UI: the warning is `[UI:new]` with a blocking design task; label changes reuse approved components. Pass once the design is approved.

## Project Structure

```text
src/core/sprints/sprintLabels.ts        # new: uniqueSprintLabels (FR-004) + tests
src/core/planner/cadences.ts            # teamSprintsInOrder tie-break (FR-001/002); teamOverlaps (FR-007); labels into CadenceSprint
src/core/planner/model.ts               # lane sprints carry their label; overlaps of the planner teams in the release
src/core/planner/people/personMeter.ts  # match by full path (FR-003); callers in extension.ts, assignMenu.ts, capacityBoard.ts
src/core/timeline/sprintMerge.ts        # tooltip names from member labels (FR-006)
src/core/timeline/axis.ts, viewModel.ts # AxisIteration gets `path`; brackets labelled with uniqueSprintLabels
src/webview/plannerProtocol.ts          # PlanSnapshot.overlaps
src/webview/components/SprintOverlapNotice/   # new (after approval): .tsx, .module.css, README.md, .stories.tsx
src/webview/planner/*                   # show the notice in the Planner and the Capacity view
```

**Structure Decision**: the label helper sits in `src/core/sprints` (shared by the Timeline and the Planner, next to `paths.ts`); overlap finding sits next to the ordering it explains, in `cadences.ts`.

**UI**:

| Component / screen                                 | Path                | Reference                                                         | States                                                                       |
| -------------------------------------------------- | ------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| SprintOverlapNotice                                | new                 | canvas board "Sprint overlap warning" (to draw); Banner as a base | one overlap, several in two teams, partial, long paths, folded; dark + light |
| TimelineAxis, PlannerAxis                          | variant (text only) | their own stories                                                 | add "colliding names" story                                                  |
| Capacity bars, CapacityApplyDialog, ChangeLogPanel | text only           | their own stories                                                 | none new                                                                     |

The label rows need no canvas round: the look is unchanged, only the text. The notice is blocked on `/ui-design` and the owner's approval.

## Decisions

- **Winner**: sort by start, finish, then `path.toLowerCase()` with a plain `<` compare (not `localeCompare`, whose result depends on the locale); the trimming loop stays as it is. Rejected "keep the one with more items": it changes with the data and needs reads.
- **Capacity match**: `personMeter` takes the sprint's `path` and compares `samePath(a.sprint, path)` (`Availability.sprint` is already the iteration path read); `sameSprint` by leaf name goes. Rejected keeping a leaf fallback: it is the bug (US1 scenario 4).
- **Labels**: `uniqueSprintLabels(sprints: {path; name}[]): Map<string, string>` keyed by lower-cased path. Group by lower-cased leaf; for a group with ≥ 2 distinct paths, grow each path's suffix one segment at a time until no other path of the group ends the same; join with " / ". Same path twice is one sprint (US2 scenario 3).
- **Set "in view"** (FR-005): Timeline: the dated, chosen iterations of the axis. Planner/Capacity: every planner team's sprints in the release (before trimming, so a dropped duplicate still makes its twin's label unique and the warning and labels agree). Computed once per snapshot in the host and carried on the sprints, so the webview never recomputes.
- **Merged brackets**: `MergeSprint` gets an optional `label`; `names` = members' `label ?? name`; `mergedLabel` still works on leaf names, so "Sprint 6" stays the bracket text (FR-006).
- **Overlaps**: `teamOverlaps(team, sprints)` walks the FR-001 order and reports each sprint whose start is on or before the kept end before it: `{ team, kept: path, others: path[], from: Day, to: Day, kind: "same" | "partial" | "inside" }`; equal-dated runs fold into one entry with all paths. Only the planner teams in the release (FR-009).
- **Fold state**: page state for the session (webview state), keyed by the overlaps' text: plans reloaded after a write keep it; the reader's Refresh or other overlaps show the notice again (FR-008). Rejected a setting: it would hide a real problem for good.

## Data

```ts
// src/core/planner/cadences.ts
export interface SprintOverlap {
  team: string;
  kind: "same" | "partial" | "inside";
  /** Shown in full (first by FR-001). */
  kept: string;
  /** Trimmed or dropped, full paths. */
  others: string[];
  from: Day; // inclusive
  to: Day; // inclusive
}
// CadenceSprint.names → the FR-004 labels of the members; TeamSprint gains optional `label`.
// PlanSnapshot gains `overlaps?: SprintOverlap[]` (absent when none).
// AxisIteration and IterationChoice gain `path`.
```

## Checks

1. Test org, Scrum: give one team two iterations with the same dates under different parents; open the Planner: one notice naming both paths, the same sprint kept over five refreshes.
2. Make the dates overlap by two days: the notice says partial, the later sprint starts the day after the earlier ends.
3. Enter capacity in both sprints for one person: each bar in Capacity shows its own hours.
4. Two teams following "R1\Sprint 6" and "R2\Sprint 6" with different dates: the Timeline shows "R1 / Sprint 6" and "R2 / Sprint 6"; same dates: one bracket "Sprint 6", tooltip listing both.
5. Fix the dates in Azure Boards and refresh: no notice, plain names.
6. Repeat 1 and 4 on Basic, Agile and CMMI.
