# LinkDragLayer

The line of a new link in the Release planner (034 US2). A port of the old `LinkDragLayer` (PLANNER-85): while a link is dragged from the handle of a PBI or a bug, a dashed line runs from the handle to the pointer.

## Props

`drag` (`LinkDragState | undefined`: `x0`, `y0` the handle, `x`, `y` the pointer, all viewport pixels; `target?` the id of the card under the pointer). Without `drag` nothing renders. The drag hook owns the state and sets `data-link-target` on the card under the pointer.

## Rules

- Fixed over everything (`z-index` 60), no pointer events. A small ring marks the handle, an arrow head the pointer.
- Dashed in the text colour, as thick as the arrow it becomes; line and head blue while over a target card, which gets a blue outline (`PlanCard.module.css`, `[data-link-target]`).
- Dark and light only; colours from the theme tokens.
