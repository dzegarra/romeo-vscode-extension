# DaysOffRanges

The days-off rows of an opened person in the Members capacity view (045 T012, FR-009, FR-010). Reference: the approved board "Capacity planner · Members capacity (045)", days-off frame. It goes in `SharedCapacity`'s `renderDaysOff` slot; a click on a days-off band or on the person opens it (`onOpenDaysOff`).

## Props

`person`, `ranges` (`DaysOffRow[]`: ISO dates, end inclusive, `text`, `warning?`), `beyond?` (`DaysOffBeyondRow[]`), `x` and `width` (the board's day to pixel mapping), `check?(range)` (what the adding row says: `error?`, `beyond[]`), `initialAdding?` (stories), `onAdd(range)`, `onRemove(index)`.

## Rules

- A header row "Days off" with an Add button; one row per range, hatched at its dates, "Dec 24 – Jan 1 · 6 days" beside it and a trash button pinned on the right. A range in one of the person's teams only gets an amber "only in Team A" (Apply adds it to the others).
- Adding: two date fields and an outline previewing the range on the axis; Add is off until both dates are valid. End before start: the fields turn red and the row says so. A part after a team's last sprint is named in amber ("Feb 8 – 16 is after Team A's last sprint: not written"); it is not blocked.
- Nothing is written before Apply. The whole list of the person is what Apply sends.
- Library check: baby-ui's Date Range Picker and Range Calendar are Tailwind components and no webview component uses Tailwind, so the dates are native `input type="date"` fields styled with the design tokens (as `EstimateCard`'s input). Button, tokens: in-house.
