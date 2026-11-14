# Tasks: Process model

**Input**: [spec.md](spec.md), [plan.md](plan.md). Format and rules: see [001 tasks](../001-connection-and-sign-in/tasks.md).

**Depends on**: 001 Phase 1 (fixtures), 006 Phase 2 (gateway). Fixtures used: the seven test projects (Basic, Agile, Scrum, CMMI, Agile Custom, Scrum Custom, Basic Custom).

## Phase 2: Foundations

- [ ] T001 Types for the raw answers in `src/azdo/endpoints/types.ts`: process work item types (`$expand=states,behaviors`), backlog configuration, team settings, type categories, states per type
- [ ] T002 [P] Endpoint wrappers `src/azdo/endpoints/process.ts` (`processTypes(templateTypeId)`, `typeStates(project, type)`), `src/azdo/endpoints/work.ts` (`backlogConfiguration`, `teamSettings`), `src/azdo/endpoints/wit.ts` (`typeCategories`); each call names its feature
- [ ] T003 [P] Domain types `src/core/process/model.ts`: `ProcessModel`, `TeamBacklogModel`, `BacklogLevel`, `WorkItemTypeInfo`, `StateInfo`, `StateCategory` (`Proposed | InProgress | Resolved | Completed | Removed`) and `Classified = StateCategory | 'Unknown'`

## Phase 3: User Story 1, any process with no setup (P1)

**Independent test**: the levels built for each fixture equal docs/process-matrix.md and docs/phase-one-validation.md (custom project).

- [ ] T004 [P] [US1] Test `src/core/process/processModel.test.ts`: types, colours, icons, states in process order (API-PROC-9), disabled types (API-PROCX-9), other types (API-PROC-7), hidden-category types ignored (FR-008), for the seven fixtures [FR-006, FR-009, FR-012]
- [ ] T005 [P] [US1] Test `src/core/process/teamBacklog.test.ts`: levels by rank with names and ids (`Microsoft.*Category` or `Custom.<guid>`, API-PROCX-5), hidden levels, Basic without Features, custom level above Epics, custom level without types left out (API-PROCX-16) [FR-001]
- [ ] T006 [US1] Implement `processModel.ts`, `teamBacklog.ts`; types matched by name across the process and project APIs (API-PROCX-3) [FR-001]
- [ ] T007 [US1] Fallback when the process API is refused (401/403): build types and states from `typeStates` per backlog type and `workItemTypeMappedStates` (plan, technical context)

## Phase 4: User Story 2, states mean the same everywhere (P1)

**Independent test**: SC-001, the 48 + 9 seeded items classified like the metadata.

- [ ] T008 [P] [US2] Test `src/core/process/stateCategory.test.ts`: Agile Resolved on a story → InProgress, on a bug → Resolved; Scrum Approved → Proposed; hidden state (#52) → Unknown; type with no Proposed (Scrum Custom PBI); the predicates of FR-005 (not started, in progress, resolved, done, removed, closed, open, unknown neither open nor closed) [FR-004]
- [ ] T009 [US2] Implement `stateCategory.ts` [FR-004, FR-005]
- [ ] T010 [US2] Test that runs the classifier over every seeded item of the fixtures and compares with the category of its type's metadata (SC-001)

## Phase 5: User Story 3, the team's own bug placement (P1)

- [ ] T011 [P] [US3] Test in `teamBacklog.test.ts`: bug placement read from the level type lists (FR-002), not from `bugsBehavior`; Basic: Issue is the bug type and the requirement type (FR-003); two teams with different settings
- [ ] T012 [US3] Implement bug placement and bug types in `teamBacklog.ts`

## Phase 6: User Story 4, fields with a role (P2)

- [ ] T013 [P] [US4] Test + implement `src/core/process/fieldRoles.ts` (Effort, Order, Activity, RemainingWork, Team; "none" when absent) for the four processes (API-PROC-3) [FR-007]

## Phase 7: User Story 5, types outside the backlogs (P3)

- [ ] T014 [US5] "Other types" in `processModel.ts` with their own states (covered by T004 cases for Agile Issue, Scrum Impediment, CMMI Risk)

## Phase 8: Store and polish

- [ ] T015 `src/store/processStore.ts`: per project and per team, memory cache 24 h, cleared by Refresh (FR-011); at most 3 requests per team cold (SC-003)
- [ ] T016 Test `test/noProcessNames.test.ts`: fails when `src/` (outside tests and fixtures) contains a type, state or level name from docs/process-matrix.md, or a process-specific field reference name (FR-010, constitution I)
- [ ] T017 SC-002: confirm no code path branches on the process name (review + the T016 test)

## Dependencies

T001–T003 → everything. T006 → T009, T012, T014. T015 needs T006, T012, T013.
