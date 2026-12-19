# Feature Specification: Capacity planner performance

**Feature Branch**: `056-capacity-planner-performance`

**Created**: 2026-12-18

**Status**: Draft

**Input**: The Capacity planner's three views (By team, By person, Members capacity) are sluggish on a project of 5 teams, 30 people and 5,000 work items: folding activities or people stutters, and a wheel step on a Members capacity bar seems to redraw the whole board, though it should only redraw that bar until the edit is written. Components should read the data they show themselves (by key, from the page's store) instead of receiving it from the top of the page; the Members capacity avatars show no photo.

Builds on 037/FR-001 (render counts), FR-002 (store read by slice), FR-005 (UI state stays in the page), FR-006 (only rows in view); 051/FR-001–FR-003 (folds), FR-010 (when an edit is written), FR-019 (open people); 045/FR-006–FR-009 (bar edits); 016 (avatars).

**Today** (2026-12-18): the planner page keeps its folds, open people, pending edits and about 20 other values at its top, and passes everything down; none of the board's components skips a redraw when its inputs did not change. A fold, or one wheel step, redraws every mounted row of the view. 037's render counts cover the whole view only.

## Clarifications

### Session 2026-12-18

- Q: Which views? → A: the three Capacity planner views get the work and the targets. The Release planner shares the page: it takes the shared changes and must not get slower, with no targets of its own.
- Q: Targets? → A: measure first, set later: story 1 takes the baseline, and the owner sets the timing targets (SC-001–SC-003) from it before the fixes start.
- Q: Dataset? → A: a generated, seeded fixture (5 teams, 30 people, 5,000 items), used by browser tests and a story. No requests, no test-org data.
- Q: Opening time? → A: measured in story 1; fixed (story 5) only if it misses its target.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - A baseline on a large project (Priority: P1)

The owner opens the Capacity planner on a generated project of 5 teams, 30 people and 5,000 items, and gets repeatable numbers for each view: time to open, to fold and unfold, to switch views, per wheel step on a bar, and the renders of rows, lanes, bars and avatars per action. The numbers are written in this spec and the owner sets the targets from them.

**Why this priority**: Every later story is judged against these numbers; without them "faster" cannot be checked.

**Independent Test**: Run the measuring browser test on the fixture: it prints, per view and action, the time and the render counts, and the same run twice gives counts that match exactly.

**Acceptance Scenarios**:

1. **Given** the large fixture, **When** the measuring test runs, **Then** it reports per view: open time, fold and unfold time, view switch time, wheel step time, and renders per component kind for each.
2. **Given** the large fixture in Storybook, **When** the owner opens it, **Then** the three views draw it and can be used by hand.

---

### User Story 2 - A wheel step redraws one bar (Priority: P1)

A planner adjusting a person's hours on an activity turns the wheel over the bar: each step updates that bar at once, and nothing else on the board redraws until the edit is written (pointer or focus leaves the bar, 051/FR-010). Then only the bars, meters and counts that depend on the written value redraw.

**Why this priority**: The owner's sharpest complaint: a gesture of many steps redraws the board on every step.

**Independent Test**: On the large fixture, ten wheel steps over one bar render that bar ten times and no other bar, row or lane; leaving the bar renders only that person's dependent parts.

**Acceptance Scenarios**:

1. **Given** Members capacity on the large fixture, **When** the user turns the wheel 10 steps over a bar, **Then** only that bar (and its hours label) renders, 10 times.
2. **Given** a pending wheel edit, **When** the pointer leaves the bar, **Then** the write starts as today and only the person's bars, meters and totals that change render.
3. **Given** a drag on a bar's edge or the arrow keys, **When** the hours change, **Then** the same holds as for the wheel.

---

### User Story 3 - Folding redraws only what it shows or hides (Priority: P1)

A planner folds an activity By team, a person By person, or a person in Members capacity: the group closes or opens without a stutter, and the rest of the board does not redraw.

**Why this priority**: Folding is the most frequent action and the second complaint.

**Independent Test**: On the large fixture, fold one activity: only that group's header renders, and the rows it hides unmount; no other group, lane or bar renders.

**Acceptance Scenarios**:

1. **Given** By team on the large fixture, **When** the user folds one activity, **Then** only its header renders and its rows unmount; unfolding mounts only its rows that are in view (037/FR-006).
2. **Given** By person, **When** the user folds or unfolds a person, **Then** only that person's row and lanes render or unmount.
3. **Given** Members capacity, **When** the user opens or closes a person, **Then** only that person's section renders.
4. **Given** "fold all" or a view switch, **When** used, **Then** the board updates in one step (no visible progressive redraw), within its target.

---

### User Story 4 - Components read their own data (Priority: P2)

Each person-related piece (avatar, name, capacity meter) gets what it shows by the person's key from the page's store, so a photo, a name or a capacity that arrives redraws only the pieces that show it. Members capacity shows the people's photos, as the other views do.

**Why this priority**: The structure that keeps stories 2 and 3 true as views grow, and the fix of the missing photos.

**Independent Test**: On the large fixture, deliver one person's photo: only that person's avatars render. Members capacity shows photos in its rows.

**Acceptance Scenarios**:

1. **Given** Members capacity with photos available, **When** it opens, **Then** each person's avatar shows their photo (initials when none, 016).
2. **Given** an open view, **When** the photo of one person arrives, **Then** only that person's avatars render.
3. **Given** an open view, **When** the host sends a model in which one item's remaining work changed, **Then** only the bars, cards and meters that show that item or its sums render.

---

### User Story 5 - Opening within its target (Priority: P3)

If the baseline shows the Capacity planner opening (or switching views) slower than its target, the slow part (host building the model, the message, or the first draw) is made faster until it meets the target. If it already meets it, this story is closed with no change.

**Why this priority**: Open time hurts once per session; interactions hurt constantly. Only worth work if the baseline says so.

**Independent Test**: The measuring test's open and switch times are within SC-003.

**Acceptance Scenarios**:

1. **Given** the large fixture, **When** the Capacity planner opens, **Then** the first view is usable within SC-003.

### Edge Cases

- A wheel step lands while the bar's earlier write is still in flight: the bar shows the newest value; the board still does not redraw.
- A fold during a pending bar edit: the edit is kept and written as today (051/FR-010).
- The host sends a whole new model (resync, 037/FR-003) during a gesture: the pending edit stays shown on its bar.
- A person with no key (unknown, unassigned): initials or the person glyph, as today (016).
- The fixture view grows past the virtual threshold after an unfold: rows switch to windowed drawing without losing scroll (037 edge case).

## Requirements _(mandatory)_

### Functional Requirements

**Measuring**

- **FR-001**: A generated fixture MUST build, from a fixed seed, a Capacity planner model of 5 teams, 30 people (some in two teams), 5,000 items across features, stories and tasks, several sprints per team, activities, capacities, days off and remaining work, in the shapes the host sends. It is used by browser tests and one Storybook story, never by the shipped extension.
- **FR-002**: The render counts of 037/FR-001 MUST also cover, in the Capacity planner, each kind of board component: team cell, activity group, lane, card, person row, person section, bar, meter and avatar.
- **FR-003**: A measuring browser test MUST report, per view, the time and the render counts per component kind for: open, fold and unfold one group, fold all, switch view, 10 wheel steps on one bar and leaving the bar. It fails if a render count exceeds the limits of FR-005–FR-008; timings are reported, and checked against SC-001–SC-003 once set. A step's time runs from the action until its first change is painted (the frame after it is drawn, not the frame callback before it).
- **FR-004**: The baseline numbers of FR-003, taken before any fix, MUST be written in this spec (section "Baseline"), and SC-001–SC-003 filled in by the owner from them before stories 2–5 start.

**Redraw only what changes**

- **FR-005**: While a bar is edited (wheel, drag, keys, 045/FR-006–FR-009), each step MUST redraw only that bar, its labels and the day bars of that person's header, which follow the pending value. No other component reads the pending value until the edit is written (051/FR-010).
- **FR-006**: When an edit is written or answered (writing, written, not saved, 051/FR-012), only the components showing the edited person, activity and sums MUST redraw.
- **FR-007**: Folding or unfolding an activity (051/FR-001), a person By person (051/FR-002) or a person in Members capacity (051/FR-019) MUST redraw only that group's header and mount or unmount its rows; no other group, lane, card or bar renders. Show more or Show less on a lane (a cell with more than 2 cards) MUST redraw only that lane and mount or unmount its extra cards; the lanes below move without drawing again.
- **FR-008**: A new model from the host MUST redraw only the components whose slice changed (037/FR-002), down to the single card, bar and meter.
- **FR-009**: The board's folds, open people, open rows and pending edits MUST live in the page's store and be read by each component for its own key; they stay page state (037/FR-005) and are remembered as today (051/FR-003, FR-019).

**Components read their own data**

- **FR-010**: Person pieces (avatar, name, person card) MUST take the person's key and read the person and the photo themselves; a photo, a name or a capacity that arrives redraws only the pieces showing that person.
- **FR-011**: Members capacity MUST pass each person's key to its avatars, so their photos show as in the other views (016).

**Reading** (owner, 2026-12-18: a component reading by key never costs a request of its own)

- **FR-017**: Drawing never reads Azure DevOps. The host sends each view the whole data it shows, read up front in batches (036/FR-003); a component reading by key finds it in the page's store, or shows its loading or unknown state (constitution II).
- **FR-018**: What a page loads on demand (photos, person cards, extra fields) MUST be asked through a per-kind list that gathers every key asked in the same frame into one message to the host, as 016's avatars do; a key already held or already asked is not asked again.
- **FR-019**: The host MUST gather the item reads asked within a few milliseconds of each other (from any view or message) into batches of 200 (006/FR-003), so 50 cards asking at once cost one request, not 50.

**Opening**

- **FR-012**: If the baseline shows the open or view-switch time over SC-003, the slowest of its parts (host model build, message size, first draw) MUST be reduced until it meets SC-003; 037/FR-004 (changes only) applies to the planner's messages if the message is the cause.

**Constraints**

- **FR-013**: No visible change other than FR-011: every planner story passes in dark and light at 700 px, and every existing planner test passes, the Release planner's included.
- **FR-014**: The Release planner MUST not get slower: its 037 render counts and existing tests do not get worse.
- **FR-015**: Requests (constitution IV): none added. Measuring and the fixture cost none; writes are 051/FR-011's.
- **FR-016**: UI: no new visual piece; no canvas round. Stories to add: the large fixture in each of the three views (FR-001).

**Documentation**

- **FR-020**: The last implement chat MUST write a maintainers' page, `docs/data-flow.md`, linked from `CONTRIBUTING.md` and from `docs/architecture.md`. It explains, as built: how data travels from Azure DevOps through the host's caches (disk cache, shared copy, expiring reads) to a view model, across the page channel (whole model, patches, why size matters) into the page store; how components read by key and why that limits redraws; where on-demand data is asked and batched (FR-017–FR-019); and the rules for a new view or component (never read in render, select a slice, UI state in its own store). It includes one diagram. `architecture.md`'s "Data flow" and "Page side" sections keep their reference lists and link to it instead of explaining the same thing twice.

### Key Entities

- **Large fixture**: a seeded, generated planner model; its size is fixed by FR-001.
- **Measurement**: per view and action, a time and the render counts per component kind.
- **Pending edit**: a bar's value during a gesture, seen only by that bar until written.

## Baseline

Code of 6bd0734 (before any fix), time of a step until its first change is painted (FR-003).

```
Capacity planner, large fixture (700 px). Times in ms: first change painted / settled. Counts: renders per kind.

View: By team
step       first settled     Group    Lane    Cell    Card  Person Section     Bar   Meter  Avatar
open       2141  2147         30     147     426     708      26       0       0     234      71
fold        545   765         11      32     150      84      15       0       0     180      25
unfold      538   766         10      25     150      84      15       0       0     180      25
fold all    853  1100         10      18     108    1702      14       0       0     132      18
switch      847   880         62      76     456     912      62       0       0    1054      60
wheel x10   n/a: bars only in Members capacity
leave bar   n/a: bars only in Members capacity

View: By person
step       first settled     Group    Lane    Cell    Card  Person Section     Bar   Meter  Avatar
open       1529  1542        155     190    1140    2280     155       0       0    1581     120
fold        624   830         64      76     444     888      62       0       0    1042      60
unfold      597   783         63      76     444     888      62       0       0    1042      60
fold all   1647  2017         62      76     456    8598      62       0       0    1054      60
switch      936   963          0       0    4971       0      90      90       0       0      90
wheel x10   n/a: bars only in Members capacity
leave bar   n/a: bars only in Members capacity

View: Members capacity
step       first settled     Group    Lane    Cell    Card  Person Section     Bar   Meter  Avatar
open       1753  1762          0       0    4971       0      90      90       0       0      90
fold        507   656          0       0    1657       0      30      33       0       0      30
unfold      346   581          0       4    1657       0      30      31      12       0      30
fold all    n/a: no Fold all button
switch      524   547         10      11      66      84      12       0       0      78      11
wheel x10   666   676          0       2    1657       0      30      30      12       0      30
leave bar   297   298          0       2    1657       0      30      30      12       0      30
```

Release planner renders (FR-014): {"open":{"PlannerView":1},"click epic":{},"click feature":{}}

### Current (after Chat C)

```
Capacity planner, large fixture (700 px). Times in ms: first change painted / settled. Counts: renders per kind.

View: By team
step       first settled     Group    Lane    Cell    Card  Person Section     Bar   Meter  Avatar
open       1309  1317         15      60     360     624       7       0       0     144      49
fold         69   299          1      10      60       0       2       0       0      66      10
unfold       71   299          1       7      42      84       1       0       0      42       7
fold all    563   733          5       9      54     767       0       0       0      54       0
switch      681   714         62      76     456     912      31       0       0     755      30
wheel x10   n/a: bars only in Members capacity
leave bar   n/a: bars only in Members capacity

View: By person
step       first settled     Group    Lane    Cell    Card  Person Section     Bar   Meter  Avatar
open        891   907        124     152     912    1824      31       0       0     755      30
fold         49   262          1       0       0       0       1       0       0       0       0
unfold       69   270          1       2      12      24       1       0       0      12       0
fold all   1067  1414         30      38     228    3843       0       0       0     228       0
switch      498   531          0       0    1657       0      30      60       0       0      30
wheel x10   n/a: bars only in Members capacity
leave bar   n/a: bars only in Members capacity

View: Members capacity
step       first settled     Group    Lane    Cell    Card  Person Section     Bar   Meter  Avatar
open        833   846          0       0    1657       0      30      60       0       0      30
fold         63   431          0       0       0       0       1       1       0       0       0
unfold       90   425          0       2       0       0       1       1      12       0       0
fold all    n/a: no Fold all button
switch      137   164          6      13      66      84       7       1       1      78      11
wheel x10    21    30          0       0       0       0       0       0       1       0       0
leave bar    54    54          0       2       4       0       1       1       1       0       0
```

### Current (after Chat E)

Open and view switch (T017): `capacityBoard.ts` reads each person's meter once per sprint from the availability and loads of its team and sprint (the board build fell from ~300 to ~40 ms), the People board is windowed from 16 lanes (`BOARD_VIRTUAL_THRESHOLD`) instead of 100, the pick of a view and its folds are derived in the render of the switch (inside the transition), and Members capacity builds its model only while shown. Times vary by about 50 ms between runs; By team open is the first test and carries the cold start (493–531 ms).

```
Capacity planner, large fixture (700 px). Times in ms: first change painted / settled. Counts: renders per kind.

View: By team
step       first settled     Group    Lane    Cell    Card  Person Section     Bar   Meter  Avatar
open        506   508         12      34     204     312       7       0       0     144      23
fold         56   281          1      10      60       0       2       0       0      66      10
unfold       50   266          1       7      42      84       1       0       0      42       7
fold all    371   547          5       9      54     767       0       0       0      54       0
switch      131   164         11      11      66     132      11       0       0     143      10
wheel x10   n/a: bars only in Members capacity
leave bar   n/a: bars only in Members capacity

View: By person
step       first settled     Group    Lane    Cell    Card  Person Section     Bar   Meter  Avatar
open        205   205         35      34     204     408      12       0       0     209      11
fold         33   264          3       2      12      24       3       0       0      41       2
unfold       31   249          1       2      12      24       1       0       0      12       0
fold all    344   523          8       9      54     957       0       0       0      54       0
switch      413   446          0       0    1657       0      30      60       0       0      30
wheel x10   n/a: bars only in Members capacity
leave bar   n/a: bars only in Members capacity

View: Members capacity
step       first settled     Group    Lane    Cell    Card  Person Section     Bar   Meter  Avatar
open        301   312          0       0    1657       0      30      60       0       0      30
fold         26   165          0       0       0       0       1       1       0       0       0
unfold       34   192          0       2       0       0       1       1      12       0       0
fold all    n/a: no Fold all button
switch      131   165          6      11      66      84       7       0       0      78      11
wheel x10    30    30          0       0       7       0       0       0       1       0       0
leave bar    43    43          0       2       7       0       1       1       1       0       0
```

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Folding or unfolding one group (an activity, a person), in any view, on the large fixture, shows its first change within **60 ms** on the owner's machine, and its height animation runs without stutter in all three views.
- **SC-002**: A wheel step on a bar updates it, and that person's header day bars, within **65 ms**; 10 steps render nothing else (FR-005).
- **SC-003**: Opening the Capacity planner and switching views are measured in two parts. Waiting for the data may take seconds (the page shows that data is being collected). The page's own part, from the data's arrival to the first painted view (board build and first draw), stays within **500 ms**; it draws only what is in view and in open rows (037/FR-006).
- **SC-004**: The owner, using the three views on the large fixture, no longer notices stutter when folding, editing bars or switching views.
- **SC-005**: Every existing test and story passes; the Release planner's render counts do not go up; no request budget goes up.

## Assumptions

- The owner's machine is the reference for timings; CI checks render counts only, since its timings vary.
- 5 teams, 30 people and 5,000 items is the size to support now; larger projects are not targeted.
- The page store of 037 is the store the components read from; no second state library.
- The fixture's shapes follow the host's planner messages, so a change of those messages updates the fixture in the same change.
