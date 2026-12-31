# TeamsBoard

The Teams layout of the Release planner (032 T018): a faithful port of the old `TeamsBoard`, on days instead of columns. It composes `PlannerBoard` (axis, lane backdrop, today's line), `SectionHeader` (via `PlannerBoard`), `PlanCard` and `PlanCardItem` over the boxes of `core/planner/layout.ts` (`layoutTeams`).

## Props

All of `PlannerBoardAxisProps` (`PlannerBoard`), plus `layout` (`TeamsLayout`), `window` (`renderWindow(scrollBox, releaseStart, pxPerWeek)`), `lanes` (`TeamLaneModel` by team name: `label`: `TeamLabelModel`, under the team's name, `sprints` of the team (the drag reads them), `state?` = `noSprints` | `notRead` with its text), `groups` / `cards` / `items` (card models by work item id: no position, size or open state), `density`, `labels` (`noSprint`, `noItems`, `running`, `done`: the sentences, with the level names from the process), and `onToggleLane`, `onToggleGroup`, `onToggleCard`, `onToggleDone`, `onOpen`, `onSelect(id, shift)`, `picked?` (the cards and "No sprint" chips picked with Shift + click: a ring; Shift + press does not select text), `draggingGroup?` (the picked ones in the hand: their places dashed or faded). A drop over several lanes (`drop.lanes`) tints each lane's sprint and its header once.

## Rules

- Lanes: the team's cell (its chevron button folds the lane), then groups (the group level) folded or unfolded over their days; unfolded, the cards sit in packed rows inside (`packing.ts`). An opened card is a dashed box with its requirements and bugs at their sprints' days, and a dashed amber "No sprint" line for those with no sprint. A folded lane is 28 px: the badge, the name and, only when it fits whole, a short count ("2 Features") on one line, and pills with the count running per span centred in the row.
- A team with no sprints, or a lane that was not read, has no cards: the lane says why in its days area (the second in red).
- The layout gives the days; x comes from `geometry.ts` (`dayX`, `spanBox`). Nothing here names a level or a process type: the page passes the names.
- Virtualization: a box is drawn only inside the render window, the visible days +- 14 rounded to 7-day buckets, and 240 px row buckets (`inWindow`).
- In the eagle view (below 80 px a week) cards show their title alone.

## Finding (042)

`find?` (`TeamsBoardFind`: `lit` tokens `item:12` / `feat:3` / `epic:4`, `done` keys `done|<team>`, `current?`), given only while something matched: the board's root carries `data-finding` and everything not lit fades to 30 % (cards, "No sprint" chips, box frames, finished links, folded lanes' pills, lane progress bars). The axis and the lane labels do not fade, and no box that holds a lit card fades. The current match has a ring in the text colour on its slot, outside the picked and error rings.

Each card is memoized: it is drawn again only when its model, its place or its lit or current state changes. The page's callbacks reach it through one object that never changes, so keep card models stable across folds.
