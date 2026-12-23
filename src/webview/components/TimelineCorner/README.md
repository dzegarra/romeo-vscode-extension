# TimelineCorner

The controls in the date-row slot of the Sprint timeline's axis (014, 058): fold or unfold the rows one level, and scroll to today.

## Props

`canFold`, `canUnfold`, `canToday` (each button is disabled when it would change nothing); `loading?` (all three disabled); `onFold?`, `onUnfold?`, `onToday?`.

## Rules

- A bar that fills the slot (`BoardAxis` `dateSlot`, the slot has the padding). Left: two 24 px icon Buttons, gap 2: "Fold one level" (list-chevrons-down-up), "Unfold one level" (list-chevrons-up-down). Right: the mini Button "Today" with the calendar-1 glyph (14 px, `fg-muted`, `fg` on hover).
- Fold one level closes every open row at the deepest open level; unfold one level opens every expandable row at the shallowest closed level; sections are not levels (`rowsToFold`, `rowsToUnfold` in core/timeline/foldLevels). The page does the work.
- Today scrolls the lane so that now is about 200 px from the right edge (smooth; instant with reduced motion; vertical scroll kept). Disabled when today is not among the days drawn: its name is then "Today is outside these iterations", else "Scroll to today".

## Accessibility

- `role="toolbar"`, name "Rows and today". The arrow keys (and Home, End) move the focus between the enabled buttons. Every title equals its aria-label.
