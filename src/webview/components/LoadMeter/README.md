# LoadMeter

Work against available days of a person or a pool in one sprint (035): a bar and "8/10d". Ported from the old project; it names no work item type.

## Props

`model`: `planned` (open days: what "over" looks at), `done?`, `inProgress?`, `capacity` (days off already out), `sprintCapacity?` (the scale: the days off are hatched after `capacity`), `estimated?` (no capacity data: the number is italic), `width?` (below `FULL_METER_WIDTH`, 112 px: only the days), `tip?`, `noRoom?` (an activity bar against 0: red outlined track), `neverOver?` (a guide, not a limit: never red), `unit?` (`d`, `h`, or none for estimates), `daysOff?` (hover text and the beach emoji). `size?`: `thin` (4 px bar, default, the board) or `thick` (7 px, the drawer).

## Rules

Done is green, in progress blue, not started grey; past the scale the parts share the whole bar. The number is red when `planned` is over `capacity`; grey when nothing is planned; no capacity takes any load as full. Capacity Off draws no meter at all (the caller leaves it out). Tokens only: both themes with no extra rule. `past?` (a past sprint, capacity not read: the bar is full by state, never over, and the number is only the total: "13", "52h").
