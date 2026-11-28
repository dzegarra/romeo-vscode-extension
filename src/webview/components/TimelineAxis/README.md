# TimelineAxis

The days of the Sprint timeline: stacked iteration brackets above one column per day, the NOW label, and `TimelineGrid`, the lines behind the rows (day and week separators, days off, hatched gap and margin days, today's column, `NowLine`).

## Props

`axis`: `Axis` from `core/timeline/types.ts` (build it with `buildAxis`); `dayWidth?`: px per day, default `DEFAULT_DAY_WIDTH` (56). `TimelineGrid` takes the same props. `NowLine`: `at` (days).

## Grid convention (shared with TimelineRow)

Put `style={gridVars(dayWidth, axis.days.length)}` (`--day-width` in px, `--days`) on one ancestor of the axis, the rows and the grid. Everything inside is positioned in days of the axis, never in px: `left: dayX(at)` and `{ left, width }` from `daySpan(from, to)` (both `calc(var(--day-width) * n)`), total width `daysWidth`. The days area starts after the 300 px label column; the grid sits `position: absolute` in a relative body.

## Rules

Brackets hug their label and lane: a current one is 2 px `--link` with "N days left"; text clips at the bracket. Days narrower than 40 px show their label only at the start of a week. Gap days (between chosen iterations) and the margin after the last one are hatched, gap days have no text. Days off are shaded only when the axis has them (weekends on). The now line is 2 px `--warning`.
