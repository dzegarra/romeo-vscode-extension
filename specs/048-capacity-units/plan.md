# Implementation Plan: Capacity units

**Branch**: `045-shared-capacity` (owner's choice) | **Date**: 2026-12-13 | **Spec**: [spec.md](./spec.md)

## Summary

`ProjectCapacity` gains `timeUnit`, `estimateUnit` and `dailyTarget`, cleaned like the rest (FR-009). One pure helper, `unitsOf(settings, estimateFieldName)`, resolves the labels every view uses: time short/long ("h"/"hours" or "d"/"days"), estimate short/plural, the step (0.5 or 0.1) and the daily target. Everything that hard-codes "h", "units" or 0.5 today takes these labels instead. The global `planner.dailyTarget` goes. `CapacitySettings` gains the fields after the canvas round (US4). No values are converted and no request is added.

## Technical Context

**Performance Goals**: one added request, `wit/fields` once per project and session (spec, Requests).

**Scale/Scope**: as 047; labels are resolved once per board build.

## Constitution Check

- I Any process: the estimate default reads the field's name (`StoryPoints` → points), matched on "point" in any field of any process; no type, state or field is named in code. Pass.
- II Unknown means silent: a missing or bad setting reads as its default; nothing guessed. Pass.
- III Read first: writes only the local setting, through the existing Save of Capacity settings. Pass.
- IV Request budget: one read of the project's fields per project and session, cached; a failure is silent. Pass.
- VI Pure logic: settings cleaning, `unitsOf`, the step, the summary and breakdown wording in `src/core`, unit-tested. Pass.
- IX UI: `CapacitySettings` is `[UI:variant]` with a blocking design task; the other components only change their text (no layout change), covered by new stories. Pass once approved.

## Project Structure

```text
src/core/planner/people/settings.ts       # TimeUnit, EstimateUnit, dailyTarget in ProjectCapacity; cleaning; drop SharedSettings.dailyTarget
src/core/planner/people/units.ts          # new: unitsOf(), defaultEstimateUnit(fieldName) + tests
src/core/planner/people/conversion.ts     # ratio: hoursPerDay = 1 when timeUnit is days (FR-003)
src/core/planner/people/summary.ts        # labels instead of "h" and "unit(s)"
src/core/planner/people/load.ts           # `unit: "h" | ""` → the resolved short label (string)
src/core/planner/people/memberEdits.ts    # STEP and MIN from the time unit (FR-007), passed in, not a const
src/store/plannerStore.ts, src/store/sharedCapacity.ts, src/extension.ts, src/vscode/settings.ts,
src/webview/plannerProtocol.ts            # carry units and the per-project target; drop planner.dailyTarget plumbing
src/webview/planner/capacityBoard.ts, sharedBoard.ts   # use the labels and the step
src/webview/components/LoadMeter/         # unit is any short label; stories: "d", "pts"
src/webview/components/CapacityBreakdownCard/parts.tsx  # labels; Fixed ratio line in days; stories
src/webview/components/SharedCapacity/    # readout and steps from props (model.ts readout text); stories: days project
src/webview/components/CapacitySettings/  # new fields (after approval); stories
package.json                              # remove planner.dailyTarget; planner.capacity description
docs/guide/people-and-capacity.md, docs/guide/settings.md
```

**Structure Decision**: one `units.ts` beside the settings, so the board, the Members view and the cards read the same labels and cannot disagree.

**UI**:

| Component / screen    | Path    | Reference                                    | States                                                                                 |
| --------------------- | ------- | -------------------------------------------- | -------------------------------------------------------------------------------------- |
| CapacitySettings      | variant | canvas board (to draw, approval before code) | Task hours in hours / days; PBI with default names / typed names; target typed / empty |
| LoadMeter             | text    | its current stories                          | "d", "pts"                                                                             |
| CapacityBreakdownCard | text    | its current stories (047)                    | Task hours in days; Fixed ratio in days; velocity with named unit                      |
| SharedCapacity        | text    | its current stories (045)                    | days project: target 1 d, readout "+0.1 d/day"                                         |

## Decisions

- Labels resolved in one pure function, passed down as strings: rejected a unit enum in each component because the wording (h/hours, pts/story points) would be spelled in many places.
- Days are shown, not converted (spec FR-002): Azure DevOps holds the numbers in the team's unit already.
- Fixed ratio in days uses 1 at read time; the stored `hoursPerDay` stays (FR-003): a switch back to hours keeps the manager's value.
- `estimateUnit` stored only when typed; the default is computed from the field in use (`estimateField` or the role's field), so changing the field changes the default (US4).
- Estimate default matches "point" in the field's name (the reference's last segment, as the screen already shows it): rejected a list of known fields (constitution I).
- Daily target per project, `planner.dailyTarget` removed, no migration (clarification). The value stored is in the project's time unit; a time-unit switch leaves a typed target as typed (US4).
- Members view step and minimum come from the time unit (0.5 / 0.1); a drag still snaps to the step; the readout text takes the step and label.
- Name limits 20 / 6 characters, cut on clean (FR-009).
- US5 (added later): the conversion command writes capacity through `CapacityWriter.confirm` (fresh test, Undo) and Remaining Work by PATCH with `test /rev` as `estimate` Change lines, so `planUndo` restores them; two groups, because a group with capacity lines is undone by the capacity writer only. No webview: quick picks, a modal and a read-only Markdown preview.

## Data

```ts
export type TimeUnit = "hours" | "days";
export interface EstimateUnit {
  plural: string;
  short?: string;
} // short empty → plural
export interface ProjectCapacity {
  // … as today
  timeUnit?: TimeUnit; // none: hours
  estimateUnit?: EstimateUnit; // none: default from the estimate field
  dailyTarget?: number; // none: 8 (hours) / 1 (days)
}
export interface CapacityUnits {
  time: { short: "h" | "d"; long: "hours" | "days"; step: 0.5 | 0.1 };
  estimate: { short: string; plural: string };
  dailyTarget: number;
}
```

## Messages

- Setting `romeo-azdo.planner.dailyTarget`: removed.
- Setting `romeo-azdo.planner.capacity[project]`: gains `timeUnit`, `estimateUnit`, `dailyTarget` (description updated).
- The planner's board and Members messages carry `CapacityUnits` instead of `dailyTarget` and the bare `unit`.

## Checks

1. A Task hours project with no new settings looks as before (all "h", target 8 h).
2. Set the time unit to days in Capacity settings: meters, cards, summary and Members view show "d"; the target line sits at 1 d; a wheel notch is ±0.1 d/day.
3. PBI estimates on the Scrum test project: meters show "pts", cards "story points"… after typing them; defaults "points"/"pts" on Story Points and "units" on Effort.
4. Fixed ratio with days: no "hours in a working day" field; the card reads "… d × 1 pts × 70 % = … story points".
5. A stale `planner.dailyTarget` in settings.json is ignored.
