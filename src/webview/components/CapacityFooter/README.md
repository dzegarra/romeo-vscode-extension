# CapacityFooter

The strip under the Capacity planner (035/FR-017). Left: the progress ("Reading capacity…", "Writing capacity…") with the ring, as the Release planner and Sprint timeline footers. When nothing is loading and `upToDate`, "Up to date" takes that spot. Right: the warnings (amber), the quiet notes (grey), a write error with Retry, and "⨯ N capacity edits not saved" (a click shows the first one).

## Props

`progress?`, `busy?`, `upToDate?`, `warnings?`, `notes?` (`{ text, title? }`), `error?`, `onRetry?`, `unsaved?`, `onShowUnsaved?`, `line?` and `editing?` (059/FR-004, FR-017: the planner's `EditingLine`, passed while locked too; while `editing` it is crossfaded in over the left side, in the same grid cell, so the footer keeps its size; `progress` takes its place; the hidden one is inert). The right side stays, in its own colours. While `editing` the whole strip is tinted `--warning-soft` (progress included), at the same size; it fades in and out, instantly with reduced motion.

## Rules

- No project, item count, teams or asleep items here.
- Built here: no library component is a status strip; the look is the `TimelineFooter`'s.
