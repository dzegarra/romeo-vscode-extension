# DependencyList

The item's predecessors and successors, in the details panel's side column (012). Redrawn from the approved "Details panel" board.

## Props

`predecessors`, `successors`: `DependencyRow[]` (`id`, `title`, `state` name, `sprint?`, `risk`). A row may also carry `category?` and `stateColor?`: with `category` the row starts with the state ring (`StateMarker` `ringOnly`), without it there is no ring. `onOpen(id)`: a click on a row. `onShowInPlanner()`: the "Show in Release planner" button (042).

## States

- **Row**: link "#28 Title" and "New, Sprint 4"; "New, no sprint" when the item has no sprint.
- **Risk**: a warning "risk" mark (tooltip: its sprint ends after this item's sprint starts).
- **One side only**: the empty side's subheading is not drawn.
- **Empty**: "No predecessors or successors."
- **Show in Release planner**: a full-width secondary button at the foot of the box, with and without dependencies.
