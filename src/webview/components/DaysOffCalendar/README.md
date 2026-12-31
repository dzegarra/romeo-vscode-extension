# DaysOffCalendar

The calendar popover of one person's days off in the Members capacity view (045 T024). Reference: the approved board "Capacity planner · Members capacity · days off (045)", option B. `SharedCapacity` opens it from the "Days off…" button of the person's row, as a floating panel anchored to that button (`DaysOffPopover`: baby-ui `popover` to the button's right, top aligned, flipped and shifted to stay in the view, under the button when neither side has room; no focus taken, no close on outside click; the panel may cover the person's bars). The shared `HoverPopover` is hover-driven with a fixed 300 px card, so it does not fit.

## Props

`person`, `span` ("Dec 10 – Feb 15, all teams"), `months` (`calendarMonths` of `SharedCapacity/model.ts`), `onSave(days: string[])` (ISO dates of the toggled days), `onCancel`; `initialToggled?` (stories), `onCompareCalendar?`.

## Rules

- Two month grids show at a time (one row), starting on the month that holds today (else the first); the previous/next arrows in the title page one month through the release. Monday first. Days before today and after the board's last day are dimmed and do nothing.
- Days off are filled (tint, strong hatching, semibold number); a dot on a day whose range has a problem; accent where added or changed and not applied; dashed where taken off and not applied.
- Click a day (or Enter / Space) to toggle it: a working day becomes a day off (accent fill), a day off becomes a working day (dashed accent outline, number struck through). Toggles are held in the calendar until Save; the footer counts them ("3 days changed"). Save is disabled with none and calls `onSave`; Cancel and Esc drop the toggles and close. `SharedCapacity` sends the days to `onToggleDaysOff`, one write of the person's whole list (`toggleDaysOff` of `sharedBoard.ts`).
- Library check: baby-ui `calendar` and `popover` (slugs `calendar`, `popover`) (react-day-picker, `mode="multiple"`, size `sm`: 32 px round days) in baby-ui `popover` is the base. Each status is a react-day-picker modifier (off, edited, removed, toggled to off, toggled to working, warning, weekend, today; days outside the board are `disabled`), drawn by `DaysOffCalendar.module.css`; the kit's own selected and today looks are switched off in the day button. Two months always sit in one row (the kit stacks them below 768 px); the arrows are the kit's, in the month row, limited to the release's months. The surface is the popover's (radius, shadow, padding 12): the calendar is transparent on it. Arrow keys move between days. `dayDate.ts` converts a planner `Day` and a local date without time-zone drift. Built here: the title and footer, and the month logic (`calendarMonths`, tested).

- `onCompareCalendar` shows the "Compare with my calendar…" link (link button, compact) at the right of the title line (061/FR-001). Pass it only for the user's own calendar while none is connected. The popover stays open and the toggled days are kept. While the plan is locked there is no "Days off…" button, so no link.
