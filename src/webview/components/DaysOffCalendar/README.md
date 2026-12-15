# DaysOffCalendar

The calendar popover of one person's days off in the Members capacity view (045 T024). Reference: the approved board "Capacity planner · Members capacity · days off (045)", option B. `SharedCapacity` opens it from the "Days off…" button of the person's row, as a floating panel anchored to that button (`DaysOffPopover`: Radix popover to the button's right, top aligned, flipped and shifted to stay in the view; no focus taken, no close on outside click; the panel may cover the person's bars). The shared `HoverPopover` is hover-driven with a fixed 300 px card, so it does not fit.

## Props

`person`, `span` ("Dec 10 – Feb 15, all teams"), `months` (`calendarMonths` of `SharedCapacity/model.ts`), `onSave(days: string[])` (ISO dates of the toggled days), `onCancel`; `initialToggled?` (stories).

## Rules

- Two month grids show at a time (one row), starting on the month that holds today (else the first); the previous/next arrows in the title page one month through the release. Monday first. Days before today and after the board's last day are dimmed and do nothing.
- Days off are filled (tint, strong hatching, semibold number); a dot on a day whose range has a problem; accent where added or changed and not applied; dashed where taken off and not applied.
- Click a day (or Enter / Space) to toggle it: a working day becomes a day off (accent fill), a day off becomes a working day (dashed accent outline, number struck through). Toggles are held in the calendar until Save; the footer counts them ("3 days changed"). Save is disabled with none and calls `onSave`; Cancel and Esc drop the toggles and close. `SharedCapacity` sends the days to `onToggleDaysOff`, one write of the person's whole list (`toggleDaysOff` of `sharedBoard.ts`).
- Library check (baby-ui Range Calendar and Date Range Picker, shadcn, Spectrum UI): they are Tailwind components with one start/end range; the webview uses no Tailwind and none draws a person's several ranges with a status each. Built here: the grid is plain CSS, the month logic is `calendarMonths` (tested).
