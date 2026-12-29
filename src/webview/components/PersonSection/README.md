# PersonSection

One person's section of the Whole team timeline (015 US2): a header band and, under a rail in the person's colour, their rows. "You" is the user's own, the first.

## Props

`person`: `id`, `name`, `you`, `folded`, `summary`, `loading` (the `PersonSection` of `core/timeline/types.ts`); `count?` ("3 open · 2 done", the label column's line); `empty?` (nothing to draw: "No work item in these iterations"); `onFold(id)`; `off?` (`DayOffSpan[]`: the days they are off, 015 US4); `scale?` (the board's `TimeScale`, the axis days index for index: the hatch over their rows is drawn on it); `children`: the person's sections and rows.

## Rules

- The header is a `SectionHeader` in a column (Board/): the cell (pinned at the left) holds a chevron in the person's colour, an `Avatar`, the name and the count; the first row's label holds the team names; its lane holds the summary (TIMELINE-25), muted, with the parts that are the user's move ("2 need you", "your #124 waits on Iris", "1 review for you") in amber. A click on the first row folds the section (and the chevron button: Enter, Space, the arrows). Folded it is 28 px: chevron, avatar, name and, at the right, the count on one line over both pinned columns; no team names; the summary and the OFF tabs stay.
- The rows are indented 24 px under a 2 px rail: the person's avatar colour, the accent for "You". The labels, the section headings and the tree lines follow the indent through `--gutter`.
- Loading: a grey bar instead of the summary and one grey row; no count, no "No work item". A person whose work could not be read is not drawn at all (the footer says so).
- Empty: the muted line "No work item in these iterations" in a 36 px row, and any section under it (a person chosen without work items still has a section).
- No runtime text elsewhere: names and summaries are drawn as text, never as markup.
- Weekends and team days off (`bandRuns`, `[from, to)` runs from `dayOffRuns`): the lane draws the axis' band (`--day-band`) over the opaque header background, under the stripes, OFF and summary; the header stays opaque to the rows scrolling under it.
- Days off (`off`): the header gets the stripes over those days behind the summary, with "OFF" as a small tab on the band's bottom edge (never a line of the band; its title "<name> · off We 4 – Th 5"); the rows get the board grid's hatch (`BoardGrid` `personDaysOff`, the pointer goes through), which folds away with them. "N days off" is a part of the summary, in the muted colour.
