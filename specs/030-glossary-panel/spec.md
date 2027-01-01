# Feature Specification: Glossary panel

**Feature Branch**: `main`

**Created**: 2026-12-04

**Status**: Draft

**Input**: Owner, 2026-12-04: "I'm manually configuring this extension to set up my team rules. I have to type the names of the work item types, their states and field names, but I know the friendly names I see in the Azure DevOps Boards web UI, which don't necessarily match the names the API returns. I need a command that opens a panel with a glossary of the properties the Azure DevOps entities have." Later the same day: "It will be used sporadically. It doesn't need to be pretty, only functional": a plain panel, no canvas round. Content decided by the owner on 2026-12-16 (053).

Background: work item type and state names in settings are the names the web UI shows (API-PROC-8). What differs is fields: the form shows a label ("Repro Steps"), settings such as `rules.requiredFields` and the card priority field want the reference name (`Microsoft.VSTS.TCM.ReproSteps`). The glossary puts the names a setting expects next to the names the owner sees. Its content and layout are specified in 053.

Plain UI, owner's waiver (2026-12-04): no canvas design and no new components; the panel is built from existing components and plain tables styled with the design tokens (constitution IX tokens and states still apply). An editor panel, at least 700 px wide (not the 300 px sidebar).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Work item types with their states by category (Priority: P1)

The owner runs **Romeo: Open glossary**. A panel opens on the current project with its process in the header and a **Work item types** section: every work item type of the project, grouped by backlog level, each a folded block with a States table (state category, state name) and copy buttons (053/US1).

**Why this priority**: work item type and state names are what `types`/`states` entries of rules need.

**Independent Test**: on each of the four test projects, open the glossary and unfold the requirement work item type: its states appear under the categories the web UI gives them.

**Acceptance Scenarios**:

1. **Given** Scrum, **Then** Product Backlog Item lists its states under Proposed, InProgress, Completed and Removed (053/US1).
2. **Given** a hidden state (API-PROCX-7), **Then** it is not listed (the metadata does not give it).

---

### User Story 2 - Fields of a work item type, label next to reference name (Priority: P1)

Each work item type's block has a **Fields** table: label and reference name, in the order of the type's form, then the fields the form does not show, by label. A copy button sits next to each reference name (053/US2).

**Why this priority**: field reference names are the names settings need most and guess worst.

**Independent Test**: on each of the four test projects, unfold the requirement work item type; its fields appear in form order with labels and reference names matching the web form; the copy button puts the reference name on the clipboard.

**Acceptance Scenarios**:

1. **Given** Agile Bug, **Then** "Repro Steps" shows `Microsoft.VSTS.TCM.ReproSteps`.
2. **Given** a custom field on an inherited type, **Then** it appears with its `Custom.*` reference name where the form shows it.
3. **Given** the form of a type cannot be read, **Then** its fields are listed by label (FR-004).

---

### User Story 3 - Search across the glossary (Priority: P2)

A search box at the top filters every section at once by any name in it (work item type, reference name, category, state, label, tag, team), case and accents ignored; every word typed must be there, in any order. Blocks with a match unfold and show their matching rows (053/US4).

**Why this priority**: the owner usually knows one friendly word ("severity") and needs the setting name.

**Independent Test**: type "repro" on Agile: Bug's block shows the Repro Steps row; other sections show "No match".

**Acceptance Scenarios**:

1. **Given** the search is cleared, **Then** every section and block is back as it was.

---

### User Story 4 - Tags and teams (Priority: P3)

A **Tags** section lists the project's tags and a **Teams** section every team of the project, one per line with copy buttons (053/US3).

**Why this priority**: useful for a few settings only (`rules.tagGroups`, `teams.colors`, team-scoped rules).

**Independent Test**: on the test org, Tags lists the tags of the project and Teams every team of its Teams page.

**Acceptance Scenarios**:

1. **Given** a project with no tags, **Then** Tags says "No tags in this project".

### Edge Cases

- Not signed in or no project chosen: the panel says so and offers Sign in / Choose project (001).
- A field present on several types with different labels is listed under each type with that type's label.
- The project changes while the panel is open: the panel reloads for the new project.
- A very long reference name wraps; copy still copies the whole name.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: A command **Romeo: Open glossary** (command palette and the sidebar's "…" menu) opens one editor panel; running it again reveals the open panel.
- **FR-002**: Every name the panel shows comes from the project's and teams' metadata (constitution I); nothing is written to Azure DevOps (III).
- **FR-003**: Sections, in order: header (project, process, search, Refresh), Work item types (US1, US2; grouped by backlog level, 053/FR-003), Tags and Teams (US4). Each section and block folds; the fold state persists for the session.
- **FR-004**: Unknown means silent (II): a part that cannot be read is left out or says it could not be read in one line; it never blocks the other sections.
- **FR-005**: Fields in form order come from the type's form (API-PROCX-22, API-PROCX-24, as 012 parses it); labels and reference names from the project's field list (API-WI-14) and the type's fields (API-PROCX-20).
- **FR-006**: Work item types and states come from the process model (002, API-PROC-8, API-PROC-9), grouped by the process's backlog levels (053/FR-003); the process name from API-ORG-2 and API-PROCX-1 (053/FR-002).
- **FR-007**: Tags from the project's tag list (API-WI-13); teams from the project's team list (003).
- **FR-008**: A copy button next to every name a setting accepts (053/FR-008); copying shows "Copied <name>" in the status line.
- **FR-009**: Work item type names are written "work item type" in every heading, label and message, never a bare "Type" (053/FR-009).
- **FR-010**: Search (US3) runs in the panel on what is already loaded; its only requests are the fields and forms of work item types not read yet (053/FR-011).
- **FR-011**: Requests: on open, the process model and the team list are the cached ones (002, 003); new reads are the tag list (1) and, for an inherited process, the organization's process list (1); a work item type's fields and form are read when its block is first unfolded or searched (053/FR-012). All are kept for the process-metadata time of 006 and read again by Refresh.
- **FR-012**: A **Refresh** button reads everything again.
- **FR-013**: The panel follows the dark and light themes and the design tokens (IX); it handles loading, empty and error states per section and per block.
- **FR-014**: The guide (docs/guide/settings.md and team-rules.md) points to the glossary where a setting asks for work item type, state or field names.

### Key Entities

- **Glossary header**: project name, process name, parent process name (inherited only).
- **Glossary work item type**: name, reference name, colour, icon, backlog level, hidden/disabled, states (name, category, changed by setting), fields (label, reference name, form order).
- **Tag**: name. **Team**: name.

### UI pieces

| Piece                                                                                    | Path                   | Reference                           |
| ---------------------------------------------------------------------------------------- | ---------------------- | ----------------------------------- |
| Glossary page: header, sections, work item type blocks, States and Fields plain tables   | plain (owner's waiver) | existing components + design tokens |
| SearchField, Fold, TypeMarker, StateMarker, RefreshButton, ViewState, Badge, copy button | reuse                  | Storybook                           |

Stories (one Screens file): loaded, loading, one block in error, no project, search with no match; both themes, 700 px.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Starting from a label seen in the web form, the owner finds the name a setting expects and copies it in under 20 seconds.
- **SC-002**: On the four test projects, every field shown on the requirement and bug forms appears in the glossary with its correct reference name.
- **SC-003**: A rule written with names copied from the glossary matches the intended items on the first try.
- **SC-004**: Opening the panel costs at most 2 requests (tags, and the process list for an inherited process) on a warm cache of the process model and teams, none for fields until a block is unfolded.

## Assumptions

- The project is the one chosen in the sidebar (001); one project at a time.
- Reference names of work item types are shown for completeness; settings take work item type names (API-PROC-8).
- Inserting names into settings directly is out of scope: copy only.
