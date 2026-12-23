# core/board

The pure logic the boards (Release planner, Capacity planner, Sprint timeline) share (058): one time scale for the axis and the grid, the sprint rows, the range. No `vscode` or `react` imports. Positions are fractional days (`Day`, a UTC day number): 1.5 is the middle of the second day.

| Module          | What it does                                                                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `timeScale.ts`  | Zoom in px per day and its limits per board, the precision it gives (day, week, month), working hours and the now position, and the scale: visible days, `x`/`dayAt`, labels, lines. |
| `sprintRows.ts` | The sprint rows of the axis: cadences as lanes of sprint and gap cells (projected, merged, exact ends, stacked overlaps); `rowSprintsFor` gives a team's row cells.                  |
| `range.ts`      | The days a board draws: 2 working days before the first sprint and after the last.                                                                                                   |
