# Feature Specification: Teams and sprints

**Feature**: `003-teams-and-sprints` · **Created**: 2026-11-14 · **Status**: Draft · **Phase**: 1

**Input**: Work in Azure Boards is planned per team and per sprint. The extension must know the user's teams, the areas each team owns and the sprints each team selected, and which sprint is current for each, so it can show "my work in my current sprints". People often belong to several teams, and teams may or may not share sprints.

## User Scenarios & Testing

### User Story 1: My current sprints, with no setup (Priority: P1)

The user sees the current sprint of each of their teams in the connected project, with its dates and the days left.

**Why this priority**: the sprint is the frame of the daily work; the sprint list of 004 depends on it.

**Independent Test**: in each test project, the sprint the extension calls current is the one the web UI calls current for the default team, with the same dates.

**Acceptance Scenarios**:

1. **Given** the user is a member of the default team of the Agile project, **When** the sprints are read, **Then** the current sprint is Iteration 2, 9 to 20 November 2026.
2. **Given** two of the user's teams select the same sprint, **When** the sprints are shown, **Then** that sprint appears once, with both team names on it.
3. **Given** two teams with different current sprints (Scrum: default team in Sprint 2, Team B in Release 1\B Sprint 1), **When** both are chosen, **Then** both sprints are shown, each with its team.

### User Story 2: Choose the teams to follow (Priority: P2)

The user picks which teams' sprints to follow, including teams they are not a member of.

**Why this priority**: membership is often wrong or missing (a team created through the API does not even include its creator, API-TEAM-2), and people work for teams they are not listed in.

**Acceptance Scenarios**:

1. **Given** no choice was made, **When** the sprints are read, **Then** the user's teams of the project are used (`$mine`, API-TEAM-1).
2. **Given** the user opens **Choose teams…**, **When** the list shows, **Then** it lists every team of the project, the user's own teams ticked first, and the choice is saved as a personal setting per project.
3. **Given** the user belongs to no team of the project, **When** the sprints are read, **Then** the view says so and offers **Choose teams…**; it does not show an empty list without explanation.

### User Story 3: Days left that match the team's calendar (Priority: P2)

The days left of a sprint count the team's working days, and the dates are the calendar days the web UI shows.

**Acceptance Scenarios**:

1. **Given** a sprint from Monday 9 to Friday 20 November and the team's working days Monday to Friday, **When** it is Saturday 14 November, **Then** the days left are 5 (16 to 20 November), and the last day (20 November) counts as a sprint day.
2. **Given** a team whose working days include Saturday, **When** the days left are counted, **Then** Saturdays count.
3. **Given** team days off recorded on the Capacity page, **When** the days left are counted, **Then** they do not count. (P3: costs one request per team and sprint, API-TEAM-15.)

### User Story 4: Teams and sprints that are not fully set up (Priority: P2)

Teams with no sprints, no area, sprints with no dates, gaps between sprints: the extension shows what it can and says what is missing, with no error.

**Acceptance Scenarios**:

1. **Given** a team with no sprints selected (API-TEAM-3), **When** its current sprint is asked (API-TEAM-13 fails), **Then** the team is listed as "no current sprint" and the rest of the view works.
2. **Given** a team whose sprints have no dates (API-TEAM-10), **When** the sprints are read, **Then** the sprint Azure DevOps calls current is used, shown with "no dates", and no days left are shown.
3. **Given** the last sprint ended and the next one has not started (API-TEAM-11: Azure DevOps keeps the ended sprint current until the next starts, for any length of time), **When** the sprints are read, **Then** the extension shows the sprint Azure DevOps calls current, and says "ended <date>, next starts <date>" (or "ended <date>, no next sprint") instead of a negative number of days.
4. **Given** a team with no area (API-TEAM-3), **When** its items are needed, **Then** its sprint is not limited by area (004/FR-001) and nothing is flagged.
5. **Given** a team whose current sprint has not started yet (its only or first sprint is in the future, API-TEAM-11), **When** the sprints are read, **Then** it says "starts <date>" and shows no days left.

### Edge Cases

- Nested sprints (`Project\Release 1\B Sprint 1`) and the two path formats of API-TEAM-8: paths are compared in the work item format.
- Overlapping sprints (API-TEAM-12): the server's `timeFrame` decides, never local date arithmetic.
- The project time zone and the user's time zone differ: sprint dates are calendar dates (API-TEAM-9); "today" is the user's local date. [NEEDS CLARIFICATION: should "today" follow the organization's time zone setting instead? Only matters around midnight.]
- A team selects a sprint of another release or a container node as a sprint: treated like any sprint.
- Many teams (dozens in large projects): the team list loads once; only chosen teams are read further.

## Requirements

### Functional Requirements

- **FR-001**: The user's teams MUST be read for all projects in one request (API-TEAM-1) and filtered to the connected project.
- **FR-002**: The teams followed MUST default to the user's teams of the project and MAY be changed by the user to any teams of the project; the choice MUST be a personal (application-scope) setting keyed by organization and project.
- **FR-003**: The current sprint of a team MUST be the one Azure DevOps marks current (`timeFrame` of API-TEAM-7, or `$timeframe=current`). The extension MUST NOT compute "current" from dates.
- **FR-004**: The sprints of all followed teams MUST be grouped by iteration path: one sprint, the list of its teams.
- **FR-005**: For each sprint the extension MUST keep id, name, path (work item format), start and finish dates (date part, API-TEAM-9) or "no dates", the server's time frame, and its teams.
- **FR-006**: The days left MUST count the days from today to the finish date, both included, that are in the team's `workingDays` (API-TEAM-4). Team days off MAY be subtracted (P3). When teams of one sprint have different working days, the first followed team's are used.
- **FR-007**: A team with no current sprint, no sprints, no area or no backlog iteration MUST be reported as "not set up" in the team list and MUST NOT fail the views (constitution II).
- **FR-008**: The areas of each followed team MUST be read (API-TEAM-6), keeping `includeChildren`, for the area limit of 004/FR-001 and the checks of 025 (`notInSprintPlan`).
- **FR-009**: The past and future sprints of each team MUST be available from the same request as the current one (API-TEAM-7) for later features, at no extra cost.
- **FR-010**: Team lists, areas, settings and sprints MUST be cached for 1 hour per team and refreshed by the manual Refresh; the current sprint MUST be re-read when the local date changes.
- **FR-011**: Sprint and path logic (grouping, path formats, days left, "ended / next starts") MUST be pure and tested with the answers of the four test projects and Team B.

### Key Entities

- **Team**: id, name, project, member (yes/no), areas (`value`, `includeChildren`), working days, bug setting, backlog model (002), set-up problems.
- **Sprint**: id, name, path, dates or none, time frame, teams.

## Success Criteria

- **SC-001**: For the five test teams (four default teams and Team B), the current sprint equals the web UI's.
- **SC-002**: Reading the sprints of N followed teams costs 1 request for the team list plus 3 per team (settings, areas, sprints) on a cold start, and 0 within the cache time.
- **SC-003**: No unconfigured team or undated sprint produces an error message; each shows its "not set up" or "no dates" state.

## Assumptions

- Today counts as a day left until the end of the day (a sprint ending today has 1 day left).
- Team membership comes from Azure DevOps; the extension does not manage teams.
