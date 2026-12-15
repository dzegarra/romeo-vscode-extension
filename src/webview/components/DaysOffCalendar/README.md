# DaysOffCalendar

The calendar popover of one person's days off in the Members capacity view (045 T024). Reference: the approved board "Capacity planner · Members capacity · days off (045)", option B. `SharedCapacity` opens it from the "Days off…" button of the person's row, as a floating panel anchored to that button (`DaysOffPopover`: Radix popover to the button's right, top aligned, flipped and shifted to stay in the view; no focus taken, no close on outside click; the panel may cover the person's bars). The shared `HoverPopover` is hover-driven with a fixed 300 px card, so it does not fit.

## Props

`person`, `span` ("Dec 10 – Feb 15, all teams"), `months` (`calendarMonths` of `SharedCapacity/model.ts`), `bands` (the person's `OffBand`s), `daysText?`, `onAdd`, `onChange`, `onRemove`, `onDone`; `initialSelected?` and `initialDrag?` (stories).

## Rules

- Two month grids show at a time (one row), starting on the month that holds today (else the first); the previous/next arrows in the title page one month through the release. Monday first. Days off hatched; a dot on a day whose range has a problem; accent where added or changed and not applied; dashed where taken off and not applied. Days before today and after the board's last day are dimmed and do nothing.
- Drag across days to add a range (one click on a free day adds that day). Click a range to select it (accent ring); the footer then names it, its days and its problem, and offers Remove. Drag the first or last day of the selected range to change it. Done (or Esc) closes it. Nothing is written before Apply; the edits are the same as on the row (`onAdd`, `onChange`, `onRemove`).
- Library check (baby-ui Range Calendar and Date Range Picker, shadcn, Spectrum UI): they are Tailwind components with one start/end range; the webview uses no Tailwind and none draws a person's several ranges with a status each or drags their ends. Built here: the grid is plain CSS, the month logic is `calendarMonths` (tested).
