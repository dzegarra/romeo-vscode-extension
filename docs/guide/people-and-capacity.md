# People and capacity

This guide covers the Capacity planner, which shows how much each person can do per activity against the work planned in each team's sprints.

## Shared people and days off

Azure DevOps keeps capacity per team and sprint, so a person in several teams has one Capacity tab per team and sprint. **Members capacity**, the third value of the view switch (By team, By person, Members capacity), sets it once for all teams and writes the result to each team's sprints.

### Totals and periods

Each person has a row with their total hours per day per activity across all their teams, read from Azure DevOps. Hover a total to see each team's part. Consecutive days with the same totals form a period, listed from today to the release's end.

To add a period, click a sprint on the view's sprint axis, or drag across several. Type the hours per activity (no percentages). A period starts on a sprint start and overrides the days it covers. Removing one gives its days to the period before.

Where a person has no capacity yet, the row proposes one and marks it as proposed. The previous period carries on; with none, Romeo averages the person's last 3 past sprints. Nothing is written until you apply.

### How the hours are split

Romeo splits a person's total per day among their teams by demand: the work of that activity assigned to them in each team's sprint, plus their part of the team's unassigned work of it. With no demand, the split is equal. Each team sprint gets the average of its days, to one decimal. Days off and a team's days off are left out. Past days are never written.

### Days off

A person's days off are listed as date ranges, merged across their teams. Add, change or remove a range once. Romeo cuts it per team sprint and writes it to every team of the person. A day off found in only some of their teams is warned about on the row ("Dec 15 only in Team A"), and the next apply copies it to the others. Parts beyond a team's last sprint are not written, and the preview says so.

A working day with no hours in any team sprint shows as a hole on the row ("no hours"), and the header counts the people with such days.

### Who takes part

A person takes part in a team's sprint when they have an entry there. Each team sprint header shows a count ("5 people"). Hover it to see their avatars and names, then the team's members not taking part, each with **Add** (this sprint only, or from this sprint on). **Leave** on a person's row removes them from a team from a sprint on, and their hours go to their other teams.

Work assigned to someone who takes no part in that sprint, a non-member included, is marked on its card ("Juan has no capacity in Team B · Sprint 3") with **Add Juan to this sprint**. The header counts these items. Their work counts in no one's demand until the person is added.

### Out of date

When what Azure DevOps holds differs from what apply would write now, because work moved or a day off is in some teams only, the header says **Shared split out of date · Apply…**. Romeo never writes on its own: you choose when to apply.

### Apply

**Apply** reads every affected capacity fresh and shows a preview: per team, sprint and person, each activity as old to new, the days off added and removed, what is left out and why, and the number of writes. Nothing is written until you confirm.

Just before each write Romeo reads that capacity again. If someone changed the person's values in Azure DevOps since the preview, that write is skipped and listed as a conflict; the others go through. The whole Apply is one group in **Changes**, and **Undo** writes the old values back with the same conflict check. Romeo keeps no hours or days off in your settings: they live only in Azure DevOps.
