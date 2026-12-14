# Implementation Plan: Team iterations

**Branch**: `050-team-iterations` | **Date**: 2026-12-14 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/050-team-iterations/spec.md`

## Summary

Stop leaving the release node out of the teams' sprints (FR-001, FR-002), place items by their owner team's sprints first (FR-003), and let the capacity code take the new sprint as it is (FR-004). A team with a nested selection (FR-005) is given no sprints at build time and reported in a new notice entry (FR-006); having no sprints is what refuses its writes (FR-007), with a clearer refusal text on its lane and a skip in the conversion command.

## Technical Context

Shared stack: docs/architecture.md. Nothing added.

**Performance Goals**: no new request kind (FR-009). One more Capacity page and team days off read per team that selected its release node.

**Scale/Scope**: up to ~10 planner teams, one release node each at most.

## Constitution Check

- I Any process: paths and dates only; no type, state or field names. Pass.
- II Unknown means silent: an undated node stays undated (no sprint, no error). The nested error is a true configuration fact, shown only for what the planner loads. Pass.
- III Writes: no new write; refusals only. Pass.
- IV Request budget: FR-009. Pass.
- V Verified facts: four facts unverified (spec Assumptions); T001 checks them before code relies on them.
- VI Pure logic: the nesting check and placement in `src/core/planner`, tested with the planner fixture.
- IX UI: one variant (below), canvas design and owner approval before its code.

## Project Structure

```text
src/
├── core/planner/
│   ├── release.ts           # sprintsInRelease keeps the node itself; nestedSelections(team, sprints)
│   ├── items.ts             # placementOf: owner's own sprint first, then the release-node exclusion
│   ├── cadences.ts          # teamOverlaps skips ancestor/descendant pairs (FR-008)
│   ├── drop.ts, multiMove.ts# refusal text for a nested team's lane
│   └── plannerFixture.ts    # a release-node team and a nested team
├── store/
│   ├── plannerStore.ts      # drop a nested team's sprints at build; `nested` on the plan; velocity window in the check
│   └── capacityUnitConvert.ts # skip a nested team, listed with the reason
├── webview/
│   ├── plannerProtocol.ts   # `nested?: NestedSelection[]` beside `overlaps`
│   ├── components/SprintOverlapNotice/ # error-level entries
│   └── planner/App.tsx, CapacityPlanner.tsx # pass `nested`
```

**Structure Decision**: the rule lives next to `sprintsInRelease` because it reads the same team sprints; the store applies it once, so every view and write path sees a nested team as "no sprints" without its own check.

**UI**:

| Component / screen  | Path    | Reference                                                      | States                                            |
| ------------------- | ------- | -------------------------------------------------------------- | ------------------------------------------------- |
| SprintOverlapNotice | variant | the approved notice (046) + a canvas board for the error level | nested only, nested + overlaps, two teams; folded |

## Decisions

- **Release node as a sprint**: `sprintsInRelease` drops `!samePath(s.path, release.path)`; the menu (`releaseNodes`) keeps "strictly below" so leaf sprints are not listed (spec edge case). Rejected: a per-team flag, because the team's own selection already says it.
- **Placement order (FR-003)**: in `placementOf`, look up the owner's sprint before the release-node exclusion; the exclusion then only applies to teams that did not select the node. Rejected: removing the exclusion, because Platform items parked on `MVP R3` would become release-long `sprint`-badged cards.
- **Nested teams get no sprints**: the store replaces a nested team's sprints with `[]` after the check, before the model, the capacity base and the cadences are built. Drops then find no sprint, Assign to… offers none and Members capacity has no bars (FR-007). Rejected: a check in each write path, because there are five of them and one would be missed.
- **Refusal text**: `dropTarget` and `checkGroupDrop` take an optional `nested` reason per lane and use it instead of "There is no sprint there."
- **Check window (FR-005)**: the team's sprints in the release plus `lastPastSprints(…, velocitySprints)`; a pair is nested when one path `pathIsUnder` the other and they differ. Only pairs inside that set count.
- **Overlap notice (FR-008)**: `teamOverlaps` runs on the sprints left after the nested teams are emptied, so nested pairs never reach it; sibling overlaps are unchanged.
- **Conversion command**: applies the same check over each ticked team's current and future sprints; a nested team is left out of the reads and shown in the dialog's skipped list.
- **Dependency badges and velocity**: no change (spec Clarifications).

## Data

```ts
/** A team whose selected iterations nest (FR-005); `outer` holds `inner`. */
export interface NestedSelection {
  team: string;
  outer: string; // full path
  inner: string; // full path; the first one found under `outer`
}
export function nestedSelections(team: string, sprints: readonly TeamSprint[]): NestedSelection[];
```

## Messages

- `PlannerPlan.nested?: NestedSelection[]`, next to `overlaps` (both views).

## Checks

1. On the test organization, give a team its release node as a team iteration (dated) and capacity there: both planners show it as one sprint, with its items and meters.
2. Another team's PBI on that node stays in "No sprint".
3. Assign one of that team's PBIs to a person: the preview shows no iteration move.
4. Select a node and its child for one team: its lanes show the error, drops on it are refused with the reason, other teams are unchanged.
5. Run the hours/days conversion with that team ticked: it is listed as skipped.
6. Repeat 1–2 on the four process projects.
