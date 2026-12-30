# DragLayer

The drop highlight of the Release planner (032 T027). Reference: the approved board "Release planner drop target" (page "Release planner"). A port of the old `DragLayer`, now by sprint of the lane's team and not by column.

## Props

`view` (`DropView`: `lane`, `day`, `zone` `[from, to)`, `headerDay`, `refused`, `text`), `lane` (`{ y, h }` from the layout), `releaseStart`, `pxPerWeek`, `ghost?` (stories: the card in the hand). Also exports `DragGhost` and `DragLabel` (the page draws the card apart: it follows every move), and `dropAxis(view)`, which is what `PlannerBoard` takes as `drop`.

## Rules

- Allowed: the lane's days of that sprint dashed in `--link` on a 9% tint, the sprint's header in the lane's cadence row tinted with a 2 px bottom line, the label "Drop: <sprint> · N wd" above the card.
- Refused: the same in `--danger` and the label says why ("No sprint of Team C on Jan 13", "It is already in Sprint 42"). In a gap, the lane's gap days and the gap's "No sprint" slot in the header row turn red. The card goes back where it was.
- Other lanes and header rows stay as they are. The picked card's original place is dashed and faded (`PlanCard` `dragging`).

- A Feature card dragged (033): the same highlight, over the sprint of its own lane under the pointer, with the label "Shift +N sprints · <sprint>" (N from the sprint under the grab). Red, with the reason, for another lane, no sprint, an item that would land past the lane's first or last sprint, or the sprint it came from. The unstarted items it moves are the host's answer (the move dialog); the old project drew the same single sprint highlight.

- A projected sprint (040/FR-015) is an allowed target of the Release planner: the same blue highlight, and only the words change: "Drop to create <sprint>…", each sprint named when the move needs several ("Drop to create Sprint 8 and Sprint 9…"), "Drop to create the next sprint…" (or "the next 2 sprints…") when one has no name. A Feature card names the sprints its items land in, which may differ from the one under the pointer; when they land in none, "Shift +N sprints · <sprint>". Over a Feature card, and in the Capacity planner, a projected sprint still refuses.
- A label that the panel's right edge would cut lines up with the card's right edge (`data-flip`, measured by `DragGhost`).

- A requirement or bug over a Feature card (033 FR-007; `view.parent`): no lane tint; the card is outlined (`PlanCard` `dropTarget`), the label says "Parent: #id title", plus " · to <team>" in another lane, or why not ("<team> has no sprint on <sprint>'s first day"). Its own Feature card in its own lane is no target.

- Several picked cards dragged (033 FR-010; `ghost.count`, `view.lanes`): a "+N" badge on the card (N = the others), the sprint of each involved lane tinted once per lane with its header in the cadence row (`dropLanes`, `dropAxis` gives one entry per lane). The label is "Drop: <sprint> · N items", or the one refusal ("#id: reason") with every involved lane in red. Their places stay dashed (`PlanCardItem` `dragging`). Dropped on a Feature card: the label ends with " · N items".

## Behaviour

Static: `usePlannerDrag` (page) feeds it from the pointer and `drop.ts` decides. Nothing here posts.
