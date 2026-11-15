# Azure Boards knowledge base

How Azure Boards works, written for the people (and AI agents) who build this extension. It combines the public Microsoft Learn documentation with what the test organization actually answers.

| File                                                             | What it covers                                                                                                                   |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| [concepts.md](concepts.md)                                       | The model in one page: organization, project, process, team, area, iteration, backlog, board, sprint, and which items show where |
| [processes-and-customization.md](processes-and-customization.md) | System and inherited processes, work item types, states and categories, rules, limits                                            |
| [backlogs-and-boards.md](backlogs-and-boards.md)                 | Backlogs, backlog order, Kanban boards: columns, split columns, WIP, swimlanes, cards, and how the board fields work             |
| [teams-and-sprints.md](teams-and-sprints.md)                     | Teams, area and iteration paths, current sprint, capacity, taskboard, burndown                                                   |
| [work-items-fields-links.md](work-items-fields-links.md)         | Fields, link types, development links, tags, comments, history, delete and recycle bin                                           |
| [wiql.md](wiql.md)                                               | The query language, as it really behaves over REST                                                                               |
| [rest-api-auth-and-limits.md](rest-api-auth-and-limits.md)       | Authentication options and their deprecations, rate limits, batch, update, sync and Analytics APIs                               |
| [repos-and-pull-requests.md](repos-and-pull-requests.md)         | Branches, pull requests, reviews, policies and PR builds (phase two)                                                             |
| [open-questions.md](open-questions.md)                           | What is still unknown or contradictory, and how to find out                                                                      |

## How to read it

- **Verified** facts carry an `API-…` id from [../azure-devops-api.md](../azure-devops-api.md), where the exact request and answer are written down. They win over the docs.
- **Docs** facts cite the Microsoft Learn page (paths are relative to `https://learn.microsoft.com/en-us/azure/devops/`). The docs were read on 2026-11-14; several pages contradict each other or the real API, and those conflicts are called out.
- **Inferred** means reasoning, not a source. Treat it as a question.

When you learn something new, add it to the file of its topic (and to `../azure-devops-api.md` when you verified it). Each fact lives in one place; the other files link to it.

## The test organization

`https://dzegarra.visualstudio.com` (`dev.azure.com/dzegarra`) exists only to experiment: anything can be created, changed or deleted there. One project per system process: `My basic project`, `My Agile Project`, `My Scrum project`, `My CMMI project`, plus `My Custom project` on the inherited process "Agile Custom" (its customizations: [../phase-one-validation.md](../phase-one-validation.md#the-inherited-process-my-custom-project-process-agile-custom)). REST with the PAT of `.env`: see [../azure-devops-api.md](../azure-devops-api.md#exploring-from-a-terminal). The seeded data is described in [../phase-one-validation.md](../phase-one-validation.md#seeded-data); later experiments added:

- Agile default team board "Stories": an extra split column **Code review** (mapped to Active, WIP 3), Active split, a swimlane **Expedite**; story #16 sits in that lane.
- Agile **Team C** (same area as the default team, selects Iteration 2).
- A comment on Agile story #12 and a mention comment on #19; story #19 renamed to "[agile] Show the card's brand" (a quote, for escaping tests).
- Git repository **playground** in `My Agile Project` (throwaway): branch `feature/16-store-cards`, PR 1 linked to #16, a commit linked to #16 and #12, a branch link on #17.
- Inherited processes **Scrum Custom** (all Proposed and InProgress states of Product Backlog Item hidden, task level renamed "Steps", three empty custom portfolio levels), **CMMI Custom** (Requirement with Removed states "Cut", "Dropped" and a Resolved state "Verified"), **Basic Custom** (Issue with a Removed state, custom task-level type Defect, Task without a visible Proposed state), with the projects `My Scrum Custom project` (its boards API fails, on purpose) and `My Basic Custom project`.
- `My basic project`: teams **Gap Team** (Gap A / Gap B), **Past Team** (Lone, ended in October), **Future Team** (Gap B only) for the current-sprint rule. `My Agile Project`: **Team D** (same area, lane "D lane"), Team C lane "C lane", saved query "My Queries/My open work", Delivery Plan "Agile plan" (default team Features + Team C Stories, marker "Demo" on 20 Nov).
- `playground` repository: branch policies on `main` (1 reviewer, work item linking, build validation with pipeline `playground-ci`), PRs 1–4 (PR 2 completed with squash and closed story #12; PR 4 "Failing CI demo" is open with a queued build).
- #59 changed from User Story to Bug; #60 moved from Agile to Scrum (now a Product Backlog Item); #58 was deleted, restored and destroyed. Feature #11 has a StartDate, story #18 an emptied Description.

Exploring from a terminal: see the last section of [../azure-devops-api.md](../azure-devops-api.md).
