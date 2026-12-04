# Feature Specification: Glossary panel

**Feature Branch**: `main`

**Created**: 2026-12-04

**Status**: Draft

**Input**: Owner, 2026-12-04: "I'm manually configuring this extension to set up my team rules. I have to type the names of the work item types, their states and field names, but I know the friendly names I see in the Azure DevOps Boards web UI, which don't necessarily match the names the API returns. I need a command that opens a panel with a glossary of the properties the Azure DevOps entities have." Owner's answers (2026-12-04): board columns of every chosen team, with the state each maps to; also the project's tags and the allowed values of picklist fields; fields per type, in form order. Later the same day: "It will be used sporadically. It doesn't need to be pretty, only functional": a plain panel, no canvas round.

Background: type and state names in settings are the names the web UI shows (API-PROC-8). What differs is (a) fields: the form shows a label ("Repro Steps"), settings such as `rules.requiredFields` and the card priority field want the reference name (`Microsoft.VSTS.TCM.ReproSteps`); (b) board columns: a column name ("Code review") is not a state, and a rule written with it never matches (API-BOARD-2). The glossary puts the names a setting expects next to the names the owner sees.

Plain UI, owner's waiver (2026-12-04): no canvas design and no new components; the panel is built from existing components and plain tables styled with the design tokens (constitution IX tokens and states still apply). An editor panel, at least 600 px wide (not the 300 px sidebar).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Fields of a type, label next to reference name (Priority: P1)

The owner runs **Romeo: Open glossary**. A panel opens on the current project with a **Fields** section: a type picker (the project's types, hidden and disabled ones last) and, for the chosen type, its fields in the order of the type's form (header, then each group of the Details tab), then the fields the form does not show, by label. Each row: the label, the reference name, the kind (text, number, date, rich text, person, picklist…) and a **Required** mark when the field is always required. One click on a name copies it.

**Why this priority**: field reference names are the names settings need most and guess worst.

**Independent Test**: on each of the four test projects, open the glossary, pick the requirement type; its fields appear in form order with labels and reference names matching the web form; clicking a reference name puts it on the clipboard.

**Acceptance Scenarios**:

1. **Given** Agile Bug is chosen, **Then** "Repro Steps" shows `Microsoft.VSTS.TCM.ReproSteps`, kind rich text, in its form group.
2. **Given** a custom field on an inherited type, **Then** it appears with its `Custom.*` reference name where the form shows it.
3. **Given** the form of a type cannot be read, **Then** its fields are listed by label with no form groups (FR-004).
4. **Given** the user clicks a name, **Then** it is copied (FR-009).

---

### User Story 2 - Types and states, with board columns (Priority: P1)

A **Types and states** section lists every type of the project (name, reference name, colour and icon, backlog level, "hidden" or "disabled" when so) and, under each, its states in process order with their state category. A **Board columns** section shows, for each team the user chose (003) and each board of that team, the columns in board order with, per type of the level, the state the column maps to, and "Done" columns split into Doing / Done when the column is split.

**Why this priority**: state names are what `types`/`states` entries of rules need; the board column is the name the owner sees daily and the commonest wrong guess.

**Independent Test**: on a project with a custom column ("Code review" mapped to Active), the Board columns section shows "Code review → Active" for the requirement type; the Types section lists Active under that type, not "Code review".

**Acceptance Scenarios**:

1. **Given** Scrum, **Then** Product Backlog Item lists New, Approved, Committed, Done, Removed in that order, each with its category.
2. **Given** two chosen teams with different columns on the same level, **Then** each team has its own board block.
3. **Given** a team's boards cannot be read (API-PROCX-15), **Then** that team's block says "Boards could not be read" and the rest shows.
4. **Given** a hidden state (API-PROCX-7), **Then** it is not listed (the metadata does not give it).

---

### User Story 3 - Search across the glossary (Priority: P2)

A search box at the top filters every section at once by any name in a row (label, reference name, state, column, tag, value), case and accents ignored. In Fields, a search covers every type, not only the chosen one: matches are grouped by type.

**Why this priority**: the owner usually knows one friendly word ("severity") and needs the setting name.

**Independent Test**: type "repro" on Agile: Fields shows Repro Steps under Bug; other sections show "No match".

**Acceptance Scenarios**:

1. **Given** "code review" on a project with that column, **Then** Board columns keeps that column and its mapped states; other sections say "No match".
2. **Given** the search is cleared, **Then** every section is back as it was, with the same type chosen.

---

### User Story 4 - Tags and picklist values (Priority: P3)

A **Tags** section lists the project's tags by name (for `rules.tagGroups`). In Fields, a picklist field's row unfolds to its allowed values, as `fill.fields` and the web form accept them.

**Why this priority**: useful for two settings only; tags are often known already.

**Independent Test**: on the test org, the Tags section lists the tags of the project; Agile Bug's Severity unfolds to its four values.

**Acceptance Scenarios**:

1. **Given** a project with no tags, **Then** Tags says "No tags in this project".
2. **Given** the allowed values of a field cannot be read, **Then** the row does not unfold (FR-004).

### Edge Cases

- Not signed in or no project chosen: the panel says so and offers Sign in / Choose project (001).
- No team chosen: Board columns says "Choose teams to see their boards" with the Choose teams action.
- A field present on several types with different labels is listed under each type with that type's label.
- The project changes while the panel is open: the panel reloads for the new project.
- A very long reference name wraps; copy still copies the whole name.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: A command **Romeo: Open glossary** (command palette and the sidebar's "…" menu) opens one editor panel; running it again reveals the open panel.
- **FR-002**: Every name the panel shows comes from the project's and teams' metadata (constitution I); nothing is written to Azure DevOps (III).
- **FR-003**: Sections, in order: Fields (US1), Types and states (US2), Board columns (US2), Tags (US4). Each section folds; the fold state and the chosen type persist for the session.
- **FR-004**: Unknown means silent (II): a part that cannot be read is left out or says it could not be read in one line; it never blocks the other sections.
- **FR-005**: Fields in form order come from the type's form (API-PROCX-22, API-PROCX-24, as 012 parses it); kind and picklist flag from the project's field list (API-WI-14); "always required" from the type's fields (API-PROCX-20).
- **FR-006**: Types and states come from the process model (002, API-PROC-8, API-PROC-9), with the backlog level of the first chosen team (002/teamBacklog).
- **FR-007**: Board columns come from each chosen team's boards (API-BOARD-1, API-BOARD-2), boards in level order (portfolio highest first, then requirement, then task); hidden levels' boards are left out.
- **FR-008**: Tags from the project's tag list (API-WI-13). Picklist allowed values from the type's fields with `$expand=allowedValues` or `all` (API-PROCX-26, verified; `[]` means no list).
- **FR-009**: Clicking a name copies it to the clipboard; names are focusable and Enter copies too. A status line says "Copied <name>".
- **FR-010**: Search (US3) runs in the panel on what is already loaded; except for the fields of other types (FR-011), it makes no request.
- **FR-011**: Requests: on open, the process model and team metadata are the cached ones (002, 003); new reads are the project field list (1), the chosen type's fields and form (2), each chosen team's board list and boards (1 + levels per team), the tag list (1). Other types' fields and forms are read on first search or when picked. All are kept for the process-metadata time of 006 and read again by Refresh.
- **FR-012**: A **Refresh** button reads everything again.
- **FR-013**: The panel follows the dark and light themes and the design tokens (IX); it handles loading, empty and error states per section.
- **FR-014**: The guide (docs/guide/settings.md and team-rules.md) points to the glossary where a setting asks for type, state or field names.

### Key Entities

- **Glossary field row**: label, reference name, kind, picklist flag, always-required flag, form group, allowed values (US4).
- **Glossary type**: name, reference name, colour, icon, level, hidden/disabled, states (name, category).
- **Board block**: team, board (level) name, columns (name, column kind, split, state per type).
- **Tag**: name.

### UI pieces

| Piece                                                                            | Path                   | Reference                           |
| -------------------------------------------------------------------------------- | ---------------------- | ----------------------------------- |
| Glossary page: header (SearchBox, RefreshButton), sections as Fold, plain tables | plain (owner's waiver) | existing components + design tokens |
| SearchBox, Fold, TypeMarker, StateMarker, RefreshButton, ViewState, Badge        | reuse                  | Storybook                           |

Stories (one Screens file): loaded, loading, one section in error, no project, search with no match; both themes, 600 px.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Starting from a label seen in the web form or a column seen on the board, the owner finds the name a setting expects and copies it in under 20 seconds.
- **SC-002**: On the four test projects, every field shown on the requirement and bug forms appears in the glossary with its correct reference name.
- **SC-003**: A rule written with names copied from the glossary matches the intended items on the first try.
- **SC-004**: Opening the panel costs at most 5 + (1 + levels) × chosen teams requests on a cold cache, and none on a warm one.

## Assumptions

- The project is the one chosen in the sidebar (001); one project at a time.
- Reference names of types are shown for completeness; settings take type names (API-PROC-8).
- The first chosen team's backlog configuration gives the level shown next to a type; other teams may differ (API-TEAM-5) and their boards show their own mapping.
- Inserting names into settings directly is out of scope: copy only.
