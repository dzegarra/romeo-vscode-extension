# Implementation Plan: Teams and sprints

**Spec**: [spec.md](spec.md) · **Architecture**: [../../docs/architecture.md](../../docs/architecture.md) · **Status**: Draft

## Technical context

- `GET {org}/_apis/teams?$mine=true` (7.1-preview, API-TEAM-1) once, filtered by project; all teams of the project for **Choose teams…** and for 004 story 5.
- Per followed team: `teamsettings` (working days, bug behavior), `teamsettings/teamfieldvalues` (areas), `teamsettings/iterations` without `$timeframe` (all sprints with `timeFrame`, API-TEAM-7). The current sprint is the one with `timeFrame: "current"` (API-TEAM-11); none when the list is empty (`$timeframe=current` would answer 404, API-TEAM-13).
- Dates are date-only (API-TEAM-9).

## Constitution check

II: unconfigured teams are states, not errors (FR-007). IV: 1 + 3 per team cold, 0 within an hour (SC-002).

## Modules

| Module                        | Responsibility                                                             | Tests                                            |
| ----------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------ |
| `core/sprints/teamSprints.ts` | current sprint, grouping by path, "ended / starts / no dates" status       | Gap, Past, Future, Team B, CMMI overlap, undated |
| `core/sprints/workingDays.ts` | days left (today included, finish included, team working days)             | the spec's scenarios; DST days                   |
| `core/sprints/paths.ts`       | node path ↔ item path (API-TEAM-8)                                         | nested paths                                     |
| `store/teamStore.ts`          | followed teams (setting), team data cache 1 h, reload on local date change |                                                  |
| `views/chooseTeams.ts`        | QuickPick, my teams first                                                  |                                                  |

## Settings

`romeo-azdo.teams.followed` (application scope, map `org/project → team ids`); `romeo-azdo.sprints.countDaysOff` (default off: one extra request per team and sprint).

## Order of work

1. Fixtures (five default teams, Team B, Gap/Past/Future teams). 2. Pure modules. 3. Store. 4. Choose teams.

## Open

- Overlap rule (API-TEAM-12) is read on 2026-11-16; the code relies on `timeFrame`, so it only affects tests.
