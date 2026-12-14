# ActivityBar

The per-sprint bar of an activity group's header in the Capacity planner (035/FR-013): what the work of an Activity needs against the hours of the people who have it. A thick `LoadMeter` split by category (done green, in progress blue, not started grey).

## Props

`model`: `activity`, `done`, `inProgress`, `notStarted`, `hours`, `unit?` (`h` default, `""` for estimates), `estimated?`, `hideNumbers?`.

## Rules

Only the number turns red when the open work is over `hours` (FR-004); an activity nobody has is a bar against 0h: red fill in an outlined track (`noRoom`). The hover names the activity, splits the categories and says how much is short. No baby-ui, shadcn or spectrum-ui component draws a split meter, so it reuses `LoadMeter`. Tokens only.
