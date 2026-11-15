# Implementation Plan: Process model

**Spec**: [spec.md](spec.md) · **Architecture**: [../../docs/architecture.md](../../docs/architecture.md) · **Status**: Draft

## Technical context

Sources, in order of preference:

1. `GET {org}/_apis/work/processes/{templateTypeId}/workitemtypes?$expand=states,behaviors` (17 KB, API-PROCX-2) for types, colours, icons, states and categories. If it fails with 401/403 (permissions not verified for non-administrators: spec FR-011), fall back to `GET {project}/_apis/wit/workitemtypes/{type}/states` per type.
2. `GET {project}/{team}/_apis/work/backlogconfiguration` per team (levels, bug placement, field roles, `workItemTypeMappedStates`).
3. `GET {project}/{team}/_apis/work/teamsettings` (hidden levels, bug behavior).
4. `GET {project}/_apis/wit/workitemtypecategories` (bug category).

Types are matched **by name** across the process and project APIs (reference names differ for derived types, API-PROCX-3). Levels are identified by the id the backlog configuration gives (`Microsoft.*Category` or `Custom.<guid>`, API-PROCX-5).

## Constitution check

I: no names in code; a test greps `src/` for the names of docs/process-matrix.md. II: unknown state → `Unknown`. IV: ≤ 3 requests per team cold, 0 warm (SC-003); 24 h cache.

## Modules

| Module                          | Responsibility                                                      | Tests (fixtures)                                                                           |
| ------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `core/process/processModel.ts`  | build `ProcessModel` from the process types answer                  | Basic, Agile, Scrum, CMMI, Agile Custom, Scrum Custom, Basic Custom                        |
| `core/process/teamBacklog.ts`   | build `TeamBacklogModel` from backlog configuration + team settings | bug behaviours off/asRequirements/asTasks; custom level; empty custom level (API-PROCX-16) |
| `core/process/stateCategory.ts` | `category(type, state)` and the predicates of FR-005                | hidden state → Unknown; type with no Proposed                                              |
| `core/process/fieldRoles.ts`    | Effort, Order, Activity, RemainingWork, Team                        | the four processes                                                                         |
| `store/processStore.ts`         | fetch, cache (memory 24 h), refresh                                 |                                                                                            |

## Data model

As in the spec's Key Entities; `StateInfo.category: 'Proposed'|'InProgress'|'Resolved'|'Completed'|'Removed'`, plus `Unknown` at classification time.

## Order of work

1. Record fixtures for the seven projects. 2. Pure builders + tests. 3. Store with cache. 4. The "no names in code" test.
