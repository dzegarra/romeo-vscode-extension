# Feature Specification: Capacity planner UX

**Feature Branch**: `051-capacity-planner-ux`

**Created**: 2026-12-14

**Status**: Draft

**Input**: User description: "Capacity Planner: fold Activity rows By team and people rows By person (remembered); green counts By person when planned work fits the capacity; teams in the first column By team, as in the Release planner; open scrolled to today, Members capacity too; Members capacity edits written at once, with a Changes button in the header to see and undo them."

Builds on 035/FR-001 (layout, views), 035/FR-004 (meter); 045/FR-003, FR-006–FR-009 (bars and edits), FR-011, FR-012 (days off), FR-014, FR-015 (writes, Changes), FR-018 (people per team sprint); 048/FR-007 (edit step); 032/FR-003 (axis, today), FR-011 (lock), FR-014 (Changes and Undo).

## Clarifications

### Session 2026-12-14

- Q: Green counts: when? → A: the total (done included) below a capacity above 0, 0 included; orange at exactly the capacity; red over it, in every view (owner, design round).
- Q: Green counts: which meters? → A: By person, the person's row and their team lanes (the meters that turn red today).
- Q: When is an edit written? → A: when the pointer (or the focus) leaves the edited bar (one gesture, one write, one group in Changes).
- Q: Do Members capacity edits need "Edit plan"? → A: yes, like card moves and estimates.
- Q: Where does the sprint info of the team header row go (team sprint name, days left, people popup)? → A: the design round proposes it; the owner approves the board.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Fold activities By team (Priority: P1)

A manager folds the activity groups they don't manage ("Design", "Documentation") so only the people of the others show. The folds are still there the next time they open the planner.

**Why this priority**: a team with many activities fills the screen with people the manager does not plan for.

**Independent Test**: By team, fold "Design" of Team A: its people and pool lanes hide, its header row and its bars stay. Close and reopen the planner (or restart VS Code): "Design" of Team A is still folded, "Design" of Team B is not.

**Acceptance Scenarios**:

1. **Given** a folded activity, **When** the manager clicks its header, **Then** it unfolds.
2. **Given** a folded activity, **When** an item of it is reassigned elsewhere, **Then** its bars still count it right (folding hides rows, it changes no number).

---

### User Story 2 - Fold people By person (Priority: P1)

A manager folds the people they don't manage; each folded person keeps one row with their total meters, their team lanes hide. Remembered like US1.

**Why this priority**: same as US1, By person.

**Independent Test**: By person, fold Juan: his team lanes hide, his row and its meters stay; reopen the planner: still folded. By team, Juan's lanes are unaffected.

**Acceptance Scenarios**:

1. **Given** Juan folded, **When** the manager drags a card, **Then** Juan's row is no drop target (his lanes are hidden); unfolding him shows them again.

---

### User Story 3 - Green when the work fits (Priority: P2)

By person, a count below the capacity is green and one at the capacity orange, so the manager sees at a glance who has room (an empty plan included), who is full and who is over.

**Why this priority**: today only the over state stands out; unused capacity and a full plan look the same grey.

**Independent Test**: By person, Ann 8/10 d is green, Rosa 0/10 d green, Eva 10/10 d orange, Juan 12/10 d red, Leo 0/0 d grey, a past sprint's "13" unchanged.

---

### User Story 4 - Teams in the first column By team (Priority: P2)

By team, each team is a cell in a first column spanning all its rows (activities, people, pools), as the Release planner shows its teams, instead of a header row across the board.

**Why this priority**: the header rows cut the board into bands and take height; the Release planner already taught the managers the column.

**Independent Test**: By team with two teams: Team A's cell spans its activity groups and lanes; scrolling down through Team A keeps its name visible; Team B starts with its own cell. The sprint info of the old header row (team sprint name, days left, people popup with Add) is still reachable, where the approved board puts it.

---

### User Story 5 - Open at today (Priority: P2)

The planner opens scrolled so today is visible, as the Release planner does. Members capacity, the first time it is shown, is scrolled to today too.

**Why this priority**: in a long release the manager scrolls to today every time they open it.

**Independent Test**: a release of 6 months, today in month 4: open the Capacity planner: today's line is in view. Switch to Members capacity: today is in view. Scroll it, switch to By team and back: Members capacity is where it was left.

---

### User Story 6 - Members capacity written at once, with Changes (Priority: P1)

The lead changes hours, days off and who takes part in Members capacity, and each change is written to Azure DevOps by itself, with no Apply. A **Changes** button in the header lists the latest writes; Undo puts a mistake back.

**Why this priority**: the Apply step adds a preview and a confirmation to every small change, and edits get lost when the lead forgets to apply them.

**Independent Test**: test org, Scrum, plan unlocked: wheel Juan's Development in Team A · Sprint 1 from 3 to 4 (2 notches), then move the pointer off the bar: it is written once; Changes shows "Juan · Team A · Sprint 1: Development 3 → 4"; Undo writes 3 back and the bar shows 3. Lock the plan: the bars are read-only.

**Acceptance Scenarios**:

1. **Given** the value changed in Azure DevOps after the view read it, **When** the lead's edit is written, **Then** it is not written; the bar shows the value read and says so; Changes lists it as a conflict.
2. **Given** a write fails, **Then** the bar keeps the edit marked "not saved" with Retry; the footer says why.
3. **Given** an edit not yet written (pointer still on the bar), **When** the lead switches view or closes the planner, **Then** it is written at once.

### Edge Cases

- An activity or person that no longer exists: its remembered fold is ignored, never shown.
- A folded activity with no lanes (an activity the tasks need and nobody has): it has nothing to fold, so no toggle.
- Capacity Off (035/FR-004): no activity groups; the team cell spans its people.
- Today before the release starts or after it ends: no scroll; the board opens at the start, as the Release planner does.
- A meter with no capacity read (estimated, italic) or capacity 0: never green or orange.
- A repeated step (045/FR-009) over 3 sprints: one group in Changes with 3 lines.
- The lead clicks the lock while an edit waits: it is written first. The lock times out while one waits: it is not written, the bar says "not saved" (FR-012), Retry after "Edit plan".

## Requirements _(mandatory)_

### Functional Requirements

**Folding (US1, US2)**

- **FR-001**: By team, each activity group's header row (the "No activity" group included) folds and unfolds with a click anywhere in the row (its bars included; not its buttons or links) or Enter/Space on its label; the lanes open and close with a height animation (in all three views). Folded: its person and pool lanes hide; the header row, its name, its counts and its bars stay.
- **FR-002**: By person, each person's row folds and unfolds the same way (a click anywhere in the row). Folded: their team lanes hide; their row and its meters stay, 28 px high, the person on one line over both pinned columns. The Unassigned section folds the same way and starts open.
- **FR-003**: Folds are remembered per workspace on this computer, with the planner's other options such as the view switch (never in settings, 045 decision 3): By team, by team and activity; By person, by person. They survive closing the planner and restarting VS Code. Default: everything unfolded. Folding hides rows only: no number, meter or count changes, and no request. A fold changes the page only; the host saves the kept keys without posting the plan again, and the page takes them back only on open and view switch.
- **FR-004**: "Show more" and "Show less" act on the cards of one lane only. The corner's fold and unfold (058, decision 7) go one level per press: the open rows, then the activity groups (By team), then the teams or people; in Members capacity, the people. What they fold is remembered as FR-003.

**Colour (US3)**

- **FR-005**: The count of a meter compares the total (done, in progress and not started) with the capacity, in every view: red when the total is over (035/FR-004). By person, the count of a person's row and of their team lanes is green (`--success`) when the capacity is above 0 and the total below it, 0 included, and orange (`--warning`) when the total equals it; grey at capacity 0. Never green or orange: a past sprint, no capacity read, no room, a meter that is never over (`neverOver`). Only the count changes colour, not the bar. By team and Members capacity get no green or orange.

**Team column (US4)**

- **FR-006**: By team, the team header row goes; each team is a cell of a first column, left of the lane labels, spanning every row of the team (activity groups, people, pools), as the Release planner's team lanes (032). It shows the team badge, the name and the people count; it sticks at the left while scrolling across and keeps the name visible while scrolling down through the team. The sprint info of the old header row moves to a "Team sprints" line, the team's first row, which sticks with the team cell: each team sprint's name, "N days left" on the current sprint ("N of M working days left" on hover), and the people count with its popup with Add (045/FR-018). The team column is 112 px; names take up to 2 lines. A long sprint name ends in an ellipsis before it reaches the other elements of its cell (here and in the axis header). A folded team is as tall as that line (28 px), with its badge, name and count on one line over both pinned columns in place of "Team sprints"; the sprints stay.

**Scroll (US5)**

- **FR-007**: When the Capacity planner opens (By team or By person), the board scrolls once so today is visible, placed as the Release planner places it (centred in what the labels leave visible). Switching between By team and By person keeps the position (today's behaviour); a hidden tab shown again goes back where it was.
- **FR-008**: The first time Members capacity is shown after the planner opens, it scrolls so today is visible; afterwards it keeps its own position across view switches.

**Immediate writes (US6)** (owner, 2026-12-14; replaces 045's preview-and-confirm, decision 1)

- **FR-009**: Every Members capacity edit is written without Apply: activity hours (drag, wheel, keys, exact-hours card, 045/FR-006–FR-009), days off (045/FR-012), Add to a sprint (this sprint only or from this sprint on) and Leave… (045/FR-018). A day off missing in some of a person's teams (045/FR-011) gets a **Copy to the other teams** action on its warning, written at once. The Apply and Discard buttons, the header's pending-Apply action and the Apply preview dialog go.
- **FR-010**: **When**: an activity-hours edit is written when the pointer or the focus leaves the bar, with the person's other pending hours edits (a Ctrl repeat); a days-off edit 1.5 s after the last step; the exact-hours card's edits when it closes with Done ("Undo my edits here" and Esc write nothing). A pending edit is written at once when the view switches, the planner closes or the page hides. The steps made on one bar before leaving it make one write.
- **FR-011**: **How**: as 045/FR-014: per Team Sprint capacity and person, a fresh read, then one write with the full activity list and days off. If the person's values read differ from those the edit started from, it is not written (constitution III): the bar takes the value read and shows "Changed in Azure DevOps meanwhile". The Take/Keep choice goes.
- **FR-012**: **States of an edited bar**: writing (the bar's animated border, only while its write is sent and not answered, not while the edit waits on the bar; no mark), written (the border goes), not saved (an error mark, its reason on hover, Retry; a Refresh drops the edit), conflict (FR-011). The footer shows "Writing capacity…" while a write runs.
- **FR-013**: **Lock**: Members capacity edits need "Edit plan" (the planner lock, as card moves and estimates). Locked: every bar is read-only (it keeps its colour, unlike a past bar), Set capacity… and the Days off… button are hidden; Leave…, days-off editing and Copy are disabled with "Click Edit plan to change capacity" on hover; the wheel scrolls the page.
- **FR-014**: **Changes**: the Capacity planner header has the Release planner's **Changes** button (all three views), shown once the release has a group, opening `ChangeLogPanel` with the planner's change log of the release (capacity groups and the planner's other writes, 032/FR-014, kept 30 days). One write (FR-010) is one group, titled by the person, team and sprint, with its "old → new" lines ("Development: 3 → 3.5", no work item id); a repeated step (045/FR-009) or a days-off range crossing several sprints is one group. Undo works as 045/FR-015 (same conflict test, needs "Edit plan"); after it, the view shows the restored values without a full reload.

**Components and requests**

- **FR-015**: UI: `[UI:variant]` `PeopleBoard` (fold toggle on group and section headers, team column, FR-001, FR-002, FR-006), `LoadMeter` (green and orange counts, FR-005), `CapacityHeader` and footer (Changes button, no Apply/Discard, FR-014, FR-017), `SharedCapacity` (lock, bar write states, Copy action, click opens the card, FR-009–FR-013, FR-018). Reused as is: `TeamBadge`; `ChangeLogPanel` with capacity lines without an id (FR-014). One canvas board per component changed; stories for: folded activity, folded person, green/orange/red/grey counts, team column with a tall team, locked Members capacity, writing / not saved / conflict bars, Changes panel from the Capacity planner. Dark and light.
- **FR-016**: **Requests** (constitution IV): folds, colours, team column and scroll cost none. Each write (FR-010) costs one fresh read of each Team Sprint capacity it touches (2 GETs: the capacities and the team days off, as 045's preview) and one write per person there, and no other read (the planner's capacity is updated from what was written): a wheel gesture of 6 notches on one bar = 2 + 1; a repeated step over 3 sprints = 6 + 3; a days-off range over 2 sprints of 2 teams = 8 + 4. Undo: the same per line. No new API fact: 045's are used (API-TEAM-19, API-TEAM-21).
- **FR-017**: **Header and footer** (owner, design round 2026-12-14; panels are drawn at 700 px): the header holds no title and no mode label (the views' first line and the Capacity settings tooltip say how capacity is counted); The footer drops the project, item count, teams and asleep items; it shows only, at the left, the loading/saving progress ("Reading capacity…", "Writing capacity…") as the Release planner and Sprint timeline footers, or "Up to date" when nothing is loading, and at the right the warnings (amber, moved from the header), then the quiet notes (grey: "No velocity yet", "N activity rules match nothing"; "N possible days off in your calendar", a click opens the list, and "Calendar not read since <date>" with Retry and Connect again, 061/FR-008, FR-010), an error with Retry, and "⨯ N capacity edits not saved" (click: scrolls to the first one).
- **FR-018**: **A bar opens its card** (owner, 2026-12-14): a click on a Members capacity bar that the user may write opens its exact-hours card (045/FR-008); the button beside the hovered bar goes. A press that moves (3 px or more) is a drag: on a boundary handle it moves the split (045/FR-006) and opens nothing; a press and release on a handle without moving opens nothing either. Enter on a focused bar opens the card. A past or locked bar (FR-013) opens nothing. The bar's last activity has the same rounded corners as its first.
- **FR-019**: **Polish** (owner, 2026-12-15): Members capacity remembers which people are open (workspace storage, as the folds), and a run of 2 or more days off shows 🏖️ (greyscale) centred on its hatch. The pinned columns' width is one width shared by the three views, resizable in each and remembered; it is at least By team's two columns (312 px), which is also where it starts. By person, names end in an ellipsis. By team and By person sprint headers have the Release planner's bracket under every sprint; foldable rows (activities, people) are a shade apart from their lanes and hover as a whole row. In every view a drag on the empty board pans it both ways and selects no text, and the header's team badges sit at the right of the first column (Members capacity: no team names after them).

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A manager hides the activities or people they don't manage in one click each, and finds them hidden after restarting VS Code.
- **SC-002**: By person, every person within capacity is green, every one over is red, every one at capacity orange, every one with no capacity grey; no past or capacity-less meter is green or orange.
- **SC-003**: Opening the planner, and showing Members capacity the first time, puts today in view with no scroll by the user.
- **SC-004**: A Members capacity edit is in Azure DevOps within 3 s of the lead's last step, with no other click; a wheel gesture of any length makes one write.
- **SC-005**: No edit overwrites a value changed in Azure DevOps after it was read; every written edit is listed in Changes and can be undone.

## Assumptions

- Folds are kept in the extension's workspace storage, like the view switch; they are not shared with the team. A workspace usually holds one project; a key of another project is ignored (Edge Cases).
- Folding is per view: By team folds do not fold anyone By person, and the reverse.
- An edit is an explicit user action, and its readout says what it changes; with the revision test kept and Undo, constitution III holds without a preview.
- The Release planner's Changes button and panel are reused unchanged; capacity groups were already written to the same log (045/FR-015).
