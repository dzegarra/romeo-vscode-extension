# Feature Specification: Capacity units

**Feature Branch**: `045-shared-capacity` (the owner asked to keep this spec on the current branch)

**Created**: 2026-12-13

**Status**: Draft

**Input**: User description: "Let managers name the units the capacity planner counts in: hours or days for Remaining Work and capacity per day, and a name for the estimate unit in PBI-estimate mode."

Azure DevOps gives no unit to Remaining Work ("in hours or days; no inherent units are enforced", MS Learn, query-numeric), and Capacity per day uses the same unit ("most teams specify capacity in hours… or days", MS Learn, set-capacity). Estimate fields have no unit either. The planner hard-codes "h" in Task hours and shows nothing, or "units", in PBI estimates. Builds on [035](../035-people-capacity/spec.md) (modes, conversion, Capacity settings), [045](../045-shared-capacity/spec.md) (Members view, daily target) and [047](../047-capacity-breakdown/spec.md) (breakdown card, summary line).

## Clarifications

### Session 2026-12-13

- Q: How is the estimate unit name stored? → A: plural and short form only, no singular.
- Q: Where does the daily target live? → A: per project, in the capacity settings; the global `romeo-azdo.planner.dailyTarget` goes away.
- Q: A "number of items" mode? → A: out of scope (a later spec).
- Q: Migration? → A: none; a project without a time unit reads as hours.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Count time in hours or days (Priority: P1)

A manager whose team enters Remaining Work and Capacity per day in days sets the project's time unit to days. Every time value the planner shows is then written in days.

**Why this priority**: with days entered in Azure DevOps, the planner shows "1.5 h" for a day and a half of work: every number is mislabelled.

**Independent Test**: a project set to days, a person with Capacity per day 1 in a 10-day sprint: the meter reads "… / 10 d", its breakdown card "1 d × 10 = 10 d".

**Acceptance Scenarios**:

1. **Given** Task hours and time unit days, **When** the board shows a meter, its hover, its breakdown card or the summary line, **Then** every time value carries "d" (or "days"), never "h".
2. **Given** PBI estimates with Fixed ratio and time unit days, **When** the manager opens Capacity settings, **Then** "hours in a working day" is not shown, and the conversion and its card read "3.5 d × 1 unit × 70 % = 2.5 units".
3. **Given** a project with no time unit saved, **When** the planner loads, **Then** it reads as hours and looks as today.

---

### User Story 2 - Name the estimate unit (Priority: P1)

In PBI estimates, the manager names the unit of the estimate field, as a plural and a short form ("story points" / "pts"). Meters and cards use these names instead of a bare number or "units".

**Why this priority**: an estimate total without a unit can't be read; "units" says nothing either.

**Independent Test**: set "story points" / "pts"; a meter reads "12 / 20 pts" and its card "= 4.5 story points".

**Acceptance Scenarios**:

1. **Given** no names saved and an estimate field whose name contains "point", **When** the board shows, **Then** it uses "points" / "pts".
2. **Given** no names saved and any other estimate field, **When** the board shows, **Then** it uses "units" / "units".
3. **Given** names saved, **When** the board shows meters, hovers, breakdown cards and the summary line, **Then** short forms appear next to numbers in meters and plurals in sentences.

---

### User Story 3 - Daily target follows the time unit (Priority: P2)

The Members view's daily target and editing steps follow the project's time unit.

**Why this priority**: in days, a target of 8 and steps of 0.5 make the Members view unusable, but only once Story 1 is in.

**Independent Test**: a project in days: the dashed line sits at 1 d, a wheel notch changes an activity by 0.1 d/day, the readout says "Development +0.1 d/day".

**Acceptance Scenarios**:

1. **Given** time unit days and no daily target saved, **When** the Members view opens, **Then** the target is 1 d; in hours it is 8 h.
2. **Given** time unit days, **When** the lead drags, scrolls or presses ↑/↓ on an activity, **Then** each step is 0.1 d (0.5 h in hours), and a drag stops at the smallest step.

---

### User Story 4 - The new fields in Capacity settings (Priority: P2)

The Capacity settings screen gains the time unit (both modes), the estimate unit names (PBI estimates only) and the daily target. `[UI:variant]`: canvas design and owner approval before UI code.

**Why this priority**: the settings above can be hand-edited in JSON; the screen makes them findable.

**Independent Test**: switch the time unit to days in the screen and save: the board redraws in days; the daily target field shows 1 when it was left at its default.

**Acceptance Scenarios**:

1. **Given** the screen, **When** the manager changes the estimate field and has not typed names, **Then** the name fields show the new field's defaults as placeholders.
2. **Given** a daily target left empty, **When** the time unit changes, **Then** the target placeholder changes to the new default (8 or 1); a typed target is kept as typed.

### Edge Cases

- A short form left empty: the plural is used next to numbers too.
- A plural left empty: the default for the estimate field is used.
- Names longer than 20 (plural) or 6 (short) characters: cut on save.
- Task hours mode: the estimate names are kept but neither shown nor used.
- A settings file that still holds `romeo-azdo.planner.dailyTarget`: ignored, no longer offered.
- A time unit other than hours or days in a hand edit: read as hours.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: Each project's capacity settings MUST hold a time unit, hours or days (default hours), for Remaining Work and Capacity per day in both modes.
- **FR-002**: With days, every time value the planner shows (meters, hovers, breakdown cards, summary line, Members view, Capacity settings) MUST use "d" next to numbers and "days" in sentences, where hours use "h" and "hours". The values are not converted: they are shown as Azure DevOps holds them.
- **FR-003**: With days, Fixed ratio MUST use 1 as the length of a working day and hide that field; the saved hours-per-day value is kept for a switch back to hours.
- **FR-004**: In PBI estimates, each project MUST hold an estimate unit name: a plural and a short form. Default from the estimate field in use: a field whose name contains "point" (any case) gives "points" / "pts"; any other gives "units" / "units". The rule reads the field's name, never a process's field reference.
- **FR-005**: Wherever an estimate value is shown, the planner MUST write the short form next to a number in meters and bars, and the plural in sentences (cards, hovers, summary line), replacing today's bare numbers and "units". "1 unit" in the Fixed ratio wording becomes "1 {short}".
- **FR-006**: The daily target MUST move into each project's capacity settings (> 0); default 8 with hours, 1 with days. `romeo-azdo.planner.dailyTarget` is removed.
- **FR-007**: The Members view's step (wheel notch, drag, ↑/↓, the smallest value a drag stops at, the readout) MUST be 0.5 with hours and 0.1 with days, in the time unit.
- **FR-008**: The Capacity settings screen MUST show the time unit, the daily target and, in PBI estimates, the two name fields, with the defaults as placeholders (US4). `[UI:variant]` of `CapacitySettings`.
- **FR-009**: A hand-edited value MUST be cleaned like the other capacity settings: an unknown time unit reads as hours, a non-positive target as its default, names trimmed and cut to 20 / 6 characters, an empty one as its default.
- **FR-010**: The user guide (`docs/guide/people-and-capacity.md`, `docs/guide/settings.md`) and the setting descriptions MUST explain the time unit, the estimate names and the daily target.
- **FR-011**: A command MUST convert, for the picked followed teams' current and future sprints (`timeFrame`), every taking-part person's capacity per day on each activity (the unassigned one too; days off kept) and each non-empty, non-zero Remaining Work of their Tasks (Task types, Removed left out, the team's area values; each Task once), by ÷ or × the working hours per day, rounded to the nearest step of the new unit (0.5 h, 0.1 d; FR-007). Capacity goes through the Shared capacity writer (fresh test, 045/FR-013); Tasks by PATCH with `test /rev`. Two Changes groups (capacity, Remaining Work), recorded while a release is loaded. Only a run with no problem and no unread sprint switches the time unit and converts the daily target.

### Key Entities

- **Project capacity settings** (035): gains time unit, estimate unit (plural, short) and daily target.

### Components and stories

`CapacitySettings` (new fields: hours and days, PBI with and without names), `LoadMeter` (days, a named unit), `CapacityBreakdownCard` (days, Fixed ratio in days, named unit), `SharedCapacity` (days project: target 1, readout 0.1 d).

### Requests

One added: the project's fields (`_apis/wit/fields`), read once per project and session, so the estimate field can be any numeric field of the project, custom ones included (owner's request, Chat D). A failed read falls back to the Effort role's field and the one chosen. The settings are local.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: In a project set to days, no "h" appears anywhere in the Capacity planner, its cards or the Members view.
- **SC-002**: In PBI estimates, every estimate value shown carries a unit name.
- **SC-003**: A project with no new settings looks exactly as before, apart from estimate values now carrying "units" or "pts".
- **SC-004**: A manager sets the time unit and names in one visit to Capacity settings, without editing JSON.

## Assumptions

- Teams use one unit for Remaining Work and Capacity per day, as Azure DevOps requires; the planner does not detect it.
- The test projects (docs/process-matrix.md) are in hours; days are checked with stories and unit tests.
