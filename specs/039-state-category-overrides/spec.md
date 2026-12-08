# Feature Specification: State category overrides

**Feature Branch**: `039-state-category-overrides`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "Override the state category (state group) of selected work item states, only inside this extension. In the owner's project, Bugs have Proposed (New, Approved, ReOpened), In Progress (Committed, Ready-to-test), Completed (Done) and Removed (Removed). Developers treat Ready-to-test as done, because testers wait weeks for a release build to verify the fix. Today those bugs are painted blue and listed under Working on. The transformation should happen in the data layer."

## Why

Every view decides what a state means from its category in the process metadata (002/FR-004): open or closed, Working on or done, the progress of a sprint, the predecessors that still block. A team can't always change its process to match how its developers work (the process is shared by the organization, and testers still need Ready-to-test as its own state). So the user needs a way to say, for this extension only, "this state counts as that category", without changing anything in Azure DevOps.

This is the opt-in, configurable rule that constitution I allows: off by default (an empty setting), and no state name written in the code. It generalizes `romeo-azdo.resolvedCountsAsDone` (which stays as it is) to any state and any category.

**Precedent**: `romeo-azdo.states.colors` (014 T053) already overrides a state's color in the process model as it leaves `ProcessStore`, with the same project/type/state shape. This feature does the same for the category, in the same place.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - A state counts as another category everywhere (Priority: P1)

The user adds `"Bug": { "Ready-to-test": "Completed" }` under their project in `romeo-azdo.states.categories`. From then on, every view of the extension treats a Bug in Ready-to-test as Completed: it leaves Working on, counts as done in sprint progress and the timeline, no longer blocks its successors, and is painted with the color of Done.

**Why this priority**: it is the whole feature; without it nothing changes.

**Independent Test**: on the test organization, override one in-progress state of one type to Completed and check the sidebar, the timeline, the details panel and the planner against an item in that state.

**Acceptance Scenarios**:

1. **Given** the override Bug / Ready-to-test → Completed and a bug of the user in Ready-to-test, **When** the sidebar loads, **Then** the bug is not under Working on and is shown where Completed items are shown (the closed fold), in the green of Done.
2. **Given** the same override, **When** a sprint's progress is computed, **Then** that bug counts as done.
3. **Given** the same override and a work item whose predecessor is that bug, **When** its dependencies are read, **Then** the predecessor no longer blocks (with the default `dependencies.doneCategories`).
4. **Given** the same override, **When** the user opens Change state… on any bug, **Then** Ready-to-test is described as "Completed".
5. **Given** the same override, **When** a User Story is in a state called Ready-to-test in the same project, **Then** it keeps its own category (the override names the Bug type only).
6. **Given** an empty setting (the default), **When** any view loads, **Then** everything is exactly as before this feature.

---

### User Story 2 - The setting changes take effect without a reload (Priority: P2)

The user edits the setting and the open views follow: the sidebar, the timeline, the planner and open details panels show the new categories, without reloading the window.

**Why this priority**: the user tunes the setting by trial; a reload each time is a poor loop. It's not P1 because a reload already gives the right result.

**Independent Test**: with the sidebar open, add then remove the override; the bug moves out of Working on and back.

**Acceptance Scenarios**:

1. **Given** the sidebar shows the bug under Working on, **When** the user adds the override, **Then** the bug moves to the closed fold within one refresh, and no process metadata is read again.
2. **Given** the override is set, **When** the user removes it, **Then** the bug is back under Working on with its Azure DevOps color.

### Edge Cases

- The state isn't in the type's metadata, or the type isn't in the project: the entry does nothing (II).
- The value isn't one of the five category names: the entry is ignored.
- The target category has no other state in the type (e.g. → Resolved on a Scrum bug): the category changes, the color stays as Azure DevOps gives it.
- An override to Resolved follows `romeo-azdo.resolvedCountsAsDone` like any Resolved state.
- An override to Removed hides the items in that state wherever Removed items are hidden: that is the user's choice.
- Every Proposed state of a type moved away: the type has no Proposed state; views that look for one find none and show less (II).

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: A new setting, `romeo-azdo.states.categories` (window scope, default `{}`), maps states to categories: `{ "<organization>/<project>" | "*": { "<work item type>" | "*": { "<state>": "<category>" } } }`, the shape of `romeo-azdo.states.colors`. The category is one of `Proposed`, `InProgress`, `Resolved`, `Completed`, `Removed`. Names ignore case and surrounding spaces. An invalid entry, at any level, is ignored without a message, and the rest still applies.
- **FR-002**: For each state, the most specific entry wins: project and type, project and `*`, `*` and type, `*` and `*`; with none, the category of Azure DevOps.
- **FR-003**: The override is applied to the process model when the data layer gives it out (the place where state colors are applied today), so every consumer of the model (classification, the state lists sent in queries, grouping, sorting, progress, dependencies, rules, Change state…, the details panel's state bar) sees the overridden category without code of its own. No view keeps a separate copy of the rule.
- **FR-004**: The cached process model stays as Azure DevOps answered it; the override is applied on top on each read, so a changed or removed entry never stacks on an earlier one, and removing it brings back the original category.
- **FR-005**: A state whose category is overridden, and that has no color of its own in `romeo-azdo.states.colors`, takes the color of the first state, in process order, of the same type in the new category (not itself). With no such state it keeps its Azure DevOps color. A `states.colors` entry always wins over this.
- **FR-006**: When the setting changes, the open views show the new categories without a window reload. Because categories decide which items the queries ask for (the state lists of 004 and 019), a change re-reads the views' data as a Refresh does, but never the process metadata.
- **FR-007**: Nothing is written to Azure DevOps and nothing in Azure DevOps changes: its boards, queries and reports keep the process's categories (III).
- **FR-008**: The user guide's settings page (`docs/guide/settings.md`) documents the setting with the Ready-to-test example and says it changes this extension only.

### Requests (constitution IV)

No new request. Applying the override costs nothing. A setting change costs the reads of one Refresh of the open views (FR-006); the process metadata comes from its cache.

### UI

No new or changed component. Existing views show the overridden category and color through the process model. No canvas round.

### Key Entities

- **Category override**: (project or `*`, type or `*`, state) → one of the five state categories. Lives only in the user's settings.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: With the override Bug / Ready-to-test → Completed, 0 bugs in Ready-to-test appear under Working on, and each one counts as done in sprint progress.
- **SC-002**: With an empty setting, the views' output is the same as before the feature on the four test projects (Basic, Agile, Scrum, CMMI).
- **SC-003**: After a setting change, the open views show the new categories within one refresh, with 0 process metadata requests.

## Assumptions

- The override is personal (a user or workspace setting), not shared with the team through Azure DevOps.
- Overriding the category of a state does not change its position in the process order; views that list states in order (Change state…, the state bar) keep that order.
- Actions that pick states by category (the required fields of "Before completion", 012/FR-012) include the overridden state, which matches what the user asked: it counts as that category.
- `romeo-azdo.resolvedCountsAsDone` stays; it applies after the override.
