# RunTimesChart

The last runs of a branch as tiny columns: how long each waited for an agent and ran.

## Props

`runs` (oldest first: `id`, `waitMs`, `runMs`, `tone` `green` | `red` | `amber` | `blue`, `label`), `scaleMs` (from `timeScale`), `height?` (22 px), `label`.

## Rules

- Each column is 6 px wide with a 2 px gap; the part that ran is at the bottom in the colour of its result, the wait is hatched on top.
- A wait past the scale is cut with a dotted top; hovering a column shows the real times of that run.
- Nothing is drawn without runs.
