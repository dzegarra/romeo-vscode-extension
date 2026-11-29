# Tasks: Teams and sprints

**Input**: [spec.md](spec.md), [plan.md](plan.md). Format and rules: see [001 tasks](../001-connection-and-sign-in/tasks.md).

**Depends on**: 001 (connection, `Me`), 006 Phase 2 (gateway). Fixtures: the five default teams, Team B, Team C, Gap Team, Past Team, Future Team.

## Phase 2: Foundations

- [x] T001 [P] Endpoint wrappers `src/azdo/endpoints/teams.ts`: `myTeams()` (`_apis/teams?$mine=true`, 7.1-preview), `projectTeams(project)`, `teamFieldValues`, `teamIterations` (no `$timeframe`) [FR-001]
- [x] T002 [P] Domain types `src/core/sprints/model.ts`: `Team`, `Sprint`, `SprintStatus` (`running` with days left, `ended` with next start or none, `notStarted` with start, `noDates`), `TeamProblem` (`noSprints`, `noArea`, `noBacklogIteration`) [FR-005]

## Phase 3: User Story 1, my current sprints with no setup (P1)

**Independent test**: SC-001, the current sprint of each fixture team equals the web UI's.

- [x] T003 [P] [US1] Test `src/core/sprints/teamSprints.test.ts`: current = the sprint with `timeFrame: current` (API-TEAM-11); Gap Team → Gap A `ended`, next Gap B; Past Team → `ended`, no next; Future Team → `notStarted`; undated → `noDates`; Team B before set-up → no current, `noSprints` [FR-003]
- [x] T004 [P] [US1] Test `src/core/sprints/group.test.ts`: two teams on Iteration 2 → one sprint with both teams (Agile default + Team C); two different sprints → two groups [FR-004]
- [x] T005 [P] [US1] Test `src/core/sprints/paths.test.ts`: node path ↔ item path, nested (`Release 1\B Sprint 1`) (API-TEAM-8)
- [x] T006 [US1] Implement `teamSprints.ts`, `group.ts`, `paths.ts` [FR-011]
- [x] T007 [US1] `src/store/teamStore.ts`: my teams (one request), per followed team settings + areas + sprints (3 requests), cache 1 h, recompute status when the local date changes (FR-010) [FR-001, FR-008, FR-009]

## Phase 4: User Story 2, choose the teams to follow (P2)

- [x] T008 [US2] Setting `romeo-azdo.teams.followed` (application scope, keyed `org/project`), default = my teams of the project (FR-002)
- [x] T009 [US2] Command `romeo-azdo.chooseTeams`: QuickPick of all teams, mine ticked first; saves the setting
- [x] T010 [US2] State "no team" for the webviews: the `ViewState` noTeam ("You are not in any team of <project>", **Choose teams…**), drawn by 004 T013

## Phase 5: User Story 3, days left by the team's calendar (P2)

- [x] T011 [P] [US3] Test `src/core/sprints/workingDays.test.ts`: Saturday 14 Nov in a 9–20 Nov sprint → 5; a team working on Saturdays; today counted; DST days; (P3) team days off subtracted [FR-006]
- [x] T012 [US3] Implement `workingDays.ts`; days off read from `teamdaysoff` only when the setting `romeo-azdo.sprints.countDaysOff` is on (one request per team and sprint)

## Phase 6: User Story 4, teams not fully set up (P2)

- [x] T013 [US4] Show `TeamProblem`s in the team list and skip those teams where they matter (004 board visibility), never as errors (FR-007)

## Dependencies

T001, T002 → everything. T006 → T007 → T008–T010. T011 independent.
