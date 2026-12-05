# Feature Specification: Release planner, part 3 (Link editing)

**Feature Branch**: `main`

**Created**: 2026-12-06

**Status**: Draft

**Input**: "034" — the third part of the Release planner ([specs/README.md](../README.md#release-planner-in-parts)): adding, changing and removing predecessor, successor, Related and duplicate links on the board (PLANNER-83–85, 95, 96, 180, 183, 184). It builds on [032](../032-release-planner/spec.md): its terms (**PBI** and **Bug** are cards of the requirement level, 032/FR-006), its dependency arrows (032 US2), its lock, Changes and Undo (032/FR-011, FR-014).

## Old files (port source)

Old project `vscode-azdo-workitems`, `docs/rules/8-release-planner.md` and `docs/decisions/8-release-planner.md`: the behaviour this spec keeps unless listed below. In scope: PLANNER-83, 84, 85, 95, 96, 180, 183, 184, and the Related lines with their "Generic links" option (the part of PLANNER-39 that 032 left out).

- Model and writes (`src/views/planner/`): `plannerLinkMenu.ts`, `plannerLinkWrites.ts`, and the Related part of `plannerLinks.ts` and `plannerRelations.ts`.
- Webview (`src/views/planner/webview/`): `usePlannerLinkDrag.ts`, the components `LinkCard`, `LinkDragLayer`, the handle of `PlanCardItem`, the dotted Related lines of `ArrowLayer`, the "Generic links" entry of `PlannerOptions` (off by default).
- Tests: the `.test.ts(x)` next to each of them.

What changes:

- The kind of an arrow (red when the predecessor is later) is 032's, by dates across cadences, not by sprint columns.
- The native menu of arrows, Related lines and tags is new in this panel (no planner menu exists yet); it holds the link entries only. The work item entries of a tag (MENU-1 in PLANNER-183) come when the planner cards get the shared card menu (017), not here.
- The UX lane and UX PBIs are left out (constitution I); every PBI or Bug links the same way.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Draw a new link between two cards (Priority: P1)

With **Edit plan** on, the lead hovers a PBI or Bug card (or a "No sprint" chip), grabs the handle on its right border and drags onto another PBI or Bug card or chip. A card opens with the two ids and asks the kind: "#A first, then #B", "#B first, then #A", "Related link", "#A is a duplicate of #B", "#B is a duplicate of #A". The choice writes one link; the arrow appears; Changes has one group that Undo removes.

**Why this priority**: dependencies between teams are planned on the board, and going to each work item's form breaks the flow.

**Independent Test**: on the test organization, drag from a PBI of Team A (2-week, sprint 7) onto a PBI of Team C (3-week, sprint 4): the card shows "#A first, then #B" in red (A ends after B starts); pick "#B first, then #A": a blue arrow from B to A; the PBI A's links in Azure DevOps list B as its predecessor; Undo removes it.

**Acceptance Scenarios**:

1. **Given** A and B already linked as predecessor and successor, **Then** that direction is off with "already linked", and the opposite one is off with "would close a cycle".
2. **Given** A → B → C as dependencies, **When** a link "#C first, then #A" is drawn, **Then** it is off with "would close a cycle" (the cycle is found in the planner's links).
3. **Given** the drag ends on the card it started from, on a Feature or Epic card, or on empty board, **Then** no card opens.
4. **Given** each `#id` of the card, **When** hovered, **Then** a tooltip gives its type and title, its sprint and team, and its Feature (PLANNER-96); an item not loaded says so.

---

### User Story 2 - Change or delete an existing link (Priority: P1)

With the plan unlocked, the right-click menu of a dependency arrow or chevron has "Make it a generic (Related) link", "Make it a duplicate link…" and "Delete the link"; with "Generic links" on, the menu of a dotted Related line has "Make it a dependency…", "Make it a duplicate link…" and "Delete the link". The tag of a long link has its arrow's entries (PLANNER-183). "…" entries ask the direction in a pick list.

**Why this priority**: most links on a board already exist and are wrong more often than missing (a Related link meant as a dependency, a dependency backwards).

**Independent Test**: turn on Generic links, right-click a Related line between a PBI in sprint 4 and one in sprint 6, "Make it a dependency…": the first choice offered is "#(sprint 4) first, then #(sprint 6)"; pick it: the dotted line becomes a blue arrow, one write on one item.

**Acceptance Scenarios**:

1. **Given** a dependency A → B, **When** "Make it a duplicate link…" then "#B is a duplicate of #A" is picked, **Then** the arrow goes (duplicates are not drawn) and B lists A as "Duplicate Of"; Undo puts the dependency back.
2. **Given** the plan is locked, **Then** the menus have no link entries and the handles are hidden.
3. **Given** someone else removed the link meanwhile, **When** an entry is picked, **Then** nothing is written and the message says the link is no longer there; the plan reloads.
4. **Given** the two items of a Related line are in the same sprint or have no sprint, **Then** "Make it a dependency…" offers first the order of the drawing.

### Edge Cases

- A link to an item outside the plan (a link end loaded only for a link, 032/FR-015) can be changed or deleted from its stub or tag, but no new link is drawn to it: the handle drag ends only on cards of the plan.
- A link already there in another kind (A Related to B, then "#A first, then #B" drawn): the card offers the dependency, and its write replaces the Related link (one write, as the menu's conversion).
- Two links between the same two items (Related and a dependency): each line or arrow has its own menu.
- A cycle longer than the planner sees (through an item not loaded): Azure DevOps refuses it (API-WI-23); the error says so and nothing is written.
- The board scrolls under the dragged line (all four edges), and the line follows the handle; Esc cancels the drag.
- While a card or a link is dragged over the cards, the handles stay hidden (PLANNER-95); no hover card shows during a link drag.
- Undo of a link when the item changed since (someone else's write): Undo resolves the link against a fresh read; when the link is gone or another one took its place, that change is marked as a conflict (032/FR-014), nothing is written for it.

## Requirements _(mandatory)_

### Lines

- **FR-001**: **Related lines** (PLANNER-39): `System.LinkTypes.Related` links between two drawn PBIs or Bugs are faint dotted lines, shown only with Options > "Generic links" on (off by default, kept with the other options, 032/FR-001). They are not counted in badges or roll-ups. Duplicate links are never drawn.

### New link

- **FR-002**: **Handle** (PLANNER-85, PLANNER-95): while editing, a hovered PBI or Bug card or "No sprint" chip shows a handle centred on its right border, half outside, not clipped, not over the avatar. Dragging from it draws a dashed line that follows the pointer while the board scrolls at its edges; the card or chip under the pointer lights up; Esc cancels. Hidden while a card or a link is dragged.
- **FR-003**: **Link card** (PLANNER-184, PLANNER-96): a drop on another PBI or Bug card or chip of the plan opens a card with the five kinds of US1. A dependency direction is red when its first item is planned after the second starts (032's `late` rule); a kind is off with its reason when that link is already there or, for a dependency, when it would close a cycle in the planner's links. The ids carry the tooltip of US1 scenario 4. The host checks again (itself, not on the plan, already there, cycle) before writing.

### Edits of a link

- **FR-004**: **Menus** (PLANNER-83, 84, 180, 183): native right-click menus of the planner webview, link entries only while the plan is unlocked: on a dependency arrow or chevron (a left click still does what 032 does), on a dotted Related line, and on the tag of a long dependency. A roll-up and its tag have no link entries.
- **FR-005**: **Direction** (PLANNER-83, 180): "Make it a dependency…" and "Make it a duplicate link…" ask in a pick list, never guess; for a dependency the first choice is the one whose first item is planned in the earlier sprint (by start day, across cadences), else the order of the drawing.

### Writes

- **FR-006**: **One PATCH on one item** (old decision "One side of a link is written"): every add, conversion and delete is one PATCH on the item that receives the new relation (for a delete, the item that holds the link): `test /rev` from a fresh read of its relations, the old relation removed by its fresh index, the new one added (API-WI-22). Azure DevOps keeps the other end. Kinds: dependency = `Dependency-Reverse` on the second item to the first; Related = `Related` on the second; duplicate = `Duplicate-Reverse` ("Duplicate Of") on the duplicate. A refused write (cycle, self, missing item, stale revision: API-WI-23, API-WI-22) writes nothing and says why.
- **FR-007**: **Changes and Undo** (PLANNER-84): each link write is one group in Changes; Undo writes the opposite edit, resolved against a fresh read at undo time (the index may have moved), with the conflict handling of 032/FR-014. After a write or an undo the model changes in place (the arrow appears, turns or goes) with no reload.

### Request cost

- **FR-008**: Opening the link card, the menus and the pick lists read nothing (the plan's links are loaded, 032/FR-015). A write: one read of the patched item's relations, one PATCH. An undo: the same. Loads read nothing more: Related links come in the same batches as the dependency links (relations are already expanded).

### UI

- **FR-009**: Faithful `[UI:port]` (no canvas round): the handle, the dragged link line and the lit target, the link card, the dotted Related lines, the "Generic links" option. Menus and pick lists are native.
- **FR-010**: Pure modules for the link kinds, the checks (already there, cycle), the menu entries and the direction order, and the planned writes and their undo, tested with recorded answers of the four processes (constitution VI); the old tests are ported with the old process names replaced.

### Key Entities

- **Link**: two items, a kind (dependency with a direction, Related, duplicate with a direction), the item that holds the written end.
- **Link edit**: the item patched, its revision, the relation removed (by index) and the relation added; its undo.

## Success Criteria _(mandatory)_

- **SC-001**: A lead adds a dependency between two cards in one drag and one click, without leaving the board.
- **SC-002**: No link write is ever half done: every add, conversion or delete is one write on one item (checked on the test organization's history).
- **SC-003**: No cycle and no duplicate link is created from the board.
- **SC-004**: Every link change can be undone, and no undo overwrites a change made by someone else meanwhile.
- **SC-005**: Works on the four system processes and an inherited one; no type, state or field name is written in the code.

## Assumptions

- 032's dependency arrows (its US2, T028–T030) are built before this spec's implement; this spec adds to them.
- `Related` and `Duplicate` link writes, and a remove plus an add of different link types in one PATCH, behave as the dependency writes of API-WI-22 (not verified yet: the plan checks them on the test organization and records them in docs/azure-devops-api.md, constitution V).
- Whether a link-only write raises the item's revision differs by link type (API-WI-22 against API-WI-25); the writes take the revision from the fresh read, so they do not depend on it.
