# Implementation Plan: Capacity breakdown

**Branch**: `045-shared-capacity` (owner's choice) | **Date**: 2026-12-13 | **Spec**: [spec.md](./spec.md)

## Summary

One pure breakdown module computes, for a person, team and sprint, every step from hours per day to units and work. The meter numbers come from it too, so the card and the meter cannot disagree (FR-006). `Availability` keeps the day counts and hours per day it already uses. The setting `daysOffInMeters` goes, and the meter always uses the reduced capacity and draws the rest hatched (US1). A new `CapacityBreakdownCard` shows the breakdown through the existing `HoverCardHost` (US2, US3). A pure summary text goes in the Capacity planner header (US4), and the Fixed ratio section of `CapacitySettings` is reworded (US5). No new reads.

## Technical Context

**Performance Goals**: zero added requests (FR-011). The breakdown is built on hover for one target, not for every meter.

**Scale/Scope**: up to ~10 teams × ~10 sprints × ~15 people per release; a piece covers at most a few team sprints.

## Constitution Check

- I Any process: activity names come from the Capacity page; no type, state or field of one process. Pass.
- II Unknown means silent: no hours, no velocity or a past sprint show a short reason, never a guessed number (spec Edge Cases). Pass.
- III Read first: no writes. Pass.
- IV Request budget: no request (FR-011). Pass.
- VI Pure logic: breakdown, piece parts, summary text and the ratio example in `src/core`, unit-tested. Pass.
- IX UI: card and header line are `[UI:new]`, and the Fixed ratio section is `[UI:variant]`. Both have a blocking design task. Pass once approved.

## Project Structure

```text
src/core/planner/people/availability.ts   # Availability gains `days` and `perDay` (Data)
src/core/planner/people/breakdown.ts      # new: capacityBreakdown, skillBreakdown + tests
src/core/planner/people/personMeter.ts    # uses breakdown; drops daysOffInMeters; `full` from the breakdown
src/core/planner/people/layout.ts         # personPieces also returns each piece's parts (FR-008)
src/core/planner/people/conversion.ts     # ratioSteps / velocitySteps (numbers of each step) + tests
src/core/planner/people/summary.ts        # new: capacitySummary(settings) text (FR-009) + tests
src/store/plannerStore.ts, src/extension.ts, src/vscode/settings.ts, src/webview/plannerProtocol.ts
                                           # remove daysOffInMeters plumbing; wire deps.openGuide
package.json, docs/guide/settings.md       # remove the setting
src/webview/components/CapacityBreakdownCard/  # new (after approval): .tsx, .module.css, README.md, .stories.tsx
src/webview/components/LoadMeter/          # meter as hover target (data-tip="capacity", data-key)
src/webview/components/SkillBar/, PeopleBoard/   # pass the key through
src/webview/components/HoverCardHost/      # accept the "capacity" target kind
src/webview/components/CapacitySettings/   # Fixed ratio wording, % field, example (after approval)
src/webview/planner/capacityBoard.ts       # keys per meter, card render, header summary
docs/guide/people-and-capacity.md          # "How capacity is counted" section (FR-012)
```

**Structure Decision**: all numbers live in `src/core/planner/people`, next to the code that makes them today. The webview only formats them.

**UI**:

| Component / screen                    | Path    | Reference                                                                                      | States                                                                                                                          |
| ------------------------------------- | ------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| CapacityBreakdownCard                 | new     | canvas board "Capacity breakdown card" (to draw); `HoverCardHost` surface, `LoadMeter` colours | person (Task hours, current sprint, velocity, ratio), skill bar, By person piece; no hours, no velocity, past, over; dark+light |
| Capacity planner header summary       | new     | same board, a second frame; the header as it is today                                          | each mode × conversion × activity setting; Off (hidden)                                                                         |
| CapacitySettings, Fixed ratio section | variant | canvas board "Capacity settings: Fixed ratio" (to draw); current `CapacitySettings` stories    | defaults, typed values, invalid (0, empty, >100 %)                                                                              |
| LoadMeter                             | variant | its own stories (look unchanged: always hatched when days off)                                 | with days off, no days off, past                                                                                                |

Before drawing the card, check `baby-ui`, then `shadcn`, then `spectrum-ui` for a hover card or description list to build it from (CLAUDE.md). The card sits on `HoverCardHost`'s surface and does not replace it.

## Decisions

- **Working days, without double counting**: `teamOff` = working days in the range (from today in the current sprint of Task hours) covered by a team day off. `ownOff` = working days covered by the person's own days off and not already team days off. So `sprint − teamOff − ownOff = worked` always holds as written in the card. Rejected counting each list on its own: the subtraction would not add up when they overlap.
- **Hatched part** (FR-002): `full = Σ perDay × (worked + ownOff)`: the hours without own days off. Team days off are never hatched, as today. Replaces today's ratio `without ÷ withOff`, which left out team days off and drifted by rounding.
- **One source of numbers** (FR-006): `personMeter` takes capacity from `capacityBreakdown`. Rounding stays at one decimal per activity line and on the total and units, exactly where `availabilityOf` and `personMeter` round today.
- **Old setting**: removed from the manifest. `vscode/settings.ts` stops reading it, so a stored value is ignored silently. No migration.
- **Hover target**: `HoverCardHost` gets a fourth target kind `data-tip="capacity"` with `data-key` (`person|team|sprint`, `skill|team|sprint|activity`, `piece|person|start`). `capacityBoard` keeps a map key → breakdown thunk, so the card is built only when shown. `LoadMeter` drops its own `title`/`aria-label` tip when it is a card target, and the card's text becomes the label. Rejected a second hover host: one card at a time is a rule of the host.
- **Drawer**: the drawer's person meters use the same `personMeter` model and key. The team-sum meter of a team header (the sum of lanes) is out of scope.
- **Skill bar** (FR-007): `skillBreakdown(team, sprint, activity)` lists the people with hours in it. The hours the bar is against: `perActivity` uses the skill's hours, `total` uses those people's total hours (as `barHours` today). Units come from `unitsIn`.
- **Pieces** (FR-008): `personPieces` returns, per piece, `parts: { sprint, team, days, share, capacity?, done, inProgress, notStarted }`. These are the numbers it already multiplies, so the card sum equals the piece.
- **Fixed ratio wording** (FR-010): the % field shows `focus × 100` and is valid from 1 to 100. Save stores `focus = % ÷ 100`. Example: `6 h/day × 10 days = 60 h → 60 ÷ h = d days → d × u × p % = units`, from a pure `ratioSteps(hours, conversion)` that the card uses too. Rejected storing the percent: it would break existing settings.
- **Guide link**: `openGuide` (already in the protocol, sent by `CapacitySettingsDialog`) is wired in the host. It opens `<repository>/blob/main/docs/guide/people-and-capacity.md#<anchor>` with `env.openExternal`. The repository URL is read from the extension's own `package.json`, never written in code. Anchor: `how-capacity-is-counted`.
- **Summary text** (FR-009): one line from `capacitySummary({ mode, conversion, activityCapacity })`, for example "PBI estimates · velocity share (last 3 sprints) · days off counted · activity hours are a guide". The Fixed ratio form is "fixed ratio (8 h = 1 unit at 70 %)".

## Data

```ts
// availability.ts
export interface DayCount {
  sprint: number; // working days in the range (from `fromToday` when set)
  teamOff: number;
  ownOff: number; // not already team days off
  worked: number; // sprint − teamOff − ownOff
  fromToday?: Day;
}
// Availability gains: days?: DayCount; perDay?: Record<string, number>  (absent in old fixtures: the card shows totals only)

// breakdown.ts
export interface CapacityBreakdown {
  person: string;
  team: string;
  sprint: string;
  days?: DayCount;
  activities: { activity: string; perDay: number; hours: number }[];
  total?: number;
  full?: number; // hours
  rule: "total" | "perActivity";
  overIn: string[];
  units?:
    | { kind: "velocity"; velocity: number; teamHours: number; value: number }
    | {
        kind: "ratio";
        hoursPerDay: number;
        days: number;
        unitsPerDay: number;
        percent: number;
        value: number;
      }
    | { kind: "none"; reason: "noVelocity" | "noTeamHours" };
  work: { done: number; inProgress: number; notStarted: number; notEstimated: number };
  past?: boolean;
}
```

## Messages

- Setting removed: `romeo-azdo.planner.daysOffInMeters`. Removed from the protocol and the config listener.
- `openGuide { anchor }`: existing message, now handled by the host.

## Checks

1. Task hours, a person with own and team days off: the card's lines multiply out to the meter's number, and the hatched part equals perDay × own days off.
2. Current sprint: the card says "from today" and the days match the sprint header's "n of m days left" minus days off.
3. PBI estimates, Velocity share then Fixed ratio (8, 1, 70): the units on the card match the meter. The dialog example reads 60 h → 7.5 days → 5.3 units.
4. By person, a piece covered by two team sprints: the card's parts add up to the piece.
5. Skill bar under `total` and under `perActivity`: the card's "against" hours follow the setting.
6. Header summary follows mode, conversion and activity setting. Its link opens the guide section. Run on the four test projects.
