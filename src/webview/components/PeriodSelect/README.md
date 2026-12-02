# PeriodSelect

A period of a PRs-tab box's options row (020 FR-009): "Reviewed: hidden / active / 24 h / 7 days / 14 days" in the reviews box, "Completed: hidden / 24 h / 7 days / 14 days" in mine. Ported from the old project's `PeriodSelect` (`PrPanels.tsx`).

## Props

`title` (the accessible name, "Reviewed period"); `options` (`{ value, label }`, the label is the whole text, "Completed: 7 days"); `value`; `onChange(value)`; `disabled?`. `REVIEWED_PERIODS` and `COMPLETED_PERIODS` hold the two lists.

## Behaviour

- A native select: Tab reaches it, arrows and the list pick, a screen reader reads its name and value. The page writes the setting on change (`setPrOption`) and the box redraws from the setting.
- 24 px high, the width of its text, bordered with a chevron; focus shows the ring. Dark and light themes.
