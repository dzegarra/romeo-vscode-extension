# Feature Specification: Shared capacity across teams

**Feature Branch**: `045-shared-capacity`

**Created**: 2026-12-10

**Status**: Draft (revised 2026-12-11: direct editing per team sprint)

**Input**: Owner, 2026-12-10: "There's no easy way to define the capacity each person has per activity per Sprint. I have to open the Capacity tab of each Sprint of each Team. Many of my developers are in several teams, so I have to work out how many hours a day to give each team based on what each Sprint has planned. Our UI developers are shared between 4 teams, not reserved per team; they work on whatever needs doing. I'd like to set their availability per Activity across all teams, not per team." Azure DevOps keeps capacity per team and sprint only (API-TEAM-19, API-TEAM-21).

Builds on [035](../035-people-capacity/spec.md): the Capacity planner panel (035/FR-001), the capacity modes (035/FR-005), the capacity reads (035/FR-023); and on 032's planner teams, release, Changes and Undo (032/FR-014).

**Team Sprint capacity**: what the Capacity tab of one team's sprint holds in Azure Boards: per person, capacity per day per activity and own days off; and the team's days off. 4 teams × 4 sprints = 16 Team Sprint capacities.

Owner decisions of 2026-12-10, kept: (1) edits are **written to the Team Sprint capacities** after a preview and a confirmation; (2) one Apply covers the **current and future sprints of the planner's release**, for every planner team; (3) **nothing about people is kept in the extension's settings** (they may be committed to a repository and shared): hours and days off are read from the Team Sprint capacities and written back there; (4) days off are **read across teams**, a day off found in some of a person's teams only is warned about and copied to the others; (5) days off are **entered as date ranges**, whatever sprints they cross; (6) a person **takes part** in a team's sprint only when it has an entry for them; members with no entry are shown and added with a click; (7) work **assigned outside** a team sprint's people is marked.

Revised 2026-12-11, after testing: a person's total typed per period and split among their teams by demand cannot be held by Azure DevOps when the teams' sprint dates differ (one value per team sprint), so every Apply rewrote many values and they drifted. (8) The lead **edits the stored values directly**: hours per day per activity of each team sprint, on the person's lanes; Apply writes exactly what was typed. No split, demand, periods or proposals. (9) The person's header shows each day's **total stacked by activity** against a **daily target** (a setting, default 8 h, the same for everyone), so the lead keeps the days right by playing with the numbers. (10) A change can be **repeated on the person's other teams' sprints covering the same day** while a modifier key is held.

Revised 2026-12-12: (11) a person's hours per activity are a guide, not a limit (people are paid for their time, not per activity). Setting `romeo-azdo.planner.activityCapacity` (`total`, the default, or `perActivity`) replaces 035's per-project option "Check each person's activities" (FR-022).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Edit a person's hours per team sprint, with the day totals in sight (Priority: P1)

In the Capacity planner, the lead opens the **Members capacity** view (third value of the view switch, By team | By person | Members capacity). Each person has a header row of day bars (their total per working day, stacked by activity colour, against the target line) and one lane per team, where each team sprint is a bar split into its activities ("Dev 3 · Des 1"). The lead drags the boundary between two activities, scrolls the wheel on an activity, or opens the exact-hours card; the header bars follow at once. **Apply** lists the exact edits ("Juan · Team A · Sprint 1: Development 3 → 3.5"); on confirm they are written and read back.

**Why this priority**: it removes the per-team, per-sprint trips to the Capacity tab, and the values written are the ones seen, so nothing drifts.

**Independent Test**: test org, Scrum: Juan in Teams A and B (same cadence). Open A's Sprint 1 card: Development 4, Documentation 1, Save; drag the boundary to Dev 3 · Doc 2; wheel up once on Dev: 3.5. The header shows 3.5 + 2 + B's hours on each day of Sprint 1. Apply writes A · Sprint 1: Development 3.5, Documentation 2, nothing else; Apply again: "Up to date"; Undo restores the old values.

**Acceptance Scenarios**:

1. **Given** a bar with Design 1.5 and Development 2.5, **When** the lead drags their boundary right, **Then** Design grows and Development shrinks by 0.5 h steps, the sprint's total stays 4, and the drag stops when either would go below 0.5 h (a drag never removes an activity).
2. **Given** the pointer on Development, **When** the wheel turns up or down, **Then** Development changes by 0.5 h per notch and the sprint's total with it, never below 0.5 h; Delete removes it.
3. **Given** a day whose total is above the target, under it, or above 1.5 × the target, **Then** its bar shows the excess in red, the gap to the line in amber, or is cut at the top with its total written above it.
4. **Given** a Team Sprint capacity changed in the web UI after the preview was built, **When** the lead confirms, **Then** it is not written and the result names it as a conflict; the others are written.
5. **Given** nothing edited, or edits back to the values read, **Then** the preview says "Up to date" and Confirm is off.
6. **Given** a past sprint, **Then** its bar is read-only (lock; its card opens read-only, the wheel scrolls the page).

---

### User Story 2 - The same change in every team on that day (Priority: P1)

Many projects keep their teams' sprints aligned. Holding the modifier key (Ctrl by default) while scrolling or dragging on an activity repeats the same step on that activity in the person's other team sprints covering the day under the pointer.

**Why this priority**: setting the same capacity team by team is the annoyance the feature removes.

**Independent Test**: Juan in A, B and C, Development in A and B, not in C: Ctrl over A's Development highlights A and B, C dimmed "no Development", readout "Development +0.5 h/day · 2 sprints"; one Ctrl+wheel notch: both +0.5.

**Acceptance Scenarios**:

1. **Given** Ctrl+drag of the Design | Development boundary, **Then** only sprints with both activities follow, and the drag stops when any of them would go below 0.5 h.
2. **Given** a past sprint or a team the user cannot write, **Then** it is skipped and marked.

---

### User Story 3 - Days off as date ranges, once for all teams (Priority: P1)

Each person's days off are shown merged across their teams and sprints. The lead adds, changes or removes a range (Ann off Dec 22 – Jan 6) once; the extension cuts it into each team sprint it crosses and writes it to every team of the person, after the same preview and confirmation.

**Why this priority**: today a 2-week holiday across 2 sprints in 4 teams is 8 entries in the web UI.

**Independent Test**: Teams A (2 weeks) and C (3 weeks): add Ann off Dec 22 – Jan 6, crossing a sprint end in both: after Apply, A's two sprints and C's two sprints each list their part; the row shows one range; remove it: all four parts go.

**Acceptance Scenarios**:

1. **Given** Ann's day off on Dec 15 is in Team A only, **Then** her row warns "Dec 15 only in Team A" and the next Apply copies it to her other teams (listed in the preview).
2. **Given** a range reaching beyond the last existing sprint of a team, **Then** the part beyond is not written and the preview says "Team C has no sprint after Jan 2 yet".

---

### User Story 4 - Who takes part in each team sprint (Priority: P2)

Not every member works in every team's sprint. Each team sprint's header (By team) shows a count of the people taking part ("5 people"); hovering it opens a popup with their avatars and names, then the team's members not taking part, each with an add button (this sprint only, or from this sprint on). Work planned for someone who takes no part in that team sprint, member or not, is marked.

**Why this priority**: hours only count where the person really works, and Azure DevOps lets work be assigned to anyone.

**Independent Test**: Juan and Pedro members of A and B; Juan has an entry in A's Sprint 2 only: B's Sprint 2 reads "1 person"; its popup lists Juan under "Not taking part"; add, "This sprint only": Juan gets an empty bar in B's Sprint 2 lane, to fill in. Assign a Team B Task to Rosa, member of no planner team: the card is marked "Rosa is not a member of Team B" and the header counts it.

**Acceptance Scenarios**:

1. **Given** Juan, member of B, has 10 h assigned in B's Sprint 3 but no entry there, **Then** the card says "Juan has no capacity in Team B · Sprint 3" with **Add Juan to this sprint**.
2. **Given** Juan leaves Team B from Sprint 4 (Leave… on his lane), **Then** Apply removes his entries from B's Sprint 4 on; his other teams are not changed.

### Edge Cases

- Teams with different cadences: each team sprint keeps its own value; the header adds, per day, the sprints covering it.
- A team's day off: Azure DevOps takes it away itself; the header shows that day lower.
- A sprint without dates (API-TEAM-21 (5)) or a projected sprint: not drawn, the preview names any edit left out.
- A past sprint, or past days of the current one: never written; the current sprint's value is one for the whole sprint (Azure DevOps keeps one).
- A person with an entry in a team they are not a member of (API-TEAM-21 (3)): they take part there like a member (FR-004); the lane says "not a member".
- An entry left at 0 h in every activity still means taking part (FR-004).
- More than 10 activities: the 11th takes the 1st colour again; hours with no activity are grey.
- A boundary too thin for a handle (< 8 px on either side): the card is the way in.
- The unassigned activity (no name, API-TEAM-19) is an activity like any other.
- A planner team whose capacity the lead cannot write: read-only, skipped by repeats, the result says why.
- Capacity Off (035/FR-004): the view and Apply still work.

## Requirements _(mandatory)_

### Read and show

- **FR-001**: **A person's day total** per activity on a working day = the sum of their capacity per day in that activity over the Team Sprint capacities they take part in (FR-004) whose sprint covers that day, minus their days off and the team's days off; read values or the screen's edits. Drawn as one bar per working day in the person's header, stacked by activity colour, from the current sprint to the release's end.
- **FR-002**: **Target and scale**: a dashed line at the daily target (setting `romeo-azdo.planner.dailyTarget`, hours, default 8, the same for everyone; FR-021) labelled with its value. Scale fixed from 0 to 1.5 × the target. Above the target: the excess red; below: the gap to the line amber; above 1.5 × the target: cut with a red break mark and the total written above. Hovering a day opens its card: per team sprint and activity, the hours and the total.
- **FR-003**: **Team sprint bars**: per person, one lane per team they take part in or are a member of (FR-004, FR-018), each team sprint a bar split into its activities in proportion, in the activity colours, labelled where they fit ("Dev 3", then "3", then none). States: in Azure DevOps, edited (accent ring), past (faded, lock), no hours ("Add hours…").
- **FR-004**: **Taking part**: a person takes part in a Team Sprint capacity when it has an entry for them with at least one activity, even at 0 h, member of the team or not (API-TEAM-21 (3)). Membership (API-PPL-1, read by 032) only decides who is offered (FR-018).
- **FR-005**: **Activity colours**: 10 tokens `--activity-1` … `--activity-10` (dark and light values, labels in `--activity-fg`), apart from the team palette; the n-th activity of the process's Activity list (035/FR-011) takes `--activity-n`, wrapping after 10; no activity: grey. The activity's name is always in a label, the hover text or the day card.

### Edit

- **FR-006**: **Drag**: on hover, each boundary between two activities of a bar is a handle (2 px line with a small grip, col-resize cursor); dragging moves hours between those two activities in 0.5 h steps, the sprint's total kept, and stops when either would go below 0.5 h. ←/→ on a focused handle move it one step.
- **FR-007**: **Wheel**: the wheel on an activity of a hovered bar changes that activity by ±0.5 h per notch, the sprint's total with it, down to 0.5 h at least (owner, 2026-12-11): only Delete or the exact-hours card remove an activity. Only a wheel gesture that starts on the activity edits; a scroll that started elsewhere keeps scrolling until the wheel pauses 0.4 s; horizontal trackpad moves and Shift+wheel pan the timeline; past and read-only bars scroll. Hover text: "Development 3 h/day · scroll to change". ↑/↓ on a focused activity (←/→ to pick it) change it one step; Delete sets it to 0.
- **FR-008**: **Exact hours**: a button beside a hovered bar opens its card (board "Members capacity (045)"): every activity of the process in a two-column grid, hours per day typed (empty or "–": none; typing one adds the activity, clearing it removes it), changed fields in accent with "was N"; "Hours a day for <team> in this sprint: N (was M)"; the person's days in the sprint across all teams as small day bars against the target, with a total per week and over/under; "Undo my edits here" and Done (Esc or a click outside: no change). The only way to add an activity.
- **FR-009**: **Repeat on the same day**: while the modifier (setting `romeo-azdo.planner.repeatModifier`: Ctrl, Alt or Shift, default Ctrl; FR-021) is held over an activity, the same step (not the same value) of a wheel notch, a drag or ↑/↓ also applies to that activity in the person's other team sprints covering the day under the pointer (whatever their dates; the whole sprint changes). Sprints without that activity (for a drag: without both), past ones and those the user cannot write are skipped and marked; the targets are highlighted and the readout says "Development +0.5 h/day · 3 sprints" before the step. A drag stops when any target would go below 0.5 h. With Shift as the modifier, Shift+wheel no longer pans over bars. A trackpad pinch (Ctrl+wheel with fractional deltas) never edits; Ctrl+wheel over bars never zooms.
- **FR-010**: Edits are kept in the screen until Apply or Cancel, never in settings (decision 3). Day totals, the diff, days-off cutting and merging and the repeat targets are pure functions of the Team Sprint capacities, the edits, the sprints and their working days and the days off; tested with the four processes' fixtures (constitution VI).

### Days off

- **FR-011**: **A person's days off** = the union of their own days off over the Team Sprint capacities read (all their planner teams, sprints with dates), shown as merged date ranges on their row. A day off present in some of their teams' sprints covering that day and missing in others is warned about ("Dec 15 only in Team A"), and Apply adds it to the others from today on (past days are left as read).
- **FR-012**: **Enter days off by range** (approved board "Members capacity · days off"): add, change or remove a range for a person; Apply cuts it into the part of each sprint of each of their planner teams it crosses (whole days, end inclusive, API-TEAM-19) and adds or removes those parts. Parts beyond a team's last existing sprint are not written and are named.

### Writes

- **FR-013**: **Apply**, from the Capacity planner header and the Members capacity view: reads every edited Team Sprint capacity fresh (and, for days off, any existing sprint the ranges cross), builds the preview and writes only on confirm (constitution III). The preview: per team and sprint, per person, each activity "old → new" and the days off added and removed; a non-blocking note of days over or under the target; what is left out and why; the number of writes. Values are written as typed: Apply read back and applied again writes nothing. Revised 2026-12-12 (board "Apply members capacity"): the preview is grouped by person (first open, the others folded), days off first, then activity, team and sprint; a clean Apply shows "All set" and closes itself after 3 s.
- **FR-014**: **Write**: per changed Team Sprint capacity and person, one write with their full activity list (edited ones replaced, others kept from the fresh read) and their days off in that sprint. Team Sprint capacities have no revision: just before each write it is read again, and if the person's values differ from the preview's "old", it is skipped as a conflict (III); the dialog offers Take (theirs) or Keep (mine) for the next Apply. Nothing unchanged is written.
- **FR-015**: **Changes and Undo** (032/FR-014): one Apply is one group in Changes, partial when writes failed or conflicted; Undo writes the old values back with the same conflict test.

### Who takes part

- **FR-018**: **People per team sprint** (owner, 2026-12-10: no faces on the board): in the Capacity planner (By team), each team sprint's header shows only the count of people taking part (FR-004), with a mark when a member has work there but takes no part (FR-019). Hovering or focusing it opens a popup (stays open while the pointer is in it; Esc closes): the people taking part (avatar, name, hours per day), then "Not taking part": the team's members with no entry, each with **Add**, **this sprint only** or **from this sprint on** (to the release's end): an empty bar to fill in, written by the next Apply (0 h allowed). **Leave…** on a person's team lane (from a sprint on) removes their entries from there.
- **FR-019**: **Work assigned outside**: a PBI, Bug or Task whose assignee takes no part in its team sprint is marked on its card (Release and Capacity planners): "Rosa is not a member of Team B", or "Juan has no capacity in Team B · Sprint 3", with **Add <name> to this sprint** (FR-018, a non-member included); the Capacity planner header counts them ("3 items assigned outside"). Their work counts in the assignee's load (035).

### Unplanned days

- **FR-020**: A working day from the current sprint to the release end on which a member of a planner team has no hours in any team sprint, read or edited, is drawn as a hole in the person's header ("no hours · Sprint 45"); the header counts the people with holes ("2 people with unplanned days"). Computed from data already read, pure.

### Settings

- **FR-021**: Two settings, no personal data: `romeo-azdo.planner.dailyTarget` (hours per day, default 8, > 0) and `romeo-azdo.planner.repeatModifier` (`ctrl` | `alt` | `shift`, default `ctrl`). A change redraws the view.
- **FR-022**: **Activity capacity** (setting `romeo-azdo.planner.activityCapacity`, application scope, no personal data). `total`: a person's meter, free room and the "no capacity" card mark use their total hours; a skill's bar in By team (both modes) is its load against the total hours of the people with hours in it, never red; activities still decide skill lanes and who matches first in Assign to…. `perActivity`: today's behaviour with 035's "Check each person's activities" on (Task hours: over in one activity is over; skill bars and free room by the activity's hours). The checkbox leaves the Capacity settings dialog; a stored `checkPersonActivities` is ignored. A change redraws the planner.

### UI

- **FR-016**: `[UI:new]`, approved 2026-12-11 (Capacity planner page boards "Members capacity", "Members capacity · days off", "Apply members capacity"; this revision replaces the period rows, split and proposals): the Members capacity view (sprint rulers per cadence, people as rows with stacked day bars, team lanes with segmented bars, handles, wheel, exact-hours card, repeat highlights, day card, holes, days-off bands and editor) and the Apply preview and result. `[UI:variant]`: the people count per team sprint (`Avatar`), the card mark with its action (`PlanCardItem`). Library components first (CLAUDE.md order). States: reading, empty (no capacity anywhere), error, edited, up to date, conflicts.

### Request cost

- **FR-017**: The screen: the Team Sprint capacities and team days off from the current sprint to the release's end (035/FR-023, from its cache); members, already read (032). Apply: the edited Team Sprint capacities again, fresh, plus any sprint a days-off range crosses beyond the release. Writes: one read and one write per changed Team Sprint capacity and person. Example: 4 teams × 4 sprints, 6 people edited everywhere: 16 reads for the preview, at most 96 reads and 96 writes. Not verified yet (constitution V), checked on the test org before the writes are coded: a write's activity list replaces the person's list; decimal hours (2.5) are kept; a write's days off replace the person's in that sprint; the answer when the user cannot edit a team's capacity; an activity at 0 h is kept and listed; a write with no activities removes the entry (leaving, FR-018).

### Key Entities

- **Team Sprint capacity**: per team and sprint: per person, capacity per day per activity and days off; team days off.
- **Day total**: per person, day and activity: sum over the team sprints covering the day, read or edited.
- **Edit**: per person, team sprint and activity: the new capacity per day; joins and leaves; days-off ranges.
- **Taking part**: per person and team sprint: an entry, member or not.
- **Days off range**: per person, merged across teams; parts per team sprint.

## Success Criteria _(mandatory)_

- **SC-001**: Setting a person's capacity for every team and sprint of a release takes one screen and one confirmation, instead of one Capacity tab visit per team and sprint (16 per person for 4 teams × 4 sprints).
- **SC-002**: The same change in aligned sprints of several teams is one gesture; a holiday is entered once, whatever the teams and sprints it crosses (8 entries today for 4 teams and 2 sprints).
- **SC-003**: Apply writes exactly the values shown; an Apply read back and applied again writes nothing.
- **SC-004**: No Apply overwrites a value someone changed in Azure DevOps after the preview was built; every Apply can be undone.
- **SC-005**: No person's hours or days off are stored by the extension.
- **SC-006**: The four system processes and an inherited one with a custom activity work; no activity name is in the code.

## Assumptions

- 035 is done (its drawer is not needed here).
- Team days off stay managed in Azure DevOps.
- Days off in a team's sprints outside the release are read only when a range being edited crosses them.
