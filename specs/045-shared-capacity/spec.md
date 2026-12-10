# Feature Specification: Shared capacity across teams

**Feature Branch**: `045-shared-capacity`

**Created**: 2026-12-10

**Status**: Draft

**Input**: Owner, 2026-12-10: "There's no easy way to define the capacity each person has per activity per Sprint. I have to open the Capacity tab of each Sprint of each Team. Many of my developers are in several teams, so I have to work out how many hours a day to give each team based on what each Sprint has planned. Our UI developers are shared between 4 teams, not reserved per team; they work on whatever needs doing. I'd like to set their availability per Activity across all teams, not per team." Azure DevOps keeps capacity per team and sprint only (API-TEAM-19, API-TEAM-21).

Builds on [035](../035-people-capacity/spec.md): the Capacity planner panel (035/FR-001), the capacity modes (035/FR-005), availability (035/FR-006), the Task-hours and estimate loads (035/FR-007, FR-008), skills (035/FR-011, FR-012), the Capacity page reads (035/FR-023); and on 032's planner teams, release, Changes and Undo (032/FR-014).

Owner decisions of 2026-12-10: (1) a shared person's hours are split among their teams **by team demand** for each activity (equal split when no team has any); (2) the split is **written to the teams' Capacity pages** after a preview and a confirmation, so Azure DevOps and the Capacity planner read ordinary values; (3) one Apply covers the **current and future sprints of the planner's release**, for every planner team; personal **days off are entered once** and copied to every team page that covers them.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Set a person's hours once and write them to every team (Priority: P1)

In the Capacity planner, the lead opens **Shared availability** and, for each person, sets hours per day per activity for the whole project (Ann: Design 6). Then **Apply to Capacity pages** shows, per team and sprint, what changes on each page ("Ann · Design 0 → 2.5"); on confirm, the extension writes the pages, and the Capacity planner reads them back.

**Why this priority**: it removes the per-team, per-sprint trips to the Capacity tab and the mental arithmetic, which is the whole request.

**Independent Test**: test org, Scrum, Ann in Teams A, B, C (same cadence), Shared availability Design 6, project in Task hours; next sprint's Design Remaining Work: A 30 h, B 10 h, C 20 h. Apply: the preview lists Ann's Design per day A 3, B 1, C 2; after confirm, each team's Capacity page in the web UI shows those values; Undo puts the old values back.

**Acceptance Scenarios**:

1. **Given** no team has demand in Design in a sprint, **Then** Ann's 6 h are split equally among her teams in that sprint.
2. **Given** Ann is in one planner team only, **Then** that team gets all 6 h; no split, same preview and write.
3. **Given** a page changed in the web UI after the preview was built, **When** the lead confirms, **Then** that page is not written and the result names it as a conflict; the others are written.
4. **Given** the computed values equal what the pages hold, **Then** the preview says "Capacity pages are up to date" and Confirm is off.

---

### User Story 2 - Enter days off once (Priority: P2)

In Shared availability, the lead adds Ann's days off (a date or a range) once; Apply copies them to the page of every team sprint they fall in, and the split skips those days.

**Why this priority**: days off are the other per-team chore; entered once they cannot disagree between teams.

**Independent Test**: Ann off 2 days in the next sprint of Teams A and C (different cadences): after Apply both pages list the 2 days; a day off falling in C's sprint only appears on C's page.

**Acceptance Scenarios**:

1. **Given** a day off on Ann's Team A page that is not in her shared list, **Then** the preview lists it as removed before anything is written.

---

### User Story 3 - See when the pages no longer match the split (Priority: P3)

Plans change during a sprint. When the Capacity pages of a shared person differ from what Apply would write now, the Capacity planner header says "Shared split out of date · Apply…".

**Why this priority**: the split is only right while the demand it was built on holds; the lead needs to know when to apply again.

**Independent Test**: after US1's Apply, move 20 h of Design Tasks from Team A to Team B: the header shows the marker; Apply again lists the new split.

### Edge Cases

- Teams with different cadences: the split is made per working day, so a day covered by A's and C's sprints is shared between them (FR-004).
- A team's day off: that team is out of that day's split; the others share the hours.
- A sprint without dates (API-TEAM-21 (5)) or a projected sprint (not created yet): left out, the preview names it.
- A past sprint, or past days of the current one: never written.
- A person on a team's page who is not a member of it (API-TEAM-21 (3)): left as is.
- A person with no shared availability: their pages are never touched.
- An activity on a person's page that is not in their shared availability: kept as it is.
- The unassigned activity (no name, API-TEAM-19) can be given shared hours like any other.
- A planner team the lead cannot write capacity for: its pages are skipped, the result says why.
- Capacity Off (035/FR-004): Shared availability and Apply still work, with the equal split (no demand read).

## Requirements _(mandatory)_

### Shared availability

- **FR-001**: **Shared availability**, kept per project as `sharedAvailability` in `romeo-azdo.planner.capacity` (035/FR-005): per person (identity id and sign-in name, as 035 matches them), hours per day per activity (activities as in 035/FR-011, plus the unassigned activity), optionally the planner teams an activity is limited to (default: every planner team the person is a member of), and a list of days off (dates or inclusive ranges).
- **FR-002**: **Shared availability screen**, opened from the Capacity planner header: one row per person (people of the planner teams, searchable; added on demand), a number per activity, the team limit per activity, the days off; each row shows the person's teams. Saved to the setting; editable by hand too.

### Split

- **FR-003**: **Demand** of a team for an activity in one of its sprints, by the project's mode: Task hours: the Remaining Work of the sprint's Tasks of that Activity, assigned or not (035/FR-007); estimates: the estimates of the sprint's PBIs of that skill, assigned or not (035/FR-008, FR-012); Off: none. Spread evenly over the sprint's working days.
- **FR-004**: **Split per day**: for each working day from today to the release's end, each activity of a shared person: the teams in play are the person's teams for that activity (FR-001) whose sprint covers the day, where it is a working day and not a team day off. Each gets the person's hours × its demand that day ÷ the sum of their demands; when that sum is 0, an equal share. Days off of the person (FR-001) count 0 for every team.
- **FR-005**: **Value per page**: a team sprint's capacity per day for the person and activity = the sum of that team's daily shares over the sprint's working days still to come ÷ their count, rounded to one decimal. The days off written to the page are the person's shared days off that fall in the sprint.
- **FR-006**: The split is a pure function of the shared availability, the team sprints and their working days, the team days off and the demands; tested with the four processes' fixtures (constitution VI).

### Writes

- **FR-007**: **Apply to Capacity pages**, from the Capacity planner header and the Shared availability screen: reads every affected page fresh (current and future sprints of the release that have dates, for every planner team), builds the preview, and writes only on confirm (constitution III). The preview: per team and sprint, per person, each activity "old → new" and the days off added and removed; the pages left out with why (FR edge cases); the number of pages to write.
- **FR-008**: **Write**: per changed page and person, one write with the person's full activity list (shared activities replaced, other activities kept) and days off (shared days off of that sprint). Capacity pages have no revision: just before each write the page is read again, and if the person's values differ from the preview, it is skipped as a conflict (constitution III). Unchanged pages are not written.
- **FR-009**: **Changes and Undo** (032/FR-014): one Apply is one group in Changes, partial when some writes failed or conflicted; Undo writes the old values back with the same conflict test.

### Out of date

- **FR-010**: While the Capacity planner shows capacity (mode not Off), the split is computed from data already read, and the header shows "Shared split out of date · Apply…" when any page of a shared person differs from it by more than 0.1 h per day or by its days off. No marker in Off (unknown means silent, II).

### UI

- **FR-011**: `[UI:new]` (canvas round, owner approval before code): the Shared availability screen (FR-002) and the Apply preview and result (FR-007–FR-009). `[UI:variant]`: the header marker (FR-010) in `CapacityHeader`. Library components first (CLAUDE.md order). States: loading (reading pages), empty (no shared people), error (a read failed), up to date, conflicts.

### Request cost

- **FR-012**: The screen: the planner teams' members, already read (032). Apply: the Capacity page and team days off of each team sprint in range (2 per team and sprint, as 035/FR-023, read fresh, not from cache); demand comes from 035's reads (none in Off). Writes: one read and one write per changed page and person. The marker (FR-010): no request of its own. Example: 4 teams × 4 sprints, 6 shared people, all changed: 32 reads for the preview, at most 96 reads and 96 writes.
- **FR-013**: Not verified yet (constitution V), checked on the test org before the writes are coded: a write's activity list replaces the person's list rather than merging; decimal hours (2.5) are kept as written; the answer when the user cannot edit a team's capacity; a write that empties a person's activities.

### Key Entities

- **Shared availability**: per project and person: hours per activity, team limit per activity, days off.
- **Demand**: per team, sprint and activity, in the mode's unit.
- **Split**: per person, team sprint and activity: capacity per day; per person and team sprint: days off.
- **Apply preview**: per page and person: old and new values, conflicts, pages left out.

## Success Criteria _(mandatory)_

- **SC-001**: Setting a shared person's capacity for every team and sprint of a release takes one screen and one confirmation, instead of one Capacity tab visit per team and sprint (4 teams × 4 sprints = 16 visits per person today).
- **SC-002**: For every working day, the sum of a shared person's capacity over their teams equals their shared hours (within the one-decimal rounding).
- **SC-003**: No Apply overwrites a Capacity page value someone changed after the preview was built.
- **SC-004**: Every Apply can be undone.
- **SC-005**: The four system processes and an inherited one with a custom activity work; no activity name is in the code.

## Assumptions

- 035 is done (its drawer is not needed here).
- The setting is the lead's own (user settings); other leads see the written pages, not the shared availability.
- Team days off stay managed in Azure DevOps.
- Demand in future sprints is often low (Tasks not created yet), so the split there tends to equal shares until planning catches up; applying again later fixes it (US3).
