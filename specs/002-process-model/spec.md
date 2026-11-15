# Feature Specification: Process model

**Feature**: `002-process-model` · **Created**: 2026-11-14 · **Status**: Draft · **Phase**: 1

**Input**: Every Azure DevOps project uses a process (Basic, Agile, Scrum, CMMI or an inherited one) with its own work item types, states and backlog levels, and every team can place Bugs differently. The extension must understand the project it is connected to by reading it, with no configuration and no names written in the code, so every later feature can ask "what level is this item at?", "is it started? finished?", "which field holds the effort?".

## User Scenarios & Testing

### User Story 1: Works on any process with no setup (Priority: P1)

A team on Basic, Agile, Scrum, CMMI or a customised process opens the extension and sees its own levels, types and states, named as in their web UI.

**Why this priority**: this is what makes the extension usable outside one project; everything else builds on it.

**Independent Test**: connect to each of the four test projects in turn; the level names and the states shown match the project's web UI (docs/process-matrix.md), with no setting changed.

**Acceptance Scenarios**:

1. **Given** the Basic project, **When** the process model is read, **Then** the levels are Epics (portfolio), Issues (requirement), Tasks (task), there is no Feature level, and Issue is also the bug type.
2. **Given** the Agile project, **When** the model is read, **Then** the levels are Epics, Features, Stories, Tasks, and Epics are marked hidden for the default team.
3. **Given** an inherited process with a renamed requirement level and an added state, **When** the model is read, **Then** the new names and the new state appear without any code change (verified on `My Custom project`: level "Work items" with types User Story and Spike, state "In Review", custom level "Initiatives" above Epics; docs/phase-one-validation.md).

### User Story 2: States mean the same thing everywhere (Priority: P1)

Whatever a state is called ("Doing", "Active", "Committed", "In Progress"), the extension knows whether an item is not started, in progress, resolved, done or removed.

**Why this priority**: every list, filter, count and later rule depends on it; an extension that hard-codes state names works for one process only.

**Independent Test**: for each seeded item of the four projects, the category the extension computes equals the category in the project's metadata.

**Acceptance Scenarios**:

1. **Given** an Agile User Story in state Resolved, **When** it is classified, **Then** it is `InProgress` (its type maps Resolved to InProgress).
2. **Given** an Agile Bug in state Resolved, **When** it is classified, **Then** it is `Resolved`.
3. **Given** a Scrum Product Backlog Item in state Approved, **When** it is classified, **Then** it is `Proposed`, like New.
4. **Given** an item whose state is not in the metadata of its type (a state removed from the process, or a type disabled since), **When** it is classified, **Then** it is `Unknown`, shown with its name and no colour, and no rule treats it as started or finished.

### User Story 3: The team's own Bug placement (Priority: P1)

Bugs show where the team's backlog shows them: with the requirements, with the tasks, or not at all.

**Independent Test**: switch a team's bug setting through `off`, `asRequirements` and `asTasks` (API-TEAM-5); after a refresh the model places Bug in the matching level each time.

**Acceptance Scenarios**:

1. **Given** a Scrum team (`asRequirements`), **When** the model is read for it, **Then** Bug is a requirement-level type.
2. **Given** an Agile or CMMI team (`asTasks`), **When** the model is read, **Then** Bug is a task-level type.
3. **Given** a team with the bug setting `off`, **When** the model is read, **Then** Bug is on no level of that team ("off backlog").
4. **Given** two teams of one project with different bug settings, **When** each team's items are shown, **Then** each uses its own placement.

### User Story 4: Fields with a role (Priority: P2)

Features that need "the effort", "the backlog order" or "the remaining work" find the right field for the process.

**Acceptance Scenarios**:

1. **Given** the Agile project, **When** a feature asks for the effort field, **Then** it gets `Microsoft.VSTS.Scheduling.StoryPoints`; Scrum and Basic give `Microsoft.VSTS.Scheduling.Effort`, CMMI `Microsoft.VSTS.Scheduling.Size` (API-PROC-3).
2. **Given** the Scrum project, **When** items are sorted in backlog order, **Then** the order field is `Microsoft.VSTS.Common.BacklogPriority`; the other three use `Microsoft.VSTS.Common.StackRank`.

### User Story 5: Types outside the backlogs (Priority: P3)

Items of types that are on no backlog (Agile Issue, Scrum Impediment, CMMI Risk…) are still recognised, with their own name, colour and state categories, and are kept apart from the backlog levels.

### Edge Cases

- A type with no `Proposed` state (Agile Issue starts Active, API-PROC-5): "not started" never applies to it.
- A type with no `Removed` state (Basic, CMMI): "removed" never applies; nothing assumes a Removed state exists.
- Several states in one category (Scrum New and Approved): both are `Proposed`; the process order of states (API-PROC-9) sorts them.
- One type at two levels' worth of categories (Basic Issue is requirement and bug): it is placed once, at the requirement level, and is also known as "the bug type".
- A team with a hidden level: the level exists, items in it are still read and shown when they matter (a parent), but a level picker hides it by default.
- A type whose Proposed (or Proposed and InProgress) states are all hidden (API-PROCX-14): new items start InProgress or even Completed; "not started" simply never applies to it, and nothing assumes every type has a Proposed state.
- A team's boards cannot be read at all (API-PROCX-15): board-based features show nothing for that team and say why; the process model itself does not depend on boards.
- An item in a **hidden** state (the state was hidden after the item entered it, API-PROCX-7): the state is in no metadata, so the item is `Unknown` (FR-005), shown with its state name, and offered no move back into that state.
- A disabled type (API-PROCX-9): its items are classified and editable; it is not offered for new items (FR-009).
- A save refused by a process rule or a picklist (API-PROCX-8): the server message is shown as is; `validateOnly` can check a change before it is made.
- The metadata changes (an administrator edits the inherited process): the change shows after the next metadata refresh (FR-011) or a manual refresh.
- Custom team field (a team that uses a field other than Area Path): all four projects use `System.AreaPath` (API-TEAM-6); another field is read from `typeFields.Team` and `teamfieldvalues.field`, not assumed. Not verified with a custom field.

## Requirements

### Functional Requirements

- **FR-001**: The extension MUST build the backlog levels of each team it uses from that team's backlog configuration (API-PROC-1): portfolio levels ordered by rank (highest first), then the requirement level, then the task level, each with its id, name, types, default type and whether the team hides it (API-TEAM-4). The id is a category id (`Microsoft.FeatureCategory`…) for the levels of the system processes and a behavior reference (`Custom.<guid>`) for a custom portfolio level, which the categories endpoint does not list (API-PROCX-5): levels MUST be identified by the id the backlog configuration gives, never looked up in the categories.
- **FR-002**: The bug placement MUST be read per team (API-TEAM-5) and MUST follow the types the team's backlog configuration lists in its requirement and task levels, not the `bugsBehavior` value alone.
- **FR-003**: The extension MUST know the bug type(s) from the `Microsoft.BugCategory` category (API-PROC-6), even when a bug type is also the requirement type (Basic).
- **FR-004**: The category of a state MUST be read per type from the metadata (API-PROC-2, API-PROC-8) and MUST NOT be guessed from the state name.
- **FR-005**: The extension MUST offer these predicates on a (type, state) pair, defined only by categories:
  - _not started_ = `Proposed`;
  - _in progress_ = `InProgress`;
  - _resolved_ = `Resolved`;
  - _done_ = `Completed`;
  - _removed_ = `Removed`;
  - _closed_ = `Completed` or `Removed` (no more work is expected);
  - _open_ = not closed;
  - _unknown_ = the state is not in the type's metadata. Unknown is neither open nor closed for any rule (constitution II).
- **FR-006**: Display names, colours and icons of types and states MUST come from the metadata (`color`, `icon`, state `color`, API-PROC-8).
- **FR-007**: The roles Effort, Order, Activity, RemainingWork and Team MUST be resolved from `backlogFields.typeFields` (API-PROC-3). A role the process does not define is "none", and features that need it hide what depends on it.
- **FR-008**: Types that are in no backlog level and not in `Microsoft.HiddenCategory` MUST be kept as "other types" with their states (API-PROC-7); types of `Microsoft.HiddenCategory` (test, code review, feedback) MUST be ignored by phase-one features.
- **FR-009**: Disabled types (`isDisabled`) MUST still be classified (old items keep them) but MUST NOT be offered for new items in later features.
- **FR-010**: The code MUST NOT contain work item type names, state names, level names or process-specific field reference names (constitution I). A test MUST scan the sources for the names of docs/process-matrix.md outside tests and fixtures.
- **FR-011**: The process model MUST be cached per project (and per team for the backlog configuration), kept for up to 24 hours and refreshed by the manual Refresh. Reading it MUST use the light endpoints (backlog configuration, states per type) and MUST NOT download the full type list with forms on every start (API-PROC-8: up to 800 KB). The process-level list (`_apis/work/processes/{templateTypeId}/workitemtypes?$expand=states,behaviors`, 17 KB for a whole process, API-PROCX-2) is the preferred source of types, colours and states; its derived types have other reference names than the project API's, so types are matched by name (API-PROCX-3). [NEEDS CLARIFICATION: whether a user without process permissions can read the process API; checked only with the organization owner.]
- **FR-012**: The model MUST be a pure module, built from recorded answers, with tests for each of the four processes (constitution VI).

### Key Entities

- **ProcessModel** (per project): process name and template id (API-ORG-2), types, bug types, other types.
- **TeamBacklogModel** (per team): levels (portfolio…, requirement, task), hidden levels, bug placement, field roles.
- **BacklogLevel**: category id, name, rank, kind (portfolio, requirement, task), types, default type, hidden.
- **WorkItemTypeInfo**: name, reference name, colour, icon, disabled, states (in process order).
- **StateInfo**: name, category, colour.

## Success Criteria

- **SC-001**: For the 48 seeded items of the four test projects, the computed category equals the category of the metadata in 100 % of cases (docs/phase-one-validation.md).
- **SC-002**: The four processes are handled by the same code path, with no branch on the process name.
- **SC-003**: A cold start reads the process model of one team in at most 3 requests plus one per backlog type whose states are not in the backlog configuration (the backlog configuration already maps the states of backlog types, API-PROC-2); a warm start (within 24 h) in 0.

## Assumptions

- Inherited processes keep the five state categories and the category ids of the inherited levels (verified, API-PROCX-5); custom portfolio levels are identified by a behavior reference instead (FR-001).
