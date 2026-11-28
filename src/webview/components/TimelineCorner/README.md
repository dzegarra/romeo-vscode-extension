# TimelineCorner

The controls at the foot of the corner cell of the Sprint timeline (014): fold or unfold the rows one level, and scroll to today. Level with the day row.

## Props

`canFold`, `canUnfold`, `canToday` (each button is disabled when it would change nothing); `loading?` (all three disabled); `onFold?`, `onUnfold?`, `onToday?`.

## Rules

- A 30 px bar pinned to the bottom of the corner (the parent is positioned: the corner cell). Left: two 24 px icon Buttons, gap 2: "Fold one level" (list-chevrons-down-up), "Unfold one level" (list-chevrons-up-down). Right, 8 px from the edge: the mini Button "Today" with the calendar-1 glyph (14 px, `fg-muted`, `fg` on hover).
- Fold one level closes every open row at the deepest open level; unfold one level opens every expandable row at the shallowest closed level; sections are not levels (`rowsToFold`, `rowsToUnfold` in core/timeline/foldLevels). The page does the work.
- Today scrolls the lane so today's column starts one day-width right of the label column (smooth; instant with reduced motion; vertical scroll kept). Disabled when today is not among the days drawn: its name is then "Today is outside these iterations", else "Scroll to today".

## Accessibility

- `role="toolbar"`, name "Rows and today". The arrow keys (and Home, End) move the focus between the enabled buttons. Every title equals its aria-label.
