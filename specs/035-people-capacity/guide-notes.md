# Guide notes: People and capacity

The source for the user guide of 035, kept with the spec so the last implement chat writes the guide from it without re-reading the specify chat. It holds the explanations and examples behind the rules (the rules themselves are in [spec.md](spec.md); cite them, don't copy them). The guide task of the last implement chat:

- writes `docs/guide/people-and-capacity.md` from the sections below, in the voice of the other guides (task-oriented, second person, short);
- adds to `docs/guide/release-planner.md` one short section, "See people and capacity", linking to it;
- adds `romeo-azdo.planner.capacity` and `romeo-azdo.planner.daysOffInMeters` to `docs/guide/settings.md` (Release planner);
- corrects these notes first where the build differs from them (constitution VIII), then deletes nothing here: the notes stay as the record.

## What the planner answers

Two questions, across every sprint of the release: **who is overbooked**, and **who should take this work**. The People layout answers both for everyone; the drawer answers them next to the board while you plan in Teams.

## Choose a capacity mode (once per project)

The planner counts capacity in one of two ways, for the whole project. Neither is better: pick the one your teams already use.

|                            | **Task hours**                                  | **PBI estimates**                     |
| -------------------------- | ----------------------------------------------- | ------------------------------------- |
| Who is assigned            | Tasks (each with Remaining Work and Activity)   | PBIs (Tasks optional)                 |
| What PBI estimates are for | velocity and forecast only                      | the load itself                       |
| A person's load            | Remaining Work of their Tasks in the sprint     | estimates of their PBIs in the sprint |
| Unit                       | hours                                           | your estimate unit (points, days…)    |
| Assign in the planner      | no (Tasks are not on the board)                 | yes                                   |
| Drawer                     | hours each skill needs vs hours its people have | who is over, who could take a PBI     |

**Off** (the default): People shows lanes and cards, with no meter, bar, pool, warning or drawer, no assignment, and nothing more read.

**Why is Task hours unavailable?** (linked from Capacity settings): it needs the task type's Activity and Remaining Work fields (002/FR-007 roles). A process without them (an inherited process that removed them from the Task) can't count Task hours; add the fields back to the Task type in the process settings, or use PBI estimates. Link to Microsoft's capacity docs from the Task hours option: https://learn.microsoft.com/azure/devops/boards/sprints/set-capacity.

**Why per project, not per team**: a person can be in two teams; with two modes their load would be in hours in one and points in the other, and nothing could add or compare them. One mode gives one unit across the planner.

## What to fill in Azure DevOps

Both modes take availability from the team's **Capacity** page of each sprint (Boards › Sprints › Capacity): each member's activities with hours per day, their days off, and the team's days off; the working days come from the team's settings. Nothing else is entered in the extension.

- A person's hours in a sprint = (sum of their activities' hours per day) × (working days − team days off − own days off).
- Task hours, current sprint: only the days from today to the sprint's end count, as on the Capacity page.
- A sprint nobody filled, a past sprint and a projected sprint show load only (italic), never "over".

Example: Ana, 6 h/day Development, 10 working days, 1 team day off, 2 own days off → 6 × (10 − 1 − 2) = 42 h.

## PBI estimates: from hours to your unit

The estimate field is the process default (Effort in Scrum and Basic, Story Points in Agile, Size in CMMI) unless you choose another number field. Hours become estimate units in one of two ways.

**Why estimates are compared with hours** (linked from Capacity settings, "Why hours?"): Azure DevOps keeps availability only in hours (the Capacity page), and a person's load in this mode is in your estimate unit. To say whether someone is over, the two must be in one unit. Velocity share keeps estimates relative: hours never become points by a fixed rate, they only split the team's own measured velocity among its people by who is around; your points still mean what the team says they mean. Fixed ratio is for teams whose estimates already stand for time.

- **Velocity share**: the team's velocity (average estimate total of the PBIs finished in its last N sprints, 3 by default) is shared by hours: a person gets velocity × their hours ÷ the team's hours in that sprint. Needs history; with none, "No velocity yet" and load only. Each team uses its own velocity: teams move at different speeds, but the unit stays the same.
  Example: velocity 30, team 200 h, Ana 42 h → 30 × 42 ÷ 200 = 6.3.
- **Fixed ratio**: units per ideal day × focus factor × hours ÷ hours in an ideal day (defaults 1, 1, 8). No history needed; with ratio 1 it suits teams that estimate in days.
  Example, with a focus factor of 0.8: 1 × 0.8 × 42 ÷ 8 = 4.2.

A PBI counts whole for its one assignee (a shared PBI is a known limit). Task hours are never added to an estimate; they may appear in a hover. A PBI with no estimate counts 0 and is counted apart ("2 not estimated").

## Skills

Azure DevOps has no skills; the planner uses the Capacity page's **activities** (Development, Design, Testing, or your own custom ones).

- **People's skills**, both modes: the activities they have hours in, per team and per sprint. Someone can be Design in one sprint and Development in the next.
- **Task hours**: a Task's skill is its Activity field (Discipline in CMMI). Nothing to set up.
- **PBI estimates**: you list the project's skill rules, in order; the first rule that matches a PBI or Bug gives its skill (activities are process-wide, so rules are project-wide):
  - each rule: a tag (or a tag prefix), an area path (covers its children), a field value (a picklist is easiest) or a title pattern (a regular expression; `^\[UI\]` reads `[UI] Login page` and never matches "UID generator"), and the activity it maps to;
  - example: Rule 1 tag `skill:ui` → UI; Rule 2 title pattern `\[UI\]` → UI; a value with the same name as an activity maps itself (case ignored) when the rule names none; the screen counts the items no rule matches, and the People header says when a rule matches nothing;
  - one skill per PBI. Split work that needs two skills into two PBIs;
  - a PBI with no mapped value counts in its person's and team's totals, in no skill.
- Hours in the unassigned activity (no activity chosen on the Capacity page) count in the person's total, never in a skill.
- **Skill bars**: each skill group shows, per sprint, the work of that skill against the hours of the people with that activity. An activity some work needs and nobody has shows a bar against 0, in red: the gap is the point.
- **Warning** (PBI estimates): a PBI assigned to someone with no hours in its skill's activity that sprint is marked "No capacity in Design".

## The People layout

Two groupings, switched in the People header. **By team** (for team leads): one section per planner team (a person in two teams appears in each, with that team's sprints, capacity and work: Azure DevOps keeps capacity per team, and sprint dates can differ). In a section: skill groups (thick bar), people by name (thin meter), then (PBI estimates) one pool lane per skill holding its unassigned PBIs, and a "No skill" pool when no rule finds a skill. **By person** (for people managers): one section per person, a lane per team they are in (thin meter), and a thick header bar with their whole load; where teams' sprints differ, the bar splits at every boundary and shares each sprint by working days (one decimal there). Unassigned items sit in an Unassigned section at the bottom, a lane per team, folding like a person's; the header warns "5 unassigned · at the bottom": check it stays empty. A cell is a meter (done green, in progress blue, not started grey; "8/10", red number when the open work is over) and the person's cards. "No skill" lists people with no activity hours, with **Open Capacity page**. **People** (header) hides people you don't plan for (still team members, or added only for queries); kept per project; someone hidden who still has items keeps the lane. Past sprints have no capacity read: their meters show the states and the total only, and no "No capacity" mark. Refresh reads everything again.

## Assign work (PBI estimates only)

With **Edit plan** on: drop a card on a person's lane in People (also moves it to that cell's sprint), on a pool (leaves it unassigned; only a PBI of that skill), on a row of the drawer (sprint kept), or use **Assign to…** on the card's menu, a list ranked like the drawer. Always asked: the dialog shows "Ann → Bo", the moves and Bo's capacity per sprint. Tasks keep their assignee. Only within the item's own team: move it to the other team first (drop on that team's Feature). Undo puts the old person back.

**Ranking** (drawer, Assign to…, later the Suggestions): the PBI's team first, then the other teams; within each, people with its skill, by most free room in its sprint (free room = capacity − open load, never below 0), then by name; people with no capacity that sprint last.

## The drawer in Teams

Option **People capacity in Teams**. PBI estimates: one row per person and team; "N over" in the header shows only them; selecting a PBI pins its owner, ranks the rest and previews it on each row ("+3", red where it would tip them over); drop on a row to assign. Task hours: one row per skill and team, "34h / 40h" per sprint, red when short; open a row to see its people.

## Edit an estimate

With Edit plan on, click a PBI's estimate on its card, type, Enter. Esc closes. Undo restores it.

## Not covered yet

- Bugs count in no load: a later spec decides how, following each team's Bug setting (bugs as requirements, as tasks, or off).
- Capacity in the sidebar, timeline or status bar: a later spec.
