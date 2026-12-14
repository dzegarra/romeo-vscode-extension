# Feature Specification: Team iterations

**Feature Branch**: `050-team-iterations`

**Created**: 2026-12-14

**Status**: Draft

**Input**: User description: "Treat iterations the way Azure DevOps does, per team. A team iteration is any dated iteration a planner team selected in its team settings, including a node that other teams use as their release. Item placement is per owner team. A team must not select an iteration under another of its selected iterations; when it does, that team's views show an error and every write for it is refused."

In Azure DevOps the iteration tree has no node types. Each team selects the nodes it works in (its sprints), and a node can be one team's sprint while other teams have sprints under it. Romeo adds the "release" (a node holding team sprints below it, [release.ts](../../src/core/planner/release.ts)) and leaves the release node out of its own sprints. A team that works on the release node itself, such as a design team that delivers whenever an item is ready and keeps its PBIs on `MVP R3` while the other teams use `MVP R3\Platform Sprint N`, is therefore missing from the Release Planner and the Capacity Planner: no sprint, no capacity, its PBIs under "No sprint", and **Assign to…** moves them into a sprint of another shape.

This spec removes that exclusion. Builds on [035](../035-people-capacity/spec.md) (capacity), [045](../045-shared-capacity/spec.md) (Members capacity), [046](../046-overlapping-sprints/spec.md) (overlap notice) and [048](../048-capacity-units/spec.md) (hours/days conversion).

## Clarifications

### Session 2026-12-14

- Q: Dependency badge between a release-long item and a sprint item? → A: no new rule. They share days, so the soft `same` badge (PLANNER-14) applies.
- Q: Velocity share for a team whose iterations are whole releases? → A: no special case. Its last N past iterations are its past releases (when selected); with none, no units (unknown means silent).
- Q: Nested iterations in one team: lay them out, or refuse? → A: refuse, for that team only. The other teams render and write as usual.
- Q: Check by depth or by nesting? → A: by nesting (one selected iteration under another of the same team). Different depths in different releases are fine.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - A team that works on the release node (Priority: P1)

The User Experience Team selects `MVP R3` in its team settings. The other teams select `MVP R3\Platform Sprint 127` and its siblings. With the release `MVP R3` open, the Release Planner shows the UX team with one sprint, `MVP R3`, covering the node's dates, and its PBIs as cards in that sprint. The Platform teams look as they do today.

**Why this priority**: the team and its work are invisible today, and every other story builds on this one.

**Independent Test**: the fixture above. The UX lane shows one sprint and its PBIs in it; a Platform PBI with path `MVP R3` stays in its Feature's "No sprint" line.

**Acceptance Scenarios**:

1. **Given** the UX team selected `MVP R3` (dated), **When** the release `MVP R3` opens, **Then** the cadence rows include a UX row with one sprint `MVP R3`, and a UX PBI on `MVP R3` is a card spanning it.
2. **Given** a Platform PBI on `MVP R3` (Platform did not select it), **When** the planner opens, **Then** it is in "No sprint" as today.
3. **Given** a UX PBI on `MVP R3` with a Platform predecessor in Sprint 127, **Then** it shows the `same` badge.
4. **Given** the UX team, **When** a UX PBI is dropped anywhere on its lane, **Then** it goes to `MVP R3` (the only sprint holding that day).

---

### User Story 2 - Its capacity (Priority: P1)

The UX team's people set their hours per day on the Capacity tab of `MVP R3` in Azure DevOps. The Capacity Planner shows the team with that one sprint in By team, By person and Members capacity, with meters, day bars and days off, and **Assign to…** keeps UX items on `MVP R3`.

**Why this priority**: the planner's purpose is load against capacity; without it the team is still missing where it matters.

**Independent Test**: a UX person with 6 h/day on `MVP R3` (20 working days left) and 40 h of open Tasks: the meter reads 40 / 120 h. Assigning a UX PBI to them writes no iteration change.

**Acceptance Scenarios**:

1. **Given** the fixture, **When** Members capacity opens, **Then** a person in UX and Platform has a UX lane with one bar spanning the release and a Platform lane with sprint bars; the header's day bars sum both.
2. **Given** a UX PBI on `MVP R3`, **When** it is assigned to a UX person, **Then** the preview shows the assignee change only, no iteration move.
3. **Given** a UX person with no entry on `MVP R3`'s Capacity tab and an item assigned to them, **Then** the card shows the "has no capacity" mark (035) naming `User Experience Team · MVP R3`.
4. **Given** the hours/days conversion command, **When** UX is ticked, **Then** `MVP R3`'s capacities and the Remaining Work of UX Tasks on it are listed and converted.

---

### User Story 3 - Nested selections are refused for that team (Priority: P2)

A team selects both `MVP R3` and `MVP R3\Sprint 127`. Romeo cannot tell which one a day belongs to, so it shows an error for that team, naming both paths and the fix, and refuses every write for it. Every other team works as usual.

**Why this priority**: the layout and the capacity sums would be wrong; an error is safer than a guess. Rare, so after the main stories.

**Independent Test**: a fixture where Team B selected a node and one of its children: Team B's lane and rows show the error, Team A's do not, and the conversion command lists Team B as skipped.

**Acceptance Scenarios**:

1. **Given** Team B with `MVP R3` and `MVP R3\Sprint 127` selected, **When** the Release Planner or the Capacity Planner opens on `MVP R3`, **Then** Team B shows no sprints or meters and an error: "Team B has both MVP R3 and MVP R3\Sprint 127 selected. Keep one level in Project settings → Team configuration → Iterations."
2. **Given** that state, **When** the user drops an item on Team B's lane, **Then** the drop is refused with the nested-selection reason; Assign to… offers no Team B sprint; Members capacity has no Team B bars; the conversion with Team B ticked lists Team B as skipped. Writes for other teams go through.
3. **Given** Team B selected `MVP R2` and `MVP R2\Sprint 120` (an older release) and only `MVP R3\Sprint 127` in R3, **When** `MVP R3` opens and velocity uses the last 3 sprints (all in R3), **Then** no error is shown.

---

### Edge Cases

- `MVP R3` has no dates: it is not a sprint of UX (undated iterations are dropped, as today); UX items there stay "No sprint".
- A release range (dates instead of a node): UX's `MVP R3` is in it when it overlaps the range, like any sprint.
- The release picker: `MVP R3` is listed because Platform sprints are under it, as today. A node that is only a team iteration with nothing under it (a leaf sprint) is not added to the menu.
- A team that selected both `MVP R3` and an unrelated sibling with overlapping dates: 046's overlap notice, as today.
- The release open is `Flow Digital Architecture` (the root): UX's `MVP R3` and the Platform sprints are all in it.
- Nesting in iterations the planner did not load (another release, older than the velocity window): ignored.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: A team's sprints are the dated iterations it selected (API-TEAM-8, API-TEAM-10), whatever their depth and whether other teams have sprints under them.
- **FR-002**: The sprints of a release node are the teams' sprints at or under the node, the node itself included. A release range keeps its rule (sprints overlapping the range). The release menu keeps its rule (nodes with team sprints strictly below them).
- **FR-003**: An item is placed in a sprint only when its iteration is one of its owner team's sprints. An item on an iteration that another team selected but its own team did not keeps today's rule (placed by the node's dates, `sprint` badge, PLANNER-186), except when that iteration is the open release node: then it is "No sprint", as today.
- **FR-004**: The Capacity Planner (By team, By person, Members capacity), Assign to…, days off, participation and the hours/days conversion command treat a team's sprint from FR-001 like any other sprint: its Capacity tab is read and written, and Assign to… targets it for that team's items.
- **FR-005**: Nested selection: a team has one when one of its selected iterations sits under another of its selected iterations (by path, not by depth). It is checked over the team's sprints in the open release and the past sprints the velocity share reads.
- **FR-006**: A team with a nested selection is shown without sprints, cards in sprints or meters in the Release Planner and the Capacity Planner, with an error naming the team, both paths and the fix (Project settings → Team configuration → Iterations). Other teams are unaffected.
- **FR-007**: Every write for a team with a nested selection is refused. It has no sprints in the planner (FR-006), so: a drop or move onto its lane is refused with the nested-selection reason; Assign to… offers none of its sprints (only the assignee can change); Members capacity has no bars of it to edit; the hours/days conversion skips the team and lists it as skipped with the reason. Undo of earlier changes is not blocked.
- **FR-008**: 046/FR-007's overlap notice leaves out the pairs covered by FR-005; overlaps between iterations of one team that are not nested are reported as today.
- **FR-009**: Request cost: none added. Team iterations, the iteration tree and capacity pages are already read; the extra sprint adds one Capacity page and one team days off read per team that selected its release node, as any sprint does (035/FR-023).

### UI pieces

- Nested-selection error: variant of `SprintOverlapNotice` at error level, one entry per team ([UI:variant]). Stories: one team, two teams, together with an overlap notice; dark and light.
- The UX sprint, cards and capacity bars use the existing components unchanged.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: With the fixture of Story 1, every UX PBI on `MVP R3` appears as a card in the UX lane, and no Platform item changes place compared to today.
- **SC-002**: A UX person's meter equals their Capacity tab hours on `MVP R3` × the remaining working days, minus days off, within 0.1.
- **SC-003**: With a nested selection in one team, zero writes reach Azure DevOps for that team and every other team's views and writes are identical to a run without it.
- **SC-004**: The four test processes give the same results (constitution V).

## Assumptions

- **Not verified yet (V)**: that a team can select a node that holds other teams' sprints, that a parent node can carry dates and be listed by the team iterations read, that its Capacity tab reads and writes like a sprint's (API-TEAM-19, -21, -23), and that one team can select a node and its child. To check on the test organization before the plan relies on them (plan's first task).
- The team's backlog iteration is at or above the node it selects (Azure DevOps requires it, API-TEAM-3).
- No setting: the behaviour follows the teams' selections in Azure DevOps.
