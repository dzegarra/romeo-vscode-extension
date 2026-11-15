# Processes and their customization

Page paths are under `https://learn.microsoft.com/en-us/azure/devops/`. Side-by-side defaults of the four system processes: [../process-matrix.md](../process-matrix.md).

## System processes

- Basic, Agile, Scrum, CMMI: locked, maintained by Microsoft; inherited processes pick up Microsoft's updates (`organizations/settings/work/inheritance-process-model`).
- Hidden types in every process except Basic's test types: Test Plan, Test Suite, Test Case, Shared Steps, Shared Parameter, Code Review Request/Response, Feedback Request/Response, in `Microsoft.HiddenCategory` (verified API-PROC-6, API-PROC-7). Basic in the test org also has the test, code review and feedback types.
- CMMI has no Removed state by default (Closed with reason Deferred or Rejected instead); Basic has none either (API-PROC-5).
- Task fields: Agile and CMMI tasks have Original Estimate, Remaining Work, Completed Work; Basic and Scrum tasks have Remaining Work only (`boards/work-items/guidance/choose-process`).
- CMMI assigns new items to their creator (verified API-WI-10; not found in the docs).

## Inherited processes: what can change

| Object         | Can                                                                                                                                                                                                     | Cannot                                                                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Process        | create from a system process, rename (≤ 128 chars), enable/disable, set as default; 256 per organization                                                                                                | inherit from another inherited process                                                                                                 |
| Work item type | add custom types (≤ 64 per process), change color, icon, description; disable (no new items, existing ones stay); destroy a custom type (deletes its items)                                             | rename a type once created; delete an inherited type (only disable)                                                                    |
| State          | add custom states (name, category, color), change a custom state's category and color, remove custom states, hide inherited ones; 2 to 32 states per type; at least one Proposed or InProgress          | rename, recolor or recategorize inherited states; have two Completed states (adding one hides the other); custom reasons               |
| Transitions    | any-to-any by default; restrict with rules                                                                                                                                                              | define transitions explicitly                                                                                                          |
| Field          | custom fields `Custom.<NameWithoutSpaces>`, organization-wide names (8,192 per org), picklists (2,048 per org, 2,048 items, ≤ 256 chars), identity, HTML, boolean; change label; hide; required/default | change a field's name or type; customize State, Reason, Area, Iteration, Assigned To in the header; global lists                       |
| Backlog level  | rename, recolor, add types, change default type; add custom portfolio levels (≤ 5 portfolio levels); add types to the requirement and task levels                                                       | insert a level between existing ones, reorder levels, add a task-like level, put a type in two levels, remove Task from the task level |
| Rules          | up to 2 conditions and 10 actions per rule (state-transition rules: 1 condition); 1,024 rules per type                                                                                                  | math, nested conditions; Area Path as a target                                                                                         |

Docs: `organizations/settings/work/customize-process-workflow`, `customize-process-backlogs-boards`, `customize-process-work-item-type`, `customize-process-field`, `custom-rules`, `rule-reference`, `object-limits`. **Conflicts in the docs**: fields per process 512 (inheritance page) vs 1,024 (object-limits, customize-field); custom fields per type 64 vs 1,024; whether inherited types can be added to a backlog (one page says no, another gives the steps); whether a project can change process (one page says no, the change-process articles show how).

## Rules (inherited model)

- Conditions: item created; state changed to / from; field equals / not equals; field changed / not changed; current user is (not) in a group.
- Actions: set value, copy from field, clear, set current time, set current user, make required, make read-only, hide field (group condition only), restrict transition to a state (group condition only).
- System rules generated automatically: any-to-any transitions; Created/Activated/Resolved/Closed By and Date on state changes; State Change Date.
- Rules apply on every client, the REST API included. `bypassRules=true` on an update skips them and needs the project permission "Bypass rules on work item updates" (`rule-reference`).
- Too many rules can fail saves with an SQL error (one expression per project).

## What this means for the extension

- Read types, states, categories and levels at runtime; the category is the only stable meaning of a state (002/FR-004).
- A save can fail on rules the user cannot see (required, read-only, restricted transitions): show the server message (`TF401320: Rule Error for field …`, seen in API-BOARD-5).
- Reference names, never labels: labels can be renamed.
- Expect `Custom.*` fields, custom portfolio levels with their own category ids, and hidden inherited states on old items (they still carry the hidden state).

## Verified on an inherited process

On "Agile Custom" / `My Custom project` (API-PROCX-1 to API-PROCX-12):

- The project reports the inherited process's own name and id; the parent is in the process list.
- Customizing an inherited type derives it (`AgileCustom.UserStory` in the process API, still `Microsoft.VSTS.WorkItemTypes.UserStory` and "User Story" in the project API).
- Backlog levels are behaviors; a custom portfolio level's id is `Custom.<guid>`, it is not a work item category, it ranks above the existing levels and starts hidden for teams.
- Hidden states disappear from the project metadata but stay on items; items can leave them, not re-enter. Unhide = delete the override.
- A custom Completed state hides the inherited one, as the docs say.
- Rules, required fields and picklists are enforced on REST writes; `validateOnly=true` checks without saving.
- A disabled type blocks creation only.
- The team board gets a column for a new state, but a type added to the level later can be mapped oddly (Spike → New in the "In Review" column).
- Limits enforced: 5 portfolio levels (Epics and Features included), custom levels only at portfolio level, one level per type (API-PROCX-13).
- Not enforced, despite the docs: a type can lose all its Proposed and InProgress states; new items are then born InProgress or Completed (API-PROCX-14). Such a requirement type breaks the team's board API (API-PROCX-15).
- The bug category stays the system one: a custom "Defect" type in Basic is not a bug type (API-PROCX-16).
