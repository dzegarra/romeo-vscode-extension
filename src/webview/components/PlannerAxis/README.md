# PlannerAxis

The top of the Release planner board (032 T016): one header row per cadence and the thin date row. Reference: the approved board "Release planner axis". A port of the old `PlannerAxis` headers over 014's stacked brackets; the zoom buttons and the corner moved to `PlannerToolbar`.

## Props

`cadences` (`core/planner/cadences.ts`), `releaseStart`, `releaseEnd`, `pxPerWeek`, `today?`, `colours?` (palette index by team name), `summary?` ("4 teams", left of the date row), `badgesEnd?` (the badges at the right of the label column, next to the sprint names; the Members capacity view; the Release planner keeps them at the left), `cadenceText?`, `clearToday?`, `exactEnds?`. Also exports `NowLine` (`x`, `overCards?`: above the cards, for the lanes), `rangeText`, `shortName`.

## Rules

- Rows: one per cadence, the first planner team's first; the label column holds its teams as `TeamBadge`. Each sprint is a header with its name, dates and a bracket; a sprint runs to the day before the next starts (over a weekend, to Monday). A hole between two sprints is a dashed "No sprint" slot.
- Current: the name in `--link`, a 2 px bracket, a tinted header. Projected: a dashed bracket and hatching.
- Date row: months (year on the first and on January), the day of each Monday, today's date in amber and the 2 px `NowLine`. The line crosses the date row and the lanes, not the header rows (the board draws the lane part with `NowLine`). The chip and the line pass under the pinned label column when scrolled there. No weekend bands.
- Eagle view (below 80 px a week, `isEagle`): "S41" and the end day; months only.
- Positions come from `geometry.ts` (`dayX`); they are the runtime values set inline. The parent places the axis in its sticky strip; the label column is `LABEL_W` wide.

## Behaviour

Static. Each header has a native tooltip: name, dates, working days, or "projected".
