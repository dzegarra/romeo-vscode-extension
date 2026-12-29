# EditingLine

The footer's line while a planner is being edited (059/FR-004): "Editing: changes are saved to Azure DevOps · Locks in N min".

## Props

`minutes`: whole minutes left before the lock, rounded up (the caller counts down).

## Rules

- Normal text colour, "Editing:" semibold, an amber open lock (`--warning-fg`). It takes the footer's type size.
- Given to the `line` slot of `TimelineFooter` or `CapacityFooter`, which crossfade it with their usual content; the progress of a load or a write takes its place.
- Not a live region: the minutes would be read out each time. The lock button announces the change of mode.
- Built here: no library component is a status line.
