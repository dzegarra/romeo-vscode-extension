# CalendarDaysOff

The days off the user's calendar has and Azure DevOps lacks, on their own row of Members capacity (061/FR-008–FR-010). Reference: the approved board "Capacity planner · My calendar's days off (061)". `SharedCapacity` places it on the row of `me` while its `calendar` prop is set (a calendar is connected).

## Props

- `CalendarDaysOff` (`data`, `sprints`, `open`, `onOpenChange`, `locked?`): the calendar button with the number of days (none when there is nothing to add) and its list. The open state is the parent's, so a mark or the footer note opens it; opening scrolls the button into view.
- `CalendarMarks` (`data`, `x(day)`, `onOpen`): a dashed box with a calendar over each range to add, on the header's day bars.
- `data` (`CalendarDaysOffData`): `differences` (`CalendarDifference`, `core/calendar/compare.ts`), `ignored` (days), `notRead?` (`since`, `tooOld` over 7 days: no ranges), `conflict?`, `onAdd(difference)`, `onIgnore(days)`, `onRestore(days)`, `onRetry`, `onConnectAgain`, `initialConfirm?` (stories).

## Rules

- Add… opens the confirmation in place of the row: one line per team sprint with the days it gets. Writing is the parent's: it takes the range out of `differences`, and the row shows today's look of a day off being written.
- Locked: Add… is disabled and says "Click Edit plan to change capacity"; Ignore and Restore stay.
- With no team sprint to compare, the parent passes no `calendar`: nothing shows.
- Library check: built from the catalogue (Button, PopoverPanel, Hint, TeamBadge). No library has a range mark over day bars, so the mark is our own.
