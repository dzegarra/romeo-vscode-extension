# Feature Specification: Release planner: move to another release and split

**Feature Branch**: `041-next-release-split`

**Created**: 2026-12-30

**Status**: Draft

**Input**: "041" (owner, 2026-12-30): moving an Epic or a Feature out of the release shown, whole or split ([Release planner in parts](../README.md#release-planner-in-parts)). Port first. Owner decisions of 2026-12-30: (1) the lead always picks where the work goes, nothing is preselected: projects organize their iterations in many ways (releases with sprints below, sprints alone); (2) the item it joins there is suggested, and the lead can change it; (3) titles are never rewritten.

Builds on 032 (terms and levels FR-006, tones FR-008, lock FR-011, writes FR-013, Changes and Undo FR-014), 033 (dates FR-001 to FR-003, parent swap FR-007) and 059 (edit mode).

**Terms**: the **target** is the iteration the lead picks. The **part** of an Epic or a Feature is the item that stands for it in the target. **Unstarted** is the Proposed category, **started** InProgress and Resolved, **finished** Completed.

## Old files (port source)

Old project `vscode-azdo-workitems`, `docs/rules/8-release-planner.md` and `docs/decisions/8-release-planner.md`, PLANNER-105 to 113 and 115: the behaviour this spec keeps unless a requirement below says otherwise.

- `src/views/planner/`: `plannerRelease.ts` (what moves, what stays, the dialogs' data), `plannerReleaseWriter.ts` (execution), the release parts of `plannerEditor.ts`.
- `src/views/planner/webview/components/`: `ReleaseMoveDialog.tsx`, `SplitDialog.tsx`.
- Tests: the `.test.ts(x)` next to each of them.

Dropped: the next release found by its number (105), titles that carry the release (106), parts matched by title and area alone (108). The parent mismatch badge (114) goes with 044.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Move a Feature or an Epic to another release (Priority: P1)

The lead, editing the plan, right-clicks a Feature or an Epic that does not fit and chooses "Move to another release…". They pick the target; the dialog then lists what moves, what stays and why, and what will be created. "Move" writes it all as one group in Changes, and the moved cards leave the plan.

**Why this priority**: taking scope out of a release is the main answer to a plan that does not fit; by hand it means editing every item of the family.

**Independent Test**: on the test organization, move a Feature with three unstarted PBIs to an iteration outside the release: the Feature, its PBIs and their unstarted Tasks have that iteration, and the Feature is under its Epic's part there.

**Acceptance Scenarios**:

1. **Given** a Feature whose Epic has no part in the target, **When** it is moved, **Then** a copy of the Epic is created there and the Feature goes under it; the Epic stays with its other Features.
2. **Given** an Epic with a part in the target, **When** the Epic is moved, **Then** its Features go under the part, and the Epic stays with what is left.
3. **Given** a Feature with one started PBI, **When** it is moved, **Then** the dialog says it is split instead: the unstarted PBIs go to its part and the started one stays where it is.
4. **Given** a project with sprints and no releases, shown as a date range, **When** the lead opens the dialog, **Then** the sprints outside the range can be picked.
5. **Given** a locked plan, **Then** the menu does not offer the move.

---

### User Story 2 - Split a Feature (Priority: P1)

The lead chooses "Split into another release…" on a Feature, picks the target and ticks the PBIs and Bugs that go. The dialog shows the result as two trees, here and there. "Split" creates the Feature's part, and its Epic's when it has none, and moves the ticked items under it.

**Why this priority**: often only some of a Feature has to wait, and the first story also needs the split for Features with started work.

**Independent Test**: split a Feature of four PBIs, ticking two: a copy with the same title, team and tags, related to the original, holds the two in the target; the original keeps the other two.

**Acceptance Scenarios**:

1. **Given** a Feature with a started PBI, **Then** that PBI is listed, cannot be ticked and says that it stays.
2. **Given** a Feature split into the same target before, **When** it is split again, **Then** its first copy is suggested and no second one is created.
3. **Given** nothing ticked or no target, **Then** "Split" is off.

---

### User Story 3 - Undo a move or a split (Priority: P1)

The lead undoes the group from Changes: every item gets back its iteration, parent and dates, and the copies are set aside, never deleted.

**Why this priority**: one confirmation can write dozens of items, so it must not ship without a way back.

**Independent Test**: split a Feature, change one moved PBI by hand, undo: the others are back, the changed one is left and named, and the copy, which still has a child, stays.

**Acceptance Scenarios**:

1. **Given** a copy with no children left, in a process with a Removed state, **When** the split is undone, **Then** the copy is set to Removed.
2. **Given** a type with no Removed state (Basic, CMMI), **When** the split is undone, **Then** the empty copy stays, and Changes says so with a link to it.

### Edge Cases

- No iteration outside the release shown: the dialog says so, and nothing can be confirmed.
- Everything under the item is started or finished: "There is nothing to move", and nothing is written.
- A finished Epic or Feature: the menu does not offer either action.
- A Feature with no PBIs: it moves alone.
- A Feature with no Epic, or a process with no group level (Basic): no part of an Epic is needed.
- An Epic with a parent on a higher level: its copy gets the same parent.
- PBIs of the Feature in lanes of several teams, or of teams the planner does not show: all of them count, not only those of the lane clicked.
- A PBI of the family that is already outside the release shown, or on no release: it stays where it is and is listed.
- A child that cannot be read: the dialog says so and blocks, since the move would be partial without saying it (constitution II).
- Several items could be the part: see FR-007.
- Azure DevOps refuses the copy because its type requires a field: see FR-012.

## Requirements _(mandatory)_

### Entry points and target

- **FR-001**: **Menu**: while editing, the context menu of a Feature or Epic card in the Release planner has "Move to another release…" and, on a card-level card, "Split into another release…". They act on that item in every lane, and on that card alone when several are picked (033/FR-009). The Capacity planner has neither.
- **FR-002**: **Target**: the dialog opens with a picker over the project's iteration tree, with dates and a search, and nothing selected. The release shown, everything inside it (for a date range, the sprints it shows) and the iterations above it cannot be picked. Past iterations are marked "past" and can be picked. Until there is a target, the rest of the dialog waits and the confirm button is off. Changing the target works the dialog out again.

### What moves (US1)

- **FR-003**: **The family**: the item, its Features (for an Epic), their PBIs and Bugs, and those items' Tasks, read fresh. Of the work in the release shown, the unstarted PBIs and Bugs move to the target, each with its Proposed Tasks. Started and finished work never moves, and Removed work is ignored.
- **FR-004**: **A Feature** with no started PBI or Bug moves itself, under its Epic's part (FR-006); its finished ones keep their sprint, under it. A Feature with a started one is split instead (FR-009), with all its unstarted PBIs and Bugs going to its part.
- **FR-005**: **An Epic** with no part in the target moves itself, and its Features follow by FR-004. Features that stay (started or finished) remain under it, and the dialog names them. An Epic with a part stays, and its Features go under the part.

### Parts (US1, US2)

- **FR-006**: A part is needed for the Epic of a Feature that moves or is split, and for each Feature that is split. An Epic that is not in the release shown, or is already in the target, needs none: the Feature or its copy stays under it, and its dates are left alone. For the Epic being moved, a part is optional (FR-005). The dialog has one row for each: "joins #id title", "new copy", or "moves itself".
- **FR-007**: **Suggestion**: among the items of the same type and team field value, in the target or below it, neither finished nor Removed: the one with a Related link to the original; if none, the one with the same title, ignoring case, spaces and one `[tag]` at the start or the end. When several qualify equally, none is suggested and the lead must choose. When none qualifies, the suggestion is a new copy, or, for the Epic being moved, that it moves itself.
- **FR-008**: The lead can change each row: another item of the same type in the target or below it, or a new copy.
- **FR-009**: **A copy** gets the original's type, title, team field value, tags and parent (for a Feature, its Epic's part), the target as its iteration, the description "Split from #id", a Related link to the original, and the values of the fields its type always requires (API-PROCX-20). It starts in the type's first state. Its title can be edited in the dialog. The titles of existing items are never changed.

### Dialogs

- **FR-010**: **Move dialog**: the parts, what moves by level, the Tasks, the dates, what stays and why, and "Writes 19 items, creates 1 · one group in Changes". Amber: a Feature split because of started work (naming it), and what stays under an item that moves. Red, not blocking: a PBI that stays and waits for one that moves, when the target starts after its sprint. When the target has no dates, that line is amber and says the order is unknown.
- **FR-011**: **Split dialog**: the Feature's PBIs and Bugs with a tick box, none ticked at first; those that cannot go are disabled with the reason ("Active · stays"). Below, the two trees of the result, FR-010's red lines, and "Creates 2 items, moves 2 PBIs and 3 Tasks", with the process's own level names.

### Writing

- **FR-012**: **Order**: the Epic's copy, the Features' copies, the Epic or Features that move, then each PBI or Bug (iteration and parent in one write) followed by its Tasks; one write at a time, each with the revision test. On confirm the plan is worked out again from a fresh read, and it is written only if it is what the dialog showed; otherwise the dialog shows the new one and says that it changed. The footer says "Moving · 7 of 19…" or "Splitting · 3 of 6…", with Cancel between items; other edits are refused meanwhile. A failure stops the rest and says which step failed; what was written stays as a partial group.
- **FR-013**: **Dates**: only with 033/FR-001 set. The dates of the Epics and Features that move are cleared, unless the target is itself a sprint of the team of all their PBIs: then they are that sprint's. Those that stay get their derived dates (033/FR-002, FR-003). An existing part keeps its own, since its work is in another release. A copy is created with none. The dialog lists each change.
- **FR-014**: **Changes**: one group per confirmation, "Moved <title> to <target>" or "Split <title> into <target>", each write recorded as soon as it is answered. Written items that are no longer in the release shown leave the plan.

### Undo (US3)

- **FR-015**: Newest first, by the rules of 032/FR-014: iterations, parents (against a fresh read, 033/FR-007) and dates go back; an item changed by someone else since is left and named. A copy is then set to its type's Removed state if it has no children (Removed ones do not count) and nobody changed it since; otherwise, or when the type has no Removed state (API-PROC-5), it stays and Changes says why, with a link. Nothing is ever deleted. An existing part that was joined only loses the children it was given.

### Request cost and UI

- **FR-016**: Opening a dialog: the iteration tree (1 request) and the family in batches of 200 (API-WI-1), one round per level. Picking a target: 1 query and its batches for the possible parts, and the fields of a type to copy (cached). Confirming: the same reads again, then 1 write per item created or moved, with 1 read before a change of parent. Undo: 1 read and 1 write per item. A plan load reads nothing more.
- **FR-017**: `[UI:variant]`, with a design and the owner's approval before code: the move dialog and the split dialog, for what the old ones did not have (target picker, part rows, editable title of a copy). Stories, in dark and light: no target yet, no iteration to pick, loading, a part suggested, several possible parts, new copies, a Feature split because of started work, red lines, nothing to move, nothing ticked, the plan changed on confirm, an error. The rest is `[UI:port]`: the menu entries, the footer progress and the pending cards.
- **FR-018**: Pure modules for the target list, the parts, the move plan and the split plan, tested with recorded answers of the four processes (constitution VI).

### Key Entities

- **Target**: an iteration outside the release shown, with its dates if any.
- **Part**: an original (Epic or Feature) and what stands for it in the target: an existing item, a copy to create, or itself.
- **Release move**: the item, the target, the parts, the items that move and those that stay with their reason; recorded as a change group.

## Success Criteria _(mandatory)_

- **SC-001**: A lead moves a Feature with any number of PBIs to another release with one menu choice, one pick and one confirmation when the suggestions are right.
- **SC-002**: After a move or a split, no started or finished item has changed iteration or parent.
- **SC-003**: After a move or a split, no Feature it moved or created is under an Epic whose iteration is in the release it left, unless that Epic is the one the lead chose.
- **SC-004**: Splitting the same Feature twice into the same target creates one copy.
- **SC-005**: Undo leaves every item it touched as it was before, except the copies and what someone else changed since, and it names each exception.
- **SC-006**: It works on the four system processes and an inherited one, with releases that hold sprints and with sprints alone; no type, state, title or iteration naming is assumed.

## Assumptions

- The work gets the target itself as its iteration; planning it into sprints is done later, in that release's plan.
- Out of scope: splitting an Epic as a whole (its Features are split one by one), splitting a PBI, moving several picked cards to another release, dragging a card to another release, creating the target iteration, and copying attachments, comments or other links to a copy.
- 043's "Open Split…" opens the split dialog of this spec.
- When built, the same commit edits in place 032's and 033's "left" lists, the README's table and the user guide.
