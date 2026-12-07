# Implementation Plan: Release planner, part 4 (People and capacity)

**Branch**: `035-people-capacity` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

## Summary

Port OLD (= `vscode-azdo-workitems`) `capacity.ts`, `estimates.ts`, `plannerPeople.ts`, `plannerCandidates.ts`, `plannerPeopleLayout.ts`, `plannerMeter.ts`, `plannerDrawer.ts` and the components `PeopleBoard`, `LoadMeter`, `CapacityDrawer`, `EstimateCard`, with FE/BE, days per point and title rules replaced by the two project-wide modes and activity skills of the spec. Pure capacity logic in `src/core/planner/people/`; one new store reads the release's Capacity pages, Tasks (Task hours) and velocity history (PBI estimates); assignments and estimates are two new plan kinds of 032's `plannerWriter`. A Teams | People switch in the toolbar; the drawer docks under the Teams board; Capacity settings is a dialog of the planner webview.

## Technical Context

Only what this feature adds to docs/architecture.md and to 032's plan:

- **Performance Goals** (FR-023): no mode set: nothing more than 034 (SC-006). With a mode, while People or the drawer is shown: 2 requests per team and sprint from the current one to the release's end (Capacity page, team days off; kept 1 hour, 6 in flight, as `daysOffStore`); the Activity allowed values once per project (kept with the process). Task hours: 1 WIQL per team + ⌈Tasks/200⌉ batches. Velocity share: 1 WIQL per team + ⌈PBIs/200⌉ batches, kept until the next sprint starts (past sprints cannot change much; Refresh clears it). Settings screen: tags or the area tree, 1 request, only when that source is shown. Assign or estimate: 1 fresh read + 1 PATCH per item.
- **Scale/Scope**: 4 teams × 6 sprints × 10 people, 300 PBIs, 1,500 Tasks; meters for all cells computed in one pass (< 20 ms).

## Constitution Check

- I: no activity, tag, area, field or title value in code; the estimate field is the Effort role or the user's override; Activity and RemainingWork from roles (002/FR-007); states by category only. `noProcessNames` covers `core/planner/people/`.
- II: no mode, no Capacity data, no velocity, a removed source field: load only, italic, no "over", never a false warning (spec edge cases).
- III: assign and estimate only while unlocked, always asked, `test /rev` from a fresh read; undo resolves against a fresh read (032/FR-014).
- IV: Performance Goals; reads only for the visible layout and only for the mode's needs.
- V: not verified yet, checked by T001 of implement on the five projects and written to docs/azure-devops-api.md before the reads are coded: (a) Capacity pages and team days off of **future** sprints (API-TEAM-19 was the current one); (b) a WIQL of Tasks `IN GROUP 'Microsoft.TaskCategory'` under team areas in a list of sprints, with Remaining Work and Activity in the batch; (c) a WIQL of requirement-level items in Completed states in past sprints; (d) the Activity field's allowed values on the task type, including a custom activity (inherited project); (e) the area tree (`classificationnodes/areas`); (f) writing `System.AssignedTo` by sign-in name with `test /rev`, and removing it.
- VI: availability, both loads, conversion, skills and map, free room, ranking, People layout and drawer rows are pure, tested on 032's four-process fixtures plus recorded Capacity answers.
- IX UI: see UI; the new and variant rows wait for a canvas board and the owner's approval (blocking design task).

**Gate**: passes.

## Project Structure

```text
src/core/planner/people/
  settings.ts       # read and clean romeo-azdo.planner.capacity (FR-005), defaults (FR-009)
  availability.ts   # FR-006: hours per person, team, sprint, activity; days off (OLD capacity.ts)
  load.ts           # FR-007, FR-008: Task-hours and PBI-estimate loads, meter parts by category (FR-004)
  conversion.ts     # FR-009: velocity share, fixed ratio
  skills.ts         # FR-011–FR-013: people's activities, PBI skill source + map, skill bars
  candidates.ts     # FR-010, FR-019: free room, ranking (OLD plannerCandidates.ts)
  layout.ts         # FR-001–FR-003: sections, skill groups, lanes, pools, cell order (OLD plannerPeopleLayout.ts)
  drawer.ts         # FR-018: rows per mode, header numbers (OLD plannerDrawer.ts)
  assign.ts         # FR-015: who can drop where, the dialog lines, planned ops
  reads.ts          # FR-023: which capacity reads a mode and layout need (built in chat A)
src/core/planner/undo.ts, writes.ts  # + assign and estimate
src/azdo/endpoints/work.ts           # (exists) teamCapacity, teamDaysOff; + areas tree
src/store/capacityStore.ts    # Capacity pages and days off per team and sprint, Tasks, velocity; cache, feature `planner`
src/store/processStore.ts     # + Activity allowed values (API-PROCX-26)
src/store/plannerStore.ts     # + mode-driven reads, members of the planner teams (API-PPL-1), rebuild on settings change
src/store/plannerWriter.ts    # + plan kinds "assign" and "estimate"
src/views/plannerPanel.ts     # messages; Assign to… QuickPick; settings writes; a second instance is the Capacity planner
src/views/plannerPanelHost.ts # + createCapacityPlannerPanel (viewType romeo-azdo.capacityPlanner, opens Beside)
package.json                  # setting romeo-azdo.planner.capacity, daysOffInMeters; command planner.assignTo (webview/context)
src/webview/contextMenu.ts    # + data-vscode-context for Assign to…
src/webview/planner/          # App: `view` teams | capacity from the page's boot data; People board, drawer host, assign drag, settings dialog
src/webview/components/
  PeopleBoard/ LoadMeter/ CapacityDrawer/ EstimateCard/   # ports
  SkillBar/                   # variant: activity / skill bar
  CapacitySettings/           # new
  PlannerToolbar/ PlannerOptions/ PlanCardItem/ MoveDialog/   # + Capacity planner button, options, warning mark and estimate click, assign lines
  CapacityHeader/             # Capacity planner header: By team | By person, mode + Settings…, warnings
docs/guide/people-and-capacity.md  # new, written from guide-notes.md (last implement chat)
docs/guide/release-planner.md, settings.md  # + a link section; the two settings
```

**Structure Decision**: a `people/` folder keeps capacity apart from 032–034's move logic, so OLD's tests port into one place; one store for every capacity read so the cache and budget sit together; writes stay on 032's single path.

**UI**:

| Component / screen                      | Path    | Reference                                  | States                                                                                                                                                           |
| --------------------------------------- | ------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PeopleBoard (lanes, pools, +N more)     | port    | OLD `PeopleBoard`                          | loading, empty release, no mode, open rows, hidden people                                                                                                        |
| LoadMeter                               | port    | OLD `LoadMeter`                            | under, over, no capacity (italic), days off, days off in meters                                                                                                  |
| LoadMeter in hours                      | variant | canvas board "035 People" (to draw)        | Task hours: under, over, current sprint from today                                                                                                               |
| Team sections, skill group header + bar | variant | canvas board "035 People"                  | ok, short, no capacity (0), No skill + Open Capacity page                                                                                                        |
| PlanCardItem warning mark               | variant | canvas board "035 People"                  | no capacity in skill                                                                                                                                             |
| CapacityDrawer                          | variant | OLD `CapacityDrawer` + canvas "035 Drawer" | loading; PBI: rows, selected PBI ranked, +N preview, over only; Task: skill rows open/closed; folded                                                             |
| EstimateCard                            | port    | OLD `EstimateCard`                         | empty, editing, invalid, writing                                                                                                                                 |
| CapacitySettings                        | new     | canvas board "035 Settings"                | no mode, Task hours, PBI estimates (velocity, ratio), map with unmapped count, values loading, values read failed, source missing, Task hours disabled (no role) |
| Capacity planner header, PlannerOptions | variant | canvas board "035 People"                  | By team, By person, Off, warnings; Release planner toolbar button                                                                                                |
| MoveDialog assign lines                 | port    | OLD drop-on-person dialog                  | moves, started, capacity line, refused                                                                                                                           |

Assign to… is a native QuickPick (no design).

## Decisions

- **Settings key**: `romeo-azdo.planner.capacity` is `{ "<org>/<project>": { mode, estimateField?, conversion, checkPersonActivities, skillRules: [{ source, value, activity? }] } }` (no mode = Off; owner decision 8: rules project-wide, replacing chat A's per-team `teams` map), application scope as the other planner settings; the dialog writes it, hand edits rebuild the model with no request (FR-005). Rejected: workspace settings (a planner is per connection, not per folder).
- **Identity**: match Capacity members, team members and `System.AssignedTo` by identity id, then sign-in name (API-TEAM-19, API-PPL-1). People known only by an assignment (not members, no capacity) get a lane with load only.
- **Sprints read**: Capacity from the team's current sprint to the release's last; past and projected sprints are not read (load only), as OLD decided.
- **Velocity**: estimate totals of the team's Completed-category PBIs whose iteration is one of the team's last N past sprints, by their current iteration (no history read); rejected the revision history (one request per item).
- **Task hours "from today"** (FR-006): working days from today (inclusive) to the sprint's finish, as the Capacity page does; other sprints are whole.
- **Unassigned activity** (`name: null`): counts in the person's total, never in a skill bar.
- **Drawer rows in Task hours**: activity rows per team, ordered by allowed values; opening a row lists its people's meters (same `LoadMeter`).
- **Assign to…**: `data-vscode-context` on cards (`plannerCard`, `planEditing`, `pbiMode`) and a `webview/context` entry; the host shows a QuickPick ranked by `candidates.ts`, search over the planner teams' members. Picked cards: one dialog for all.
- **Assign write**: one PATCH per item `[test /rev, replace|remove /fields/System.AssignedTo]` plus the iteration when the People drop changes sprint; Tasks untouched. Undo: the old identity (or none) on a fresh read.
- **Estimate write**: `[test /rev, add /fields/<estimate field>]`; an empty value removes it.
- **Values for a rule**: field picklist values (API-PROCX-26), tags (API-WI-13), area tree, or the pattern's captures over the loaded PBIs: read only while a rule of that source is edited.
- **By person** (owner decision 7): `people/layout.ts` builds both groupings from the same cells; option `grouping` kept.
- **Level name** (owner decision 9): labels take the requirement level's type name from the process (032/FR-006), never "PBI".
- **Links**: Task hours → learn.microsoft.com capacity docs; disabled reason → our guide's "Why is Task hours unavailable?" (T025).

- **Capacity planner panel** (owner decision 10): a second `PlannerPanel` on the same `PlannerStore` and writer (one plan, one Changes list, one Undo), its own lock and viewType, the same webview bundle booted with `view: "capacity"`; the store reads while either panel is shown (visible = OR); capacity reads while the Capacity planner or the drawer is shown. Card menus' `when` cover both webviewIds. Rejected: a Teams | People switch (OLD), since managers want both side by side.
- **Guide**: [guide-notes.md](guide-notes.md) holds the explanations and examples agreed while specifying; tasks.md ends with a task of the last implement chat that writes the guide from it (its first lines say how), correcting the notes where the build differs.

## Data

```ts
type CapacityMode = "taskHours" | "pbiEstimates";
type Conversion =
  | { kind: "velocity"; sprints: number }
  | { kind: "ratio"; unitsPerDay: number; focus: number; hoursPerDay: number };
type SkillRule = {
  source: "tag" | "tagPrefix" | "area" | "field" | "title";
  field?: string;
  value: string; // tag, prefix, area path, field value or pattern
  activity?: string; // none: the value (or capture) names it
};
type Availability = {
  person: string;
  team: string;
  sprint: string;
  hours: Record<string, number> /* activity ("" unassigned) */;
  daysOff: DayRange[];
};
type Meter = {
  done: number;
  inProgress: number;
  notStarted: number;
  capacity?: number;
  over: boolean;
  notEstimated: number;
  unit: "h" | "";
};
type Candidate = {
  person: string;
  team: string;
  skillMatch: boolean;
  free?: number;
  preview?: number;
};
// ChangeLine gains `assign?: { from?: string; to?: string }` and `estimate?: { from?: number; to?: number }`.
```

## Messages

- Webview → host: `openCapacityPlanner`, `grouping {team|person}`, `capacityNeeded {visible}`, `assignDrop {ids, person?, sprint?}`, `assignWrite`, `estimateWrite {id, value}`, `capacitySettings {value}`, `skillValues {source, field?}`, `openCapacityPage {team, sprint}`.
- Host → webview: `capacity {availability, loads, velocity, activities}` (with `plan`), `skillValues {source, values}`, `writeProgress`/`writeResult` as 032.
- Command: `romeo-azdo.planner.assignTo` (webview/context only). Settings: `romeo-azdo.planner.capacity` (with `hiddenPeople`, FR-022), `romeo-azdo.planner.daysOffInMeters`. Kept options: `layout`, `grouping`, `drawer`, drawer height/sort/folded/overOnly.

## Checks

1. Seed: Scrum and the inherited project get Capacity pages with Development, Design and a custom activity, 6 h/day, team and own days off over the release's sprints.
2. Task hours: a member's current-sprint meter equals the Capacity page's numbers for them (SC-001); an activity nobody has is red against 0h.
3. PBI estimates, fixed ratio 1: drop a PBI of Ann on Bo's lane next sprint: dialog "Ann → Bo" with Bo's capacity; assignee and sprint written; Undo restores both.
4. PBI estimates, velocity 3: Team C's meters follow its velocity; a team with no past sprint says "No velocity yet".
5. Drawer: select an unassigned Design PBI: ranked rows with "+3", drop on a row assigns it; switch to Task hours: skill rows, no ranking, no assign anywhere.
6. Basic, Agile, CMMI (Discipline) and the inherited project: modes, skills and assign work the same; no mode set reads nothing more (request log).
