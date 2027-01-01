# People and capacity

This guide covers the Capacity planner, which shows how much each person can do per activity against the work planned in each team's sprints.

## Find work items

In By team and By person, press Ctrl + F (Cmd + F on macOS) or click the filter bar, right of the view switch, and type at least 2 characters of an id, a title or a person's name. Capitals and accents do not matter, and `#12` is the same as `12`. An item matches when it has every word you type, in any order and in any part of a word: "mon milk" finds "Monitor milk machine". When nothing has those words, similar ones match, so a typo such as "mnitor" still finds it, and the bar says "3 similar" instead of "3 matches". The PBIs and Bugs that match keep their look, and the other cards fade, with the meters and group names of the rows and groups that hold no match. Folded teams, activity groups and people, and the "+N more" rows, that hide a match of the text open while you search and close after it. What you folded yourself stays saved as it was.

The funnel in the bar lights the cards by **Type**, **State**, **Tags**, **Badges**, **Effort** and the fields added with **More filters…**. It works as on the Release planner (see [Filter the board](release-planner.md#filter-the-board)), with no Assignee (use **By person**) and no "No sprint". A filter opens nothing by itself: a folded team, activity group or person, and a "+N more" row, that holds a match stays lit, and Enter or Down in the bar opens what hides the next match. What was opened closes once there is no filter and no text left. The bar's **×** clears the text and the filters. Members capacity has no cards, so it has no bar; the text and the filters are back with the other two views.

Typing never scrolls the board. Press Enter or Down for the next match, and Shift + Enter or Up for the previous one: the board goes to it when it is not in view, and it flashes. The bar shows how many match, or "not shown on this board" when the only matches are work items the board does not draw. Esc closes the list of filters, then empties the text. Members capacity has no cards, so it has no filter bar; your text and filters are back in the other two views.

## Shared people and days off

Azure DevOps keeps capacity per team and sprint, so a person in several teams has one Capacity tab per team and sprint. **Members capacity**, the third value of the view switch (By team, By person, Members capacity), lets you set it for all of a person's teams in one place and writes the result to each team's sprints.

### Who is listed

**Members capacity** lists the people with hours in your teams' sprints, the people with open PBIs or Bugs in the plan, and the members of your teams. A person has a lane for each of those teams that has a current or future sprint. The lane says "not a member" when they are not in the team. Where they have no hours yet, select **Set capacity…** to give them some.

The view starts at the earliest current sprint. A team without sprints has one bar for the whole release (see [Teams without sprints](release-planner.md#teams-without-sprints)): a change there sets the hours per day for the whole iteration.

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

### Compare with your calendar

Romeo can compare your own days off with your calendar and show the ones Azure DevOps lacks. It is off until you connect a calendar.

1. Run **Romeo: Connect my calendar…**, or select **Compare with my calendar…** in the **Days off…** calendar of your own row.
2. Copy your calendar's private link in iCalendar (ICS) format. Romeo does not sign in to your calendar provider: the link is the only way to connect.
   - **Google Calendar**: Settings, your calendar, **Integrate calendar**, **Secret address in iCal format**.
   - **Outlook**: Settings, **Calendar**, **Shared calendars**, **Publish a calendar**: choose the calendar, publish it, then copy the **ICS** link.
   - **Other calendars**: look for a private or secret ICS address in the calendar's settings.
3. Paste the link. Romeo reads it before saving it and says how many possible days off it found in the next 3 months.

A **possible day off** is a day of an all-day event marked busy, or of an event marked out of office that covers your daily target in hours. Free, tentative and cancelled events, weekends and team days off do not count.

Your row in Members capacity then marks the days that are in your calendar and not in Azure DevOps, and its calendar button opens the list:

- **Add…** names the days and each team sprint it writes to, and writes them once you confirm. The plan must be unlocked, and **Undo** in **Changes** takes them back. Romeo never removes a day off this way.
- **Ignore** hides days that are not days off, such as a conference. **Restore** brings them back.
- **Only in Azure DevOps** lists the days off your calendar lacks. It is only information.

The footer of all three views shows the number of possible days off; select it to open the list. If the calendar cannot be read, the footer says since when, with **Retry** and **Connect again…**. The last dates are used for up to 7 days.

Tested with Google Calendar and Outlook (Microsoft 365). Some companies do not allow these links. See [Privacy](privacy.md#your-calendar) for what is read and kept.

### Who takes part

A person takes part in a team's sprint when they have an entry there. Each team sprint header shows a count ("5 people"). Hover it to see their avatars and names, then the team's members not taking part, each with **Add** (this sprint only, or from this sprint on). **Leave** on a person's row removes them from a team from a sprint on.

Work assigned to someone who takes no part in that sprint, a non-member included, is marked on its card ("Juan has no capacity in Team B · Sprint 3") with **Add Juan to this sprint**. The header counts these items.

### Apply

**Apply** reads every affected capacity fresh and shows a preview with the exact edits: per team, sprint and person, each activity as old to new, the days off added and removed, what is left out and why, and the number of writes. Days over or under the target are noted, but do not stop you. Nothing is written until you confirm.

Just before each write Romeo reads that capacity again. If someone changed the person's values in Azure DevOps since the preview, that write is skipped and listed as a conflict, and you choose **Take** (theirs) or **Keep** (yours) for the next Apply; the others go through. Applying again when nothing differs says **Up to date**. The whole Apply is one group in **Changes**, and **Undo** writes the old values back with the same conflict check. Romeo keeps no hours or days off in your settings: they live only in Azure DevOps.

## Activity capacity

The setting `romeo-azdo.planner.activityCapacity` decides what a person's hours per activity mean.

- `total` (default): the hours per activity are a guide. Only a person's total hours are a limit, because people are paid for their time, not per activity. Pick it when people move between activities as the work needs.
- `perActivity`: each activity's hours are a limit of its own. Pick it when the split is fixed, for example when someone gives only 2 hours a day to testing.

Take Ana, with 4 hours a day of Development and 2 of Testing in a 10-day sprint: 40 h and 20 h, 60 h in all. She has 50 h of development tasks and 5 h of testing tasks.

- With `total`, she has 55 h against 60 h: not over, 5 h of free room.
- With `perActivity`, she is over in Development (50 h against 40 h), so her meter is marked over, even though her total fits.

What each value changes:

| Where                                            | `total`                                                                     | `perActivity`                                                                                   |
| ------------------------------------------------ | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| A person's meter                                 | Over only when their whole load passes their total hours.                   | Also over when they are over in any one activity (Task hours only); the tip names the activity. |
| An activity's bar in By team                     | Its load against the total hours of the people with hours in it. Never red. | Its load against the hours given to that activity. Red when over.                               |
| Free room in Unassigned                          | Each person's whole capacity less all their open work.                      | Each person's hours in that activity less their open work in it.                                |
| The "no capacity" mark on a card (PBI estimates) | The assignee has no hours at all in the sprint.                             | The assignee has no hours in the item's activity.                                               |
| The hover breakdown and the summary line         | "The total is the limit, activity hours are a guide."                       | "Each activity's hours are its limit", naming any activity that is over.                        |

Both values keep the same activity lanes, and Assign to… lists first the people with hours in the item's activity. Nothing is written to Azure DevOps: the setting changes only how the planner counts, and the planner redraws as soon as you change it.

## How capacity is counted

Hover a person's meter, an activity bar or a piece in By person to see the numbers behind it. This is the order Romeo follows.

### Working days and activities

A sprint's working days are its days without weekends. Today and earlier days of the current sprint are left out. Each person has hours per day for each activity on the team's Capacity page, and their capacity is those hours times their working days.

### The No activity group

By team puts people under the activities they have hours in. **No activity** holds the rest: people on the team's capacity, or with work assigned in it, who have no hours in any activity in the current and upcoming sprints of the release. With PBI estimates it also holds a pool of the unassigned items that match no activity rule. The info button on its header says which of the two it has.

To make it smaller, give those people hours in an activity in Members capacity, or take the ones who don't work with the team out of its sprints (**Remove user**) and reassign their work. For the items, add or change the activity rules in the planner's **View options**.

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

### The hover cards

- A person's **meter** shows the steps above for that person, team and sprint.
- An **activity bar** shows the people and hours behind the activity's capacity.
- A piece in **By person** shows the parts it is made of, one for each team sprint it covers.

The line under the planner's title repeats the main settings in one line, for example "PBI estimates · velocity share (last 3 sprints) · days off counted · activity hours are a guide".
