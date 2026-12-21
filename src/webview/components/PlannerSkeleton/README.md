# PlannerSkeleton

Grey lanes (`Skeleton` blocks) where the Release planner board will be (032 T018), a port of the old `PlannerSkeleton`: four lanes, each with the two lines of its label and one row of bars.

## Props

`label?` (the accessible name, "Loading the release").

## Rules

- `aria-busy`, with the label. The sweep stops under `prefers-reduced-motion`.
- The blocks are the shared `Skeleton` (057 T034).
- Lanes and bars are fixed (percent of the days area), so they never touch. Tokens only: both themes.
