# Feature Specification: Shared capacity across teams

**Feature Branch**: `045-shared-capacity`

**Created**: 2026-12-10

**Status**: Draft

**Input**: Owner, 2026-12-10: "There's no easy way to define the capacity each person has per activity per Sprint. I have to open the Capacity tab of each Sprint of each Team. Many of my developers are in several teams, so I have to work out how many hours a day to give each team based on what each Sprint has planned. Our UI developers are shared between 4 teams, not reserved per team; they work on whatever needs doing. I'd like to set their availability per Activity across all teams, not per team." Azure DevOps keeps capacity per team and sprint only (API-TEAM-19, API-TEAM-21).

Builds on [035](../035-people-capacity/spec.md): the Capacity planner panel (035/FR-001), the capacity modes (035/FR-005), availability (035/FR-006), the Task-hours and estimate loads (035/FR-007, FR-008), skills (035/FR-011, FR-012), the capacity reads (035/FR-023); and on 032's planner teams, release, Changes and Undo (032/FR-014).

**Team Sprint capacity**: what the Capacity tab of one team's sprint holds in Azure Boards: per person, capacity per day per activity and own days off; and the team's days off. 4 teams × 4 sprints = 16 Team Sprint capacities.

Owner decisions of 2026-12-10: (1) a shared person's hours are split among their teams **by demand** for each activity (equal split when there is none); the demand is the work planned in each team's sprint, the supply is the team's members; (2) the split is **written to the Team Sprint capacities** after a preview and a confirmation; (3) one Apply covers the **current and future sprints of the planner's release**, for every planner team; (4) **nothing about people is kept in the extension's settings** (they may be committed to a repository and shared): a person's hours and days off are read from the Team Sprint capacities, and edits are written back there; (5) a missing total is **proposed** from the person's past sprints; (6) days off are **read across teams**, a day off found in some of a person's teams only is warned about and copied to the others; (7) days off are **entered as date ranges**, whatever sprints they cross; the extension cuts them per team sprint. Revised the same day: (8) a person's teams are the planner teams they are a **member** of, not those where they already have capacity; (9) a person's share in a team follows **the work assigned to them there** plus their part of the team's unassigned work, so planning more of Juan's work in Team A moves his hours to A while his total stays; (10) a person's total is not one number: it is a list of **periods** (date ranges, each with hours per activity), so a sprint with more Development and less Architecture, or months at 50%, are entered once. Revised again: (11) periods **start on a sprint start**; (12) a person **takes part** in a team's sprint only when it has an entry for them, so members can focus on some teams or join one for a while; members with no entry are shown and added with a click; (13) work **assigned outside** a team sprint's people (a non-member, or a member with no entry there) is marked, and counts in no member's demand until the person is added.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Split a shared person's hours among their teams (Priority: P1)

In the Capacity planner, the lead opens the **Members capacity** view (owner 2026-12-11: third value of the view switch, By team | By person | Members capacity). Each person of the planner teams has a row with their total hours per day per activity across all their teams, read from the Team Sprint capacities (Juan: Development 8, made of A 4 + B 4). The lead can change a total. **Apply** shows, per team and sprint, what changes ("Juan · Team A · Sprint 1: Development 4 → 6"); on confirm, the extension writes the Team Sprint capacities and the Capacity planner reads them back.

**Why this priority**: it removes the per-team, per-sprint trips to the Capacity tab and the mental arithmetic, which is the whole request.

**Independent Test**: test org, Scrum, a new release: Juan and Pedro are members of Teams A and B (same cadence, 3 sprints, nothing on the Capacity tabs), project in Task hours. The lead types Development 8 for each; Apply writes 4 and 4 in every sprint (no demand yet). Then Tasks of Development are assigned to Juan in Sprint 1: 30 h in A, 10 h in B; Apply: Juan's Sprint 1 is A 6, B 2 (total 8 kept), Pedro stays 4 and 4; Undo puts Juan's 4 and 4 back.

**Acceptance Scenarios**:

1. **Given** no team has Development demand in a sprint, **Then** Juan's 8 h are split equally among his teams.
2. **Given** Team B has 20 h of unassigned Development in Sprint 1 and Juan and Pedro both have Development, **Then** each counts 10 h of it as demand in B (FR-005).
3. **Given** Juan has no capacity in any team for Sprint 3 but has some in Sprint 2, **Then** his row proposes Sprint 2's totals for Sprint 3 (FR-002), marked as proposed, and Apply writes its split.
4. **Given** a Team Sprint capacity changed in the web UI after the preview was built, **When** the lead confirms, **Then** it is not written and the result names it as a conflict; the others are written.
5. **Given** the split equals what Azure DevOps holds, **Then** the preview says "Up to date" and Confirm is off.
6. **Given** Juan has Development 8 in Team A and 8 in Team B, **Then** his row shows "16 (A 8 · B 8)", so a double entry is visible.

---

### User Story 2 - Days off as date ranges, once for all teams (Priority: P1)

In Members capacity, each person's days off are listed as date ranges, merged across their teams and sprints. The lead adds, changes or removes a range (Ann off Dec 22 – Jan 6) once; the extension cuts it into each team sprint it crosses and writes it to every team of the person, after the same preview and confirmation.

**Why this priority**: today a 2-week holiday across 2 sprints in 4 teams is 8 entries in the web UI.

**Independent Test**: Teams A (2 weeks) and C (3 weeks): add Ann off Dec 22 – Jan 6, crossing a sprint end in both: after Apply, A's two sprints and C's two sprints each list their part; the row shows one range; remove it: all four parts go.

**Acceptance Scenarios**:

1. **Given** Ann's day off on Dec 15 is in Team A only, **Then** her row warns "Dec 15 only in Team A" and the next Apply copies it to her other teams (listed in the preview).
2. **Given** a range reaching beyond the last existing sprint of a team, **Then** the part beyond is not written and the preview says "Team C has no sprint after Jan 2 yet".

---

### User Story 3 - Availability that changes over time (Priority: P2)

A person's availability is a list of periods. The lead adds a period with a date range and hours per activity: Juan does Development 6 and Architecture 2 from Jan 5 to Feb 13, then Development 8 again; Pedro works at 50% from Mar 1 to May 31 (Development 4). Apply writes each team sprint the values of its days.

**Why this priority**: availability changes (a sprint with more architecture, reduced hours for months), and today each change is one more round of Capacity tabs per team and sprint.

**Independent Test**: Pedro, member of A and B, Development 8; add a period Mar 1 – May 31 with Development 4: after Apply every sprint of A and B inside it has Pedro's Development split from 4; a sprint crossing Mar 1 gets the average of its days (FR-007); the row lists the three periods.

**Acceptance Scenarios**:

1. **Given** a new period, **Then** its hours per activity are typed by the lead (no percentage shortcut, owner 2026-12-11).
2. **Given** days off inside a period, **Then** they count 0 as anywhere else.

---

### User Story 4 - See when the split is out of date (Priority: P2)

When the Team Sprint capacities of a shared person differ from what Apply would write now (work was assigned or moved, or a day off is in some teams only), the Capacity planner header says "Shared split out of date · Apply…". The extension never writes on its own (constitution III): the marker and one Apply replace the automatic recalculation.

**Why this priority**: the split is right only while its demand holds; the lead needs to know when to apply again.

**Independent Test**: after US1's first Apply, assign Juan 30 h of Development Tasks in Team A: the header shows the marker; Apply gives the split of US1.

---

### User Story 5 - Who takes part in each team sprint (Priority: P2)

Not every member works in every team's sprint: some focus on one team's features, others join a team for a sprint to cover a colleague's days off. In the Capacity planner, each team sprint's header shows only a count of the people taking part ("5 people"); hovering it opens a popup with their avatars and names, then the team's members not taking part, each with an add button (this sprint only, or from this sprint on). Work planned for someone who takes no part in that team sprint, member or not, is marked.

**Why this priority**: the split is only right if it goes to the teams each person really works in, and Azure DevOps lets work be assigned to anyone.

**Independent Test**: Juan and Pedro members of A and B; Juan has an entry in A's Sprint 2 only: B's Sprint 2 reads "1 person" (Pedro); its popup lists Juan under "Not taking part"; add, "This sprint only": the next Apply gives B a share of Juan's hours in Sprint 2 only. Assign a Team B Task to Rosa, member of no planner team: the card is marked "Rosa is not a member of Team B" and the header counts it.

**Acceptance Scenarios**:

1. **Given** Juan, member of B, has 10 h assigned in B's Sprint 3 but no entry there, **Then** the card says "Juan has no capacity in Team B · Sprint 3" with **Add Juan to this sprint**.
2. **Given** Juan leaves Team B from Sprint 4 (on his row), **Then** Apply removes his entry from B's Sprint 4 on and his hours go to his other teams.

### Edge Cases

- Teams with different cadences: the split is made per working day (FR-006).
- A team's day off: that team is out of that day's split; the others share the hours.
- A sprint without dates (API-TEAM-21 (5)) or a projected sprint: left out, the preview names it.
- A past sprint, or past days of the current one: never written.
- A person with an entry in a team they are not a member of (API-TEAM-21 (3)): they take part there like a member (FR-004); the row says "not a member".
- A period start inside a sprint of another of the person's teams (cadences differ): that sprint gets the average of its days and reads back as a short period of averages.
- An entry left at 0 h by the split (no demand there) still means taking part (FR-004).
- A person of no planner team with work assigned: load only on 035's meters, no capacity, no "over" (II), the mark of FR-019.
- A person in one planner team: no split; their periods and days off can still be edited from the screen.
- Assigned work above the total in every team: shares stay proportional; 035's meters show who is over.
- The unassigned activity (no name, API-TEAM-19) is an activity like any other.
- A planner team whose capacity the lead cannot write: skipped, the result says why.
- No past capacity and none now: no total, no proposal (II); the lead may type one.
- Capacity Off (035/FR-004): the screen and Apply still work, with the equal split (no demand read).
- A participant with no hours in an activity: not part of that activity's split; the team's unassigned work of it is shared by the others.

## Requirements _(mandatory)_

### Totals, read from Azure DevOps

- **FR-001**: **A person's total** per activity on a working day = the sum of their capacity per day in that activity over the Team Sprint capacities they take part in (FR-004) whose sprint covers that day. Consecutive days with the same totals form a **period** (a date range with hours per activity); the row lists the person's periods from today to the release's end, each total with each team's part on hover.
- **FR-002**: **Proposal**: days where a person takes part in no team sprint take the totals and the teams of the period before them (the teams by their sprint covering those days); with none in the release, the average of their daily totals in their last 3 past sprints (fewer if fewer exist; none: no proposal) and every planner team they are a member of. Marked as proposed until applied.
- **FR-003**: **Edit periods**: the lead adds a period by selecting sprints on the view's sprint axis (click a sprint, or drag across sprints; owner 2026-12-11: no dates typed): it starts on a sprint start of one of the person's teams and ends on a sprint end or the release end; hours per activity, typed, changes one's range or hours, or removes one (its days take the period before). A new period overrides the days it covers. Edits are kept in the screen until Apply or Cancel, never in settings (owner decision 4).
- **FR-004**: **Taking part**: a person takes part in a Team Sprint capacity when it has an entry for them with at least one activity, even at 0 h, member of the team or not (API-TEAM-21 (3)). Their hours are split only among the team sprints they take part in; joining and leaving are FR-018. Membership (API-PPL-1, read by 032) only decides who is offered (FR-018) and the first proposal (FR-002).

### Split

- **FR-005**: **A person's demand** in a team sprint for an activity = the work of that activity assigned to them there + the team's unassigned work of that activity ÷ the number of people taking part there with hours in that activity. Work by the project's mode: Task hours: Remaining Work of the sprint's Tasks of that Activity (035/FR-007); estimates: the estimates of the sprint's PBIs of that skill (035/FR-008, FR-012); Off: none. Spread evenly over the sprint's working days.
- **FR-006**: **Split per day**: for each working day from today to the release's end and each activity of a person in more than one team: the teams in play are those whose sprint covers the day and that the person takes part in (FR-004), where it is a working day and not a team day off. Each gets the day's total (FR-001–FR-003) × the person's demand there that day ÷ the sum of the person's demands in those teams; when that sum is 0, an equal share. The person's days off give no share.
- **FR-007**: **Value per Team Sprint capacity**: capacity per day for the person and activity = the sum of the team's daily shares over the sprint's working days still to come ÷ their count, rounded to one decimal; the person's and the team's days off are left out of that count, as Azure DevOps subtracts them itself.
- **FR-008**: Totals, periods, proposals, demand, split and diff are pure functions of the Team Sprint capacities, the members, the assigned and unassigned work, the sprints and their working days, the team days off and the demands; tested with the four processes' fixtures (constitution VI).

### Days off

- **FR-009**: **A person's days off** = the union of their own days off over the Team Sprint capacities read (all their planner teams, sprints with dates), shown as merged date ranges. A day off present in some of their teams' sprints covering that day and missing in others is warned about on the row ("Dec 15 only in Team A"), and Apply adds it to the others.
- **FR-010**: **Enter days off by range**: add, change or remove a range for a person; Apply cuts it into the part of each sprint of each of their planner teams it crosses (whole days, end inclusive, API-TEAM-19) and adds or removes those parts. Parts beyond a team's last existing sprint are not written and are named.

### Writes

- **FR-011**: **Apply**, from the Capacity planner header and the Members capacity view: reads every affected Team Sprint capacity fresh (current and future sprints with dates, every planner team; for days off, any existing sprint the ranges cross), builds the preview and writes only on confirm (constitution III). The preview: per team and sprint, per person, each activity "old → new" and the days off added and removed; what is left out and why; the number of writes.
- **FR-012**: **Write**: per changed Team Sprint capacity and person, one write with their full activity list (split activities replaced, others kept) and their days off in that sprint. Team Sprint capacities have no revision: just before each write it is read again, and if the person's values differ from the preview, it is skipped as a conflict (III). Nothing unchanged is written.
- **FR-013**: **Changes and Undo** (032/FR-014): one Apply is one group in Changes, partial when writes failed or conflicted; Undo writes the old values back with the same conflict test.

### Who takes part

- **FR-018**: **People per team sprint** (owner, 2026-12-10: no faces on the board, a 10-sprint × 3-team board would repeat them 30 times): in the Capacity planner (By team), each team sprint's header shows only the count of people taking part in it (FR-004), with a mark when a member has work there but takes no part (FR-019). Hovering or focusing the count opens a popup (it stays open while the pointer is in it; Esc closes): the people taking part (avatar, name, hours per day), then "Not taking part": the team's members with no entry, each with **Add**. On the Shared capacity row, "Team B: not in Sprint 5–6". Add puts the person in, **this sprint only** or **from this sprint on** (to the release's end): kept in the screen's edits, written by the next Apply with their share (0 h allowed). **Leave** on the row (a team, from a sprint on) removes their entries from there; their hours go to their other teams.
- **FR-019**: **Work assigned outside**: a PBI, Bug or Task whose assignee takes no part in its team sprint is marked on its card (Release and Capacity planners): "Rosa is not a member of Team B", or "Juan has no capacity in Team B · Sprint 3", with **Add <name> to this sprint** (FR-018, a non-member included); the Capacity planner header counts them ("3 items assigned outside"). Their work counts in the assignee's load (035) and in no one's demand: not the team's unassigned work (the members will not do it), not the assignee's demand elsewhere. Once added, it is their demand there.

### Out of date

- **FR-014**: While the Capacity planner shows capacity (mode not Off), the split is computed from data already read, and the header shows "Shared split out of date · Apply…" when a shared person's Team Sprint capacities differ from it by more than 0.1 h per day, or a day off is in some of their teams only. No marker in Off (II).
- **FR-020**: **Unplanned days** (owner 2026-12-11): a working day from the current sprint to the release end on which a member of a planner team has no hours in any team sprint, neither read nor edited (a proposal shown there does not count until applied), is drawn as a hole on the person's row ("no hours · Sprint 45"); the header counts the people with holes ("2 people with unplanned days"). Computed from data already read, pure.

### UI

- **FR-015**: `[UI:new]` (canvas round, owner approval before code): the Members capacity view (owner-approved proposal B: one sprint ruler per team cadence, people as rows of hour blocks under the sprints, expandable per activity, team parts, proposals, holes, warnings, sprint selection with the hours editor, days-off rows) and the Apply preview and result. `[UI:variant]`: the header marker in `CapacityHeader`, the members' avatar strip per team sprint (`Avatar`) and the card mark with its action (`PlanCardItem`). Library components first (CLAUDE.md order). States: reading, empty (no capacity anywhere), error, proposed, edited, up to date, conflicts.

### Request cost

- **FR-016**: The screen: the Team Sprint capacities and team days off from the current sprint to the release's end (035/FR-023, from its cache); the capacities of each team's last 3 past sprints (1 per team and sprint, kept a day) only when a proposal is needed; members, already read (032). Apply: those of the affected sprints again, fresh, plus any sprint a days-off range crosses beyond the release. Writes: one read and one write per changed Team Sprint capacity and person. The marker: no request. Example: 4 teams × 4 sprints, 6 shared people, all changed: 32 reads for the preview, at most 96 reads and 96 writes.
- **FR-017**: Not verified yet (constitution V), checked on the test org before the writes are coded: a write's activity list replaces the person's list; decimal hours (2.5) are kept as written; a write's days off replace the person's days off in that sprint; the answer when the user cannot edit a team's capacity; past sprints' capacities still read (API-TEAM-21 says 200); an entry written with an activity at 0 h is kept and listed; a write with no activities removes the person's entry (leaving, FR-018).

### Key Entities

- **Team Sprint capacity**: per team and sprint: per person, capacity per day per activity and days off; team days off.
- **Person's total**: per person, activity and day: sum over their teams, or proposed, or edited; grouped into periods.
- **Period**: per person, a date range with hours per activity.
- **Taking part**: per person and team sprint: an entry, member or not.
- **Demand**: per person, team sprint and activity: assigned work + share of unassigned, in the mode's unit.
- **Split**: per person, Team Sprint capacity and activity: capacity per day.
- **Days off range**: per person, merged across teams; parts per team sprint.

## Success Criteria _(mandatory)_

- **SC-001**: Setting a shared person's capacity for every team and sprint of a release takes one screen and one confirmation, instead of one Capacity tab visit per team and sprint (16 per person for 4 teams × 4 sprints).
- **SC-002**: A holiday or a change of availability (a period at 50%) is entered once, whatever the number of teams and sprints it crosses (8 entries today for 4 teams and 2 sprints).
- **SC-003**: Apply keeps each person's daily total per activity (within the one-decimal rounding).
- **SC-004**: No Apply overwrites a value someone changed in Azure DevOps after the preview was built; every Apply can be undone.
- **SC-005**: No person's hours or days off are stored by the extension.
- **SC-006**: The four system processes and an inherited one with a custom activity work; no activity name is in the code.

## Assumptions

- 035 is done (its drawer is not needed here).
- Team days off stay managed in Azure DevOps.
- Demand in future sprints is often low (Tasks not created yet), so the split there tends to equal shares until planning catches up; applying again later fixes it (US4).
- Days off in a team's sprints outside the release are read only when a range being edited crosses them.
