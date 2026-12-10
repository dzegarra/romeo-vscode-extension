# Implementation Plan: Shared capacity across teams

**Branch**: `045-shared-capacity` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

## Summary

Nothing new is stored: the Shared capacity screen derives each person's total per activity and their days off from the Team Sprint capacities 035 already reads (plus each team's last 3 past sprints when a total must be proposed). A pure module splits each total per working day among the person's teams by demand (035's Task-hours or estimate load per activity), averages per team sprint, cuts days-off ranges per team sprint, and diffs the result against Azure DevOps. Apply reads the affected Team Sprint capacities fresh, shows a preview, and on confirm writes one capacity PATCH per changed Team Sprint capacity and person, each re-read just before writing; one group in the planner's Changes, with Undo.

## Technical Context

Only what this feature adds to docs/architecture.md and to 035's plan:

- **Performance Goals** (FR-016): the screen uses `capacityStore`'s cached reads; past sprints: 1 capacity read per team and sprint (3 per team), kept a day, only when a proposal is needed. Apply: the affected Team Sprint capacities and team days off read again, bypassing the cache, plus sprints beyond the release that a days-off range crosses. Writes: 1 re-read + 1 PATCH per changed Team Sprint capacity and person, 6 in flight (`CAPACITY_IN_FLIGHT`). The marker: no request.
- **Scale/Scope**: 4 teams × 6 sprints × 30 people × 4 activities; totals, split and diff over ~90 working days in one pass (< 10 ms).

## Constitution Check

- I: activities from the Activity role's allowed values and the names on the Team Sprint capacities (035/FR-011); demand by field roles and 035's skill rules; no activity or process name in code. `noProcessNames` covers `core/planner/people/`.
- II: Off or a failed read: no marker, no demand (equal split, said so); no past capacity: no proposal; a sprint without dates or a projected one is left out and named.
- III: Apply only on confirm, the preview says what changes; no revision on capacity, so a re-read just before each write and skip on difference (FR-012); Undo with the same test. Not tied to the planner's Edit plan lock: capacity is not the plan, and the dialog is the explicit action.
- IV: Performance Goals.
- V: before the writes are coded (task 1), check on the test org and record in docs/azure-devops-api.md (FR-017): (a) PATCH `…/capacities/{identityId}` with `activities` replaces the list (API-TEAM-19 wrote one activity); (b) `capacityPerDay: 2.5` reads back 2.5; (c) `daysOff` in the PATCH replaces the person's days off in that sprint, and a range outside the sprint's dates is refused or clipped; (d) the answer for a user without permission to edit a team's capacity (403 expected); (e) past sprints' capacities read with the same shape; (f) whether the page-wide `PUT …/capacities` exists; not used either way: it would touch other people.
- VI: totals, proposals, activity teams, split, days-off cutting and merging, and the diffs are pure (`sharedSplit.ts`, `sharedDaysOff.ts`), tested with 035's recorded capacity answers, 032's four-process fixtures and a two-cadence case.
- IX UI: see UI; the two new screens wait for a canvas board and the owner's approval.

**Gate**: passes.

## Project Structure

```text
src/core/planner/people/
  sharedSplit.ts     # new: totals (FR-001), proposals (FR-002), activity teams (FR-004), demand (FR-005), split (FR-006, FR-007), diff (FR-011, FR-014)
  sharedDaysOff.ts   # new: merge across teams, one-team warnings (FR-009), cut ranges per team sprint (FR-010)
src/core/planner/undo.ts             # + capacity lines: old values back, same conflict test (FR-013)
src/azdo/endpoints/work.ts           # + updateMemberCapacity (PATCH …/capacities/{identityId})
src/store/capacityStore.ts           # + past sprints' capacities (kept a day); fresh read of one Team Sprint capacity
src/store/capacityWriter.ts          # new: Apply run: fresh reads, preview, writes with re-read, Changes group, undo
src/webview/plannerProtocol.ts       # + ChangeLine.capacity; messages below
src/views/plannerPanel.ts            # + message handling
src/webview/planner/                 # + Shared capacity screen and Apply dialog hosts in the Capacity planner
src/webview/components/
  SharedCapacity/                    # new: people × activities with team parts, proposals, days-off ranges, warnings
  DaysOffRanges/                     # new: list and editor of date ranges (if no library piece fits)
  CapacityApplyDialog/               # new: preview, up to date, left out, result with conflicts
  CapacityHeader/                    # + Shared capacity button, Apply…, out-of-date marker
docs/guide/people-and-capacity.md    # + "Shared people and days off" section
```

**Structure Decision**: the split sits with 035's capacity logic; writes get their own writer because they are not work item writes (no rev, no plan lock), but reuse the planner's Changes log.

**UI**:

| Component / screen    | Path    | Reference                                       | States                                                         |
| --------------------- | ------- | ----------------------------------------------- | -------------------------------------------------------------- |
| SharedCapacity        | new     | canvas board "045 Shared capacity" (to draw)    | reading, empty, error, proposed, edited, range total, warning  |
| DaysOffRanges         | new     | same board                                      | empty, ranges, adding, invalid range, beyond last sprint       |
| CapacityApplyDialog   | new     | canvas board "045 Apply" (to draw)              | reading, preview, up to date, left out, writing, result, error |
| CapacityHeader marker | variant | 035 board "Capacity planner · By team" (header) | hidden, out of date, Off (hidden)                              |

Look for a table, number input, date range picker and dialog in `baby-ui`, then `shadcn`, then `spectrum-ui` before building any (CLAUDE.md); `MoveDialog` and `PeoplePicker` are the in-house candidates to reuse.

## Decisions

- **No settings** (owner decision 4): totals and days off are read, edits live in the webview until Apply; rejected a `sharedAvailability` setting, which could end up in a repository with people's holidays.
- **Proposal = average of the last 3 past sprints' daily totals** per activity (FR-002), like 035's velocity default; rejected the previous sprint only, which a holiday or a one-off makes noisy.
- **Edit applies from today to the release's end**: one number per person and activity, as people's availability rarely changes per sprint (days off carry the variation); a total that varies shows as a range and is replaced by the edit. Rejected a sprint-by-sprint grid: cadences differ per team, so there is no single sprint column.
- **Split per day, then average per sprint** (FR-006, FR-007): handles different cadences and team days off with one rule; rejected splitting per sprint, which breaks when two teams' sprints overlap partly.
- **Demand spread evenly over its sprint**: Remaining Work has no dates; rejected weighting by Task dates (most Tasks have none).
- **Current sprint**: only the days from today count (as 035/FR-006 in Task hours); the value is written for the whole sprint (Azure DevOps keeps one per sprint).
- **Rounding**: one decimal per Team Sprint capacity; the daily sum may differ from the total by < 0.1 h per team (SC-003).
- **One PATCH per person and Team Sprint capacity**: full activity list (split ones replaced, others kept from the fresh read) and the person's days off in that sprint (read ones ± the range edits ± one-team copies).
- **Conflict test** without a revision: compare the person's activities and days off on the re-read with the preview's "old"; differ: skip, "changed in Azure DevOps meanwhile".
- **Changes**: `ChangeLine` gets `capacity?: { team, sprintId, sprintName, person, before, after }` (activities and days off) with `id: 0`, `rev: 0`; the panel shows "Ann · Team A · Sprint 7: Design 2 → 3". Rejected a separate log: Undo and the panel exist.
- **Who is listed**: every person with capacity or membership in the planner teams; people in one team have no split but use the totals and days-off editor.

## Data

```ts
type TeamSprintCapacity = {
  teamId: string;
  sprintId: string;
  people: Record<string, { activities: Record<string, number>; daysOff: DayRange[] }>;
}; // from capacityStore
type DayRange = { start: string; end: string }; // YYYY-MM-DD, end inclusive
type PersonTotals = {
  personId: string;
  activity: string;
  byDay: Record<string, { total: number; parts: Record<string, number>; proposed: boolean }>;
};
type SharedEdits = {
  totals: Record<string, Record<string, number>>;
  addTeams: Record<string, Record<string, string[]>>;
  daysOff: Record<string, DayRange[]>;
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

- webview → host `sharedNeeded`: past sprints' capacities when a proposal is needed; host → webview `sharedData` `{ capacities, pastCapacities, demand, sprints, teamDaysOff }`.
- webview → host `applyShared` `{ edits: SharedEdits }`: fresh reads, answer `applyPreview` `{ diffs, leftOut, demandKind }`.
- webview → host `confirmApply` / `cancelApply`; host → webview `applyResult` `{ written, conflicts, failed }`.
- host → webview `sharedOutOfDate` `{ count }` with each capacity build (FR-014).
- No new setting.

## Checks

1. Scrum, Ann in Teams A, B, C with Design 2 each, Task hours, Design demand 30/10/20: preview 3/1/2; the Capacity tabs show it; Undo restores 2/2/2.
2. Teams A (2 weeks) and C (3 weeks): Ann's daily sums keep her total on every working day (within 0.1); a team day off of A gives that day to C.
3. Ann off Dec 22 – Jan 6 entered once: each crossed sprint of A and C lists its part; one range on the row; removing it removes all parts. A day off in Team A only: warned, copied by Apply.
4. Change Ann's Design on B's Capacity tab in the web UI after the preview, confirm: B skipped as conflict, A and C written.
5. No capacity in the next sprint, 6 h in the last ones: 6 proposed and applied. Move Design Tasks from A to B: header marker. Capacity Off: no marker, equal split.
6. Agile, CMMI (Discipline), Basic and the inherited project with a custom activity: the screen lists the process's activities (no Activity role: the unassigned activity only), Apply works.
