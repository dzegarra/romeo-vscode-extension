# Teams, areas and sprints

Page paths are under `https://learn.microsoft.com/en-us/azure/devops/`.

## Teams

- Default team named after the project; can be renamed, and another team made default. 5,000 teams per project. A person can be in several teams (`organizations/settings/about-teams-and-settings`).
- Team settings: areas (with or without sub-areas, one default area), backlog iteration, default iteration (or `@CurrentIteration`), selected sprints, backlog levels shown, bug behavior, working days (API-TEAM-4).
- A team made through the API starts with nothing: no members (not even its creator), no area, no backlog iteration, no sprints (API-TEAM-2, API-TEAM-3).
- `[System.AssignedTo] IN GROUP '[Project]\Team'` finds work of the team's members (API-WIQL-12).
- Team field: all four processes use Area Path (API-TEAM-6). The docs read do not describe another team field; `teamfieldvalues.field` says which one a team uses.

## Areas and iterations

- Both are classification-node trees, depth up to 14 (docs disagree: "fewer than 14"), 10,000 nodes per project, 300 per team. Node names ≤ 255 chars, full path ≤ 4,000; no `\ / : * ? " < > | # $ & +`, not `.` or `..`, not reserved device names (`organizations/settings/about-areas-iterations`).
- Two path formats (API-TEAM-8): `\Project\Iteration\R1\Sprint 1` (nodes) vs `Project\R1\Sprint 1` (work items, team settings).
- Renaming or moving a node updates items and queries; deleting one asks for a replacement node. Deleting or reshaping paths loses burndown and velocity history.
- Sprints have no dates until someone sets them. Iterations enforce nothing.
- Shared areas between teams are allowed but cause surprises (shared cards, boards moving each other's items).

## The current sprint

- Azure DevOps computes `timeFrame` (`past`, `current`, `future`) per team sprint; the organization time zone "affects all iteration dates" (`organizations/accounts/change-time-zone`). The docs do not state the rule.
- **The rule, verified** (API-TEAM-11): current = the latest sprint that has started, kept until the next one starts (even weeks after it ended); if none has started, the first one. Undated sprints are `future` and listed last (API-TEAM-10). Overlapping sprints are accepted (which one is current during the overlap: open). Only a team with no sprint has no current one (404, API-TEAM-13).
- `@CurrentIteration` uses the team in the URL or in the macro `@CurrentIteration('[Project]\Team')`, and works over REST despite the docs saying web only (API-WIQL-2, API-WIQL-10). `@CurrentIteration ± n` fails if the team has no such sprint (API-WIQL-3).
- New items created from the Work Items page take the user's last iteration, not the team default.

## Capacity, days off, working days

- Capacity per sprint, per member, per activity (Activity, or Discipline in CMMI), in free units (usually hours per day). Team days off and member days off; copying from the previous sprint copies capacity and activity, not days off. Edit needs Team or Project Administrator; Stakeholders can't see it (`boards/sprints/set-capacity`).
- API: `capacities` empty until someone fills the page; `teamdaysoff` (API-TEAM-15). Working days are a team setting (API-TEAM-4).

## Taskboard and burndown

- Taskboard: rows = requirement items (or people), columns = task states (customizable per team); only leaf nodes show; 1,000 tasks max. Moving a task to Done sets Remaining Work to 0 except in CMMI. Moving a parent to another sprint moves its open tasks too (`boards/sprints/task-board`).
- Sprint backlog API: `teamsettings/iterations/{id}/workitems` (API-TEAM-14).
- Burndown (Analytics-based): count of items or sum of Story Points / Effort / Size / Remaining Work; ideal trend from working days (`report/dashboards/configure-sprint-burndown`).
- Planning pane shows the current and the next 10 sprints.
