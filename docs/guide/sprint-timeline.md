# Sprint timeline

This guide covers the sprint timeline, a read-only view of your sprint on a days axis, and the Whole team view that adds your teammates.

The timeline never writes to Azure DevOps.

## Open the timeline

Select **Open the sprint timeline** in the sidebar title, or run **Romeo: Open the sprint timeline**. It opens in an editor tab.

## Read the rows

Each work item has a row. A bar shows its state over time, coloured by state category. A state that has not started yet is a light tint of its colour. You can choose your own colours with [`romeo-azdo.states.colors`](settings.md#sprint-work). A dashed bar is approximate: Romeo has not read the history yet.

Pull requests show their phases: Implementation, Draft, Review and Ready to merge. Marks on the row show a first commit, a push, comments, being added as a reviewer, an approval, "waits for the author", a rejection and CI results. The next step shows as text, such as "CI · failed" or "your move".

Rows sit in sections: IN PROGRESS, WAITING FOR REVIEW and DONE. Drag the edge of the label column to resize it. Folds are kept per workspace.

Open **Legend** in the toolbar for the meaning of every mark.

## Choose the iterations

Use the iteration picker ("Choose the iterations to draw") to pick current, past and future iterations. The sprint chip, for example S12, names the sprint.

## Find a work item

Type an id, a title or a person's name in the filter bar of the header, or press `Ctrl` + `F` (`Cmd` + `F` on macOS). The search starts at two characters and ignores capitals and accents. An item matches when it has every word you type, in any order and in any part of a word: "mon milk" finds "Monitor milk machine". When nothing has those words, similar ones match, so a typo such as "mnitor" still finds it, and the bar says "3 similar" instead of "3 matches". It finds work item, task and pull request rows, and in **Whole team** a person's name finds their work items.

Matching rows stay lit and the rest fades. Typing opens nothing: a match in a folded person, section or item is counted, and what holds it stays lit. `Enter` or the down arrow goes to the next match, `Shift` + `Enter` or the up arrow to the previous one. Romeo opens what hides it, and it stays open. `Esc` empties the text.

## Filter the rows

Select the funnel in the bar and tick values of **Type** or **Tags**. Work item and task rows that match stay lit and the rest fades. Values of one property add up; two properties, or a filter and typed text, must both match. A pull request row stays lit with its work item; one that names a task stands for that task. Pull requests that wait for your review and belong to no work item fade while a filter is on.

Ticking opens nothing: a match in a folded person, section or item is counted, and the arrows or `Enter` go to it, as with the search. The bar says what you filter by; point at it to read it all. In the list, each of those shows its values and `×` to remove it. The **×** at the end of the bar clears the text and the filters together; `Esc` closes the list, then empties the text. **More filters…** adds other fields, such as a priority or a date, as on the Release planner (see [More filters](release-planner.md#more-filters)). The filters stay when you switch between **Mine** and **Whole team** or change iterations, and end when the panel closes.

## Zoom and adjust the view

- Zoom out and in with the buttons or with `Ctrl` and the mouse wheel. Reset sets 100 %. Use `romeo-azdo.timeline.zoomModifier` to hold `Shift` instead.
- The density toggle switches between normal and compact rows.
- **View options** has three switches: "Group completed work items", "PR events always visible" and "Show weekends".

## Find forgotten work

Set `romeo-azdo.timeline.asleepAfterDays` to a number of working days. An in-progress item with no update for that long gets a zZ mark. The footer lists the sleeping items, or says "Nothing asleep". The default `0` turns this off.

## See days off

Days off come from the Capacity page of each team's current sprint: the days off of each member and of the team. They show hatched over the rows. Romeo reads them with two requests per team and hour.

## Switch to Whole team

The toolbar has a **Mine / Whole team** toggle ("Whose work"). It is disabled until you sign in. In **Whole team** each person you chose gets a section under yours, with an avatar, a short summary (for example "your #12 waits on Iris Mendel"), their items and their pull requests that wait for review. Everything is read only. The axis also shows who is off each day.

With **Mine**, the footer says "Only your work is shown." Use **People** to choose teammates.

## Choose teams or people

Select **People** and use the filter "Filter by name or sign-in". The picker has two sections:

- **Teams**: tick a team to follow its members. The team stays live: people who join or leave it follow.
- **People**: tick individual people to pin them.

A person who comes from a ticked team is locked. Untick the team to remove them.

The choice is saved in the settings `romeo-azdo.team.teams` and `romeo-azdo.team.people`. You can edit them by hand. See [Settings](settings.md). If the team's work cannot be read, Romeo says so and offers **Retry**.

## Related guides

- [The sidebar](sidebar.md)
- [Settings](settings.md)
- [Troubleshooting](troubleshooting.md)
