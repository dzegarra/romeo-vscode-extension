# HoverCardHost

The one hover card of the Release planner (032 FR-017, PLANNER-41), a port of the old host on baby-ui's popover (`ui/popover`) with the 018 card surface (`cardClass`).

## Props

`area` (ref of the board's scroll area), `render(target)` (`{content, label, wide?}` for a target, or nothing: the page builds it with `WorkItemHoverCard`), `enabled?` (Options: off, no card), `delay?` (default 018's hover delay), `grace?` (250 ms).

## Rules

- Targets are elements marked `data-tip="item|feature|epic"` and `data-id` (and `data-lane` for an Epic), or `data-tip="capacity"` and `data-key` (a load meter: the target has `kind: "capacity"` and `key`, which the page resolves to the card); one card shows at a time, under the element, or above when there is no room.
- 300 px wide (400 px with `wide`: a PBI with a chain), shrunk to the view with an 8 px margin. Surface and shadow are the card's (no border, `--shadow-pop`). One `role=dialog` per card, named by its label.
- Taller than the viewport: the card is limited to the room the popover leaves (`--available-height`, 5 px margin) and its content scrolls inside it (thin scrollbar, `overscroll-behavior: contain`); scrolling the card does not hide it nor move the board.
- Drawn in the themed ancestor, as `HoverPopover` does, so Storybook and the page share the tokens.

## Behaviour

The pointer resting shows it; keyboard focus shows it at once; a press (a click's focus), a scroll, Escape, blur and the start of a drag (`data-dragging` on the area) hide it. Leaving hides it after the grace time unless the pointer reaches the card; it stays while the pointer is on it (its chain lines are buttons). Touch never opens it. The card takes no focus.
