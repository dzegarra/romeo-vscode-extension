# CoverageBadge

The share of lines covered by a CI run, "82%".

## Props

`percent?` (0 to 100; absent: not known, a dash), `level?` (`low` | `fair` | `good` | `excellent` | `unknown`; by default read from the percent: under 60, 80, 95), `tip?`, `labelled?` ("Coverage" before the figure), `strong?`.

## Rules

The percent is rounded down (94.8% is not "95%") and takes the colour of its level: red, amber, green, gold. No change since another run. Drawn only when the run published coverage.
