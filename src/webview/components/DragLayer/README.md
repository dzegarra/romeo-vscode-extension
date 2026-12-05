# DragLayer

The drop highlight of the Release planner (032 T027). Reference: the approved board "Release planner drop target" (page "Release planner"). A port of the old `DragLayer`, now by sprint of the lane's team and not by column.

## Props

`view` (`DropView`: `lane`, `day`, `zone` `[from, to)`, `headerDay`, `refused`, `text`), `lane` (`{ y, h }` from the layout), `releaseStart`, `pxPerWeek`, `ghost?` (stories: the card in the hand). Also exports `DragGhost` and `DragLabel` (the page draws the card apart: it follows every move), and `dropAxis(view)`, which is what `PlannerAxis` takes as `drop`.

## Rules

- Allowed: the lane's days of that sprint dashed in `--link` on a 9% tint, the sprint's header in the lane's cadence row tinted with a 2 px bottom line, the label "Drop: <sprint> · N wd" above the card.
- Refused: the same in `--danger` and the label says why ("No sprint of Team C on Jan 13", "Sprint 45 does not exist yet", "Already in Sprint 42"). In a gap, the lane's gap days and the gap's "No sprint" slot in the header row turn red. The card goes back where it was.
- Other lanes and header rows stay as they are. The picked card's original place is dashed and faded (`PlanCard` `dragging`).

## Behaviour

Static: `usePlannerDrag` (page) feeds it from the pointer and `drop.ts` decides. Nothing here posts.
