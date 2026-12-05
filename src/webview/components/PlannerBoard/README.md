# PlannerBoard

The frame of the Release planner's board (032 T018): a faithful port of the old `PlannerBoard`, on days instead of columns. `TeamsBoard` fills it with the lanes of the Teams layout.

## Props

All of `PlannerAxis` (`cadences`, `releaseStart`, `releaseEnd`, `pxPerWeek`, `today?`, `colours?`, `summary?`) and `lanes` (`BoardLane`: `box` from `layoutTeams`, `sprints` of the lane's team, `label` node, `note?`), `height` (`layout.height`), `children` (the cards). Exports `axisHeight` and `boardWidth`.

## Rules

- The axis sticks at the top. Each lane is a box as wide as the board: the label (sticky left, see-through and blurred) then the days area with `PlannerCells` and `NowLine`.
- The lane box never clips (`overflow` visible), so the label can stick to the scroller. The scroller is the parent's.
- `--label-width` is `LABEL_W`, `--axis-height` the axis height (the labels stick under it).
- Cards are placed by the children from the left of the board (`LABEL_W` included) and the top of the lanes.
