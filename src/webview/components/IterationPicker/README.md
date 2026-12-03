# IterationPicker

The iterations the sprint timeline draws: a one-line button and a panel with a filter, the ticked iterations first, then each team's.

## Props

`iterations` (`IterationChoice[]`: `id`, `name`, `team`, `start?`, `finish?`, `current`, `chosen`); `open`; `onOpenChange?`; `onChoose?(ids)` (the new chosen set); `onReset?`; `onShowEarlier?(team)` (shows the "Earlier iterations" link when no filter is typed); `today?` (ISO date; past or future of a non-current iteration).

## Rules

Button: the name when exactly one is chosen, else "Iterations" and a count pill (0 too); `aria-label` is the same text. Panel: up to 400 px wide and never wider than the window minus 8 px a side; max height is the window minus the header, the list scrolls inside while the filter and footer stay. Filter on top, focused on open: every word must be in the name or the team, matches marked, "x of y" and a clear button; empty result shows "No iteration matches ..." with "Clear the filter". A "Chosen" group (ticked, each with its team) comes first, then one group per team (sticky titles); 28 px rows: checkbox, name, dates, a "Current" pill; past dates dimmed. Footer: "N chosen · first start – last finish" and a ghost "Reset". Model: `src/core/timeline/iterationPicker.ts`.

## Behaviour

The button has `aria-expanded`; the panel is a dialog that Escape closes. The parent owns `open` and the chosen set.
