# BoardCorner

The controls in the corner of every board (Sprint timeline, Release planner, Capacity planner), in the date-row slot of its axis: fold or unfold the rows one level, and scroll to today.

## Props

`canFold`, `canUnfold`, `canToday` (each button is disabled when it would change nothing); `loading?` (all three disabled); `onFold?`, `onUnfold?`, `onToday?`.

## Rules

- A bar that fills the slot (`BoardAxis` `dateSlot`, the slot has the padding). Left: two 24 px icon Buttons, gap 2: "Fold one level" (list-chevrons-down-up), "Unfold one level" (list-chevrons-up-down). Right: the mini ghost Button "Today" (no border, as the icon Buttons) with the calendar-1 glyph (14 px, `fg-muted`, `fg` on hover).
- Fold one level closes every open row at the deepest open level; unfold one level opens every expandable row at the shallowest closed level; the sections are the outermost level. The page does the work (Sprint timeline: core/timeline/foldLevels).
- Today scrolls the lane so that now is about 200 px from the right edge (smooth; instant with reduced motion; vertical scroll kept). Disabled when today is not among the days drawn: its name is then "Today is outside the dates shown", else "Scroll to today".

## Accessibility

- `role="toolbar"`, name "Rows and today". The arrow keys (and Home, End) move the focus between the enabled buttons. Every title equals its aria-label.
