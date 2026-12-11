# Implementation Plan: Shared capacity across teams

**Branch**: `045-shared-capacity` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

## Summary

Nothing new is stored: the Members capacity view reads the Team Sprint capacities 035 already reads and lets the lead edit each person's hours per activity per team sprint directly (drag between activities, wheel, exact-hours card, repeat on the same day with a modifier), with each day's total stacked by activity in the person's header against a daily target. Days-off ranges are merged across teams and cut per team sprint. Apply reads the edited Team Sprint capacities fresh, shows the exact edits, and on confirm writes one capacity PATCH per changed Team Sprint capacity and person, each re-read just before writing; one group in the planner's Changes, with Undo. Revised 2026-12-11: the split by demand, periods and proposals are removed (spec decision 8).

## Technical Context

Only what this feature adds to docs/architecture.md and to 035's plan:

- **Performance Goals** (FR-017): the screen uses `capacityStore`'s cached reads. Apply: the edited Team Sprint capacities and team days off read again, bypassing the cache, plus sprints beyond the release that a days-off range crosses. Writes: 1 re-read + 1 PATCH per changed Team Sprint capacity and person, 6 in flight (`CAPACITY_IN_FLIGHT`).
- **Scale/Scope**: 4 teams × 6 sprints × 30 people × 4 activities; day totals and diff over ~90 working days in one pass (< 10 ms). A drag or wheel step recomputes one person's day totals only (60 fps).

## Constitution Check

- I: activities from the Activity role's allowed values and the names on the Team Sprint capacities (035/FR-011), coloured by their order there; no activity or process name in code. `noProcessNames` covers `core/planner/people/`.
- II: a failed read shows the error, nothing is guessed; a sprint without dates or a projected one is not drawn and an edit left out is named.
- III: Apply only on confirm, the preview says what changes; no revision on capacity, so a re-read just before each write and skip on difference (FR-014); Undo with the same test. Not tied to the planner's Edit plan lock: capacity is not the plan, and the dialog is the explicit action.
- IV: Performance Goals.
- V: before the writes are coded (task 1), check on the test org and record in docs/azure-devops-api.md (FR-017): (a) PATCH `…/capacities/{identityId}` with `activities` replaces the list (API-TEAM-19 wrote one activity); (b) `capacityPerDay: 2.5` reads back 2.5; (c) `daysOff` in the PATCH replaces the person's days off in that sprint, and a range outside the sprint's dates is refused or clipped; (d) the answer for a user without permission to edit a team's capacity (403 expected); (e) past sprints' capacities read with the same shape; (f) whether the page-wide `PUT …/capacities` exists; not used either way: it would touch other people; (g) an activity at 0 h is kept and listed (taking part, FR-004); `activities: []` removes the entry, or the DELETE that does (leaving, FR-018); (h) a non-member's entry written and read (API-TEAM-21 (3) saw PATCH 200).
- VI: day totals, drag/wheel steps and their limits, repeat targets, days-off cutting and merging, and the diffs are pure (`memberEdits.ts`, `sharedDaysOff.ts`), tested with 035's recorded capacity answers, 032's four-process fixtures and a two-cadence case.
- IX UI: approved boards (2026-12-11) on the Capacity planner page.

**Gate**: passes.

## Project Structure

```text
src/core/planner/people/
  memberEdits.ts     # new (replaces sharedSplit.ts): day totals (FR-001, FR-020), edit steps and limits (FR-006–FR-008), repeat targets (FR-009), diff (FR-013)
  sharedOutOfDate.ts # removed (no split to be out of date)
  sharedDaysOff.ts   # new: merge across teams, one-team warnings (FR-011), cut ranges per team sprint (FR-012)
  participation.ts   # new: who takes part per team sprint, members not taking part, join/leave edits (FR-004, FR-018), work assigned outside (FR-019)
src/core/planner/undo.ts             # + capacity lines: old values back, same conflict test (FR-015)
src/azdo/endpoints/work.ts           # + updateMemberCapacity (PATCH …/capacities/{identityId})
src/store/capacityStore.ts           # + past sprints' capacities (kept a day); fresh read of one Team Sprint capacity
src/store/capacityWriter.ts          # new: Apply run: fresh reads, preview, writes with re-read, Changes group, undo
src/webview/plannerProtocol.ts       # + ChangeLine.capacity; messages below
src/views/plannerPanel.ts            # + message handling
src/webview/planner/                 # + Shared capacity screen and Apply dialog hosts in the Capacity planner
src/webview/components/
  SharedCapacity/                    # rework: day bars stacked by activity, team lanes with segmented bars, handles, wheel, card, repeat
  DaysOffCalendar/                   # days-off editor (built)
  CapacityApplyDialog/               # new: preview, up to date, left out, result with conflicts
  CapacityHeader/                    # + Apply…, "N items assigned outside"
  PeopleBoard/                       # + people count per team sprint header, with its popup (FR-018)
  PlanCardItem/                      # + "assigned outside" mark and Add action (FR-019)
docs/guide/people-and-capacity.md    # + "Shared people and days off" section
```

**Structure Decision**: the edit logic sits with 035's capacity logic; writes get their own writer because they are not work item writes (no rev, no plan lock), but reuse the planner's Changes log.

**UI**:

| Component / screen   | Path    | Reference                                                          | States                                                                                  |
| -------------------- | ------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| SharedCapacity       | new     | board "Members capacity" (2026-12-11)                              | reading, empty, error, edited, over, under, cut, hole, hover, drag, wheel, repeat, card |
| Days off             | new     | board "Members capacity · days off"                                | empty, ranges, adding, invalid range, beyond last sprint                                |
| CapacityApplyDialog  | new     | board "Apply members capacity"                                     | reading, preview, up to date, left out, writing, result, conflict, error                |
| People count + popup | variant | same board (team sprint header); `Popover`, `Avatar`, `PersonCard` | 0, some, outside-work mark, popup open, adding (this sprint / from here)                |
| Card outside mark    | variant | same board (warning mark), `PlanCardItem`                          | not a member, no capacity in sprint, added                                              |

Look for a table, number input, date range picker and dialog in `baby-ui`, then `shadcn`, then `spectrum-ui` before building any (CLAUDE.md); `MoveDialog` and `PeoplePicker` are the in-house candidates to reuse.

## Decisions

- **No settings** (owner decision 4): totals and days off are read, edits live in the webview until Apply; rejected a `sharedAvailability` setting, which could end up in a repository with people's holidays.
- **Taking part = an entry** (FR-004): the Team Sprint capacity itself says who works in that team's sprint, so focus and temporary cover need nothing stored; membership only offers people (FR-018). An entry at 0 h keeps the person in; rejected membership alone, which spreads everyone over every team.
- **Current sprint**: only the days from today count (as 035/FR-006 in Task hours); the value is written for the whole sprint (Azure DevOps keeps one per sprint).
- **One PATCH per person and Team Sprint capacity**: full activity list (edited ones replaced, others kept from the fresh read) and the person's days off in that sprint (read ones ± the range edits ± one-team copies).
- **Conflict test** without a revision: compare the person's activities and days off on the re-read with the preview's "old"; differ: skip, "changed in Azure DevOps meanwhile".
- **Changes**: `ChangeLine` gets `capacity?: { team, sprintId, sprintName, person, before, after }` (activities and days off) with `id: 0`, `rev: 0`; the panel shows "Ann · Team A · Sprint 7: Design 2 → 3". Rejected a separate log: Undo and the panel exist.
- **Work assigned outside** (FR-019): the card action adds the person (an empty bar to fill in). Computed from the assignees and entries already read.
- **Who is listed**: every person with capacity or membership in the planner teams.
- **Direct edits, not a split** (owner, 2026-12-11): Azure DevOps holds one value per team sprint, so a total per period split by demand drifted on every Apply when cadences differ; the lead now edits those values and sees the day totals. Rejected: a least-squares split keeping day totals (built, then dropped: values far from the demand after mid-sprint edits, and hard to predict).
- **Steps of 0.5 h**: drag, wheel and keys; a drag keeps the sprint's total and never removes an activity (min 0.5 h); the wheel and the card can reach 0.
- **Repeat = same step, not same value**, on the sprints covering the pointer's day (any dates); a drag reaches only sprints with both activities and stops at the first one reaching 0.5 h.
- **Wheel vs scroll**: a gesture edits only when it starts on an activity of a hovered bar; trackpad pinches (Ctrl+wheel, fractional deltas) are ignored; `preventDefault` stops zoom over bars only.
- **Header scale** fixed at 1.5 × the target, so the target line sits at the same height for everyone; rejected a per-person scale (one bad day flattens the rest).
- **Settings** `romeo-azdo.planner.dailyTarget` and `romeo-azdo.planner.repeatModifier`: project-wide, no personal data (decision 3).

## Data

```ts
type TeamSprintCapacity = {
  teamId: string;
  sprintId: string;
  people: Record<string, { activities: Record<string, number>; daysOff: DayRange[] }>;
}; // from capacityStore
type DayRange = { start: string; end: string }; // YYYY-MM-DD, end inclusive
type DayTotal = { day: string; byActivity: Record<string, number>; total: number; hole: boolean }; // activity "" = unassigned
type SharedEdits = {
  hours: Record<string, Record<string, Record<string, number>>>; // person → "teamId/sprintId" → activity → h/day (whole list for that sprint)
  daysOff: Record<string, DayRange[]>;
  join: { personId: string; teamId: string; fromSprintId: string; onlyThis: boolean }[];
  leave: { personId: string; teamId: string; fromSprintId: string }[];
}; // webview only
type CapacityDiff = {
  teamId: string;
  sprintId: string;
  personId: string;
  old: Person;
  new: Person;
  leftOut?: "noDates" | "projected" | "noSprint" | "forbidden";
};
```

## Messages

- host → webview `sharedData` `{ capacities, sprints, teamDaysOff, dailyTarget, repeatModifier }`.
- webview → host `applyShared` `{ edits: SharedEdits }`: fresh reads, answer `applyPreview` `{ diffs, leftOut }`.
- webview → host `confirmApply` / `cancelApply`; host → webview `applyResult` `{ written, conflicts, failed }`.
- Two settings (FR-021), sent with `sharedData` and on change.

## Checks

1. Scrum, Juan in A and B (same cadence): A · Sprint 1 card Development 4, Documentation 1; drag to 3 / 2; wheel Dev up: 3.5; header shows the stacked days; Apply writes exactly that; Apply again: Up to date; Undo restores.
2. Teams A (2 weeks) and C (3 weeks): the header adds, per day, the sprints covering it; a team day off lowers that day only.
3. Ctrl+wheel on Development with A, B, C overlapping the day, C without Development: A and B +0.5, C skipped; Ctrl+drag with a target at 0.5 h stops there. Setting the modifier to Alt: Ctrl+wheel no longer repeats.
4. Juan off Dec 22 – Jan 6 entered once: each crossed sprint of A and C lists its part; removing it removes all parts. A day off in Team A only: warned, copied by Apply.
5. Change Juan's Development on B's Capacity tab after the preview, confirm: B skipped as conflict, A written. Target 9 h: the line and the colours move; a 32 h day is cut with its total.
6. Juan in A's Sprint 2 only: B's Sprint 2 reads "1 person", its popup lists Juan under "Not taking part"; add "this sprint only": an empty bar in B's lane; Leave B from Sprint 4: entries gone. A Team B Task assigned to Rosa (no planner team): card marked, header counts it.
7. Agile, CMMI (Discipline), Basic and the inherited project with a custom activity: the view lists the process's activities in their colours (no Activity role: the unassigned activity only), Apply works.
