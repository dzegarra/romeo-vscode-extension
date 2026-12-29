# Feature Specification: Kanban teams in the planners

**Feature Branch**: `060-kanban-teams-in-planners`

**Created**: 2026-12-29

**Status**: Draft

**Input**: "In the Sprint timeline the release iteration is shown in the header because the User Experience Team is one of the chosen teams. They use Kanban instead of Scrum. That's why they had not created Sprints. Could the same approach be used in the Release planner and Capacity planner?" and "Why are people missing in the Members capacity view?" (owner, 2026-12-29).

Builds on 032 (release, cadences, lanes, "No sprint"), 035 (capacity reads and meters) and 045 (Members capacity). Terms:

- **Release iteration**: the iteration node chosen as the release (032/FR-002).
- **Release-long team**: a planner team that selected the release iteration in its Azure DevOps settings, with dates, and has no dated sprint below it. The rule reads only the team's iterations: no setting, and no "Kanban" flag.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Plan a team that works without sprints (Priority: P1)

A lead plans a release with four Scrum teams and one Kanban team. The Kanban team has its own header row with the release iteration, its cards are in its lane, and its people and their hours count in the Capacity planner, as in the Sprint timeline.

**Why this priority**: today the team's lane says it has no sprints, its cards are all in "No sprint", and the hours typed for it in Azure DevOps are never read.

**Independent Test**: on a release with one release-long team and one team with sprints, open both planners. The first team has a header row, placed cards, a meter, and a badge and lane in Members capacity; nothing changes for the second.

**Acceptance Scenarios**:

1. **Given** a release-long team, **When** the Release planner opens, **Then** a header row with the team's badge shows the release iteration's name and dates, and the team's PBIs and Bugs in that iteration span it.
2. **Given** a person with 8 h a day in that team's capacity for the release iteration, **When** the lead opens By team or By person, **Then** those hours are in the person's meter.
3. **Given** the same person, **When** the lead opens Members capacity, **Then** they have the team's badge and a lane with one bar for the iteration, and the view still starts at the other teams' current sprint.
4. **Given** a member of that team with no Capacity entry anywhere, **Then** Members capacity lists them under that team with "Set capacity…".
5. **Given** a team that selected the release iteration and also has dated sprints below it, **Then** both planners show that team as before.

---

### User Story 2 - See everyone who has open work (Priority: P2)

The lead sees a person in By person and switches to Members capacity to give them hours. The person is there, in the lane of the team whose work they have, member of that team or not.

**Why this priority**: a person with work and no hours is the one the lead most needs to find, and is the one missing today.

**Independent Test**: assign an open PBI of a planner team to someone who is in no planner team and has no Capacity entry: they appear in Members capacity in that team's lane, marked "not a member"; "Set capacity…" gives them hours there.

**Acceptance Scenarios**:

1. **Given** a person in no planner team, with no Capacity entry and an open PBI of Team A, **When** the lead opens Members capacity, **Then** they are listed with Team A's badge and a lane that says "not a member", with "Set capacity…" on its current and future sprints.
2. **Given** a person in no planner team, with no Capacity entry, whose assigned work is all finished, **Then** they are not listed.
3. **Given** a member of Team A with an open Bug of Team B, **Then** they have a lane for each team, and only Team B's says "not a member".
4. **Given** a member of Team A with no Capacity entry and no work, **Then** they are listed under Team A, as today.

### Edge Cases

- The release is a date range: 032/FR-002 already takes every sprint that overlaps it; nothing changes.
- The release iteration has no dates: the team is not release-long; its lane says it has no sprints, as today.
- Two release-long teams: they share one header row (032/FR-003).
- Every planner team is release-long: Members capacity starts today.
- An item of a team with sprints, directly in the release iteration: it stays in "No sprint".
- An item of the release-long team in another team's sprint: placed by that sprint's dates, as today.
- Someone whose only link to the plan is a team with no current or future sprint in the release: there is no lane to draw, so they are not listed.
- The team's members cannot be read: see FR-010.

## Requirements _(mandatory)_

### Release-long teams

- **FR-001**: In both planners, the release iteration is the one sprint of a release-long team. Everything said of a team's sprint in 032, 035 and 045 holds for it unless a requirement below says otherwise.
- **FR-002**: The team's PBIs and Bugs in the release iteration are placed on its dates and leave "No sprint"; Features and Epics span their items as usual. The release iteration stays "No sprint" for the items of every other team.
- **FR-003**: No projected sprint follows the release iteration (032/FR-003).
- **FR-004**: **Release menu and default**: an iteration that a planner team selected, with dates and with iterations below it in the tree, is offered as a release even when no planner team has a sprint below it. When such an iteration is the current one of the first planner team, it is the default release, not its parent; the `planner.release` setting still wins.
- **FR-005**: **Capacity**: the team's Capacity entries and days off for the release iteration are read, counted and edited as those of a sprint. An edit changes the hours per day of the whole iteration, since Azure DevOps keeps one value per iteration; the exact-hours card shows the iteration's name and dates. Finished items in the release iteration do not count as "assigned outside" (045/FR-019): they may be months old.
- **FR-006**: **Start of Members capacity** (changes 045/FR-001): the view starts at the earliest current sprint that is not the release iteration; with none, today. A bar that began earlier is cut at the view's start, with its label visible.

- **FR-013**: **Order and dates**: the release iteration says nothing about when an item is done inside it. An item placed on it by FR-002 never gives or gets `late` or `same` (032/FR-009), its dependency lines look as they do today for an item in "No sprint", and it does not count in the Start and Target of its Feature or Epic (033/FR-002). An item in the release iteration dropped on a Feature in another lane (033/FR-008) keeps its iteration.

### People in Members capacity

- **FR-007**: Members capacity lists the people with a Capacity entry in the planner teams' sprints (045/FR-004), the assignees of the plan's open PBIs and Bugs (not done as 032/FR-008 defines it: Proposed or InProgress), and the members of the planner teams.
- **FR-008**: A person has a badge and a lane for each planner team, with a current or future sprint in the release, where they have a Capacity entry, have such open work, or are a member (changes 045/FR-003). The lane of a team they are not a member of says "not a member". A sprint where they have no entry offers "Set capacity…" (045/FR-018), member or not.
- **FR-009**: The list follows the plan: an item assigned, moved, finished or reloaded updates it with no other action. A person given hours stays listed when the work goes away.
- **FR-010**: A failed read of one team's members leaves out only the people known by that membership alone; the other teams are not affected, and no lane of that team says "not a member" (constitution II).

### Request cost

- **FR-011**: Per release-long team, only while a planner shows capacity (the Capacity planner, and the Release planner for its "assigned outside" marks, 045/FR-019) and the capacity mode is not Off: its capacity and days off for one iteration (2 requests, kept 1 hour) and its members (1, kept 1 hour). In Task hours, the Tasks query a team already makes (035/FR-023) covers the iteration. Story 2 costs none: the assignees come with the plan.

### UI

- **FR-012**: No new component or colour: the header row, lane, card, meter, bar, badge and "Set capacity…" already exist. The only new text on screen is "not a member" in the lane's label (045, Edge Cases), in the label's existing secondary text style. Stories to add: the Release planner and By team with a release-long team; Members capacity with a bar cut at the start, and with an assignee who is not a member and has no hours.

## Success Criteria _(mandatory)_

- **SC-001**: On a release with a release-long team, 100 % of that team's PBIs and Bugs in the release iteration are placed in its lane, and none is in "No sprint".
- **SC-002**: For every person of that team, the hours per day in the Capacity planner equal those on the team's Capacity page in Azure DevOps.
- **SC-003**: Everyone with open work in By person for a team with a current or future sprint is also in Members capacity.
- **SC-004**: On a release with no release-long team, the Release planner, By team and By person are unchanged.

## Assumptions

- A long iteration's meter compares all the team's work with all its capacity; it says little about one week. Finer planning for Kanban teams (work in progress limits, throughput) is out of scope.
- A person in a release-long team and in a Scrum team may now be over the daily target: the hours were already in Azure DevOps, and showing them is the purpose.
- By team and By person keep showing every assignee, finished work included, so they can list a few more people than Members capacity.
- The "items assigned outside" warning and its "Add <name> to this sprint" (045/FR-019) stay as they are.
- 032 ("No sprint", release menu, projected sprints, badges), 033/FR-002 and 045/FR-001, FR-003, FR-019 are edited in place by the commit that changes the code.
