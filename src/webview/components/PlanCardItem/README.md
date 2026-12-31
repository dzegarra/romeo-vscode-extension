# PlanCardItem

A requirement or a bug of the Release planner (032): a grey card with a border in the hue of its grouping. `PlanCard` renders it for those two levels.

## Props

`model` (`PlanItemModel`: `level` `requirement` | `bug`, `id`, `title`, `type`, `category?`, `hue`, `tone`, `shade?`, `badges`, `error?`, `unplanned?`, `width?`, `eagle?`, `compact?`, `activity?`, `noCapacity?` (an activity: the warning mark "No capacity in <activity>", PBI estimates), `effort`, `effortTip?`, `who?`, `picked?`, `selected?`, `pending?` `move` | `link`, `spinner?`); `onOpen(id)` (the RefBadge becomes a button); `onSelect(id, shift)` (a click on the card, not on a button; Shift picks).

## Rules

First line: RefBadge, activity (cut with an ellipsis, its name as the hover), the no-capacity mark (a warning triangle with a hover), at most two badges (none under 150 px, only "+N"), effort at the right, assignee avatar (when `who` is set; the Capacity planner leaves it out, the lane is the person's); second line: the title on one line. New is dashed, Committed stronger, Done faded. In the eagle view only the title, up to three lines. `compact` (the Capacity planner's compact rows) is 24 px with the title alone on one line, in the same colours and borders; with `onOpen` the title is the button that opens the item (there is no id badge, estimate or mark), and the card still drags and shows its pending and drag states. Pending `move` fades the card and runs dashes round it; with `spinner` the days give way to a spinner; `link` is the dashes alone. Picked (Shift + click, 033 FR-009) has a ring outside, and when it is dragged with the other picked ones its place is dashed and faded like the dragged card's; selected a focus ring. The effort `–` is faint. Moving and linking by drag come with the move story (US3).

## Link handle (034 US2)

`linkHandle?` (`{ onStart(event, id) }`, left out while locked) draws the handle of a new link: a 12 px ring centred on the right border (half outside), at the card's middle so it never covers the avatar; shown on hover or focus. `hideLinkHandle?` hides it while a link is dragged. The card carries `data-card-id` (and `data-id`) so the drag finds the card under the pointer; the drag sets `data-link-target` to light it. The line is `LinkDragLayer`.

## Assigned outside (045 FR-019)

`model.outside?` (`text`, `action`, `added?`, `onAdd?`) draws the warning mark of the no-capacity mark's look as a button: hover or focus opens a `HoverPopover` (baby-ui's popover surface, at most 220 px; Escape closes it) with the reason ("Rosa is not a member of Team B") and **Add <name> to this sprint**; once added the mark is muted and the popup says "Added to this sprint". The Capacity planner sets it from `CapacityData.outside`; the Release planner does not read capacity unless its dialog asks, so it sets none.

The estimate editor (`estimateEditor`) is drawn in baby-ui's popover under the estimate button (side bottom, aligned to its end), mounted only on the card being edited; the parent decides when it is open, and presses, clicks and keys in it do not reach the card.

`lit?` (042) writes `data-lit`: inside a `[data-finding]` root, a card without it fades to 30 %.
