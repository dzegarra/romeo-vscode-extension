# BoardAxis

The one axis of every board (058): rows of sprint cells over a date row. The label column is the board's, not the axis's.

## Props

`scale` (`TimeScale` from `core/board/timeScale.ts`), `rows` (`SprintRow[]` from `buildSprintRows` or `rowsOfCadences`), `labelWidth` (px), `rowSlot?(row)` (pinned content at the left of a sprint row, aligned right, beside the brackets: team badges), `dateSlot?` (the same, left of the date row), `today?` (a `Day`), `now?` (`nowPosition`), `ranges?` (`AxisRange[]`), `cellAction?(row, cell)` (a board's control over a sprint cell: `{ content?, mark, busy?, title? }`; `content` covers the cell, `mark` takes the place of the dates beside the name on hover and focus, always with `busy`; `title` is the tooltip). Also exports `NowLine` (`x`, `lanes?`: the one line a board draws down its lanes, over cards and headers, gone under the pinned columns), `boardAxisHeight(rows, precision, { custom? })` for the board's sticky strip, and `cellText` (what a cell writes at a width).

## Rules

- Rows: one per `SprintRow`; its lanes stack (28 px each, 48 px at month precision). Each cell: the name as written, its dates and a bracket; `--link` name, tint and 2 px bracket on the current sprint (with "N working days left" when it fits); dashed bracket and hatching when projected; "No sprint" on a gap (from 80 px). The name is pinned while its cell scrolls. Native tooltip: name, dates, working days, or "projected".
- Text by width (an estimate, no measuring): all, name and dates, name, name cut with an ellipsis, short name ("S41") with the end day, short name, nothing.
- Date row: the scale's labels (days "Tu 24", weeks the Monday's date, months "Dec"), today's chip (the date only, "Dec 2", on the now line) and one `NowLine` at `now`. At day precision today's column is tinted amber and `band` ranges are drawn.
- Ranges: `band` (weekends, days off; day precision only), `mark` (a day's note: "OFF", "Release ends"; a dashed tick at the day and the tooltip of its date label, which always shows the date; none on today's day, where the chip is), `highlight` (the cells of a row a range touches turn blue, `ok`, or red, `no`; a gap too), `creating` (the cells of a row a range touches: no hatching, solid bracket, the name and a spinner, no `cellAction`), `custom` (an extra row: a range and a `render({ x, width })`).
- Positions come from `scale.x`; they are the runtime values set inline.

Date labels (`labelPlacement.ts`): one the chip covers keeps its month or moves/hides, and the month goes to the next visible label ("Dec 14"); one under the pinned label column (scrolled) is moved to its edge if it fits before the next label, else hidden.
