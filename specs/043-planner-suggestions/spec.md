# Feature Specification: Release planner: suggestions

**Feature Branch**: `043-planner-suggestions`

**Created**: 2026-12-10

**Status**: Draft

**Input**: "043", a part of the Release planner ([README](../README.md#release-planner-in-parts)): the planner lists the problems of the plan, each with ways to fix it that can be previewed and applied. Owner decisions of 2027-01-01: (1) Suggestions live in the Release planner only; (2) Release fit compares with a date the lead sets; (3) a child's area is a problem only when no planner team owns it.

Builds on [032](../032-release-planner/spec.md) (terms, lock, writes, Changes), 033 (dates, parents), 035 (capacity), 041 (split, move to another release) and 059 (edit mode). **Epic**, **Feature**, **PBI** and **Bug** stand for levels, as in 032.

## Old files (port source)

Old project `vscode-azdo-workitems`, `docs/rules/8-release-planner.md` and `docs/decisions/8-release-planner.md`: the behaviour this spec keeps unless a requirement below changes it. In scope: PLANNER-116–125, 129–140, and the new dates of 118.

- `src/views/planner/`: `plannerSuggestions.ts`, `plannerSuggestionKinds.ts`, `plannerSuggestionTypes.ts`, `plannerSuggestionParent.ts`, `plannerSuggestionParentWrites.ts`, `plannerSuggestionWrites.ts`, `plannerSuggestionEditor.ts`, `plannerSuggestionLoad.ts`, `plannerSuggestionLog.ts`.
- `src/views/planner/webview/`: `plannerSuggestionState.ts`, `plannerSuggestionReveal.ts`, `useSuggestionBoard.ts`, and the components `SuggestionsPanel`, `SuggestionCard`, `SuggestionPins`.
- The `.test.ts(x)` next to each of them.

Left out (one team's way of working, constitution I): the UX kind (126, 127, 172) and the Requirements kind with "Copy list" (128). Also left out: suggestions in the Capacity planner (decision 1).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - See and fix late dependencies (Priority: P1)

The lead opens Suggestions and sees a numbered card for each item planned before something it waits for. Each card offers up to two moves. Picking one previews it on the board; Apply writes it.

**Why this priority**: it brings the whole frame (list, pins, preview, apply) with the kind that needs no setup.

**Independent Test**: on a test project, plan a predecessor after its successor; open Suggestions, preview both options, apply one, then undo it in Changes.

**Acceptance Scenarios**:

1. **Given** a late pair of two teams with different cadences, **When** the lead opens its card, **Then** each option names a created sprint of the moved item's own team, and the pair is no longer late after it.
2. **Given** a locked plan, **When** the lead selects an option, **Then** the preview and the exact writes show, and Apply is off and reads "Edit plan to apply".
3. **Given** an unlocked plan, **When** the lead applies an option, **Then** exactly the listed writes are made, as one group in Changes that can be undone.
4. **Given** someone changed the item after the card showed its writes, **When** the lead applies, **Then** nothing is written and the card shows the new writes.

---

### User Story 2 - Relieve someone over capacity (Priority: P2)

With capacity counted in PBI estimates, a card shows each person or pool over capacity in a sprint, and offers to move one item later or give it to someone with room.

**Why this priority**: the most frequent replanning question, but it needs the capacity mode.

**Independent Test**: in PBI estimates, overload a person; the card offers a later sprint and another person, and neither goes over after applying.

**Acceptance Scenarios**:

1. **Given** a person at 10 of 8 with unstarted items of 2 and 5, **When** the card shows, **Then** it proposes the item of 2.
2. **Given** only started items in that sprint, **When** the card shows, **Then** it says why nothing can move and offers only Dismiss.
3. **Given** capacity Off or Task hours, **When** Suggestions opens, **Then** there is no Capacity kind and no message about it.

---

### User Story 3 - Repair items that do not match their parent (Priority: P2)

A card shows the children that sit in an area no planner team owns, or in another release than their parent, and offers the fix.

**Why this priority**: such items are missing from the boards where the team looks for them.

**Independent Test**: give a PBI of a Feature an unowned area, and put another PBI's Feature in another release; each gets a card whose option repairs it.

**Acceptance Scenarios**:

1. **Given** a Feature with PBIs of two planner teams, each in its own area, **When** Suggestions opens, **Then** there is no area card.
2. **Given** a PBI in an area no planner team owns, under a Feature a planner team owns, **When** the lead applies the card, **Then** the PBI and its open Tasks with the same value take the Feature's.

---

### User Story 4 - Find Features that end too late (Priority: P3)

The lead sets the day by which the release's work must end. Each open Feature planned past it gets a card that opens the split dialog.

**Why this priority**: useful near the end of a release; it needs a date and 041's dialog.

**Independent Test**: set the date before the last sprint's end; the Features with open work in that sprint get a card, and clearing the date removes them.

**Acceptance Scenarios**:

1. **Given** no date is set, **When** Suggestions opens, **Then** there is no Release fit kind.
2. **Given** a date and a Feature with an open PBI in a sprint that finishes after it, **When** the lead clicks "Open Split…" while editing, **Then** 041's split dialog opens for that Feature.

---

### User Story 5 - Dismiss what does not help (Priority: P3)

The lead dismisses a card as "Not now" or "Wrong". It stays away until what it is about changes, and the panel's foot counts the last 30 days.

**Why this priority**: keeps the list short enough to be read.

**Independent Test**: dismiss a card, reload: it is still gone. Change the sprint of one of its items: it returns.

**Acceptance Scenarios**:

1. **Given** a dismissed card, **When** the plan reloads unchanged, **Then** it does not return and the numbers skip nothing.
2. **Given** a dismissed card, **When** an item, sprint, assignee, estimate or capacity it depends on changes, **Then** it returns.

### Edge Cases

- No suggestion: the panel says that no problem was found, and the 30-day foot stays.
- Capacity or children still being read, or unreadable: the other kinds show; the failed kind shows nothing, with one line that says what could not be read.
- An item with no sprint, on the release iteration of a release-long team, or loaded only for a link: never the subject of a Dependency or Capacity card, and never moved.
- An unestimated item: never proposed for a Capacity card, since moving it relieves nothing.
- The plan locks while an option is open: the preview stays and Apply goes off; an apply already running finishes (059).
- A filter is on (062): the list is not filtered; a pin on a faded card stays readable.
- Another edit is being written: Apply waits its turn as any edit (032).

## Requirements _(mandatory)_

### The list

- **FR-001**: **Kinds and order** (PLANNER-117 changed): Dependency, Capacity, Parent, Release fit; inside a kind the earliest sprint start, then the id. The list is worked out again after every load and every write.
- **FR-002**: **What an option may move or give away** (PLANNER-116 changed): a PBI or a Bug drawn as a card (Bugs move in this planner, 032/FR-013), in the Proposed category, in the plan, with a planner team and a sprint.
- **FR-003**: **Where it may go**: a created sprint of its own team, in the release, not before the team's current one; never a projected sprint. An option is not offered when it would make a pair `late` (032/FR-009), put a person or pool over capacity or further over (only when capacity is counted in PBI estimates and was read), or be refused as a drop. With no option left, the card stays, says why, and offers only Dismiss.
- **FR-004**: **Dependency** (PLANNER-118, by dates): one card per `late` pair of 032/FR-009 whose two items are open. Option 1 moves the predecessor to its team's latest allowed sprint that ends the lateness; option 2 moves the successor to its team's earliest one. Each gives the item's estimate, the free room there when capacity is known, and the new Feature dates when 033/FR-001 is set.
- **FR-005**: **Capacity** (PLANNER-119), only in PBI estimates: one card per person or pool, team and sprint, from the current one on, that is over as its meter shows it (035/FR-004). The item is chosen as in PLANNER-119, by estimate. Option 1: the nearest later sprint with room. Option 2, people only: the first of 035/FR-019's ranking with room and, when the item has a skill, capacity in that activity.
- **FR-006**: **Parent, area** (PLANNER-138 changed): one card per parent whose open children in the release have a team field value (API-TEAM-6) that no planner team owns, while the parent's is owned by one. The option gives them the parent's value, started ones included; their Tasks not in the Completed or Removed categories with the same old value follow.
- **FR-007**: **Parent, release of a PBI or Bug** (PLANNER-139 changed), only when the release shown is an iteration node: one card per Feature that is neither under that node nor on an iteration above it, with open children in the release. Option 1: the unstarted children and their Proposed Tasks go to the Feature's own iteration; started ones stay and are named in amber. Option 2, when 041/FR-007 finds exactly one part of the Feature in the release shown: the children go under that part.
- **FR-008**: **Parent, release of a Feature** (PLANNER-140 changed): for a Feature whose Epic is in another release (by FR-007's test), the card has no Apply; "Move to another release…" opens 041's dialog with the Epic's iteration already picked.
- **FR-009**: **Release fit** (PLANNER-124 changed): one card per open Feature with an open PBI or Bug in a sprint that finishes after the date of FR-010. It lists them. "Open Split…" opens 041's split dialog; with nothing unstarted to split off, only Dismiss. None when the date is past.
- **FR-010**: **"Work must end by"**: an optional date per release, set and cleared from the release menu ("Work must end by…"), within the release's range. It is a setting (`romeo-azdo.planner.workEndsBy`, by release), so a team can share it; changing it needs no Edit plan and writes nothing to Azure DevOps. The release strip marks it.

### Panel, preview and apply

- **FR-011**: **Button and panel** (PLANNER-131, 132): "Suggestions N" in the header's second row, before "Changes" (059/FR-006). N counts what was read so far (FR-017); with nothing found the button stays, without a count. The panel opens as a temporary sidebar, 380 px wide, at the right of the board: the board gets narrower and nothing of it is covered, so its last sprints stay reachable. Closing it gives the board its width back. It stays open while the lead works on the board; Changes stays a popover of its button, and opening one closes the other.
- **FR-012**: **Pins, select and reveal** as PLANNER-133 and 134, on the Teams board. Selecting a suggestion clears a chain shown (042), and selecting a card ends the preview.
- **FR-013**: **Preview** as PLANNER-135, without its People part. Every card that would move shows twice: faded where it is now, a place no other card takes meanwhile, and framed "Preview" where it would go, with the arrow between the two; one that leaves the board shows only the first. The frame is solid and pulses softly and the arrow's long dashes flow towards it, so neither reads as the dashed border of an item not started; with reduced motion both stand still. The other cards of its boxes keep their rows. Only the plan's cards take clicks, drags and links, never the faded copy. In place of the People part: a change of person is shown on the card, with the load of both people before and after.
- **FR-014**: **Writes and apply** as PLANNER-120, 129, 130, 136 and 137: the same plans as the equivalent drag, assign or drop on a Feature (032/FR-013, 033/FR-003, 033/FR-007, 035/FR-015), listed on the card, which replaces their dialog. Apply needs the unlocked plan, counts as a use of it (059/FR-009), and writes only what the card listed.
- **FR-015**: **Impact** (PLANNER-121 changed): before and after counts of late pairs, people and pools over, and items that do not match their parent; only those that change.
- **FR-016**: **Dismissals and the 30 days** as PLANNER-122 and 123, kept on this computer per release, with the change log.

### Requests (constitution IV)

- **FR-017**: A plan load reads nothing more. Opening the panel reads, unless already read: in PBI estimates, the capacity of 035/FR-023; and the children linked to the plan's Features and Epics that the load left out, for FR-006, in batches of 200 (API-WI-1), kept by revision. While the panel is closed neither is read.
- **FR-018**: Selecting an option costs the fresh reads of the equivalent edit and no write; Apply repeats them, then one write per item. Dismiss, preview, pins and the date cost none.

### UI and tests

- **FR-019**: `[UI:port]`, faithful: the cards, the pins, the preview. `[UI:variant]`, with a design and the owner's approval before code: the docked panel and the header's second row with the new button, both at 700 px. The end date needs no new component: an entry of the release menu and a mark of the release strip. Stories, in dark and light: each kind, folded and selected, reading, no option, locked, applying, applied, plan changed on apply, nothing found, a kind that could not be read, and the pins (one, several, folded).
- **FR-020**: Pure modules for the finder, the options, the impact and the dismissals, tested with recorded answers of the four processes (constitution VI); the old tests are ported with the old process names replaced.

## Success Criteria _(mandatory)_

- **SC-001**: A lead fixes a late dependency in three clicks from the unlocked board: open, select, apply.
- **SC-002**: No applied suggestion creates a late pair or puts anyone over capacity who was not.
- **SC-003**: What is written is always exactly what the card listed, and every applied suggestion can be undone without overwriting someone else's change.
- **SC-004**: A plan with Features shared by several planner teams, each in its own area, gives no area suggestion.
- **SC-005**: With the panel closed, the planner makes no more requests than before this spec.
- **SC-006**: On a release of 1,000 items the list shows with no noticeable wait once the data is read (under 100 ms).
- **SC-007**: Works on the four system processes and an inherited one; no type, state, field or area name is written in the code.

## Assumptions

- In Task hours the load is in Tasks, which the planner does not assign or move by themselves (035/FR-015), so Capacity suggestions stay with PBI estimates.
- An area owned by a project team that is not one of the planner's teams counts as unowned (decision 3); the lead adds that team to the planner or dismisses the card.
- The parent's value is taken as the right one; when the parent is the wrong one, the lead dismisses the card.
- The parent mismatch badge and Delivery Plan milestones stay with 044; this spec needs neither.
