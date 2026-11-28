# IterationPicker

The iterations the sprint timeline draws: a trigger naming the chosen ones, and a panel with the iterations of each team, several tickable.

## Props

`iterations` (`IterationChoice[]`: `id`, `name`, `team`, `start?`, `finish?`, `current`, `chosen`); `open`; `onOpenChange?`; `onChoose?(ids)` (the new chosen set); `onReset?`; `onShowEarlier?(team)` (shows the "Earlier iterations" link); `today?` (ISO date; past or future of a non-current iteration).

## Rules

Grouped by team, 28 px rows: checkbox, name, dates, Past / Current / Future (Current is a pill). An iteration without dates shows "No dates" and no tag. The footer reads "N chosen · first start – last finish" with a ghost button "Reset to the current sprints". Panel 400 px, `raised-hover`, `shadow-pop`.

## Behaviour

The trigger is a button with `aria-expanded`; the panel is a dialog that Escape closes. The parent owns `open` and the chosen set.
