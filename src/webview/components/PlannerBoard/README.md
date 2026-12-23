# PlannerBoard

The frame of the Release planner's board (032 T018): a faithful port of the old `PlannerBoard`, on days instead of columns. `TeamsBoard` fills it with the lanes of the Teams layout.

## Props

`PlannerBoardAxisProps` (`cadences`, `releaseStart`, `releaseEnd`, `pxPerWeek`, `today?`, `now?`, `colours?`, `summary?`, `cadenceText?`, `drop?`: it builds the scale and rows and draws `BoardAxis`) and `lanes` (`BoardLane`: `box` from `layoutTeams`, `label` node, `note?`), `height` (`layout.height`), `children` (the cards). Exports `axisHeight` and `boardWidth`.

## Rules

- The axis sticks at the top. Each lane is a box as wide as the board: the label (sticky left, see-through and blurred) then the days area with a `BoardGrid` (its team's sprints). One `NowLine` (`BoardAxis`) runs down all the lanes and the gaps between them, over the cards (it may cross their text; a zoom moves it off) and under the lane labels and notes.
- The lane box never clips (`overflow` visible), so the label can stick to the scroller. The scroller is the parent's.
- `--label-width` is `LABEL_W`, `--axis-height` the axis height (the labels stick under it).
- Cards are placed by the children from the left of the board (`LABEL_W` included) and the top of the lanes.
