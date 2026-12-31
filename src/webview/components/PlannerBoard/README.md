# PlannerBoard

The frame of the Release planner's board (032 T018): a faithful port of the old `PlannerBoard`, on days instead of columns. `TeamsBoard` fills it with the lanes of the Teams layout.

## Props

`PlannerBoardAxisProps` (`cadences`, `releaseStart`, `releaseEnd`, `pxPerWeek`, `today?`, `now?`, `colours?`, `corner?` (the date row of the pinned column: `BoardCorner`), `cadenceText?`, `drop?`: it builds the scale and rows and draws `BoardAxis`) and `lanes` (`BoardLane`: `box` from `layoutTeams`, `title?`, `fold?`, `meta?`, `note?`), `height` (`layout.height`), `children` (the cards), `finding?` (042: writes `data-finding` on the root, from which the cards' CSS fades what a search did not light). Exports `axisHeight` and `boardWidth`.

## Rules

- The axis sticks at the top. Each lane is a `SectionHeader placement="column"` (Board/) as wide as the board: the team's cell (its badge, name and `meta`; opaque, sticky left, `--section-col` = `LABEL_W`), a first row as high as the lane's top padding (folded: the whole 28 px lane, the cell on one line), and behind the cards a `BoardGrid` (its team's sprints). One `NowLine` (`BoardAxis`) runs down all the lanes and the 4 px grooves between them, over the cards (it may cross their text; a zoom moves it off) and under the section cells and notes.
- The lane box never clips (`overflow` visible), so the cell can stick to the scroller. The scroller is the parent's.
- `--section-col` is `LABEL_W`, `--label-width` 0 (no row labels), `--axis-height` the axis height (the cells stick under it).
- Cards are placed by the children from the left of the board (`LABEL_W` included) and the top of the lanes.
