# StateBar

The states of a work item's type in one wrapping row; the current one is raised. A click on another moves the item there.

## Props

`states: { name, category, color?, current, confirm, tooltip }[]`, `onMove(state)`, `hovered` (draws a state as hovered with its tooltip open: stories and canvas).

## Rules

Names and colours come from the process, never from the code. The row wraps (`flex-wrap`); each segment is `flex: 1 1 auto` and never narrower than its text. The current segment has an `accent-line` border and the `raised` surface. A state with no colour or an unknown category is drawn as an unknown state (dotted ring); an item in a Removed state shows it as current like any other.

## Behaviour

Each segment is a button with a `Tooltip` (what a click does) on hover after 250 ms and on focus. The current segment does nothing on click. The confirming, writing and refused states come with the move flow.
