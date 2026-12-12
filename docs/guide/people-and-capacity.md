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

The person's header shows one small bar per working day, stacked by activity, with the sum of all their teams' sprints covering that day. A dashed line marks the daily target, set by `romeo-azdo.planner.dailyTarget` (8 hours by default). Under the line the gap is amber, over it the top turns red, and a day far above it is cut and shows its total. A working day with no hours is marked "no hours", and the header counts people with such days.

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

- `total` (default): only a person's total hours count. Their meter, free room and the "no capacity" mark on a card use the total, and a skill's bar in By team is its load against the total hours of the people with hours in it, never red.
- `perActivity`: each activity's hours are a limit. A person over in one activity is marked over, and skill bars and free room use the activity's hours.

Activities still decide a person's skill lanes and who matches first in Assign to….
