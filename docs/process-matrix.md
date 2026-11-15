# The four system processes side by side

What the extension has to cope with, read from the test organization on 2026-11-14 (default team of each project, defaults left as Azure DevOps creates them). Facts and their ids: [azure-devops-api.md](azure-devops-api.md). An inherited process can rename, add and hide all of this, so no row below may be written into the code.

## Backlog levels (rank: name → types)

| Rank            | Basic                                      | Agile                 | Scrum                                         | CMMI                                |
| --------------- | ------------------------------------------ | --------------------- | --------------------------------------------- | ----------------------------------- |
| 4               | —                                          | Epics → Epic (hidden) | Epics → Epic (hidden)                         | Epics → Epic (hidden)               |
| 3               | Epics → Epic                               | Features → Feature    | Features → Feature                            | Features → Feature                  |
| 2 (requirement) | Issues → Issue                             | Stories → User Story  | Backlog items → Product Backlog Item, **Bug** | Requirements → Requirement          |
| 1 (task)        | Tasks → Task                               | Tasks → Task, **Bug** | Tasks → Task                                  | Tasks → Task, **Bug**               |
| Bug setting     | `off` (no Bug type; Issue is the bug type) | `asTasks`             | `asRequirements`                              | `asTasks`                           |
| Off any backlog | —                                          | Issue                 | Impediment                                    | Issue, Change Request, Risk, Review |

"Hidden" is the team's `backlogVisibilities`; the level still exists and items can be in it.

## States and their categories (backlog types)

| Type                                  | Proposed      | InProgress           | Resolved     | Completed | Removed |
| ------------------------------------- | ------------- | -------------------- | ------------ | --------- | ------- |
| Basic Epic, Issue, Task               | To Do         | Doing                | —            | Done      | —       |
| Agile Epic, Feature, User Story       | New           | Active, **Resolved** | —            | Closed    | Removed |
| Agile Task                            | New           | Active               | —            | Closed    | Removed |
| Agile Bug                             | New           | Active               | **Resolved** | Closed    | —       |
| Scrum Epic, Feature                   | New           | In Progress          | —            | Done      | Removed |
| Scrum Product Backlog Item, Bug       | New, Approved | Committed            | —            | Done      | Removed |
| Scrum Task                            | To Do         | In Progress          | —            | Done      | Removed |
| CMMI Epic, Feature, Requirement, Task | Proposed      | Active, **Resolved** | —            | Closed    | —       |
| CMMI Bug                              | Proposed      | Active               | **Resolved** | Closed    | —       |

The same state name, Resolved, is "still in progress" on an Agile User Story and "fixed, to verify" on an Agile Bug: classify by the category of the type's state, never by the name.

## Fields with a role (`backlogFields.typeFields`)

| Role           | Basic                                                | Agile                                   | Scrum                                   | CMMI                               |
| -------------- | ---------------------------------------------------- | --------------------------------------- | --------------------------------------- | ---------------------------------- |
| Effort         | `Microsoft.VSTS.Scheduling.Effort`                   | `Microsoft.VSTS.Scheduling.StoryPoints` | `Microsoft.VSTS.Scheduling.Effort`      | `Microsoft.VSTS.Scheduling.Size`   |
| Order          | `Microsoft.VSTS.Common.StackRank`                    | `Microsoft.VSTS.Common.StackRank`       | `Microsoft.VSTS.Common.BacklogPriority` | `Microsoft.VSTS.Common.StackRank`  |
| Activity       | `Microsoft.VSTS.Common.Activity`                     | `Microsoft.VSTS.Common.Activity`        | `Microsoft.VSTS.Common.Activity`        | `Microsoft.VSTS.Common.Discipline` |
| Remaining work | `Microsoft.VSTS.Scheduling.RemainingWork` (all four) |                                         |                                         |                                    |
| Team field     | `System.AreaPath` (all four)                         |                                         |                                         |                                    |

## Dates filled on state changes

| Field                                   | Basic | Agile                           | Scrum | CMMI                            |
| --------------------------------------- | ----- | ------------------------------- | ----- | ------------------------------- |
| `Microsoft.VSTS.Common.ActivatedDate`   | ✓     | ✓                               | ✓     | ✓                               |
| `Microsoft.VSTS.Common.ResolvedDate`    | —     | ✓ (types with a Resolved state) | —     | ✓ (types with a Resolved state) |
| `Microsoft.VSTS.Common.ClosedDate`      | ✓     | ✓                               | ✓     | ✓                               |
| `Microsoft.VSTS.Common.StateChangeDate` | ✓     | ✓                               | ✓     | ✓                               |
