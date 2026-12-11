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
- V: before the writes are coded (task 1), check on the test org and record in docs/azure-devops-api.md (FR-017): (a) PATCH `…/capacities/{identityId}` with `activities` replaces the list (API-TEAM-19 wrote one activity); (b) `capacityPerDay: 2.5` reads back 2.5; (c) `daysOff` in the PATCH replaces the person's days off in that sprint, and a range outside the sprint's dates is refused or clipped; (d) the answer for a user without permission to edit a team's capacity (403 expected); (e) past sprints' capacities read with the same shape; (f) whether the page-wide `PUT …/capacities` exists; not used either way: it would touch other people; (g) an activity at 0 h is kept and listed (taking part, FR-004); `activities: []` removes the entry, or the DELETE that does (leaving, FR-018); (h) a non-member's entry written and read (API-TEAM-21 (3) saw PATCH 200).
- VI: totals and periods, proposals, per-person demand, split, days-off cutting and merging, and the diffs are pure (`sharedSplit.ts`, `sharedDaysOff.ts`), tested with 035's recorded capacity answers, 032's four-process fixtures and a two-cadence case.
- IX UI: see UI; the two new screens wait for a canvas board and the owner's approval.

**Gate**: passes.

## Project Structure

```text
src/core/planner/people/
  sharedSplit.ts     # new: totals and periods (FR-001), proposals (FR-002), period edits (FR-003), teams by membership (FR-004), per-person demand (FR-005), split (FR-006, FR-007), diff (FR-011, FR-014)
  sharedDaysOff.ts   # new: merge across teams, one-team warnings (FR-009), cut ranges per team sprint (FR-010)
  participation.ts   # new: who takes part per team sprint, members not taking part, join/leave edits (FR-004, FR-018), work assigned outside (FR-019)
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
  CapacityHeader/                    # + Shared capacity button, Apply…, out-of-date marker, "N items assigned outside"
  PeopleBoard/                       # + people count per team sprint header, with its popup (FR-018)
  PlanCardItem/                      # + "assigned outside" mark and Add action (FR-019)
docs/guide/people-and-capacity.md    # + "Shared people and days off" section
```

**Structure Decision**: the split sits with 035's capacity logic; writes get their own writer because they are not work item writes (no rev, no plan lock), but reuse the planner's Changes log.

**UI**:

| Component / screen    | Path    | Reference                                                          | States                                                                      |
| --------------------- | ------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| SharedCapacity        | new     | canvas board "Members capacity" (proposal B)                       | reading, empty, error, proposed, edited, periods, half-time period, warning |
| DaysOffRanges         | new     | same board                                                         | empty, ranges, adding, invalid range, beyond last sprint                    |
| CapacityApplyDialog   | new     | canvas board "045 Apply" (to draw)                                 | reading, preview, up to date, left out, writing, result, error              |
| CapacityHeader marker | variant | 035 board "Capacity planner · By team" (header)                    | hidden, out of date, Off (hidden)                                           |
| People count + popup  | variant | same board (team sprint header); `Popover`, `Avatar`, `PersonCard` | 0, some, outside-work mark, popup open, adding (this sprint / from here)    |
| Card outside mark     | variant | same board (warning mark), `PlanCardItem`                          | not a member, no capacity in sprint, added                                  |

Look for a table, number input, date range picker and dialog in `baby-ui`, then `shadcn`, then `spectrum-ui` before building any (CLAUDE.md); `MoveDialog` and `PeoplePicker` are the in-house candidates to reuse.

## Decisions

- **No settings** (owner decision 4): totals and days off are read, edits live in the webview until Apply; rejected a `sharedAvailability` setting, which could end up in a repository with people's holidays.
- **Proposal** (FR-002): the period before carries on (a new release's Sprint 3 takes Sprint 2's totals); with nothing in the release, the average of the last 3 past sprints, like 035's velocity default; rejected the previous past sprint only, which a holiday makes noisy.
- **Periods, not sprints** (FR-001, FR-003): a person's totals are date ranges, read by merging equal consecutive days; rejected a sprint-by-sprint grid: cadences differ per team, so there is no single sprint column. Periods start on a sprint start of one of the person's teams (owner); with mixed cadences, another team's sprint crossing that start gets the average of its days, the only thing Azure DevOps can hold.
- **Taking part = an entry** (FR-004): the Team Sprint capacity itself says who works in that team's sprint, so focus and temporary cover need nothing stored; membership only offers people (FR-018) and seeds the first proposal. An entry at 0 h keeps the person in (a split can give 0); rejected membership alone, which spreads everyone over every team.
- **Per-person demand** (FR-005): own assigned work + an even part of the team's unassigned work, so assigning Juan more in Team A moves his hours there; rejected the team's total demand, which gives every shared person the same split. Needs 035's loads per assignee, already computed for the meters.
- **Split per day, then average per sprint** (FR-006, FR-007): handles different cadences and team days off with one rule; rejected splitting per sprint, which breaks when two teams' sprints overlap partly.
- **Demand spread evenly over its sprint**: Remaining Work has no dates; rejected weighting by Task dates (most Tasks have none).
- **Current sprint**: only the days from today count (as 035/FR-006 in Task hours); the value is written for the whole sprint (Azure DevOps keeps one per sprint).
- **Rounding**: one decimal per Team Sprint capacity; the daily sum may differ from the total by < 0.1 h per team (SC-003).
- **One PATCH per person and Team Sprint capacity**: full activity list (split ones replaced, others kept from the fresh read) and the person's days off in that sprint (read ones ± the range edits ± one-team copies).
- **Conflict test** without a revision: compare the person's activities and days off on the re-read with the preview's "old"; differ: skip, "changed in Azure DevOps meanwhile".
- **Changes**: `ChangeLine` gets `capacity?: { team, sprintId, sprintName, person, before, after }` (activities and days off) with `id: 0`, `rev: 0`; the panel shows "Ann · Team A · Sprint 7: Design 2 → 3". Rejected a separate log: Undo and the panel exist.
- **Work assigned outside** (FR-019): counted in no one's demand rather than as the team's unassigned work, which would hand members hours for work someone else does; the card action adds the person, after which it is their demand. Computed from the assignees and entries already read.
- **Who is listed**: every person with capacity or membership in the planner teams; people in one team have no split but use the periods and days-off editors.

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
type Period = DayRange & { hours: Record<string, number>; proposed?: boolean }; // activity ("" = unassigned) → h/day
type SharedEdits = {
  periods: Record<string, Period[]>; // person → periods replacing theirs from today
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

- webview → host `sharedNeeded`: past sprints' capacities when a proposal is needed; host → webview `sharedData` `{ capacities, pastCapacities, demand, sprints, teamDaysOff }`.
- webview → host `applyShared` `{ edits: SharedEdits }`: fresh reads, answer `applyPreview` `{ diffs, leftOut, demandKind }`.
- webview → host `confirmApply` / `cancelApply`; host → webview `applyResult` `{ written, conflicts, failed }`.
- host → webview `sharedOutOfDate` `{ count }` with each capacity build (FR-014).
- No new setting.

## Checks

1. Scrum, new release, Juan and Pedro members of A and B, nothing on the Capacity tabs: Development 8 each, Apply: 4/4 everywhere. Assign Juan 30 h in A and 10 h in B in Sprint 1: marker; Apply: Juan 6/2, Pedro 4/4; Undo restores Juan's 4/4.
2. Teams A (2 weeks) and C (3 weeks): daily sums keep each total on every working day (within 0.1); a team day off of A gives that day to C.
3. Pedro at 50% Mar 1 – May 31: sprints inside get his split of 4; the sprint crossing Mar 1 gets its days' average; the row lists three periods.
4. Juan off Dec 22 – Jan 6 entered once: each crossed sprint of A and C lists its part; removing it removes all parts. A day off in Team A only: warned, copied by Apply.
5. Change Juan's Development on B's Capacity tab after the preview, confirm: B skipped as conflict, A written. Sprint 3 empty: Sprint 2's totals proposed. Capacity Off: no marker, equal split.
6. Juan in A's Sprint 2 only: B's Sprint 2 reads "1 person", its popup lists Juan under "Not taking part"; add "this sprint only": Apply gives B a share there only; Leave B from Sprint 4: entries gone, hours to A. A Team B Task assigned to Rosa (no planner team): card marked, header counts it, no one's demand changes.
7. Agile, CMMI (Discipline), Basic and the inherited project with a custom activity: the screen lists the process's activities (no Activity role: the unassigned activity only), Apply works.
