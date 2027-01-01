# Feature Specification: Release planner, part 2 (Feature moves and dates)

**Feature Branch**: `main`

**Created**: 2026-12-05

**Status**: Draft

**Input**: "033" — the second part of the Release planner ([specs/README.md](../README.md#release-planner-in-parts)): dragging a Feature, Sync dates and derived dates (PLANNER-74, 87–90, 165), dropping onto a Feature (195, 196), picking several cards and moving them together (181, 182). It builds on [032](../032-release-planner/spec.md): its terms (**Epic**, **Feature**, **PBI**, **Bug**, **Task** are levels, 032/FR-006), its time axis in days with one header row per cadence (032/FR-003, FR-004), its lock, drop target, writes, Changes and Undo (032/FR-011–FR-014). Owner decisions of 2026-12-05: (1) the date fields are named by a setting, empty by default (no constitution amendment); (2) picked cards dropped together each go to their own team's sprint on the drop day; (3) a drop on a Feature of another lane is kept, generalized to the team field.

## Old files (port source)

Old project `vscode-azdo-workitems`, `docs/rules/8-release-planner.md` and `docs/decisions/8-release-planner.md`: the behaviour this spec keeps unless listed below. In scope: PLANNER-74, 87–90, 165, 181, 182, 195, 196.

- Model and writes (`src/views/planner/`): `plannerDerivedDates.ts`, `plannerSync.ts`, `plannerFeatureMove.ts`, `plannerParentDrop.ts`, `plannerMultiMove.ts`, `plannerManyMoveEditor.ts`, and the parts of `plannerMove.ts`, `plannerDropEditor.ts`, `plannerWrites.ts` that plan dates.
- Webview (`src/views/planner/webview/`): `plannerPicks.ts`, `usePlannerPicks.ts`, the Feature, parent and several-card parts of `plannerDrag.ts` and `usePlannerDrag.ts`, and the components `SyncBar`, `SyncDialog`, `DragLayer`, `PlanCardItem` (picked ring, "+N").
- Tests: the `.test.ts(x)` next to each of them.

Left out here: everything of People (the drop on a person, PLANNER-193; capacity lines in the dialogs, PLANNER-80's amber line), "Assign to…" on the picked cards (FLOW-ASSIGN-6, with People, 035), the Dependency options' dates (PLANNER-118, with 043), the UX Feature (constitution I).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Drag a Feature along its lane (Priority: P1)

With **Edit plan** on, the lead drags a Feature card (open or folded) along its lane. Its unstarted PBIs and Bugs of that lane's team move by as many of the team's sprints as between where it was grabbed and where it is dropped, each with its Proposed Tasks. One dialog lists every write and what stays; one group in Changes, which Undo puts back.

**Why this priority**: shifting a whole Feature is the most frequent re-plan, and one PBI at a time is slow and error-prone.

**Independent Test**: on the test organization, a Feature with three Proposed PBIs in Team C (3-week sprints 4, 5, 5) and one started PBI in sprint 4: drag it one sprint right: the three go to 5, 6, 6 with their Proposed Tasks, the started one stays and is listed as staying.

**Acceptance Scenarios**:

1. **Given** a Feature with PBIs in two lanes, **When** its card in Team A's lane is dragged, **Then** only Team A's PBIs move; Team C's card does not change.
2. **Given** a shift that would put one PBI past the team's last sprint, created or projected, **Then** the whole drag is refused with that PBI and the reason, while dragging and on drop.

---

### User Story 2 - Feature and Epic dates follow their PBIs (Priority: P2)

With the date fields named in the settings, a move updates the Start and Target dates of the moved items' Features and Epics to the span of their PBIs' sprints. While the plan is unlocked, a header button says how many Features and Epics have dates that do not match their PBIs; its popover lists them, with "Sync dates".

**Why this priority**: Delivery Plans and reports read these dates; the planner already knows them from the sprints.

**Independent Test**: name the start and target fields in the settings, move a PBI of a Feature from Team C's last sprint to the one before: the dialog shows the Feature's and Epic's Target old → new, and after the write the fields hold the new days.

**Acceptance Scenarios**:

1. **Given** the date fields are not named (the default), **Then** no move, drop or sync writes a date, the dialogs show no date lines and the dates button is not shown.
2. **Given** a Feature with PBIs in a 2-week and a 3-week team, **Then** its derived Start is the earliest sprint start and its Target the latest sprint finish of all of them.
3. **Given** "Sync dates" is confirmed for 180 items, **When** Cancel is pressed at item 37, **Then** the 36 written ones stay as a partial group that Undo can put back.

---

### User Story 3 - Drop a PBI onto a Feature (Priority: P2)

The lead drops a PBI or Bug onto a Feature card: it gets that Feature as its parent, in the same sprint. On a Feature card in another team's lane it also goes to that team and to that team's sprint.

**Why this priority**: re-parenting from the board saves a trip to the work item form, and the lane says which team is meant.

**Independent Test**: drop a PBI of Team A onto a Feature's card in Team C's lane: its parent, its team field value and its sprint are Team C's; its open Tasks follow; Undo puts the old parent and fields back.

**Acceptance Scenarios**:

1. **Given** the PBI's own Feature card in its own lane, **Then** that card is no target: the drag is a move (032).
2. **Given** Team C has no sprint on the day the PBI's sprint starts, **When** it is dropped on a Feature in Team C's lane, **Then** the drop is refused with the reason.

---

### User Story 4 - Pick several cards and move them together (Priority: P3)

Shift + click picks PBI and Bug cards and "No sprint" chips (a ring), in any lane. Dragging a picked card drags them all ("+N"); each goes to its own team's sprint that holds the drop day; one that cannot land there refuses the whole drop. The dialog is always shown.

**Why this priority**: useful for clearing a sprint, but each card can already be moved alone.

**Independent Test**: pick a PBI of Team A (2-week) and one of Team C (3-week), drop on a day inside Team A's sprint 7 and Team C's sprint 5: each lands in that sprint; one group in Changes.

**Acceptance Scenarios**:

1. **Given** the drop day falls in a gap between two of Team C's sprints, **Then** the whole drop is refused, naming Team C's card.
2. **Given** picked cards, **When** the lead clicks the empty board, presses Esc or changes release, **Then** the picks are cleared; a reload keeps those still on the plan.

### Edge Cases

- A Feature with no unstarted planned PBI in the lane: the drag is refused ("nothing to shift").
- A PBI with no sprint under a dragged Feature: it stays and is listed.
- A Feature or Epic with a child that was not read, or a PBI in a sprint outside the release: its dates are left alone, with the reason in the dialog; it is not in the bar.
- A Feature or Epic with no planned PBI: its dates are left alone.
- A named date field that the item's type does not have, or that is not a date field: that type's dates are never written; the options say why.
- No group level (Basic: Epics alone): only the card level's dates are derived.
- A dragged picked card that is already in the target sprint: it stays; the others move.
- A picked card in a lane of the same team as another: both go to the same sprint.
- A PBI with no sprint dropped on a Feature of another lane: it keeps its iteration, only its parent and team field value change.
- A drop on a Feature whose type cannot be a parent of the PBI's type (Azure DevOps refuses the link): the error says so, nothing else of that item is written.

## Requirements _(mandatory)_

### Dates

- **FR-001**: Setting `romeo-azdo.planner.dateFields` `{ start, target }`: the reference names of the start and target date fields, empty by default. Empty, the planner never writes dates (PLANNER-165's `updateDates` is replaced by it): no date lines in dialogs, no dates button, nothing extra read. A field is used for a type only when the type's fields from the process metadata list it as a date field (constitution I: the names come from the user, never from the code). Changing it builds the model again with no request.
- **FR-002**: **Derived dates** (PLANNER-74, by dates instead of columns): a Feature's Start is the start day of the earliest sprint, and its Target the finish day of the latest sprint, of all its PBIs and Bugs in every team (Done ones included, those with no sprint, or placed on the release iteration of a release-long team (060/FR-013), ignored); an Epic's are the span of its Features' derived dates. A date is written only when its day differs, as UTC midnight (API-WI-9). Never from a partial picture (edge cases). The host reads the missing children before planning.
- **FR-003**: Every move of this spec and of 032 (032/FR-013) updates, once, the derived dates of the Features and Epics it changes (the one a PBI leaves and the one it joins), listed old → new or "unchanged" in its dialog.
- **FR-004**: **Sync dates**: dates are compared by day on load. With FR-001 set, the plan unlocked and some that differ, the header button "N dates to sync" opens a popover with the count by type, the list with old and new dates, and "Sync dates", which asks for confirmation (059/FR-007). Writes as PLANNER-90: one group, item by item, Cancel between items, planned again on confirm and written only if the list is unchanged.

### Feature drag

- **FR-005**: **Shift** (PLANNER-87): while editing, a Feature card of a lane is dragged along it. The shift is the number of the lane team's sprints between the sprint under the grab point and the sprint under the pointer; the lane highlights that target sprint and its header row's header (032/FR-012), and the Feature's box stretches dashed with its new end. Projected sprints count; a shift that needs them creates them first (040/FR-015). Its PBIs and Bugs of that team in the Proposed category move by the shift, each with its Proposed Tasks; the others stay and are listed. Epic cards are not dragged.
- **FR-006**: **Refused** (PLANNER-88): the whole drag, naming the PBI and the reason, when one would land past the team's last sprint, created or projected, or when nothing would move. The webview shows the reason while dragging; the host checks again.

### Drop on a Feature

- **FR-007**: **New parent** (PLANNER-195): a PBI or Bug (or the picked ones) dropped on a card of the card level gets that item as its parent; its sprint stays. While dragging, the card is outlined and the label says "Parent: #id title" (plus "· to <team>" in another lane) or why not. Always asked. The relation is swapped by its index from a fresh read, with the revision test (constitution III); Undo resolves the old parent against a fresh read too.
- **FR-008**: **Another lane** (PLANNER-196, by the team field, API-TEAM-6): the item takes the Feature's team field value when the target team owns it, else the target team's default value; and the target team's sprint that holds the start day of its current sprint (refused if there is none; an item with no sprint keeps its iteration). Its Tasks not in the Completed or Removed categories with the old value take the new one; its Proposed Tasks take the new sprint. One PATCH per work item.

### Pick several

- **FR-009**: **Pick** (PLANNER-181): Shift + click picks or lets go a PBI or Bug card or a "No sprint" chip, without selecting text. With a chain shown, the first pick adds its card too (042/FR-011). A plain click, a click on the empty board, Esc (outside the search box, or in it with no text) or another release clears the picks; a reload keeps those still on the plan. The context menu of a picked card acts on that card only.
- **FR-010**: **Move several** (PLANNER-182, owner decision 2): dragging a picked card drags every picked one ("+N", their places dashed). Each goes to the sprint of its own team that holds the drop day; one already there stays; if one cannot land (no sprint of its team that day, created or projected), the whole drop is refused with its reason; projected sprints are created first (040/FR-015). Each involved lane and header row highlights its own target sprint. The dialog is always shown: every move, the Proposed Tasks, the started ones, the dates (FR-003) and the links that would be in the wrong order (032's order lines). Dropped on a Feature, FR-007 and FR-008 apply to each.
- **FR-011**: Each drag, drop or sync of this spec is one group in Changes, with partial groups and Undo as 032/FR-014 (PLANNER-78, 79).

### Request cost

- **FR-012**: A load reads nothing more: the date fields, when set, are added to the fields of 032's batches. The dates button only counts items whose children were all read.
- **FR-013**: A Feature drag or a move of several: one read of the moved items and their Tasks, plus the missing children of the Features and Epics whose dates change (batches of 200, API-WI-1), then one PATCH per item. A drop on a Feature: one read of the item, its Tasks and the two Features' missing children, then one PATCH per item. Sync: one fresh read of the listed items and their children in batches, then one PATCH per item. Undo: one read and one PATCH per item.

### UI

- **FR-014**: Faithful `[UI:port]` (no canvas round): the Sync dialog, the dragged Feature box, the outlined Feature target and its label, the picked ring and "+N", the dialog lines. The drop highlight is 032's (`[UI:variant]`, approved there), shown once per involved lane and header row.
- **FR-015**: Pure modules for derived dates, sync, Feature shift, parent drop and several-card moves, tested with recorded answers of the four processes (constitution VI); the old tests are ported with the old process names replaced.

### Key Entities

- **Date fields**: the user's start and target field names; per type, whether they apply.
- **Derived dates**: per Feature and Epic, Start and Target from its PBIs' sprints, or "left alone" with a reason.
- **Shift**: a Feature, a lane, a number of sprints; the items that move and those that stay.
- **Parent drop**: an item, the old and new parent, the old and new team field value and sprint.
- **Picks**: the picked item ids.

## Success Criteria _(mandatory)_

- **SC-001**: A lead shifts a Feature's unstarted work in one lane by any number of sprints in one drag and one confirmation.
- **SC-002**: With the date fields empty, no action of the planner writes a date (checked on the test organization's change history).
- **SC-003**: After a sync, every Feature and Epic of the release with all children read has dates equal, by day, to the span of its PBIs' sprints, across cadences.
- **SC-004**: A move of several cards lands all of them or none, never some.
- **SC-005**: Every group of this spec can be undone, and no undo overwrites a newer change made by someone else.
- **SC-006**: Works on the four system processes and an inherited one; no type, state or field name is written in the code.

## Assumptions

- 032 is done (Teams view, moving a PBI, dependency arrows and the move dialog's order lines).
- The test organization's portfolio types have date fields to name (they do in the four system processes); the plan checks it.
