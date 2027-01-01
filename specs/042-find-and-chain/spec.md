# Feature Specification: Find and the chain

**Feature Branch**: `042-find-and-chain`

**Created**: 2026-12-31

**Status**: Draft

**Input**: "042", a part of the Release planner ([README](../README.md#release-planner-in-parts)): find work items on the board, the chain of a PBI, "Show in Release planner". Owner decisions of 2026-12-31: (1) Find also comes to the Capacity planner and the Sprint timeline; (2) no "Only frontend" row (PLANNER-166) and no skill filter; (3) the old `planner.filterArrows` setting is ported.

**Terms**: **Epic**, **Feature**, **PBI**, **Bug** and **Task** are levels, as in 032; the screens show the process's own names. A **match** is an item that answers the search. **Fade** is to draw at low strength: nothing is removed and nothing moves because of it.

## Old files (port source)

Old project `vscode-azdo-workitems`, `docs/rules/8-release-planner.md` and `docs/decisions/8-release-planner.md`: PLANNER-143–146, 152, 153, 155, 156, 158, 162, 163, 169, 188, and the chain of 41. They hold unless a requirement below says otherwise.

- Logic, in `src/views/planner/`: `plannerFocus.ts`; in `webview/`: `plannerSearch.ts`, `plannerChain.ts`, `plannerTipChain.ts`, `usePlannerSearch.ts`, `usePlannerFocus.ts`.
- Components, in `webview/components/`: `PlannerSearch`, `PlannerBadgeFilter`, and the fading in `ArrowLayer`, `PlanCard`, `PlannerCells`.
- Tests: the `.test.ts(x)` next to each.

Left out: PLANNER-166 and the UX lane parts of 143, 156 and 158 (constitution I).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Find work on the Release planner (Priority: P1)

The lead presses Ctrl + F and types part of an id, a title or a person's name in the filter bar, or filters ([062](../062-board-filters/spec.md)). The matches and their parents stay lit, the rest fades, and what hid a match opens. Up and Down walk the matches.

**Why this priority**: most PBIs have no card until their Feature is opened, so on a real release a work item cannot be found by eye.

**Independent Test**: with every Epic folded, type the id of a PBI: its Epic and Feature open, it is lit, the rest is faded and the board has not scrolled. Press Enter: the board goes to it and it flashes. Press ×: the Epic and the Feature stay open.

**Acceptance Scenarios**:

1. **Given** a query with 3 matches, **When** it settles, **Then** the bar says "3 matches" and no match is current; **When** Enter is pressed, **Then** it says "1 of 3".
2. **Given** a match in a folded lane, **When** the text and the filters are cleared, **Then** the lane folds again.
3. **Given** the `late` badge is ticked and "ana" is typed, **Then** only the items with that badge that are also Ana's, by title or assignee, match.
4. **Given** "No sprint" is ticked, **Then** the PBIs and Bugs with no sprint match, finished ones too.

---

### User Story 2 - See the chain of a PBI (Priority: P1)

A click on a PBI or Bug card lights the card, its direct predecessors and its direct successors, with their arrows at full strength. Its hover card lists the same chain, and a click on a line goes to that item.

**Why this priority**: it answers "what does this wait for, and what waits for it" on a board with hundreds of arrows.

**Independent Test**: click a PBI with one predecessor in another team and two successors in folded Features: four cards are lit, the Features opened, only the arrows of the clicked card are at full strength and the bar shows a "#id" chip. Click it again: everything is lit.

**Acceptance Scenarios**:

1. **Given** a chain is shown, **When** text is typed, **Then** it narrows the chain; **When** Esc is pressed twice, **Then** the first clears the text and the second the chain.
2. **Given** a chain is shown, **When** a chain line of a hover card is clicked, **Then** the board goes to that item and flashes it, and the chain shown does not change.
3. **Given** Edit plan is on, **When** a card is pressed and dragged, **Then** it moves as in 032 and no chain is shown.

---

### User Story 3 - Show in Release planner (Priority: P2)

From the Dependencies box of the Details panel, the reader opens the Release planner on that work item, in its own release, scrolled to it, flashed and with its chain.

**Why this priority**: the Details panel lists dependencies but cannot show where they are in time.

**Independent Test**: open the Details of a Task whose parent PBI is in another release than the one on the planner; press "Show in Release planner": the planner changes release and shows the chain of the parent.

**Acceptance Scenarios**:

1. **Given** a Feature or an Epic, **Then** it alone is lit, scrolled to and flashed, with no chain.
2. **Given** an item in no release the planner can show, **Then** the release shown stays and a message says why.

---

### User Story 4 - Find work on the Capacity planner (Priority: P2)

The same bar finds PBI and Bug cards By team and By person, opening the folded groups and the "+N more" that hide them.

**Why this priority**: a lane shows a few cards per sprint and hides the rest, so finding one means opening row by row.

**Independent Test**: type the id of a PBI hidden behind "+3 more" in a folded activity group: the group and the row open and its card is lit. Press ×: both close again.

---

### User Story 5 - Find work on the Sprint timeline (Priority: P2)

The same bar, which filters by Type and Tags ([062](../062-board-filters/spec.md)), finds the rows of the timeline, in Mine and in Whole team.

**Why this priority**: in Whole team most people are folded, and an item can be under any of them.

**Independent Test**: in Whole team, type the title of a Task under another person's closed item: the person's folded header stays lit and the rest fades. Press Enter: the person, the section and the item open, and the Task's row is scrolled to and flashed.

### Edge Cases

- One character: no search yet. `#12` is the same as `12`.
- A title whose `[prefix]` is hidden on the card still matches by it.
- A reload while searching: the matches are worked out again; the current one stays while it still matches, and nothing scrolls.
- Another release: the text and the filters stay, the chain goes.
- The clicked PBI has no links: it alone is lit.
- A chain item that the board does not draw (loaded only as a link end, in another release or area): it is not lit nor counted. In the hover card its line is plain text.
- A team that could not be read: its lane has no matches and keeps its note.
- The same item under two people of the timeline: each row is a match.

## Requirements _(mandatory)_

### Search (the three boards)

- **FR-001**: **What it matches** (PLANNER-143): from 2 characters, 200 ms after the last key, every word typed, in any order, each in any part of the id, the title or the assignee's name, ignoring capitals and accents. Only when nothing the board holds has them, whatever is filtered, similar words match too: from 5 letters with one letter wrong, missing, added or swapped, from 8 with two; never a word with a digit. The text is typed in the filter bar (062/FR-001). Release planner: Epics, Features, PBIs and Bugs. Capacity planner: PBIs and Bugs. Sprint timeline: work item, Task and pull request rows; in Whole team, a person's name matches the items under them.
- **FR-002**: **Count and walk** (PLANNER-145, 169): "N matches" until a match is current, then "n of N", or "no match". Similar matches (FR-001) say so: "N similar", "n of N similar", and a tooltip with the text that nothing has. Down, Enter: the next (the first when none is current); Up, Shift + Enter: the previous (the last); Down and Up walk only while the list of filters is closed. Only they scroll, when the match is not entirely in view, and they always flash it. Typing or ticking never scrolls nor picks a match. The current match has a ring. The order is lanes or rows from the top; within a lane, from the left, then down.
- **FR-003**: **Keys**: Ctrl + F (Cmd + F on macOS) puts the cursor in the bar from anywhere on the page. Esc closes the list of filters, then clears the text, then ends the chain; it never removes a filter (062/FR-018). The count is announced to screen readers.
- **FR-004**: **Fading** (PLANNER-146): everything but the matches and what contains them fades to 30 %, load meters and timeline bars included. The axis, the sprint headers, the lane and person labels and the days-off marks do not fade. No match: all of it fades, so that it does not look as if everything matched.
- **FR-005**: The text, the filters (062) and the chain survive a hidden tab and end when the panel closes. They are never written to settings.
- **FR-006**: A match the board holds but does not draw is not counted. When nothing else matched, the bar says "not shown on this board" instead of "no match".

### Release planner

- **FR-007**: **What opens** (PLANNER-144, 163), for typed text and a chain: the Epic and the Feature around a matching PBI or Bug, the Epic around a matching Feature, a folded lane and the finished group of a lane. Epics and Features stay open afterwards. Lanes and finished groups close again with the search. Filters alone open only what the walk goes to (062/FR-011, FR-012).
- **FR-008**: **Badges** (PLANNER-152, 158), a property of the filters (062): the badges present on the board, worst first (`late`, `sprint`, `same`), then "No sprint", each with how many items have it. A Feature matches by a badge only when none of its PBIs on the board has it; an Epic never does. "No sprint" leaves out the items of release-long teams (060/FR-001) placed on the release iteration.
- **FR-009**: **Arrows** (PLANNER-153): while a search or a filter is on, the arrows that touch no match fade to 10 %. Those that touch one follow the new setting `romeo-azdo.planner.filterArrows`: `resting` (default), as with no search; `full`, as on hover.

### The chain

- **FR-010**: **Chain** (PLANNER-155): a plain click on a PBI or Bug card, locked or not, shows its direct predecessors and successors, finished ones included. It opens what hides them (FR-007), can be narrowed with text and filters, and starts with the clicked card as the current match, without scrolling. The bar shows a "#id" chip with a link mark, "Chain of #id" in its tooltip. Only the arrows of the clicked card are at full strength, whatever the setting says; the others fade.
- **FR-011**: A second click on the card, the bar's × (which also clears the text and the filters), Esc or a click on the empty board (PLANNER-162) ends the chain. A click on the id still opens the Details panel, a press that moves still drags, and Shift + click still picks (033/FR-009) and leaves the chain as it is, the first pick adding the card whose chain is shown.
- **FR-012**: **Chain in the hover card** (PLANNER-41, 188): the hover card of a PBI or Bug lists its predecessors, the item and its successors, each group in date order, with id, title, sprint and team. A link with no sprint is amber. A link in the wrong order by 032/FR-009's dates is red, and one line under the list says so. At most 8 links, the red ones always kept, then "+N more".
- **FR-013**: On the Release planner a chain line goes to the item: it opens what hides it, scrolls and flashes, and keeps the chain shown. Its right-click menu is the work item's (017). Elsewhere a chain line keeps opening the Details panel (018/FR-010).

### Show in Release planner

- **FR-014**: (PLANNER-156) The Dependencies box of the Details panel has a "Show in Release planner" button, with or without dependencies. A Task stands for its parent. A PBI or Bug shows its chain; a Feature or an Epic is lit alone, with a "#id" chip.
- **FR-015**: **Release**: when the item is on the board shown, the release stays. Otherwise the planner changes to the deepest release of its menu (032/FR-002) that contains the item's iteration, and keeps it as if the lead had picked it. With none, the release stays.
- **FR-016**: **Not on the board** (PLANNER-157): a message gives the reason when it is known: the item is Removed, is planned in no release the planner can show (with the iteration's name), or is in an area no planner team owns. When the item could not be read, the message only says that it is not on the board.

### Capacity planner

- **FR-017**: FR-001 to FR-006, with the filters of [062](../062-board-filters/spec.md) (062/FR-002), By team and By person. Folded teams, activity groups and people, and the "+N more" rows, that hide a match of the typed text open while the search lasts; with filters alone only the walk opens them (062/FR-011). They close as 062/FR-012 says, and the folds the lead saved are not changed. A click on a card shows no chain: this board draws no arrows. Members capacity has no cards, so it has no filter bar; the text and the filters are back with the other two views.

### Sprint timeline

- **FR-018**: FR-001 to FR-006, with the filters of [062](../062-board-filters/spec.md) (062/FR-002, FR-003) and no chain. Searching and filtering open nothing by themselves, because opening rows can read pull request histories (014, 015/FR-006). A folded person, section or item that holds a match stays lit and its matches count. Up and Down open what hides the match they go to, as a footer id does (022/FR-009), and it stays open.
- **FR-019**: Changing Mine / Whole team, the iterations or the people keeps the text and the filters and applies them to the new rows.

### Request cost

- **FR-020**: Searching, filtering (062/FR-026), chains and hover cards cost no request: they use what each board already holds. On the timeline, going to a match costs what opening its row by hand costs. "Show in Release planner" reads the item (and the parent of a Task) once, plus a planner load when the panel was closed or the release changes.

### UI

- **FR-021**: The filter bar, with its count, arrows, chip and ×, is one component for the three headers (062/FR-027), composed from the catalogue's search field; in each header it takes what is left up to 480 px (059/FR-006 for the Release planner's two rows). The lit, faded and current looks of cards, rows and headers are one set for the three boards. The chain in the hover card is 018's chain list.
- **FR-022**: Stories: the bar's states (062/FR-028) and each board while searching.

### Key Entities

- **Search**: the text, the filters and the chain or item shown; one per panel.
- **Result**: the matches, what stays lit around them, what must open, and whether something matched that is not drawn.
- **Chain**: an item, its direct predecessors and its direct successors.

## Success Criteria _(mandatory)_

- **SC-001**: On a release of 3,000 items with everything folded, a lead who knows an id has its card on screen in under 5 seconds.
- **SC-002**: On that release the result shows within half a second of the last key, and typing never stutters.
- **SC-003**: Clearing a search leaves the board as it was, except for the Epics and Features it opened.
- **SC-004**: No request is made while searching the planners or showing a chain (checked in the request log).
- **SC-005**: Find works on the four system processes and an inherited one, with no type, state or field name in its code.

## Assumptions

- The Capacity planner gets Find, not the chain: it shows no dependencies.
- Pull request rows are found too, since they are rows of the timeline; the planners do not look into pull requests.
- The Release planner's options hide no kind of card today, so the old "hidden by the Bugs option" is not needed; 044 adds it if it adds such options.
- The rest of the hover card (assignee, progress, span) stays in 044.
