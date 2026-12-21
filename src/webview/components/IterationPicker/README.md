# IterationPicker

The iterations the sprint timeline draws: a one-line button and a panel (on `PickerPopover`) with a filter, the ticked iterations first, then each team's.

## Props

`iterations` (`IterationChoice[]`: `id`, `name`, `team`, `start?`, `finish?`, `current`, `chosen`); `open`; `compact?` (a 24 px button); `onOpenChange?`; `onChoose?(ids)` (the new chosen set); `onShowEarlier?(team)` (shows the "Earlier iterations" link when no filter is typed); `today?` (ISO date; past or future of a non-current iteration).

## Rules

Button (32 px, or 24 px with `compact`, like People): the name when exactly one is chosen, else "Iterations" and a count pill (0 too); `aria-label` is the same text. Panel: the width and height of every picker (see `PickerPopover`); the list scrolls inside while the filter and footer stay. Filter on top, focused on open: every word must be in the name or the team, matches marked, "x of y" and a clear button; empty result shows "No iteration matches ..." with "Clear the filter". A "Chosen" group (ticked, each with its team) comes first, then one group per team (sticky titles); one-height rows: checkbox, name, dates, a "Current" pill; past dates dimmed. Footer: "N chosen · first start – last finish" and a ghost "Reset". Model: `src/core/timeline/iterationPicker.ts`.

## Behaviour

The button has `aria-expanded`; the panel is a dialog: Escape closes it and the focus goes back to the button; a click outside closes it (the ticks not applied are dropped). The parent owns `open` and the chosen set.
