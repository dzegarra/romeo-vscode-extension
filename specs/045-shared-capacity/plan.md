# Implementation Plan: Shared capacity across teams

**Branch**: `045-shared-capacity` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

## Summary

A shared person's hours per activity are kept once per project in `romeo-azdo.planner.capacity` (`sharedAvailability`). A pure module splits them per working day among the person's planner teams by demand (035's Task-hours or estimate load per activity), then averages per team sprint. Apply reads the affected Capacity pages fresh, shows a preview, and on confirm writes one capacity PATCH per changed page and person, each re-read just before writing; one group in the planner's Changes, with Undo. The Capacity planner header gets the Shared availability button, Apply and the out-of-date marker.

## Technical Context

Only what this feature adds to docs/architecture.md and to 035's plan:

- **Performance Goals** (FR-012): the screen reads nothing (members from 032). Apply: 2 reads per team sprint in range, bypassing the 1-hour cache of `capacityStore`; demand from the reads 035 already makes for the mode. Writes: 1 re-read + 1 PATCH per changed page and person, 6 in flight (`CAPACITY_IN_FLIGHT`). The marker: no request.
- **Scale/Scope**: 4 teams × 6 sprints × 10 shared people × 4 activities; the split over ~90 working days in one pass (< 10 ms).

## Constitution Check

- I: activities from the Activity role's allowed values (035/FR-011); demand by field roles and 035's skill rules; no activity or process name in code. `noProcessNames` covers `core/planner/people/`.
- II: Off or a failed read: no marker, no demand (equal split shown as such); a sprint without dates or a projected one is left out and named, never guessed.
- III: Apply only on confirm, the preview says what changes; no revision on capacity pages, so a re-read just before each write and skip on difference (FR-008); Undo with the same test. Not tied to the planner's Edit plan lock: capacity is not the plan, and the dialog is the explicit action.
- IV: Performance Goals.
- V: before the writes are coded (task 1), check on the test org and record in docs/azure-devops-api.md (FR-013): (a) PATCH `…/capacities/{identityId}` with `activities` replaces the list (API-TEAM-19 only wrote one activity); (b) `capacityPerDay: 2.5` reads back 2.5; (c) the answer for a user without permission to edit a team's capacity (403 expected); (d) `activities: []` and `daysOff: []` empty the person's page; (e) whether the batch endpoint `PUT …/capacities` (replace the whole page) exists; not used if it does: it would overwrite other people.
- VI: split, page values, preview diff and marker diff are pure (`sharedSplit.ts`), tested with 035's recorded capacity answers and 032's four-process fixtures, plus a two-cadence case.
- IX UI: see UI; the two new screens wait for a canvas board and the owner's approval.

**Gate**: passes.

## Project Structure

```text
src/core/planner/people/
  settings.ts        # + sharedAvailability: clean, defaults (FR-001)
  sharedSplit.ts     # new: demand per team sprint and activity (FR-003), per-day split (FR-004), page values (FR-005), diff vs pages (FR-007, FR-010)
src/core/planner/undo.ts             # + capacity lines: old values back, same conflict test (FR-009)
src/azdo/endpoints/work.ts           # + updateMemberCapacity (PATCH …/capacities/{identityId})
src/store/capacityStore.ts           # + fresh read of a page (no cache) for Apply and the pre-write check
src/store/capacityWriter.ts          # new: Apply run: fresh reads, preview, writes with re-read, Changes group, undo
src/webview/plannerProtocol.ts       # + ChangeLine.capacity; messages below
src/views/plannerPanel.ts            # + message handling; settings write of sharedAvailability
src/webview/planner/                 # + Shared availability screen and Apply dialog hosts in the Capacity planner
src/webview/components/
  SharedAvailability/                # new: people × activities table, team limits, days off
  CapacityApplyDialog/               # new: preview, up to date, left out, result with conflicts
  CapacityHeader/                    # + Shared availability button, Apply…, out-of-date marker
docs/guide/people-and-capacity.md    # + "Shared people" section
```

**Structure Decision**: the split sits with 035's capacity logic; writes get their own writer because they are not work item writes (no rev, no plan lock), but reuse the planner's Changes log.

**UI**:

| Component / screen    | Path    | Reference                                        | States                                                         |
| --------------------- | ------- | ------------------------------------------------ | -------------------------------------------------------------- |
| SharedAvailability    | new     | canvas board "045 Shared availability" (to draw) | empty, people listed, editing, invalid hours, saving           |
| CapacityApplyDialog   | new     | canvas board "045 Apply" (to draw)               | reading, preview, up to date, left out, writing, result, error |
| CapacityHeader marker | variant | 035 board "Capacity planner · By team" (header)  | hidden, out of date, Off (hidden)                              |

Look for a table, number input, date range picker and dialog in `baby-ui`, then `shadcn`, then `spectrum-ui` before building any (CLAUDE.md); `MoveDialog` and `PeoplePicker` are the in-house candidates to reuse.

## Decisions

- **Split per day, then average per sprint** (FR-004, FR-005): handles different cadences and team days off with one rule; rejected splitting per sprint, which breaks when sprints of two teams overlap partly.
- **Demand spread evenly over its sprint**: Remaining Work has no dates; rejected weighting by Task dates (most Tasks have none).
- **Current sprint**: only the days from today count, as 035/FR-006 does in Task hours, and the value is written for the whole sprint (Azure DevOps keeps one value per sprint); past days of the sprint lose nothing that matters.
- **Rounding**: one decimal per page; the per-day sum may differ from the shared hours by < 0.1 h per team (SC-002). Rejected largest-remainder rounding: not worth it at this size.
- **One PATCH per person and page**, full activity list (shared replaced, others kept from the fresh read) and the person's shared days off in the sprint; rejected the page-wide replace (FR-013 (e)), which would touch other people.
- **Conflict test** without a revision: compare the person's activities and days off on the re-read with the preview's "old"; differ: skip, line in the result "changed in Azure DevOps meanwhile".
- **Changes**: `ChangeLine` gets `capacity?: { team, sprintId, sprintName, person, before, after }` (before/after: activities and days off) with `id: 0`, `rev: 0`; the Changes panel shows "Ann · Team A · Sprint 7: Design 0 → 2.5". Rejected a separate log: Undo and the panel already exist.
- **Demand in Off**: none; the equal split is still useful, and the preview says "equal split (capacity Off)".
- **Who appears on the screen**: people already in `sharedAvailability`, plus "Add person…" over the planner teams' members; nobody is shared by default.
- **Shared availability is per user** (user settings, like the rest of `planner.capacity`); rejected storing it in Azure DevOps (no place for it without an extension data service).

## Data

```ts
type SharedPerson = {
  id: string; // identity id (API-TEAM-19)
  uniqueName: string;
  hours: Record<string, number>; // activity name ("" = unassigned) → hours per day
  teams?: Record<string, string[]>; // activity → team ids it is limited to
  daysOff: { start: string; end: string }[]; // YYYY-MM-DD, end inclusive
};
// ProjectCapacity += sharedAvailability: SharedPerson[]
type PageValue = {
  teamId: string;
  sprintId: string;
  personId: string;
  activities: Record<string, number>;
  daysOff: { start: string; end: string }[];
};
type PageDiff = {
  page: PageValue;
  old: PageValue | undefined;
  leftOut?: "noDates" | "projected" | "forbidden";
};
```

## Messages

- webview → host `sharedAvailability` `{ people: SharedPerson[] }`: write the setting.
- webview → host `applyShared`: fresh reads, answer `applyPreview` `{ diffs, leftOut, demandKind }`.
- webview → host `confirmApply` / `cancelApply`; host → webview `applyResult` `{ written, conflicts, failed }`.
- host → webview `sharedOutOfDate` `{ count }` with each capacity build (FR-010).
- Setting: `romeo-azdo.planner.capacity` gains `sharedAvailability` (package.json schema).

## Checks

1. Scrum, Ann in Teams A, B, C, Design 6 h, Task hours, Design demand 30/10/20: preview 3/1/2; web UI pages show it; Undo restores.
2. Teams A (2 weeks) and C (3 weeks): Ann's daily sums equal 6 on every working day (within 0.1); a team day off of A gives that day to C.
3. Ann's 2 days off once: on both teams' pages; a day off on A's page not in the list shows as removed in the preview.
4. Change Ann's Design on B's page in the web UI after the preview, confirm: B skipped as conflict, A and C written.
5. Move Design Tasks from A to B: header marker appears; Apply lists the new split. Capacity Off: no marker, equal split.
6. Agile, CMMI (Discipline), Basic and the inherited project with a custom activity: screen lists the process's activities (a process with no Activity role: the unassigned activity only, 035 edge case), Apply works.
