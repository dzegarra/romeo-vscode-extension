# Popover

The hover card (018 FR-010): `HoverPopover` opens a baby-ui popover (`ui/popover`) after the hover delay (500 ms, `popover/popoverDelay.ts`) and keeps it while the pointer is on the card, because its lines are buttons (a tooltip cannot hold a click). `WorkItemHover` fills it with a work item: head, title, assignee, the PR tracks (038: `PrTracks`), rows, then the chain. PersonCard is built on `HoverPopover` too.

## Props

`HoverPopover`: `content`, `children` (the trigger), `label`, `disabled?`, `delay?`, `openOnFocus?` (keyboard focus opens at once, blur closes), `minWidth?` (default 261: no card in a panel of 260 px or less), `side?`, `align?`, `open?` (stories). `WorkItemHover` wraps only the item's ID RefBadge (on cards, timeline rows, dependency rows; never a whole row or the waiting line, never a PR id), with `openOnFocus`: the card's `id`, `type`, `state`, `title`, `team?`, `assignee?`, `track?` (the item track of the card), `rows?`, `chain?`, `onOpen?`, `onLine?`, `plain?` (ids of the chain lines that are plain text).

## Rules

- `popover` surface (the panels' background), no border, the kit's 10 px radius, `shadow-pop`, 12 px padding; 300 px wide, shrunk to the view with an 8 px margin (`popover/popoverPlacement.ts`); the popover keeps it on screen (5 px from the edge). `PopoverCard` draws the same surface in place (stories, canvas).
- Chain: predecessors above, the item (highlighted), successors below, each with its short sprint. A predecessor planned in a sprint that ends after the item's sprint is red, with a note under the chain; a line with no sprint is amber; an item the view does not hold is its id only ("not in this view"). Built by `core/cards/hoverCard.ts` from what each view holds: no request.
- A chain line is a button: a click goes to that item in the Details panel (`onOpen`); it carries `data-id` and `data-type-name` for the 017 right-click menu.
- The Release planner passes `onLine` (042/FR-013): a line then goes to the item on the board, the tooltips and hints say so, an item not held is "not on this board", and the lines in `plain` (not drawn) are not buttons. Its chain is built by `core/planner/chain.ts` (042/FR-012), with `chain.more` ("+N more") under the lines.
- The trigger keeps its own click (the card anchors, it does not toggle); a click does not open it, only `:focus-visible` does. Escape closes. No focus is taken.
- Chain lines write their right-click context with the host's menu flags for their item (`MenuFlagsContext`, 017).
- Motion: the kit's own fade (`ui/popover`); the card keeps its last content while it leaves.

## Behaviour

Pointer only (not touch). The card is not drawn at all in a narrow panel (`useNarrow`, the `data-panel` root).
