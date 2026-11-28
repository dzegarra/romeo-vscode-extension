# TimelineAxis

The days of the Sprint timeline: stacked iteration brackets above one column per day, the NOW label, and `TimelineGrid`, the lines behind the rows (day and week separators, days off, hatched gap and margin days, today's column, `NowLine`).

## Props

`axis`: `Axis` from `core/timeline/types.ts` (build it with `buildAxis`); `dayWidth?`: px per day, default `DEFAULT_DAY_WIDTH` (56); `off?`: `"team"` reserves the 24 px who-is-off strip above the brackets (015 US4); `"mine"` adds no height, only the "OFF" mark; unset: nothing. `TimelineGrid` takes the same props. `NowLine`: `at` (days).

## Grid convention (shared with TimelineRow)

Put `style={gridVars(dayWidth, axis.days.length)}` (`--day-width` in px, `--days`) on one ancestor of the axis, the rows and the grid. Everything inside is positioned in days of the axis, never in px: `left: dayX(at)` and `{ left, width }` from `daySpan(from, to)` (both `calc(var(--day-width) * n)`), total width `daysWidth`. The days area starts after the 300 px label column; the grid sits `position: absolute` in a relative body.

## Rules

Brackets hug their label and lane: a current one is 2 px `--link` with "N days left"; text clips at the bracket. Days narrower than 40 px show their label only at the start of a week. Gap days (between chosen iterations) and the margin after the last one are hatched, gap days have no text. Days off are shaded only when the axis has them (weekends on). The now line is 2 px `--warning`.

## Days off (015 US4)

In Whole team the strip above the brackets keeps its 24 px whether or not anybody is off, so days off arriving later push nothing. In Mine nothing is added to 014's layout. It draws `AxisDay.off` (who is off on a working day): in `"team"` the avatars (sm, overlapping 4 px; the user a 16 px amber ring "Y", first), three at most then "+N" (fewer where the day is narrow; only the count below about 40 px), title "Off on We 4: Ana, You" (the others by name, the user last); in `"mine"` the text "OFF" in `--warning-fg` (title "Off on We 4") hangs on the axis' bottom edge like the NOW label, taking no height. `DaysOffLayer` (`spans`: `DayOffSpan[]`) is the hatch over rows: 45 degrees (the gap days' is 135), fg 9 % on bg 35 %, `pointer-events: none`, absolute over the lane area of a relative parent (`left: var(--label-width)`, `--off-bottom` leaves room under the last row). A team day off of every team is an axis day off (014's axis skips it like a weekend), not drawn here.
