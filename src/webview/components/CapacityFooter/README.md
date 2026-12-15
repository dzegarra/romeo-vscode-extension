# CapacityFooter

The strip under the Capacity planner (035/FR-017). Left: the progress ("Reading capacity…", "Writing capacity…") with the ring, as the Release planner and Sprint timeline footers. When nothing is loading and `upToDate`, "Up to date" takes that spot. Right: the warnings (amber), the quiet notes (grey), a write error with Retry, and "⨯ N capacity edits not saved" (a click shows the first one).

## Props

`progress?`, `busy?`, `upToDate?`, `warnings?`, `notes?` (`{ text, title? }`), `error?`, `onRetry?`, `unsaved?`, `onShowUnsaved?`.

## Rules

- No project, item count, teams or asleep items here.
- Built here: no library component is a status strip; the look is the `TimelineFooter`'s.
