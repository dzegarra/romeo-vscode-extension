# Feature Specification: Release planner: creating sprints

**Feature Branch**: `040-creating-sprints`

**Created**: 2026-12-30

**Status**: Draft

**Input**: "040" (owner, 2026-12-30): creating a cadence's projected sprints in Azure DevOps ([Release planner in parts](../README.md#release-planner-in-parts)). Port first. Owner decisions of 2026-12-30: (1) only projected sprints can be created; (2) names are suggested and can be edited; (3) a drop of one item, a Feature shift or several picked cards on a projected sprint creates the sprints it needs, then the move goes on; the Capacity planner keeps refusing.

Builds on 032 (cadences and projected sprints FR-003, lock FR-011, drop target FR-012, Changes and Undo FR-014), 033 (Feature shift FR-005, several cards FR-010) and 059 (edit mode).

## Old files (port source)

Old project `vscode-azdo-workitems`, `docs/rules/8-release-planner.md` and `docs/decisions/8-release-planner.md`, PLANNER-97 to PLANNER-104: the behaviour this spec keeps unless a requirement below says otherwise.

- `src/views/planner/`: `plannerSprints.ts` (names, checks, plan of the writes), `plannerSprintWriter.ts` (execution, undo), the sprint parts of `plannerEditor.ts`; `src/azdo/azdoSprints.ts`.
- `src/views/planner/webview/components/`: `SprintDialog.tsx`, the button of `PlannerAxis.tsx`.
- Tests: the `.test.ts(x)` next to each of them.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Create the next sprints of a cadence (Priority: P1)

The lead, editing the plan, clicks the "+" of Sprint 8 on a projected sprint of a cadence's header row (a "+" shows on hover). The dialog has the dates and a name for each new iteration filled in; the lead can change them and add the sprints that follow. "Create" makes the iterations and adds them to the teams, and the projected sprints become real ones.

**Why this priority**: work cannot be planned past the last created sprint, and today creating one takes two settings pages, one of them per team.

**Independent Test**: on the test organization, with a release that has room after its last sprint, create two sprints for a cadence of two teams: both are in the project's iterations and in each team's sprints, with the dates of the dialog.

**Acceptance Scenarios**:

1. **Given** two teams that share "Release 1\Sprint 7", **When** the lead creates the next sprint, **Then** one iteration "Release 1\Sprint 8" is made and both teams get it.
2. **Given** two teams with the same dates but their own iterations ("A Sprint 7", "B Sprint 12"), **Then** the dialog lists "A Sprint 8" and "B Sprint 13", each for its team.
3. **Given** a last sprint called "March A", **Then** the name field is empty and "Create" waits for a name.
4. **Given** "Sprint 8" is already in the project with dates but the teams have not picked it, **Then** the dialog takes its dates, says it exists, and "Create" only adds it to the teams.
5. **Given** a locked plan, **Then** no header offers to create a sprint.
6. **Given** Sprint 18 is the last created one, **When** the lead creates Sprint 20 from its header, **Then** only Sprint 20 is made, and Sprint 19 stays projected between them and can be created later.

---

### User Story 2 - Undo created sprints safely (Priority: P1)

The lead undoes the creation from Changes. Sprints nobody has used go away; one that is in use stays, and Changes says why.

**Why this priority**: Azure DevOps deletes an iteration in use without a word and moves its work items to the parent (API-TEAM-24), so creating must not ship without a safe way back.

**Independent Test**: create two sprints, move an item into the first, undo: the second is gone, the first is still there with its item and its teams.

**Acceptance Scenarios**:

1. **Given** a created sprint with 3 work items, **When** the lead clicks "Undo", **Then** it stays, still in its teams, and Changes says "Sprint 8 is used by 3 work items: it stays".
2. **Given** an iteration that existed before (US1, scenario 4), **When** the creation is undone, **Then** it leaves the teams it was added to and is not deleted.

---

### User Story 3 - Drop a card on a sprint that does not exist yet (Priority: P2)

The lead drags a card to a projected sprint. The label says "Drop to create Sprint 9…". The drop opens the dialog with that sprint only, even when Sprint 8 is not created either; after "Create", the move goes on as any other.

**Why this priority**: it saves starting again, but the button already gives a way to do it.

**Independent Test**: drop a PBI on the second projected sprint of its lane: the dialog has that sprint only; after creating it, the item is in it and the first is still projected.

**Acceptance Scenarios**:

1. **Given** the dialog opened by a drop, **When** the lead cancels, **Then** nothing is written and the card is where it was.
2. **Given** the sprints were created and the move then asks for confirmation, **When** the lead cancels the move, **Then** the sprints stay, as their own entry in Changes.
3. **Given** a Feature shift that puts its PBIs in one or more projected sprints, **Then** the dialog has those sprints and no other.
4. **Given** picked cards of two cadences that both need new sprints, **Then** the drop is refused and says so.

### Edge Cases

- The release has no dates, or its sprints already fill it with none missing: no projected sprint, so no button.
- A team with no dated sprint in the release, or a release-long team (060): no projected sprint, so no button.
- A header too narrow at low zoom: the name is cut to leave room for "+"; the tooltip has the whole text.
- A cadence whose projected label is empty (no number to raise): the tooltip says "Create the next sprint".
- An iteration with the suggested name exists with no dates, or with others than those typed: see FR-006.
- One of the teams already has a sprint of another release on those dates: a warning (FR-007).
- Someone creates the same iteration while the dialog is open: Azure DevOps refuses it (API-TEAM-24 b) and the creation stops (FR-011).
- The plan locks while the dialog is open: it closes and nothing is written (059/FR-010). While creating: the creation finishes and a waiting move does not go on.
- A created sprint was renamed, moved or given other dates since: Undo leaves it (FR-013).

## Requirements _(mandatory)_

### Dialog (US1)

- **FR-001**: **Entry point**: while editing, every projected sprint in the Release planner is a button, the whole cell, which opens the dialog for that sprint. At rest it looks like any projected sprint; on hover and keyboard focus the name stays, a "+" takes the place of the dates and the bracket takes the link colour, with no background. Its tooltip and accessible name say "Create <label>". It does not change the size or position of anything (059/FR-001). The Capacity planner has none.
- **FR-002**: **Sprints**: the dialog is about one cadence. It starts with the sprint clicked; those projected before it are not needed. "+ next sprint" adds the following projected one, up to the next created sprint or the last, and an "x" leaves out the last one added. A sprint missing between two created ones stays projected (032/FR-003).
- **FR-003**: **Iterations**: teams of the cadence that share the created sprint before it share the new one; each other team gets its own. A new iteration goes beside that sprint, under the same parent. The dialog lists each iteration with its teams and, when the parent is not the release, its parent.
- **FR-004**: **Names**: the suggestion is that sprint's own name with its final number raised by one per sprint, projected ones skipped included, keeping leading zeros. With no final number the field is empty. Every name can be edited.
- **FR-005**: **Dates**: start and end are set once per sprint, for the whole cadence; they start as the projected ones. The weekday of each and the working days (by the settings of the cadence's first team) are shown. Changing one sprint's dates does not change the others.
- **FR-006**: **An iteration that exists**: when the suggested name is already under that parent with dates, the sprint's dates start as that iteration's. An existing iteration with the name and dates of the dialog is added to the teams, not created, and the dialog says so. With other dates, or none, it blocks, and the text gives its dates.
- **FR-007**: **Warnings**, which never block: a start or an end on another weekday than most of the cadence's sprints in the release, naming the nearest day that fits; working days between the previous sprint (for the first one of the dialog, the created one before it) and this one; an overlap with the previous sprint or with any other sprint of one of the teams, named.
- **FR-008**: **Blocks**: no name, a name Azure DevOps does not accept (API-TEAM-24 c), the same name twice under one parent, a missing date, an end before the start, and FR-006. Each shows at its field, and "Create" is off. An empty name shows a muted hint, and the error once the field was left empty.
- **FR-009**: The footer of the dialog says what "Create" will do: "Creates 2 iterations and adds them to 2 teams", with "adds 1 that exists" when there is one. While something blocks, it counts the fields to correct instead ("6 fields to correct").

### Writing (US1)

- **FR-010**: **Order**: sprint by sprint, each iteration is created and then added to its teams, one write at a time. The planner's footer says "Creating sprints · 3 of 8…" and other edits are refused while it runs (032/FR-013). At the end the plan is read again with the teams' new sprints, in both planners.
- **FR-011**: **Failures**: with no permission to create iterations, everything stops and says "You need permission to create iterations in this project." With no permission on a team's settings, that team's remaining steps are skipped, the rest go on, and the message names the team. Any other failure stops the creation and says which step failed. What was written stays, marked "partly applied". Opening the dialog again picks up what exists (FR-006).
- **FR-012**: **Changes**: one group per creation, "Created Sprint 8 and Sprint 9 for 2 teams", each write recorded as soon as it is answered.

### Undo (US2)

- **FR-013**: For each created iteration, newest first, Undo checks right before deleting, and leaves it whole (iteration and teams) when a work item is in it or below it, it has iterations below, a team of the group has capacity in it, or its name, parent or dates are not those written. Otherwise it is deleted, which also takes it off the teams. A check that cannot be read counts as in use (constitution II). Undo never moves a work item.
- **FR-014**: An iteration that existed before is only taken off the teams that were added. One already gone counts as undone. What stays keeps the group "partly applied", with one line per reason.

### Drops (US3)

- **FR-015**: In the Release planner, a drop of one item, a Feature shift, or several picked cards that needs projected sprints opens the dialog with the projected sprints it needs and no other, and none of them can be left out; "+ next sprint" still works. While dragging, the label says "Drop to create <label>…", naming each sprint when the move needs several (near the panel's edge it lines up with the card's right edge) and the target is not shown as refused. Every other reason to refuse still refuses, before the dialog. Needing sprints in more than one cadence refuses the drop.
- **FR-016**: After a creation that reached every sprint and team the move needs, the move is planned again on the new sprints, with its own checks, dialog and group in Changes. It goes to the sprints created in place of the projected ones, even if their dates were changed in the dialog. After any other result the move is dropped and the message says so.
- **FR-017**: A drop on a Feature card that would need a projected sprint in another lane (033/FR-008), and every drop in the Capacity planner, are refused as today.

### Request cost and UI

- **FR-018**: Opening the dialog: 1 request (the iteration tree, read fresh). Creating: 1 per iteration and 1 per team added to it, then a plan load that reads the cadence's teams again. Undo: per created iteration, 2 reads, 1 per team of it, and 1 delete. Nothing is requested before the lead asks.
- **FR-019**: Two UI pieces need a design and the owner's approval before code: the button on the header (`[UI:variant]` of the axis: wide, narrow, creating) and the dialog (`[UI:variant]` of the old one: editable names, an iteration that exists, warnings, blocks). Stories, in dark and light: one and several sprints, shared and own iterations, no name, exists, warnings, blocks, opened by a drop, and the drag label.

### Key Entities

- **Sprint draft**: a projected sprint of a cadence with its dates and its iterations.
- **Iteration draft**: name, parent, the teams that get it, and whether it exists already.
- **Sprint change**: one write in Changes: an iteration created (with its name, parent, dates and identifier) or added to a team.

## Success Criteria _(mandatory)_

- **SC-001**: A lead creates the next sprint for a cadence of any number of teams in two clicks when the suggestions are right.
- **SC-002**: After a creation, each team of the cadence has exactly the new sprints of the dialog, with the same dates in Azure DevOps as on the board.
- **SC-003**: No Undo of a creation ever changes the iteration of a work item the lead can read.
- **SC-004**: After a creation that failed halfway, opening the dialog again and creating completes it, with no duplicate iteration.
- **SC-005**: It works on the four system processes; no team, sprint or release naming is assumed beyond a final number.

## Assumptions

- Work items in areas the lead cannot read are not counted by the check of FR-013; Azure DevOps gives no way to know about them.
- A team outside the planner that picked a created sprint loses it if the creation is undone while the sprint is unused. Finding out would take one request per team of the project.
- Out of scope: editing or deleting sprints that exist, creating a release or its dates, copying capacity to the new sprints, and the first sprint of a team that has none.
- When built, the same commit edits in place 032/FR-012 and its US3 scenario 2, 033/FR-005 and FR-010 (a projected sprint no longer refuses), 033's "Left out here", the README's table and the user guide.
