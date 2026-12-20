# CoverageBadge

The share of lines covered by a CI run, "82%".

## Props

`percent?` (0 to 100; absent: not known, a dash), `level?` (`neutral` | `low` | `fair` | `good` | `excellent` | `unknown`; given by the card from the user's `romeo-azdo.coverage.*` thresholds, see `core/cards/coverage.ts`; default neutral), `tip?`, `labelled?` ("Coverage" before the figure), `strong?`.

## Rules

The percent is rounded down (94.8% is not "95%") and takes the colour of its level: red, amber, green, gold; neutral (no thresholds set) keeps the text colour. No change since another run. Drawn only when the run published coverage.

## Built on

A thin wrapper over `Badge` (baby-ui slug `badge`, `components/ui/badge`): ghost, the tone by level. No CSS module.
