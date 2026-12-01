# Popover

The hover card (018 FR-010): `HoverPopover` opens a Radix popover after the hover delay (500 ms, `popover/popoverDelay.ts`) and keeps it while the pointer is on the card, because its lines are buttons (a tooltip cannot hold a click). `WorkItemHover` fills it with a work item: head, title, assignee, track strip, rows, then the chain. PersonCard is built on `HoverPopover` too.

## Props

`HoverPopover`: `content`, `children` (the one element the pointer rests on), `label`, `disabled?`, `delay?`, `minWidth?` (default 261: no card in a panel of 260 px or less), `side?`, `align?`, `open?` (stories). `WorkItemHover`: the card's `id`, `type`, `state`, `title`, `team?`, `assignee?`, `stations?`, `rows?`, `chain?`, `onOpen?`.

## Rules

- `raised` surface, `hairline-strong` border, `shadow-pop`; 300 px wide, shrunk to the view with an 8 px margin (`popover/popoverPlacement.ts`); Radix keeps it on screen.
- Chain: predecessors above, the item (highlighted), successors below, each with its short sprint. A predecessor planned in a sprint that ends after the item's sprint is red, with a note under the chain; a line with no sprint is amber; an item the view does not hold is its id only ("not in this view"). Built by `core/cards/hoverCard.ts` from what each view holds: no request.
- A chain line is a button: a click goes to that item in the Details panel (`onOpen`); it carries `data-id` and `data-type-name` for the 017 right-click menu.
- The trigger keeps its own click (the card anchors, it does not toggle). Escape closes. No focus is taken.
- Motion: a short fade and 4 px settle (`DURATION.fast`); with reduced motion the settle is dropped by `MotionRoot`.

## Behaviour

Pointer only (not touch). The card is not drawn at all in a narrow panel (`useNarrow`, the `data-panel` root).
