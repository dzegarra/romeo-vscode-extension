# Feature Specification: Board filters

**Feature Branch**: `062-board-filters`

**Created**: 2027-01-01

**Status**: Draft

**Input**: "062": one Filter button, with the same look and rules, on the Release planner, the Capacity planner and the Sprint timeline, beside the search box of [042](../042-find-and-chain/spec.md). Owner decisions of 2027-01-01: (1) filters look at every work item the board draws, whatever its backlog level or process; (2) ticking a value opens nothing, only Up and Down do; (3) date fields are offered, with a from–to range; (4) "Hide the rest" is left for later.

**Terms**: **Epic**, **Feature**, **PBI**, **Bug** and **Task** are levels, as in 032; the screens show the process's own names. **Match**, **lit** and **fade** are 042's. A **property** is something to filter by (Type, Tags, a field). A property is **in use** while one of its values is ticked or its range is set.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Filter the Release planner (Priority: P1)

The lead presses Filter, opens Type, State, Tags, Badges, Assignee or Effort and ticks values. What has them stays lit with its parents, the rest fades, and the list and the button's tooltip say what is filtered.

**Why this priority**: it answers "where is the work of this kind" on a board of hundreds of cards. Today only badges can be picked.

**Independent Test**: with every Epic folded, tick one tag: nothing opens or moves, the folded Epics that hold the tag stay lit and the box says "N matches". Press Enter: the first match opens, scrolls into view and flashes. Press "Clear all" in the list: everything is lit and the button has no number.

**Acceptance Scenarios**:

1. **Given** two types and one state are ticked, **Then** the items of either type that are in that state match.
2. **Given** a tag is ticked and "ana" is typed, **Then** only items with the tag that the text also finds match, and what hides them opens, as with any typed text.
3. **Given** an Epic's type is ticked, **Then** the Epics match, and their Features and PBIs fade unless they match too.
4. **Given** Effort is set from 5 to 8, **Then** items of 5 and of 8 match, and items with no effort do not; **When** "None" is ticked too, **Then** they also match.
5. **Given** the row "Type Bug ×" in the list, **When** the row is clicked, **Then** the values of Type open; **When** its × is clicked, **Then** Type is no longer filtered and the row stays.

---

### User Story 2 - Filter the Capacity planner (Priority: P2)

The same button lights cards By team and By person, by Type, State, Tags, Badges and Effort.

**Why this priority**: it shows whose plan holds a kind of work. It reuses story 1.

**Independent Test**: By person, tick a tag: the cards with it are lit, folded people who hold one stay lit, and no load or capacity number changes. Press Down to a card behind "+3 more": its row opens; "Clear all" closes it again.

---

### User Story 3 - Filter the Sprint timeline (Priority: P2)

The same button lights the work item and Task rows, in Mine and in Whole team, by Type and Tags.

**Why this priority**: Whole team lists many rows, and finding the ones of one tag means reading them all.

**Independent Test**: in Whole team, tick a tag that only a Task under a folded person has: that person's header stays lit and nothing opens. Press Enter: the person, the section and the item open and the Task's row flashes.

---

### User Story 4 - Filter by any other field (Priority: P2)

"More filters…" lists the fields of the process. Adding one, such as a priority or a target date, puts it in the list of properties of the three boards, and it is still there tomorrow.

**Why this priority**: teams plan by fields that the extension cannot know (constitution I).

**Independent Test**: on the Release planner add a picklist field, tick a value and see its items lit. Close the panel and open the Capacity planner on the same project: the field is in the list, with nothing ticked. Remove it: it is gone from both.

**Acceptance Scenarios**:

1. **Given** a date field is added, **Then** it offers From, To and "None"; with only From set, every later date matches.
2. **Given** the values of an added field are being read, **Then** its list says so, and nothing fades because of it.

### Edge Cases

- No work item on the board yet: the button is disabled.
- A ticked value that no item has any more: it stays listed at 0, and its property stays in use.
- Nothing matches: everything fades, and the box says "no match" (042/FR-004).
- A state the process hides (API-PROCX-7) but an item still has: listed last.
- Two people with the same name: two rows, told apart by their sign-in name.
- Tags that differ only in capitals: one value.
- A tag renamed or deleted in Azure DevOps does not change the item's revision (API-WI-13): the old name can stay until the item changes or is read in full.
- From is after To: the range and the property's row say so, and it is not applied.
- An added field that no type of the project has any more: not listed, still remembered.
- An unsaved edit on the Capacity planner: the filter follows what the card shows.
- Another release, other iterations, Mine or Whole team: the filters stay and apply to the new items.

## Requirements _(mandatory)_

### Filter button and properties (the three boards)

- **FR-001**: **Button**: "Filter", beside the search box. It opens a list of properties; each opens its values, with a way back to the list. The list stays open while ticking; Esc or a press outside closes it. The number on the button counts the properties in use and is filled in blue, so that it is noticed.
- **FR-002**: **Properties per board**, in this order. One that no item on the board can have is not listed.

  | Property      | Release planner | Capacity planner    | Sprint timeline      |
  | ------------- | --------------- | ------------------- | -------------------- |
  | Type          | yes             | yes                 | yes                  |
  | State         | yes             | yes                 | no                   |
  | Tags          | yes             | yes                 | yes                  |
  | Badges        | yes             | yes, no "No sprint" | no                   |
  | Assignee      | yes             | no (People button)  | no (People button)   |
  | Effort        | yes             | yes                 | through More filters |
  | Added fields  | yes             | yes                 | yes                  |
  | More filters… | yes             | yes                 | yes                  |

- **FR-003**: **What is filtered**: every work item the board draws. Release planner: Epics, Features, PBIs and Bugs. Capacity planner: PBI and Bug cards. Sprint timeline: work item and Task rows. A pull request row that names a Task stands for that Task, which has no row of its own. Any other pull request row takes the values of its work item: it stays lit with it, and counts as a match only when typed text finds it. One that belongs to no work item (a review) fades while something is filtered.
- **FR-004**: **Values**: those the board's items have, each with how many items have it, whatever else is filtered or typed. Nothing is ticked at first. Names come from the process and keep its marks (type icon, state colour, person photo).
- **FR-005**: **Order**: types by backlog level from the top; states in the order of the process's workflow, by name and not by category; badges as in 042/FR-008; the values of a picklist field as the process orders them; people, tags and other text by name; numbers from the lowest. "None" is last.
- **FR-006**: **Long lists**: a property with more than 10 values has a box to search them, ignoring capitals and accents. The values that were ticked when the list opened come first; ticking one does not move it.
- **FR-007**: **"None"**: every property but Type, State and Badges has it, and it matches the items with no value. An item whose type does not have the field never matches "None". When the fields of a type could not be read, its items do not match "None" (constitution II).
- **FR-008**: **Ranges**: number properties have their values and also From and To; date properties have only From and To. Both ends are included, and either can be empty. Dates are compared by the user's local day.

### Combining and lighting

- **FR-009**: Values of one property, its range and its "None" combine with OR; properties, the search text and the chain (042/FR-010) with AND.
- **FR-010**: The matches are counted, walked and ringed as 042/FR-002 says, and everything but the matches and what contains them fades as in 042/FR-004. Nothing moves, and no total, load or progress changes.
- **FR-011**: **What opens**: filters alone open nothing. A folded Epic, Feature, lane, finished group, person, activity group or "+N more" row that holds a match stays lit, and its matches count. Up and Down open what hides the match they go to. Typed text opens what hides its matches as in 042/FR-007 and FR-017, filtered or not.
- **FR-012**: **What closes**: what Up and Down opened closes as 042 says for a search, once no text and no filter is left: lanes, finished groups and the Capacity planner's folds close; Epics, Features and the timeline's rows stay open. Removing a filter while others are left closes nothing.
- **FR-013**: **Badges**: a Feature matches by a badge only when none of its PBIs on the board has it, and "No sprint" keeps its rule (042/FR-008). Epics have no badges.
- **FR-014**: **Arrows** (Release planner): a filter counts as a badge did in 042/FR-009.
- **FR-015**: "Show in Release planner" (042/FR-014) clears the filters, as it clears the text, so that they cannot hide the item asked for.

### What is filtered

- **FR-016**: Nothing is added to the header while something is filtered. In the list, a property in use shows its ticked values or its range, and an × in place of its arrow; the others show the arrow. Rows never move. A click on the row opens its values; × stops filtering by it. "Clear all" is at the top of the list, disabled while nothing is filtered, and More filters… stays at its foot.
- **FR-017**: The values read "Bug", "api, web +3" (two at most, then how many more), "5–8", "from 5" or "until 12 Mar"; "+3" is never cut, and ticked badges show as badges. The row's tooltip has all of them. The button's tooltip, while the list is closed, has a line per property in use in two columns, the name and its values; long values wrap inside their own column. A filter that is not applied (From after To, values being read or not read) says so in its row, and is neither counted on the button nor in its tooltip.
- **FR-018**: "Clear all" and × leave the search text and the chain. The search box's clear button and Esc leave the filters.

### Added fields

- **FR-019**: **More filters…** lists, by name and with a search box, the fields that some type drawn on the board has: text, picklist, person, yes/no, number, date, area and iteration. Left out: long texts and history, the id and the title (the search finds them), the properties of FR-002, those marked "no" there too, and the fields already added. Two fields with the same name show their reference name.
- **FR-020**: Adding a field opens its values. An added field can be removed from the list, which also stops filtering by it.
- **FR-021**: The added fields are kept per project, per user and machine, never in settings, and are shared by the three boards. When the timeline shows several projects, it lists the added fields of all of them, and a field added there is added to each project that has it.
- **FR-022**: When the fields or the values cannot be read, the list says so, with Retry, and nothing is filtered by that field meanwhile.

### Lifetime and keys

- **FR-023**: The filters survive a hidden tab and a refresh, and end when the panel closes, as the search does (042/FR-005). Each panel has its own.
- **FR-024**: Everything works with the keyboard: the button, the properties, the values, the ranges, × and "Clear all". After ×, the focus stays on the property's row; after "Clear all", it goes to the first row.
- **FR-025**: Members capacity has no cards, so it has no Filter button; the filters are back with the other two views.

### Request cost

- **FR-026**: Ticking, ranges and removing a filter cost no request. Tags are read for everyone in the batch the planners already make, with no request more. Adding a field on a planner reads it once for the items on the board: one request per 200 items (API-WI-1), 15 for 3,000; later loads include it in their batch. The timeline already reads every field of its items, so there it costs none. The project's fields (API-WI-14) and each type's fields (API-PROCX-20) are read when More filters… or a list with "None" first needs them, one request each, and kept for an hour.

### UI

- **FR-027**: `[UI:variant]`, with a canvas design and the owner's approval before code: the Filter button, its list of properties and the values of each kind (ticks, search, range, loading, error), More filters…, and the place of the button in the three headers at 700 px. On the Release planner it replaces the Badges button. The lit, faded and current looks are 042's.
- **FR-028**: Stories: the button idle, in use and disabled; the property list; the values of each property kind, long, ticked, at 0 and "None"; a range valid and not valid; More filters… loading, empty and failed; the list with filters in use, long values and one not applied; the button's tooltip; each board filtered.

### Key Entities

- **Property**: a name, a kind (values, number, date), where its values come from, and the boards that offer it.
- **Filter**: one property with its ticked values, its range and "None".
- **Added field**: a field of a project that the user put in the list.

## Success Criteria _(mandatory)_

- **SC-001**: On a release of 3,000 items a lead lights all the work with one tag in under 10 seconds, without opening anything by hand.
- **SC-002**: On that release the board follows a tick within half a second, and the list of values opens as fast.
- **SC-003**: With filters and no text, the board's layout and every number on it are the same as before.
- **SC-004**: The request log shows no request while ticking, and no more requests per planner load than before for a user with no added fields.
- **SC-005**: The filters work on the four system processes and an inherited one, with no type, state or process field name in their code.

## Assumptions

- The counts of the values ignore the other filters, as the Badges list does today.
- The sidebar's filters (010, 019) keep their own look and rules: a short list, where every value is shown and can be hidden.
- Filters are not saved by name nor shared.

## Changes to earlier specs

Made in the implement commits, in place: 042/FR-001 (Filter beside the box), FR-005 (filters in place of badges), FR-007 and FR-008 (the Badges button goes; a badge opens nothing), FR-009 and FR-010 ("filter" for "badge"), FR-017, FR-018 and FR-021, its stories 1, 4 and 5; 035/FR-011 (tags are always read).
