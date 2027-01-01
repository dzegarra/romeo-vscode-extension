# Feature Specification: Release planner, part 4 (People and capacity)

**Feature Branch**: `035-people-capacity`

**Created**: 2026-12-06

**Status**: Draft

**Input**: "035", the fourth part of the Release planner ([specs/README.md](../README.md#release-planner-in-parts)): the People layout, capacity, pools, skills and the drawer (PLANNER-7, 9, 24, 38, 61, 62, 142, 147, 148, 154, 173–179, 190, 193, 194, 198) and estimates (75). It builds on [032](../032-release-planner/spec.md) (terms **Epic**, **Feature**, **PBI**, **Bug** as levels, 032/FR-006; the day axis and cadences, FR-003, FR-004; the lock, drop target, writes, Changes and Undo, FR-011–FR-014), [033](../033-feature-moves-dates/spec.md) (picks, FR-009, FR-010) and [034](../034-link-editing/spec.md).

Owner decisions of 2026-12-06: (1) two capacity modes, neither recommended: **Task hours** (the Azure DevOps model) and **PBI estimates**, chosen **per project** (revised the same day from per team: a person in two teams must be counted in one unit), so the whole planner has one unit; (2) skills are the Capacity page's **activities**: a person's skills are the activities they have capacity in, a PBI's (or Bug's) skill comes from a per-team source mapped to an activity; (3) skills by mode: in PBI estimates a PBI's or Bug's skill comes from its team's source (tags, title pattern, area path or a field) mapped to an activity; in Task hours a Task's skill is its Activity; in both, people's skills are their activities on the team's Capacity page, per sprint; (4) PBIs are assigned from the planner (People, the drawer, the card menu) only in PBI estimates: in Task hours the Tasks carry the assignment and are not on the board, so the drawer shows instead, per sprint, the hours each skill needs against the hours its people have; (5) Bugs stay out of capacity (PLANNER-189 goes to a later Bugs spec that follows the team's bug setting, API-TEAM-4). Old FE/BE skills, the `UI]` title rule (PLANNER-10), the skills setting and its editor (SKILL-1–11), days per point (PLANNER-4, 5) and the 2-day guess for a Done PBI without an estimate are not ported (constitution I).

Owner decisions of the 2026-12-06 design round: (6) capacity **Off** is a mode and the default: People still shows lanes and cards, but no capacity anywhere (no meter, skill bar, pool, warning or drawer); (7) People has two groupings, **By team** (team › skill › person) and **By person** (person › one lane per team); (8) skill rules are **project-wide**, an ordered list, first match wins (activities are process-wide); (9) the UI never says "PBI": it uses the process's requirement-level name ("User Story estimates"); below "PBI" names that level; (10) the People layout is its own VS Code panel, the **Capacity planner**, so it can sit beside the Release planner; the Release planner keeps the Teams layout and the drawer.

## Old files (port source)

Old project `vscode-azdo-workitems`, `docs/rules/8-release-planner.md` and `docs/decisions/8-release-planner.md`: the behaviour this spec keeps unless an FR below changes it.

- Model (`src/views/planner/`): `capacity.ts`, `estimates.ts`, `plannerPeople.ts`, `plannerCandidates.ts` (`rankCandidates`), and the People and drop-on-a-person parts of `plannerMove.ts`, `plannerWrites.ts`.
- Webview (`src/views/planner/webview/`): `plannerPeopleLayout.ts`, `plannerMeter.ts`, `plannerDrawer.ts`, and the components `PeopleBoard`, `LoadMeter`, `CapacityDrawer`, `CapacityDrawerHost`, `EstimateCard`.
- Tests: the `.test.ts(x)` next to each of them, with old process names and FE/BE replaced.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - See each person's load per sprint (Priority: P1)

The lead opens the **Capacity planner** (from the Release planner's toolbar or a command), a panel of its own beside the Release planner, on the same release and plan. Each planner team is a section, named in a first column; in it, one lane per person with work in the release, then one lane per skill pool. Each cell of a person's lane is a load meter for that team's sprint (planned against capacity, red number when over, green By person when it fits) and the person's cards.

**Why this priority**: who is overloaded in which sprint is the question the planner exists to answer.

**Independent Test**: on the test organization, the project in PBI-estimates mode with a fixed ratio of 1 and a member with 6 h a day and 2 days off in sprint 5: their sprint-5 meter shows the sum of their PBIs' estimates against their available days, and the days off are named on hover.

**Acceptance Scenarios**:

1. **Given** capacity Off for the project (the default), **Then** lanes and cards show with no meter, skill bar, pool, warning or drawer, and the People header offers "Choose how this project counts capacity…".
2. **Given** the By person grouping, **Then** each person has one section with a lane per team they are in, so their whole load is in one place.
3. **Given** a sprint with no Capacity data for a person (nobody filled it), **Then** the meter shows load only, italic, and no "over".
4. **Given** a person in Team A and Team C, **Then** they have a lane in each section, each with that team's sprints, capacity and work.

---

### User Story 2 - Choose how the project counts capacity (Priority: P1)

From the Capacity planner's header, the lead opens **Capacity settings** and chooses, for the project, the mode (Off, Task hours or PBI estimates), the estimate field and, for PBI estimates, how hours become estimate units and the skill rules (US4).

**Why this priority**: without it there is no capacity, only load.

**Independent Test**: set the project to Task hours: every meter reads in hours; switch it to PBI estimates with velocity share over 3 sprints: every meter reads in estimate units, each team's capacity from its own velocity, with no reads beyond those the new mode needs.

**Acceptance Scenarios**:

1. **Given** velocity share and a team with only one past sprint, **Then** the velocity is that sprint's; with none, the meters show load only and the footer says "No velocity yet".
2. **Given** an estimate field override that is not a number field of the requirement level's types, **Then** the screen refuses it and says why.

---

### User Story 3 - Task hours: remaining work against capacity (Priority: P2)

In a project counted in Task hours, a meter is the Remaining Work of the person's Tasks in that sprint against their capacity hours; each skill group shows the team's bar per activity.

**Why this priority**: it is the Azure DevOps Capacity page across a whole release, for teams that work with Task hours.

**Independent Test**: the project in Task hours, Team A's current sprint, a member with 6 h/day: their meter shows the Remaining Work of their Tasks against 6 h × the working days left from today; unassigned Tasks add to the team and activity bars only.

**Acceptance Scenarios**:

1. **Given** a Task with an Activity nobody has capacity in, **Then** that activity's bar shows the load against 0, in red.
2. **Given** the option "Check each person's activities" on, **Then** a person whose Tasks of an activity exceed their capacity in it is marked over for that activity.

---

### User Story 4 - Skills from activities, pools and warnings (Priority: P2)

In PBI estimates, the lead lists the project's skill rules, in order (a tag, an area path, a field value or a title pattern, each to an activity; the first rule that matches wins); in Task hours the skill is each Task's Activity, with nothing to set. People lanes are grouped by skill, unassigned PBIs sit in their skill's pool, and each skill group has a bar per sprint.

**Why this priority**: capacity per person hides that the team may have no one free for the frontend work.

**Independent Test**: the project in PBI estimates; rules tag `UI` → Design and title pattern `\[Frontend\]` → Design: a PBI tagged `UI` and assigned to a member with capacity only in Development shows the warning "No capacity in Design"; an unassigned one sits in the Design pool.

**Acceptance Scenarios**:

1. **Given** a tag rule whose value is `design` with no activity chosen and an activity `Design`, **Then** it maps to it (same name, case ignored).
2. **Given** a PBI whose values map to no activity, **Then** it counts in its person's and the team's totals and in no skill.

---

### User Story 5 - Assign PBIs to people (Priority: P2)

With the project in PBI estimates and Edit plan on, the lead gives a PBI or Bug (or the picked ones) to someone from anywhere in the planner: by dropping it on a person's lane or a pool in People (moved to that cell's sprint when it is another one), by dropping it on a person's row in the drawer, or with **Assign to…** on the card's menu, which lists the people ranked as in the drawer.

**Why this priority**: balancing load is the next step after seeing it.

**Independent Test**: drop a PBI of Ann onto Bo's lane in the next sprint: the dialog lists "Ann → Bo", the move, and Bo's capacity in that sprint; after confirm the item has Bo as assignee and the new sprint; Undo puts Ann and the old sprint back.

**Acceptance Scenarios**:

1. **Given** a PBI whose skill is Development, **When** it is dropped on the Design pool, **Then** the drop is refused with the reason.
2. **Given** an unassigned PBI selected in Teams, **When** it is dropped on Bo's row in the drawer, **Then** the same dialog asks, and the PBI keeps its sprint.
3. **Given** the project in Task hours or Off, **Then** no lane, drawer row or card menu offers to assign; a drag in People is a plain move (032).

---

### User Story 6 - Edit an estimate on the card (Priority: P3)

With Edit plan on, a click on a PBI's estimate opens a small editor; Enter writes the team's estimate field, Esc closes.

**Why this priority**: estimates are often filled while planning, and a trip to the form breaks the flow.

**Independent Test**: set a PBI's estimate from empty to 3: the field holds 3, the meter and the footer's "not estimated" count update, and Undo empties it again.

---

### User Story 7 - Capacity while planning in Teams (Priority: P3)

In the Teams layout, the option "People capacity in Teams" docks a drawer at the bottom, on the board's days. In PBI estimates it answers who is overbooked and who should take a PBI: one row per person and team; selecting a PBI ranks the people who could take it and previews its estimate on each row; dropping it on a row assigns it (US5). In Task hours it answers whether each skill has enough people: one row per skill and team, the hours its Tasks need in each sprint against the hours of the people with that activity; a row opens to its people's meters.

**Why this priority**: People already shows the numbers; the drawer puts them next to the PBIs being planned.

**Independent Test**: PBI estimates: select an unassigned PBI of skill Design, estimate 3, in Team C: Team C's people with Design capacity come first by free room in its sprint, each row reads "+3" and turns red where it would go over; "2 over" in the header limits the rows to the two overbooked people. Task hours: Team A's Development row reads "34h / 40h" in the current sprint, red when the need is above the hours.

**Acceptance Scenarios**:

1. **Given** PBI estimates and a selected PBI with no sprint, no estimate or no skill, **Then** the ranking still runs without the missing part (no "+N" without an estimate; no skill groups without a skill).
2. **Given** Task hours and an activity some Tasks need but nobody has capacity in, **Then** its row shows the need against 0h, in red.

### Edge Cases

- Task hours, Tasks under a PBI assigned to someone else: the PBI card is in its assignee's lane; the hours count for each Task's assignee.
- PBI estimates: Task hours are never added to the estimate; they may be named in the hover.
- A PBI with no estimate counts 0 and is counted apart ("2 not estimated" in the meter's hover).
- Capacity in the unassigned activity (no name, API-TEAM-19) counts in the person's total and in no skill.
- A person with capacity but no work in the release: listed, unless hidden by the People filter (FR-022).
- A sprint in the past or projected (no Capacity data read): load only, italic, no "over".
- A process with no Activity or Remaining Work role (002/FR-007): Task hours cannot be chosen; skills are off.
- A Bug card: shown in its assignee's lane (or its skill's pool when unassigned), with a skill and the warning as a PBI, counted in no load (Bugs spec later).
- A rule whose field is removed or renamed: that rule is off, the screen says why.
- A PBI moved to another team's lane (033/FR-008): it counts in its new team's section from the next load.

## Requirements _(mandatory)_

### Layout (ports, with these changes)

- **FR-001**: **People layout** (PLANNER-38, 24, 147 changed): one section per planner team, in the order of `planner.teams`, snapping to that team's sprints (032/FR-004). Each team is a cell of a first column, left of the lane labels, spanning all its rows (TeamBadge, name, people count), as the Release planner's team lanes; it sticks at the left, and its name stays in view while scrolling down through the team; the team sprint's name, "N of M days left" on the current sprint and the people popup (045/FR-018) are where the approved board "Capacity planner · teams and folds" puts them; there is no team header row. In a section: skill groups (FR-011) in the order of the Activity field's allowed values, then "No skill"; in each group, one lane per person by name; a person with several skills has a lane in each (there the cards of that skill; the others in their first skill's lane). In PBI estimates, then a pool lane per skill with its unassigned PBIs and Bugs; in Task hours there is no pool lane (unassigned Tasks count in the activity bars, FR-007). The lane label shows the person's skills and availability. It is shown in the **Capacity planner** panel (owner decision 10): its own editor tab, opened from the Release planner toolbar and the command `romeo-azdo.capacityPlanner.open`, on the same release, plan, Changes and Undo as the Release planner, with its own lock (032/FR-011); its header has By team | By person | Members capacity, the People filter (FR-022), Changes (045/FR-014, 051/FR-014, shown once the release has a group, in all three views), the lock, Refresh and the Capacity settings button (the Release planner's "View options" icon), with no title and no mode label; its footer (051/FR-017) holds the progress at the left and, at the right, the warnings, quiet notes, write errors and unsaved edits. Its axis is the Release planner's: a row per cadence (current sprint highlighted), a date row with the months and today, and the Now line across the lanes. It opens scrolled so today is visible, centred in the part right of the labels (no scroll when today is outside the release); By team and By person share the position. This is the **By team** grouping (default); **By person**, switched in the People header and kept as an option: one section per person by name, in it one lane per planner team they are in, snapping to that team's sprints, skills on the lane label, no skill groups or pool lanes; the section header has the person's aggregate bar (FR-013), split at the union of their teams' sprint boundaries, each team sprint's load and capacity shared by working days (one decimal only there; a narrow piece shows the number alone). Then an **Unassigned** section, only when the release has unassigned PBIs or Bugs: a lane per team, cards only, folding as a person's section (051/FR-002); the footer warns "N unassigned · at the bottom" (a click scrolls to it). By team: a "No skill" pool lane holds unassigned items no rule gives a skill, only when there are some, and the footer warns "N without skill" (a click scrolls to it). Lane meters are thin; skill bars and the person bar thick. **Folding**: By team, a skill group's header ("No skill" included) folds and unfolds with a click or Enter/Space: its person and pool lanes hide, its header, counts and bars stay; a group with no lanes has no toggle. By person, a person's section folds the same way: their team lanes hide (no drop target), their row and its meters stay. Folds are per view, kept per workspace with the planner's options (≤ 500 keys each, never in settings), stale keys ignored; everything unfolded by default. Folding changes no number and costs no request; fold all and open rows act on cards only.
- **FR-002**: Ported as they were: "+N more" and open rows (PLANNER-61), arrows in People (62), days off on the meter (142, from the Capacity page: own days off that are not team days off).
- **FR-003**: **Order in a cell** (PLANNER-198, by category): InProgress, Proposed, Resolved, Completed; then PBIs before Bugs; ties in model order.
- **FR-004**: **Load meter** (PLANNER-148, by category): Completed in green, InProgress and Resolved in blue, Proposed in grey, against capacity; the number is all of them ("8/10"), the hover splits them. "Over" compares the total (done included) with the capacity, and only the number turns red. By person, the number of a person's row and of their team lanes is green (`--success`) when the capacity is above 0 and the total below it (0 included), orange (`--warning`) when the total equals it; never green or orange on a past sprint, with no capacity read, at capacity 0 or on a meter that is never over. Units: "h" in Task hours, none in PBI estimates; one unit in the whole planner. **Days off in the meters** (PLANNER-190) as before, setting `romeo-azdo.planner.daysOffInMeters`, off by default. Capacity Off: no meter, skill bar, pool, warning or drawer, and no capacity read. **Past sprints** (their capacity is not read): the meter's capacity is its planned total, so the bar shows the states only and the number is the total ("13", "52h"), never over; cards there have no "No capacity in …" mark.

### Capacity

- **FR-005**: **Capacity settings**: setting `romeo-azdo.planner.capacity`, keyed by project: mode (`taskHours`, `pbiEstimates`, or none: Off, the default), estimate field, conversion and its numbers, the per-activity check and the skill rules (FR-012). Written by the Capacity settings screen (FR-020) and editable by hand. Changing it builds the model again, with only the reads the new values need (FR-023).
- **FR-006**: **Availability** (PLANNER-7 replaced), both modes: from the team's Capacity page, team days off and working days (API-TEAM-4, API-TEAM-19). A person's hours in a sprint = the sum of their activities' capacity per day × (working days − team days off − own days off). In Task hours, in the current sprint, only the days from today to the sprint's end count.
- **FR-007**: **Task hours**: a person's load is the Remaining Work of the Tasks assigned to them in the sprint (fields from the Activity and RemainingWork roles, 002/FR-007). Per activity, the team's load is the Remaining Work of the sprint's Tasks with that Activity against the sum of the members' hours in it; unassigned Tasks count in the team and activity totals only. Option "Check each person's activities" (off by default): a person's Tasks of an activity against their own hours in it.
- **FR-008**: **PBI estimates**: a person's load is the estimate of the PBIs assigned to them in the sprint, whole for one assignee. The estimate field is the Effort role (API-PROC-3) or the project's override, any number field of the requirement level's types.
- **FR-009**: **Hours to estimate units**, chosen for the project: **velocity share**: a person's capacity = their team's velocity × their hours ÷ the team's hours in that sprint; velocity = the average estimate total of the PBIs in the Completed category in the team's last N past sprints (N = 3 by default; fewer if fewer exist; none: no capacity). **Fixed ratio**: units per ideal day (1) × focus factor (1) × their hours ÷ hours in an ideal day (8). Defaults in brackets.
- **FR-010**: **Free room** (PLANNER-9 replaced): a person's free room is max(0, capacity − open load). A pool lane shows its skill's unassigned load and the free room of the people with that skill; a person with several skills is counted once, in each skill's bar by their hours in that activity.

### Skills

- **FR-011**: **People's skills**: the activities in which they have capacity per day above 0 in that sprint (names read from the allowed values of the Activity role's field, Discipline in CMMI, API-PROCX-27). "Activity field" in this spec means that field. A person with no capacity data has no skill there. Tags come in every plan read (062/FR-026), so a tag rule adds no field to it; a field rule adds its field.
- **FR-012**: **A PBI's or Bug's skill** (PBI estimates only; in Task hours a Task's skill is its Activity; a Bug follows the same rules as a PBI, below "PBI" means both): an ordered list of rules for the project, each a source and a value to an activity: a tag (or a tag prefix), an area path (covers its children), a field's value (a picklist preferred, text accepted), or a title pattern (a regular expression, so `^\[UI\]` never matches "UID generator"; one captured part may name the activity). A value equal to an activity name (case ignored) maps itself when the rule names no activity. The first rule that matches gives the skill; none: no skill.
- **FR-013**: **Skill bars** (and the By person aggregate bar), split by category like the meter (FR-004), per sprint in each skill group's header: in Task hours the Task Remaining Work of the activity (FR-007); in PBI estimates the estimates of the sprint's PBIs of that skill against the members' hours in the activity converted (FR-009). A mapped activity with no capacity shows a bar against 0.
- **FR-014**: **Warning** (PBI estimates): a PBI or Bug assigned to someone with no capacity in its skill's activity in its sprint has a mark and the hover "No capacity in <activity>". The "No skill" group's header counts its people and has its own look (italics, a dashed line) and an info button whose card says why the group exists and how to empty it (PLANNER-174 replaced).

### Writes

- **FR-015**: **Assign** (PLANNER-193, 194, FLOW-ASSIGN-6), only in PBI estimates (owner decision 4): a PBI or Bug, or the picked ones, is given to a person by a drop on their lane in the same team (By team: the same section; By person: their lane of the item's team; moved to that cell's sprint), a drop on their row in the drawer (sprint kept), or **Assign to…** on the card's menu (a list ranked by FR-019, with a search over the planner teams' members; sprint kept). It is given to that person (`System.AssignedTo`, the sign-in name) or, on a pool, left unassigned, which only a PBI or Bug of that skill can be (By person: on the team's Unassigned lane, any skill). While dragging the lane is dashed and labelled "Give to Bo · Sprint 7" or why not; the own lane is a plain move (032). Always asked: the moves, "Ann → Bo", the started ones and the new person's capacity in each sprint. One PATCH per item with the sprint, behind the revision test; Tasks keep their assignee. A lane or drawer row of another team than the item's refuses the drop (033/FR-008 moves it to that team first). Undo writes the old person back.
- **FR-016**: **Estimate** (PLANNER-75 without points ⇄ days): while editing, a click on a PBI's estimate opens the editor; Enter writes the estimate field (FR-008) if it changed, one PATCH behind the revision test; Esc closes. One group in Changes.
- **FR-017**: Each write is one group in Changes with partial groups and Undo (032/FR-014).

### Drawer

- **FR-018**: **People capacity in Teams** (PLANNER-175–178, FE/BE replaced by skills): option off by default, kept between openings. **PBI estimates**: show who is overbooked and help choose who takes a PBI. Rows per person per team (a person in two teams has two rows, each labelled with its team and snapping to that team's sprints), the same meters (FR-004); groups by skill, then "No skill". Header: "N over" in the reference sprint (the selected PBI's, else the current one), which toggles "Over only"; the free room of the listed people. A selected PBI: "OWNER OF #id" when it has one, "CAN DO <skill> · <team> FIRST", "CAN DO <skill> · OTHER TEAMS", then the others faded; in PBI estimates each candidate's meter previews the PBI's estimate ("+3", red where it would go over). A row is a drop target (FR-015). **Task hours**: show whether each skill has enough people. Rows per activity per team, snapping to that team's sprints: per sprint the Remaining Work of the Tasks with that Activity (assigned or not) against the hours of the people with capacity in it (FR-007, FR-013), red when the need is above; a row opens to the meters of those people. Header: activities short in the reference sprint, and the hours short. No PBI ranking, no drop target.
- **FR-019**: **Who could take it** (PLANNER-179, PBI estimates): one pure ranking: its team first, then the other planner teams, each by most free room in the PBI's sprint (one unit, FR-004), then name. A person with no capacity in that sprint ranks last in their group. Shared by the drawer, **Assign to…** and 039's suggestions.

### Screens and UI

- **FR-020**: **Capacity settings** screen, opened from the Capacity settings button in the Capacity planner header: for the project, the mode (Off, the default, and two choices, neither recommended; Task hours links to Microsoft's capacity docs, and is disabled, with the reason and a link to our guide, when the process has no Activity or RemainingWork role), estimate field, conversion and its numbers, and in Task hours "Check each person's activities" (FR-007); in PBI estimates, the skill rules: rows added, removed and reordered, each a source, a value picked from the known ones (the field's allowed values, the project's tags, the area tree, the pattern's captures) and an Activity dropdown, and the count of PBIs no rule matches (the footer also says "N skill rules match nothing"). "Hours to estimate units" links to the guide's "Why estimates are compared with hours". `[UI:new]`: canvas design and approval before code.
- **FR-022**: **People filter** (owner, 2026-12-07; replaces the "Everyone" option): the Whole team view's People button and picker in the Capacity planner header list every person with capacity or items; ticked = shown, "Show everyone" clears it. Kept per project as `hiddenPeople` in `romeo-azdo.planner.capacity`. A hidden person who still has items in the release keeps the lane. The footer is busy ("Reading capacity…") while capacity is read; Refresh reads the plan and capacity again.
- **FR-021**: `[UI:port]`, faithful (no canvas round): People layout, LoadMeter, pool lanes, "+N more", EstimateCard, the give-to label and dialog lines, the Assign to… list (033's card menu). `[UI:variant]` (canvas round): team sections, skill bars, the warning mark, the "Task hours" meter in hours, the drawer (a row per person and team with drop target in PBI estimates; a row per activity and team in Task hours).
- **FR-022**: Pure modules for availability, both modes, conversion, skills and map, free room, ranking and People layout, tested with recorded answers of the four processes and an inherited one (constitution VI).

### Request cost

- **FR-023**: Per load, only when the project's mode needs it and while People or the drawer is shown: the Capacity page and team days off of each team sprint from the current one to the release's end (2 per team and sprint, kept 1 hour); the Activity field's allowed values (1 per project, kept with the process metadata). Task hours: one query per team for the Tasks of the release's sprints, then batches of 200 for their Remaining Work, Activity and assignee. Velocity share: one query per team for the last N sprints' Completed PBIs, then batches of 200 for their estimate. The Capacity settings screen: the project's tags (1, API-WI-13) or the area tree (1) only while a rule of that source is edited. **Assign to…**: the planner teams' members, already read (032). An assignment or an estimate: one fresh read and one PATCH per item. The plan verifies each read on the test organization (constitution V).

### Key Entities

- **Capacity settings**: per project, mode, estimate field, conversion, per-activity check, skill rules.
- **Availability**: per person, team and sprint: hours per activity, days off.
- **Load**: per person, sprint and skill: done, in progress, not started; not estimated count.
- **Skill**: an activity; a PBI's skill from the first matching rule.
- **Candidate**: a person, their team, skill match and free room for a PBI's sprint.

## Success Criteria _(mandatory)_

- **SC-001**: In Task hours, a person's capacity and load for the current sprint equal what the Azure DevOps Capacity page shows for that person.
- **SC-002**: A lead can tell, for every person and sprint of the release, whether they are over, in one view and without opening Azure DevOps.
- **SC-003**: In PBI estimates, a lead can assign an unassigned PBI from the Teams layout in under 30 seconds, seeing before confirming whether the person would go over.
- **SC-004**: No activity, tag, area, field or title value is written in the code; the four system processes and an inherited one with custom activities work.
- **SC-005**: Every assignment and every estimate edit can be undone, and no undo overwrites a newer change made by someone else.
- **SC-006**: With capacity Off, the planner reads nothing more than 034 did.

## Assumptions

- 032–034 are done. 043 (Suggestions) reuses FR-019.
- Capacity appears in the planner only here; the sidebar, the timeline and the status bar may take it in a later spec.
- The test organization's projects get Capacity pages with activities and days off for the checks; the plan seeds them.
