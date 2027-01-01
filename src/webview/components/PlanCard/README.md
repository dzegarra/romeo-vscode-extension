# PlanCard

The card of the Release planner (032) for a group or a card level: the parent that folds and unfolds. Requirements and bugs are `PlanCardItem`; `PlanCard` hands them over, so the board draws every card with one component.

## Props

`model`: a `PlanParentModel` (`level` `group` | `card`, `id?`, `title`, `open`, `days`, `daysTip?`, `height?`, `density?` `compact` | `comfortable`, `meta?`, `count?`) or a `PlanItemModel`; both with `type` (the process type, for the RefBadge), `category?`, `hue`, `tone`, `shade?`, `badges`, `error?`, `unplanned?`, `width?`, `eagle?` (types from `plannerProtocol.ts`). `onToggle(id)`; `onOpen(id)` and `onSelect(id, shift)` for items.

## Rules

A group is filled with its hue (2 px border), a card level outlined (2 px border on a faint wash). The shade follows the tone: New lighter, Committed stronger, Done faded. The whole card is the fold button (Enter and Space too); its chevron (`FoldChevron`) turns down when open, and an open card has square bottom corners as the header of its box. The title sticks to the left of what is on screen, past `--label-width`. A card 160 px wide or less, or in the eagle view, shows only the chevron and title; under 320 px the badges are counted ("+2"). Not planned: dashed amber border. A badge that is an error: red ring. Hue and colours come from tokens, so dark and light need no other rule.

A requirement or bug in the hand over a Feature card (033): `dropTarget` `ok` covers the card with a 2 px blue box on a faint wash; `refused` draws no box, only the red label. The label ("Parent: #id title", " · to <team>" in another lane, or the reason) is the `DragLabel` of the drag. The item's own Feature card in its own lane is no target.

## Finding (042)

`lit?` writes `data-lit`: inside a `[data-finding]` root, a card without it fades to 30 %. The fade is on the card's face only.
