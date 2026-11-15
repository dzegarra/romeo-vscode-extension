# Azure Boards in one page

## The objects

- **Organization**: the tenant (`dev.azure.com/{org}`, formerly `{org}.visualstudio.com`). Fields, link types, processes and identities are defined here. Work item ids are unique across the organization (API-ORG-1).
- **Project**: has exactly one **process** (API-ORG-2), its own area and iteration trees, its own tags (API-WI-13), teams, repositories, queries.
- **Process**: defines work item types, their states (each in a state category), fields, rules, form layout and **backlog levels**. Four system processes (Basic, Agile, Scrum, CMMI) are locked; organizations customize **inherited** copies ([processes-and-customization.md](processes-and-customization.md)).
- **Team**: a slice of the project. Created with its own backlogs, boards, sprints, dashboards and a security group `[Project]\Team`. Up to 5,000 per project. A new project has a default team named after the project (docs: `organizations/settings/about-teams-and-settings`).
- **Area path** (`System.AreaPath`): a tree that says _who owns_ an item. A team selects areas (each with or without sub-areas).
- **Iteration path** (`System.IterationPath`): a tree that says _when_. A team selects sprints from it, plus a **backlog iteration** (the root of everything it plans) and a default iteration for new items.

## Who sees an item where

An item belongs to a team's views when both hold:

1. its **area** is one of the team's areas (or under one with "include sub-areas"), and
2. its **iteration** is the team's backlog iteration or under it.

Then (docs: `boards/backlogs/create-your-backlog`; verified API-TEAM-14, 004 story 5):

| View                                     | Shows                                                                  | Hides                                                                                                                                                                     |
| ---------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Portfolio and product **backlogs**       | the types of the level, ordered by the Order field                     | `Completed` and `Removed` items; `InProgress` items when "In progress items" is off; closed items not changed for 183 days; more than 999 (or 10,000, see open questions) |
| **Kanban board** (one per backlog level) | items of the level, in the column mapped to their state                | unmapped states; Removed; more than 1,000 cards outside the first and last columns                                                                                        |
| **Sprint backlog / taskboard**           | requirement-level items and their tasks whose iteration is that sprint | parents at the same level (only the leaf of a same-category chain shows)                                                                                                  |

Other rules that hide items: a work item type that is disabled; a parent and child of the same category ("only the leaf node appears"); a parent in a project with another process.

## Levels

Ranked from the top: portfolio levels (Epics, Features; up to 5 portfolio levels per process), the **requirement** level (Stories, Backlog items, Issues, Requirements), the **task** level. Each level is a work item category (`Microsoft.EpicCategory`, …). Bugs are placed by **each team**: with requirements, with tasks, or nowhere (API-TEAM-5). Teams can hide levels (API-TEAM-4).

## States

Every state of every type is in one of five categories (API-PROC-4): **Proposed** (first board column), **InProgress**, **Resolved** (behaves like in progress in most tools), **Completed** (exactly one per type; last board column; leaves backlogs), **Removed** (hidden everywhere, still queryable). Entering InProgress sets Activated By/Date, Resolved sets Resolved By/Date, Completed sets Closed By/Date; moving back clears them (docs: `boards/work-items/workflow-and-state-categories`; verified API-WI-4).

## Three ways to read data

1. **REST** (`_apis/wit`, `_apis/work`): live, per object, rate-limited ([rest-api-auth-and-limits.md](rest-api-auth-and-limits.md)).
2. **WIQL** queries return ids only ([wiql.md](wiql.md)); fields come from a batch read.
3. **Analytics** (OData on `analytics.dev.azure.com`): history and aggregates, up to ~30 s behind, needs Basic access.
