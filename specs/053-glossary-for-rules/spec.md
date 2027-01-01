# Feature Specification: Glossary for rules

**Feature Branch**: `053-glossary-for-rules`

**Created**: 2026-12-16

**Status**: Draft

**Input**: Owner, 2026-12-16, after reviewing the Glossary panel (030): "As a user configuring rules for this extension, what I'm interested in is: the process name, the supported work item types, the states of the work items and their state category (some rules target the categories instead of the states), tags, team names (one per line so I can copy them)." Per work item type: "the fields supported (label and reference name)" and "the states and their state categories". Boards are "entirely a feature of the Azure DevOps web UI" and irrelevant here. Always "work item type", never a bare "Type". No UI designs: a plain panel, as 030's waiver.

Owner decisions (2026-12-16): one foldable block per work item type holding a States table (columns "State category", "State name", grouped by category) and a Fields table (columns "Label", "Reference name"); copy buttons on everything a setting accepts; the Teams section lists **all** teams of the project.

This spec rewrites the Glossary's content. The command, panel, search, refresh, sign-in and project states of 030 stay; 030's requirements that no longer hold (type picker, Board columns, field kind/required/values, backlog level, followed teams only) are rewritten in 030 by the implement commit.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Work item types with their states by category (Priority: P1)

The user runs **Romeo: Open glossary**. The header shows the project and its **process** ("Process: Agile Custom (inherits Agile)"). The **Work item types** section lists every work item type of the project, each as a folded block titled with its name and reference name. Unfolding a block shows a **States** table with two columns, "State category" and "State name", the states grouped by category. Each name a setting accepts has a copy button.

**Why this priority**: type, state and category names are what rules (025) and state settings (039) ask for most; the process name tells the user which list of names applies.

**Independent Test**: on each of the four test projects and Agile Custom, open the glossary: the header names the process (and its parent for Agile Custom); unfold the requirement type: its states appear under the categories the web UI's process page gives them; copying "InProgress" and a state name pastes them exactly.

**Acceptance Scenarios**:

1. **Given** a project on a system process (Agile), **Then** the header reads "Process: Agile" with no parent.
2. **Given** a project on an inherited process, **Then** the header reads "Process: <name> (inherits <parent>)".
3. **Given** Scrum's Product Backlog Item, **Then** States shows Proposed → New, Approved; InProgress → Committed; Completed → Done; Removed → Removed; the "Proposed" cell spans the two Proposed rows; there is no Resolved row.
4. **Given** a disabled or hidden work item type, **Then** its block comes after the others of its group and is marked "Disabled" or "Hidden".
5. **Given** Agile Custom, **Then** the groups read Initiatives (Initiative), Epics (Epic), Features (Feature), Work items (User Story, Spike; the renamed requirement level), Tasks (Task), then Other work item types (Bug, Issue, Test Case, Test Plan, Test Suite).
6. **Given** Bug, **Then** it is under Other work item types with a note that its backlog is a team setting (bugs on requirements, on tasks, or off).
7. **Given** a state whose category the user changed with `romeo-azdo.states.categories` (039), **Then** it is listed under the category the extension uses, marked as changed by the setting.

---

### User Story 2 - Fields of each work item type (Priority: P1)

Inside each work item type's block, below States, a **Fields** table lists the type's fields with two columns, "Label" and "Reference name", in the order of the type's form, then the fields the form does not show, by label. A copy button sits next to each reference name.

**Why this priority**: field reference names are what `rules.requiredFields`, `fill.fields` and the card priority field need, and the hardest to guess from the web form.

**Independent Test**: on Agile, unfold Bug: "Repro Steps" shows `Microsoft.VSTS.TCM.ReproSteps` with a copy button; the order follows the Bug form.

**Acceptance Scenarios**:

1. **Given** a custom field on an inherited type, **Then** it appears with its `Custom.*` reference name where the form shows it.
2. **Given** the form of a type cannot be read, **Then** its fields are listed by label.
3. **Given** a type's fields cannot be read, **Then** its Fields table says "Fields could not be read." and its States table still shows.

---

### User Story 3 - Tags and teams to copy (Priority: P2)

A **Tags** section lists the project's tags, one per line, each with a copy button. A **Teams** section lists every team of the project, one per line, each with a copy button, and a **Copy all** button that copies every team name, one per line.

**Why this priority**: tag and team names are needed by a few settings (`rules.tagGroups`, team-scoped rules, `teams.colors`) and are often known already.

**Independent Test**: on the Basic test project, Teams lists every team the project's Teams page lists, including Past, Future and Gap; Copy all pastes them one per line.

**Acceptance Scenarios**:

1. **Given** a project with no tags, **Then** Tags says "No tags in this project".
2. **Given** a team that is not set up (no team field), **Then** it is listed like the others.

---

### User Story 4 - Search across the glossary (Priority: P2)

The search box filters every section at once by any name in it (work item type, reference name, category, state, label, tag, team), case and accents ignored; every word typed must be there, in any order. A work item type block with a match unfolds and shows only its matching rows (a state row keeps its category cell); blocks and sections without a match are hidden or say "No match".

**Why this priority**: the user usually knows one friendly word ("repro", "active") and needs the name a setting expects.

**Independent Test**: on Agile, type "repro": only Bug's block shows, unfolded, with the Repro Steps row; Tags and Teams say "No match".

**Acceptance Scenarios**:

1. **Given** "inprogress", **Then** every type's block shows its InProgress rows.
2. **Given** the search is cleared, **Then** every block is back to the fold state it had before.

### Edge Cases

- Not signed in or no project chosen: the panel says so and offers Sign in / Choose project (030, unchanged).
- The parent process cannot be read: the header shows the process name alone.
- The process name is missing from the project's answer: the header shows the project alone.
- The project changes while the panel is open: the panel reloads for the new project.
- A very long reference name wraps; copy still copies the whole name.
- The default team's backlog configuration cannot be read: the work item types are listed in one group, without level headings.
- A level with no work item type (a custom level not used yet) has no heading.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The panel shows, in order: a header (project, process, search, Refresh, a status line), then the sections **Work item types**, **Tags**, **Teams**. Each section folds; section and block fold state persist for the session.
- **FR-002**: The header shows "Process: <name>" from the project's process (API-ORG-2) and, for an inherited process, " (inherits <parent>)" from the organization's process list (API-PROCX-1).
- **FR-003**: Work item types come from the process model (002, API-PROC-8), grouped by **backlog level**: one sub-heading per level, highest first (portfolio levels by rank, then requirement, then task), then "Other work item types" for types on no level. A type's level is its process backlog behavior (API-PROCX-2, API-PROCX-4: one level per type, API-PROCX-13), not a team's; the level names and order come from the backlog configuration of the project's default team (cached, 0 requests), since names and ranks are set by the process. Within a group, process order; disabled and hidden types go last in their group and are marked. Each block's title shows the work item type name and its reference name.
- **FR-004**: A block's **States** table has the columns "State category" and "State name". Rows are grouped by category in the order Proposed, InProgress, Resolved, Completed, Removed; within a category, process order. A category's cell spans its states' rows; a category with no state has no row. Categories are the ones the extension uses after `romeo-azdo.states.categories` (039); a state changed by that setting is marked. Hidden states are not listed (API-PROCX-7).
- **FR-005**: A block's **Fields** table has the columns "Label" and "Reference name": fields in the order of the type's form (API-PROCX-22, parsed as 012 does), then the fields the form does not show, by label (API-PROCX-20, API-WI-14). A type's fields and form are read when its block is first unfolded or on the first search.
- **FR-006**: **Tags** lists the project's tags (API-WI-13), one per line.
- **FR-007**: **Teams** lists every team of the project (the team list of 003), by name, one per line, with **Copy all** that copies the names one per line.
- **FR-008**: A copy button sits next to every name a setting accepts: work item type name and reference name, category, state name, field reference name, tag, team name. Process name and field labels have none. Copying shows "Copied <name>" in the status line. The buttons are focusable and work with Enter and Space.
- **FR-009**: The words "work item type" are used in every heading, label and message; a bare "Type" is not.
- **FR-010**: Unknown means silent (constitution II): a part that cannot be read says so in one line, or is left out for the header's process and parent; it never blocks the rest.
- **FR-011**: Search (US4) runs on what is loaded; its only reads are the fields and forms of types not read yet (FR-005), at most 4 types at a time.
- **FR-012**: Requests on open: none for the process name, the process model and the team list when they are cached (002, 003, 001); 1 for the organization's process list (cached per organization for the process-metadata time of 006; it is what tells an inherited process from a system one); 1 for tags; none for fields until a block is unfolded (then 1 shared project field list + 2 per type). The Board columns section and all board reads are removed. Refresh reads everything again.
- **FR-013**: Nothing is written to Azure DevOps (constitution III). The panel follows the dark and light themes and the design tokens (IX), with loading, empty and error states per section and per block.

### Key Entities

- **Glossary header**: project name, process name, parent process name (inherited only).
- **Backlog level**: name, rank, its work item types. **Work item type block**: name, reference name, colour, icon, hidden/disabled, states (name, category, changed by setting), fields (label, reference name, form order).
- **Tag**: name. **Team**: name.

### UI pieces

| Piece                                                                                    | Path                   | Reference                           |
| ---------------------------------------------------------------------------------------- | ---------------------- | ----------------------------------- |
| Glossary page: header, sections, work item type blocks, States and Fields plain tables   | plain (owner's waiver) | existing components + design tokens |
| SearchField, Fold, TypeMarker, StateMarker, RefreshButton, ViewState, Badge, copy button | reuse                  | Storybook                           |

Stories (Screens file of 030, updated): loaded with one block unfolded, inherited process header, one block's fields in error, loading, no project, search with no match; dark and light themes, 700 px.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Starting from a state, field label or team seen in the web UI, the user copies the name a setting expects in under 15 seconds.
- **SC-002**: On the four test projects and Agile Custom, every state appears under the category Azure DevOps gives it (or the one the user set), and every field on the requirement and bug forms appears with its correct reference name.
- **SC-003**: A rule written with names copied from the glossary matches the intended items on the first try.
- **SC-004**: Opening the panel on a warm cache costs at most 2 requests (tags, and the process list for an inherited process), fewer than 030's 5 + (1 + levels) × teams on a cold one.

## Assumptions

- The project is the one chosen in the sidebar (001); one project at a time.
- Category names are shown as settings spell them (`InProgress`, no space), so a copied name works in a setting as is.
- The Teams list replaces 030's followed-teams list; following or colouring teams stays in their own settings.
- Inserting names into settings directly is out of scope: copy only.
