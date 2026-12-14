# People and capacity

This guide covers the Capacity planner, which shows how much each person can do per activity against the work planned in each team's sprints.

## Shared people and days off

Azure DevOps keeps capacity per team and sprint, so a person in several teams has one Capacity tab per team and sprint. **Members capacity**, the third value of the view switch (By team, By person, Members capacity), lets you set it for all of a person's teams in one place and writes the result to each team's sprints.

### Type hours per activity

Each person has a header and, when you open them (click the name), one lane per team with a bar per team sprint. A bar is split into the activities of your process (Development, Documentation and so on), each in its own colour. You type the hours of each activity in that team sprint, per day:

- Drag the boundary between two activities, or the end of the bar, to change the hours. A drag stops at every half hour.
- Scroll the wheel over an activity: up adds half an hour, down removes it.
- With a bar focused, Left and Right pick an activity and Up and Down change its hours by half an hour.
- Hover a day to see a card with the hours per team sprint and activity. Click the hours there to type an exact value.

Nothing is written until you apply. Edited bars show an accent ring, and **Discard edits** drops them.

### Day bars and the daily target

The person's header shows one small bar per working day, stacked by activity, with the sum of all their teams' sprints covering that day. A dashed line marks the daily target, set per project by `dailyTarget` in `romeo-azdo.planner.capacity` (8 hours or 1 day by default). Under the line the gap is amber, over it the top turns red, and a day far above it is cut and shows its total. A working day with no hours is marked "no hours", and the header counts people with such days.

### Repeat on the same day

Hold the key set in `romeo-azdo.planner.repeatModifier` (Ctrl by default; Alt or Shift) while you drag or scroll an activity, and the same step is made on that day in the person's other team sprints that cover it and have that activity. Sprints without the activity are left alone, and a drag stops where one of them reaches 0.

### Days off

Days off are shown on the person's row as hatched bands, merged across their teams. Drag across days on the row and choose **Mark as days off** (or **Set hours…**), or click a band to change its dates or remove it. The calendar button on the row opens the release's months to add, change or remove a range the same way. Romeo cuts a range per team sprint and writes it to every team of the person. A day off found in only some of their teams is warned about ("Dec 15 only in Team A"), and the next apply copies it to the others. Parts beyond a team's last sprint are not written, and the preview says so.

### Who takes part

A person takes part in a team's sprint when they have an entry there. Each team sprint header shows a count ("5 people"). Hover it to see their avatars and names, then the team's members not taking part, each with **Add** (this sprint only, or from this sprint on). **Leave** on a person's row removes them from a team from a sprint on.

Work assigned to someone who takes no part in that sprint, a non-member included, is marked on its card ("Juan has no capacity in Team B · Sprint 3") with **Add Juan to this sprint**. The header counts these items.

### Apply

**Apply** reads every affected capacity fresh and shows a preview with the exact edits: per team, sprint and person, each activity as old to new, the days off added and removed, what is left out and why, and the number of writes. Days over or under the target are noted, but do not stop you. Nothing is written until you confirm.

Just before each write Romeo reads that capacity again. If someone changed the person's values in Azure DevOps since the preview, that write is skipped and listed as a conflict, and you choose **Take** (theirs) or **Keep** (yours) for the next Apply; the others go through. Applying again when nothing differs says **Up to date**. The whole Apply is one group in **Changes**, and **Undo** writes the old values back with the same conflict check. Romeo keeps no hours or days off in your settings: they live only in Azure DevOps.

## Activity capacity

A person's hours per activity are a guide by default. Set `romeo-azdo.planner.activityCapacity`:

- `total` (default): only a person's total hours count. Their meter, free room and the "no capacity" mark on a card use the total, and an activity's bar in By team is its load against the total hours of the people with hours in it, never red.
- `perActivity`: each activity's hours are a limit. A person over in one activity is marked over, and activity bars and free room use the activity's hours.

Activities still decide a person's activity lanes and who matches first in Assign to….

## How capacity is counted

Hover a person's meter, an activity bar or a piece in By person to see the numbers behind it. This is the order Romeo follows.

### Working days and activities

A sprint's working days are its days without weekends. Today and earlier days of the current sprint are left out. Each person has hours per day for each activity on the team's Capacity page, and their capacity is those hours times their working days.

### Days off

Team days off (the whole team is off) and a person's own days off both take working days away. The meter is drawn with the reduced capacity, and the part the days off took is hatched at its end. The card lists the days: sprint days, team days off, own days off and days worked.

### Activity capacity

With `total` (default) only the sum of a person's activity hours counts, and the hours of each activity are a guide. With `perActivity` each activity's hours are a limit, and the card marks the activities where the person is over. See [Activity capacity](#activity-capacity) above.

### From hours to units

Used when the planner counts PBI estimates (units), set per project. Two conversions:

- **Fixed ratio**: you say how many hours make one unit and how much of the time goes to planned work. With 8 h = 1 unit at 70 %, a person with 6 h per day over 10 days has 6 h × 10 = 60 h, which is 60 ÷ 8 = 7.5 days, and 7.5 × 1 unit × 70 % = 5.3 units.
- **Velocity share**: Romeo takes the team's units done in the last sprints and gives each person their share of it, by their hours. With 3 sprints, a team that finished 30, 24 and 27 units averages 27 per sprint. A person with 25 % of the team's hours gets 6.75 units. A past sprint, or a team without velocity, shows no units.

With task hours the meter stays in hours and no conversion is used.

### Units and names

Three things are set per project in the Capacity settings:

- **Time unit**: hours (default) or days. Capacity, the day bars and the daily target are shown in it.
- **Estimate field**: any numeric field of the project, custom ones included. The settings screen lists them in a dropdown.
- **Estimate unit**: the plural and short names shown next to estimates. By default a field whose name contains "point" gives "points" / "pts", and any other field gives "units" / "units".

The daily target is per project too: 8 hours, or 1 day, unless you change it.

### Switching between hours and days

The time unit only changes the labels: the values stay as Azure DevOps holds them. To move a team from hours to days (or back), run **Romeo: Convert team capacity between hours and days** from the Command Palette. It asks:

1. The direction: hours to days, or days to hours.
2. The working hours per day (the daily target when the project counts in hours, else 8).
3. The teams: the followed teams, all ticked.

It then reads the current and future sprints of those teams and converts, rounded to the nearest step of the new unit (0.5 h or 0.1 d, so 2.4 h becomes 2.5 h):

- each person's capacity per day on every activity, in each sprint's Capacity tab (days off are kept);
- the Remaining Work of the Tasks in those sprints, when it is not empty.

One dialog confirms the whole change; **Show details** lists every value before and after. When every write goes through, the project's time unit (and its daily target) switch to the new unit. When some fail, the time unit stays and the problems are listed: undo the written ones in the planner's **Changes** before running it again, or they would be converted twice. The Changes log records the conversion only while the planner has a release loaded.

### Release node and nested iterations

A team that selects the release node itself (such as `MVP R3`) gets one sprint for it, with its capacity bars and meter. A team that selects a node and one of its children has no bars and is skipped by the conversion above, with an error notice. In Azure Boards, change the team's iterations so it keeps only one of the two, then refresh.

### The hover cards

- A person's **meter** shows the steps above for that person, team and sprint.
- An **activity bar** shows the people and hours behind the activity's capacity.
- A piece in **By person** shows the parts it is made of, one for each team sprint it covers.

The line under the planner's title repeats the main settings in one line, for example "PBI estimates · velocity share (last 3 sprints) · days off counted · activity hours are a guide".
