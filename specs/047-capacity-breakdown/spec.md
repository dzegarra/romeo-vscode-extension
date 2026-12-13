# Feature Specification: Capacity breakdown

**Feature Branch**: `045-shared-capacity` (the owner asked to keep this spec on the current branch)

**Created**: 2026-12-13

**Status**: Draft

**Input**: User description: "The owner can't tell how the Capacity planner works out each person's capacity per iteration. Make the calculation visible, and drop what makes it hard to follow: days off always counted, a breakdown card on every capacity meter, a card per piece of the By person bar, a 'How capacity is counted' summary in the header, and the Fixed ratio formula rewritten in plain words."

Builds on [035](../035-people-capacity/spec.md) (meters, modes, conversion), [045](../045-shared-capacity/spec.md) (activity capacity, `045/FR-022`) and [046](../046-overlapping-sprints/spec.md) (the By person bar in pieces). Code today: `src/core/planner/people/` (`availability.ts`, `personMeter.ts`, `conversion.ts`, `layout.ts` `personPieces`) and `src/webview/planner/capacityBoard.ts`.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Days off always come out of capacity (Priority: P1)

A person's own days off always reduce their capacity, exactly like the team's days off. The setting `romeo-azdo.planner.daysOffInMeters` goes away, so there is one way to read a meter.

**Why this priority**: today the same meter means two things depending on a setting most people never see; every other story explains a number, so that number must be one thing.

**Independent Test**: a person with 6 h/day, a 10-day sprint and 2 own days off shows a capacity of 48 h, the lost 12 h drawn hatched, with or without the old setting in their settings file.

**Acceptance Scenarios**:

1. **Given** a person with own days off in a sprint, **When** the board shows their meter, **Then** the capacity is the hours of the days they work, and the hours of their days off are drawn as the hatched part with the days-off hover ("Off on 12-15, 12-16").
2. **Given** a settings file that still holds `romeo-azdo.planner.daysOffInMeters`, **When** the planner loads, **Then** the value is ignored and the setting is no longer offered.

---

### User Story 2 - Breakdown card on a person's meter (Priority: P1)

Hovering (or focusing) any person's capacity meter (By team and By person lanes, the drawer) shows a card for that person, team and sprint that walks through the calculation with the real numbers, from the hours per day to the work against it.

**Why this priority**: it is the core of the request: seeing how a capacity number was made.

**Independent Test**: in Task hours, hover the meter of a person with two activities and an own day off; the card shows each activity's line, the working days sum, the total and the work, and the numbers multiply out to the meter's.

**Acceptance Scenarios**:

1. **Given** Task hours, a 10-working-day sprint, 1 team day off, 2 own days off, Development 4 h/day and Testing 2 h/day, **When** the owner hovers the meter, **Then** the card shows "10 working days − 1 team day off − 2 own days off = 7 days", "Development 4 h × 7 = 28 h", "Testing 2 h × 7 = 14 h", "Total 42 h", a line on how the activity capacity setting uses it, and the work "done 10 h · in progress 8 h · not started 20 h = 38 of 42 h".
2. **Given** the current sprint in Task hours, **When** the card shows the working days, **Then** it counts from today and says so ("from today, Dec 13").
3. **Given** PBI estimates with Velocity share, **When** the card shows, **Then** after the hours it shows the conversion with the real numbers ("velocity 30 × 42 h ÷ 280 team h = 4.5 units").
4. **Given** PBI estimates with Fixed ratio, **When** the card shows, **Then** the conversion follows the wording of FR-010 with the real numbers ("42 h ÷ 8 h = 5.25 days × 1 unit × 70 % = 3.7 units").

---

### User Story 3 - Cards on skill bars and on the By person bar (Priority: P2)

A skill bar in By team shows a card listing the people whose hours make it, and each piece of the bar per person in By person shows the team sprints that add up to it.

**Why this priority**: these bars sum several meters; without the parts their total cannot be checked.

**Independent Test**: in By person, hover a piece covered by two team sprints; the card lists both with their share of hours, work and the sum the piece shows.

**Acceptance Scenarios**:

1. **Given** By person and a piece covered by Team A · Sprint 3 and Team B · Sprint 7, **When** the owner hovers it, **Then** the card lists each team sprint with the hours (or units) it adds to the piece, its days in the piece, its work, and the total.
2. **Given** a skill bar of Development in Team A · Sprint 3, **When** the owner hovers it, **Then** the card lists each person with hours in Development there, the hours the bar is against under the current activity capacity setting (the skill's own hours, or the total hours of those people), any conversion to units, and the work.

---

### User Story 4 - "How capacity is counted" in the header (Priority: P2)

The Capacity planner header shows a quiet one-line summary of the rules in force, with a link to the guide.

**Independent Test**: switch the mode, the conversion and the activity capacity setting; the summary follows each change.

**Acceptance Scenarios**:

1. **Given** PBI estimates, Velocity share over 3 sprints and `total`, **When** the board shows, **Then** the header reads like "How capacity is counted: PBI estimates · velocity share (last 3 sprints) · days off counted · activity hours are a guide", with a link to the People and capacity guide.
2. **Given** capacity Off, **When** the board shows, **Then** no summary is shown.

---

### User Story 5 - Fixed ratio in plain words (Priority: P2)

In the Capacity settings dialog the Fixed ratio formula reads as the steps applied to a person's hours, in order, with a live example built from the typed numbers.

**Independent Test**: type 8, 1 and 70; the dialog reads "Units = hours ÷ [8] h in a working day × [1] unit per full day of work × [70] % of the day spent on planned work" and "6 h/day × 10 days = 60 h → 7.5 days → 5.3 units".

**Acceptance Scenarios**:

1. **Given** the dialog with Fixed ratio, **When** the owner types new numbers, **Then** the example updates at once and the stored values keep their keys (`unitsPerDay`, `focus`, `hoursPerDay`).
2. **Given** an invalid number (0, empty, over 100 %), **When** typed, **Then** the field is marked invalid, the example is hidden and Save is disabled, as today.

### Edge Cases

- A person with no hours on record: the card says "No capacity entered for <team> · <sprint>" and shows the work only.
- Velocity share with no velocity or no team hours: the card shows the hours and says why there are no units ("no velocity yet").
- A past sprint (capacity not read, 035/FR-004): the card shows the work only and says capacity is not read for past sprints.
- 0 working days left (current sprint ends today or all days off): the lines show 0 days and 0 h, no division error.
- The unassigned activity ("") shows as "Unassigned" in the card.
- Days off outside the sprint do not appear in the subtraction.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: A person's own days off always reduce their capacity, like the team's days off. The setting `romeo-azdo.planner.daysOffInMeters` is removed (manifest, settings guide, plumbing, tests); a stored value is ignored. Replaces that part of 035/FR-004.
- **FR-002**: A meter always draws the hours lost to own days off as its hatched part, with the days-off hover, whenever the person has days off in the sprint.
- **FR-003**: Every person meter (By team and By person lanes, the drawer) shows a breakdown card on hover and on keyboard focus, for that person, team and sprint. It replaces the meter's current hover text, and keeps what it said (the work split and "over in …").
- **FR-004**: The card shows, in this order: (a) the working days: the sprint's working days − team days off − own days off = days, and in Task hours for the current sprint, "from today"; (b) one line per activity: hours per day × days = hours; (c) the total; (d) one line on how `romeo-azdo.planner.activityCapacity` uses it (`total`: "the total is the limit, activity hours are a guide"; `perActivity`: "each activity's hours are its limit", naming any activity that is over); (e) in PBI estimates, the conversion to units with the real numbers (FR-005); (f) the work against it: done, in progress, not started, and the sum against the capacity.
- **FR-005**: The conversion lines use the same numbers the meter uses. Velocity share: the team's velocity × the person's hours ÷ the team's hours in that sprint = units. Fixed ratio: hours ÷ hours in a working day = days × units per full day × % of the day on planned work = units. Rounding is shown once, at the end (one decimal).
- **FR-006**: Every number in the card adds up to the meter's number (same rounding); the card never shows a value the meter does not use.
- **FR-007**: Each skill bar's card lists the people with hours in that skill in that team sprint, each with their hours, the hours the bar is against under the activity capacity setting (045/FR-022), the conversion to units in PBI estimates, and the work.
- **FR-008**: Each piece of the bar per person in By person has a card listing the team sprints that cover it, each with the days it has in the piece and the capacity and work it adds, and the total the piece shows (046's share by working days).
- **FR-009**: The planner header shows a quiet summary "How capacity is counted": the mode, the conversion (Velocity share with its sprints, or Fixed ratio with its numbers), "days off counted", and the activity capacity setting in words, with a link to the People and capacity guide. Hidden when capacity is Off.
- **FR-010**: The Fixed ratio section of the Capacity settings dialog reads "Units = hours ÷ [h] h in a working day × [u] unit per full day of work × [p] % of the day spent on planned work", with a live example from the typed numbers ("6 h/day × 10 days = 60 h → 7.5 days → 5.3 units"). The words "ideal day" and "focus" are not used. The percentage is typed as 1–100 and stored as today (`focus` as a fraction); keys `unitsPerDay`, `focus`, `hoursPerDay` are unchanged.
- **FR-011**: The card and the summary cost no extra requests: they use only data the board has already read (constitution IV). Missing data is left out, never guessed (constitution II).
- **FR-012**: `docs/guide/people-and-capacity.md` explains how capacity is counted (working days, activities, days off, activity capacity, both conversions with an example) and the cards; `docs/guide/settings.md` drops `daysOffInMeters`.

### UI pieces

- **Breakdown card** [UI:new]: one card with the variants person meter, skill bar and By person piece; states: full, no capacity entered, no velocity, past sprint, over (total and per activity). Needs a canvas design with `/ui-design` and the owner's approval before code; built on `HoverCardHost`, near `LoadMeter`. Stories at 300 px, dark and light.
- **Header summary** [UI:new]: a line in the planner header (part of the same design round).
- **Fixed ratio section** [UI:variant] of `CapacitySettings`: canvas design and approval before code; stories for valid, invalid and default values.

### Key Entities

- **Capacity breakdown**: per person, team and sprint: working days and what was taken off, hours per activity, total, activity capacity rule, conversion steps, work by state.
- **Piece breakdown**: per By person piece: the covering team sprints with their days, capacity and work.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: For any meter, the owner can rebuild its capacity number from the card with only multiplication and subtraction, and gets the same value (checked on the four test projects).
- **SC-002**: The number of capacity settings drops by one, and the same data always gives the same meter.
- **SC-003**: The card opens within the board's normal hover delay and adds no request.
- **SC-004**: The Fixed ratio section can be read aloud as one sentence, and its example matches the planner's numbers for the same inputs.

## Assumptions

- The card opens on hover and on keyboard focus, like the other hover cards; it is read-only.
- The guide link opens the published People and capacity guide; the plan decides the URL.
- Team days off already reduce the hours today; FR-001 only changes own days off.
- In the dialog the percentage replaces the 0–1 factor on screen only; a stored `focus` of 0.7 shows as 70 %.
- No change to how activities, velocity or units are computed: only how they are shown, and own days off always counted.
