# TimelineAxis

The days of the Sprint timeline: stacked iteration brackets above one column per day, the NOW label, and `TimelineGrid`, the lines behind the rows (the band of weekends and whole-team days off, day and week separators, today's column, `NowLine`).

## Props

`axis`: `Axis` from `core/timeline/types.ts` (build it with `buildAxis`); `dayWidth?`: px per day, default `DEFAULT_DAY_WIDTH` (56); `off?`: `"team"` reserves the 28 px who-is-off strip above the brackets (015 US4); `"mine"` adds no height, only the "OFF" mark; unset: nothing. `TimelineGrid` takes the same props. `NowLine`: `at` (days).

## Grid convention (shared with TimelineRow)

Put `style={gridVars(dayWidth, axis.days.length)}` (`--day-width` in px, `--days`) on one ancestor of the axis, the rows and the grid. Everything inside is positioned in days of the axis, never in px: `left: dayX(at)` and `{ left, width }` from `daySpan(from, to)` (both `calc(var(--day-width) * n)`), total width `daysWidth`. The days area starts after the 300 px label column; the grid sits `position: absolute` in a relative body.

## Rules

Brackets hug their label and lane: a current one is 2 px `--link` with "N days left"; text clips at the bracket. Days narrower than 40 px show their label only at the start of a week. Days outside an iteration (before, gap, after) are ordinary days with their labels. Only days off get the band: a run of neighbouring `dayOff` days (weekends, a whole-team day off) is one solid band, `--day-band` (fg 8 %), behind the labels of the axis and behind the rows; it is drawn only when the axis has such days (weekends on), and runs on across sprint, gap and margin days (`dayOffRuns` in `grid.ts`). `--day-band` is defined once, in `dayBand.module.css`; the axis, the grid, a person's header and the legend compose it. A day off label is plain `--fg-muted`; today stays `--warning-fg`. The now line is 2 px `--warning`.

## Days off (015 US4)

In Whole team the strip above the brackets keeps its 28 px whether or not anybody is off, so days off arriving later push nothing. In Mine nothing is added to 014's layout. It draws `AxisDay.off` (who is off on a working day): in `"team"` the avatars (sm, 20 px, overlapping 2 px; the user a 20 px amber ring "Y", first; each `.av` and the pill are `position: relative`, so a photo never covers the next avatar or the "+N", and the amber ring stays on top), three at most then "+N" (16 px pill, 22 px from +10). They fit from 24 / 42 / 60 px for 1 / 2 / 3 people, and with the pill from 38 / 56 / 74 px (6 more from +10); below 38 px two or more people show only the count, title "Off on We 4: Ana, You" (the others by name, the user last); in `"mine"` the text "OFF" in `--fg-muted` (title "Off on We 4") hangs on the axis' bottom edge like the NOW label, taking no height. `DaysOffLayer` (`spans`: `DayOffSpan[]`) is the stripes over rows, the only striped thing: 45 degrees, fg 9 % on bg 35 %, `pointer-events: none`, absolute over the lane area of a relative parent (`left: var(--label-width)`, `--off-bottom` leaves room under the last row). A team day off of every team is an axis day off (014's axis skips it like a weekend), not drawn here.
