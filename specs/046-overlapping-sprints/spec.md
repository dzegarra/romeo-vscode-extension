# Feature Specification: Overlapping sprints

**Feature Branch**: `045-shared-capacity` (owner's choice, 2026-12-11: specified on the current branch)

**Created**: 2026-12-11

**Status**: Draft

**Input**: Owner, 2026-12-11: Azure Boards lets one team follow two iterations with the same dates, e.g. "Release 1\Sprint 6" and "Release 2\Sprint 6". The extension then shows only one "Sprint 6" and you can't tell which. Scope: (A) warn when a team's sprints overlap, naming both full paths; (B) when leaf names collide, label each sprint with the shortest path suffix that makes it unique; (C) when one has to be dropped, always keep the same one. Out of scope: changing the team's iterations from the extension.

Today: one team's sprints are put in order and an overlap is trimmed (the later sprint starts where the earlier one ends; one inside the earlier one is dropped), silently, and which one survives depends on the order Azure DevOps returns them in. That order feeds the Planner's cadence rows and lanes, its item placement and feature shifts, and the Capacity views (032, 035, 045). Across teams, 022's merged brackets and their tooltips use leaf names only. The Capacity meter (035) matches a capacity read to a sprint by leaf name, so the capacity of one "Sprint 6" can be counted for the other.

Owner decisions of 2026-12-11: (1) the warning shows in the **Planner and Capacity** views only, where a sprint is trimmed or dropped; the Timeline draws both sprints (one bracket each, in lanes) so it gets labels (B) but no warning; (2) **any overlap** is warned about, partial ones included; (3) a path suffix is written with **" / "**: "Release 1 / Sprint 6".

## User Scenarios & Testing _(mandatory)_

### User Story 1 - The same sprint wins every time (Priority: P1)

A team follows "Release 1\Sprint 6" and "Release 2\Sprint 6" with the same dates. Every refresh of the Planner and Capacity keeps the same one, so the lanes, the placements, the shifts and the capacity numbers do not change between refreshes while nothing changed in Azure DevOps.

**Why this priority**: numbers that move on their own destroy trust in every other figure (constitution II); it is pure logic and fixes the root cause.

**Independent Test**: unit tests on the ordering with the same sprints given in every order: the result is identical. On the test org (Scrum), set two of a team's iterations to the same dates and refresh the Planner five times: the same sprint is kept every time.

**Acceptance Scenarios**:

1. **Given** two sprints of a team with the same dates, **When** they are read in either order, **Then** the one whose full path comes first (FR-002) is kept and the other is dropped.
2. **Given** sprint X 1–14 and sprint Y 12–25 of one team, **Then** X keeps its dates and Y starts on the 15th, whatever the read order.
3. **Given** work items in a dropped sprint, **Then** they are still placed on their sprint's dates, as an iteration that is not the lane's own (032 placement), and are not lost.
4. **Given** capacity entered in both "Release 1\Sprint 6" and "Release 2\Sprint 6", **Then** each capacity counts only for its own sprint, never for the other one with the same leaf name.

---

### User Story 2 - Tell the sprints apart (Priority: P1)

Wherever two sprints in view share a leaf name, each is labelled with the shortest end of its path that tells it apart: "Release 1 / Sprint 6" and "Release 2 / Sprint 6". A sprint whose name is unique keeps its plain name.

**Why this priority**: without it the owner cannot tell which sprint a bracket, a header or a tooltip means.

**Independent Test**: unit tests on the labels; on the test org, two teams following "Release 1\Sprint 6" and "Release 2\Sprint 6" with different dates show two brackets in the Timeline labelled "Release 1 / Sprint 6" and "Release 2 / Sprint 6"; with the same dates, the merged bracket's tooltip lists both.

**Acceptance Scenarios**:

1. **Given** "A\R1\Sprint 6" and "A\R2\Sprint 6" in view, **Then** their labels are "R1 / Sprint 6" and "R2 / Sprint 6".
2. **Given** "A\X\R1\Sprint 6" and "A\Y\R1\Sprint 6", **Then** the labels are "X / R1 / Sprint 6" and "Y / R1 / Sprint 6".
3. **Given** two teams following the same iteration (same path), **Then** it is one sprint, with its plain name, and nothing is added.
4. **Given** a merged bracket (022) of "R1\Sprint 6" and "R2\Sprint 6", **Then** its label stays the words they share ("Sprint 6") and its tooltip lists "R1 / Sprint 6" and "R2 / Sprint 6".
5. **Given** "Team 1 Sprint 3" and "Team 2 Sprint 3" (different leaf names), **Then** the labels and the merged label are as today (022/FR-006).

---

### User Story 3 - Know that a team's sprints overlap (Priority: P2)

When a planner team's sprints in the release overlap, the Planner and the Capacity view show a warning that names the team, both full paths and the overlapping days, and says which sprint is shown (and, for a partial overlap, from which day the later one is drawn). The owner fixes the dates in Azure Boards; on the next refresh the warning is gone.

**Why this priority**: it explains what US1 does, but the numbers are already stable without it; it needs a design first.

**Independent Test**: on the test org, give a team two sprints with the same dates: the Planner and the Capacity view show one warning naming both paths; fix the dates, refresh: no warning. Stories cover one overlap, several, and a long path at 300 px.

**Acceptance Scenarios**:

1. **Given** Team A's "R1\Sprint 6" and "R2\Sprint 6" on the same dates, **Then** the warning reads in substance "Team A: Project\R1\Sprint 6 and Project\R2\Sprint 6 have the same dates (2–13 Mar). Showing Project\R1\Sprint 6."
2. **Given** a partial overlap, **Then** the warning names both paths and the shared days, and says the later sprint is drawn from the day after the earlier one ends.
3. **Given** several overlaps in one or several teams, **Then** they are listed together in one warning, not one warning each.
4. **Given** overlapping sprints of a team outside the planner teams or outside the release, **Then** no warning.

---

### Edge Cases

- Three or more sprints with the same dates: the first by path is kept; the warning names all of them.
- A sprint with no dates or a finish before its start: not a sprint here (as today), never part of an overlap.
- A sprint fully inside an earlier one with different dates: dropped as today, and warned about.
- Leaf names equal except for letter case: they collide (paths compare without case, as in Azure DevOps).
- Paths that differ only above the project root cannot happen within one project; no suffix is ever longer than the full path.
- The Timeline merge setting off (022): every bracket still gets a unique label.
- Two overlapping sprints of different teams: not an overlap (each team has its own sprints); only labels apply.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: A team's sprints are put in order by start, then finish, then full path; the result does not depend on the order they were read in.
- **FR-002**: When a team's sprint has to be dropped or trimmed, the one first in the FR-001 order keeps its dates. For the same dates, that is the one whose full path comes first (compared without case).
- **FR-003**: Capacity (035, 045) is matched to a sprint by its full path, never by its leaf name.
- **FR-004**: Among the sprints in view, a sprint whose leaf name (without case) is shared by another sprint with a different path is labelled with the shortest end of its path that no other of those sprints has, its parts joined by " / ". Others keep their name.
- **FR-005**: "In view" means: the Timeline's brackets (one team or several); the Planner's cadence rows and lanes of the release; the Capacity view's sprints and bars. FR-004 applies to the labels, the merged bracket's tooltip (022), and the sprint names in Capacity's Apply preview and the Planner's Changes list.
- **FR-006**: A merged bracket's label (022/FR-006) is computed from the leaf names as today; its tooltip lists the FR-004 labels of its members.
- **FR-007**: When two or more of a planner team's sprints in the release overlap (same dates, partly, or one inside another), the Planner and the Capacity view show one warning listing, per overlap: the team, the full paths, the overlapping days, and which sprint is shown in full.
- **FR-008**: The warning is information only: no action, no write (out of scope: changing iterations); it can be folded away for the session, and comes back on a refresh that still finds the overlap.
- **FR-009**: No warning when the overlap cannot be known (a sprint without dates) or concerns a team or sprint outside the view (constitution II).
- **FR-010**: No new request: everything comes from the sprints already read (constitution IV).

### UI

- **Overlap warning** (US3): `[UI:new]`, canvas design and owner approval before code; reference candidate: Banner (approved, "Feedback"). Stories: one overlap, three in two teams, partial overlap, long paths at 300 px, folded; dark and light.
- **Labels and tooltips** (US2): no new look; text only in TimelineAxis, PlannerAxis, the Capacity bars, CapacityApplyDialog and ChangeLogPanel. Add a story with colliding names to TimelineAxis and PlannerAxis.

### Key Entities

- **Team sprint**: a team, a full iteration path, a leaf name, start and finish days.
- **Overlap**: a team, two or more of its sprints, the shared days, the sprint shown in full.
- **Sprint label**: the leaf name, or the shortest unique path end (FR-004).

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: For any set of a team's sprints, every read order gives the same kept sprints and dates (tested on all permutations of up to 4 sprints).
- **SC-002**: In the Timeline, Planner and Capacity, no two sprints in view with different paths show the same label or tooltip name.
- **SC-003**: Every team overlap in the planner's release is named in the warning, with both full paths; none is shown when there is none.
- **SC-004**: Zero added requests per refresh.
- **SC-005**: The checks hold on the four test projects (constitution V).

## Assumptions

- The order "first by full path" is enough to be stable; the owner did not ask to choose which sprint wins.
- Azure DevOps paths compare without case (samePath, as elsewhere in the extension).
- The sidebar's sprint pickers and other views outside the Timeline, Planner and Capacity are out of scope.
- The warning's wording above is in substance; the design round sets the final text and layout.
