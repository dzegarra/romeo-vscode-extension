# PlannerCells

The backdrop of a lane of the Release planner (032, T017): the sprints of the lane's own team behind its cards. It fills the days area of the lane (`position: absolute; inset: 0`) and ignores the pointer.

## Props

`sprints` (`CadenceSprint[]`, the lane's cadence, projected ones marked), `releaseStart` (the day at x = 0), `pxPerWeek`, `today?`.

## Rules

- A 1 px hairline where each sprint starts (none at x = 0). Slots and gaps come from `core/planner/slots.ts` (shared with the axis): a sprint runs over the days off after its finish to the next Monday, never past the next start; the days from there to the next start are a gap (no weekend bands).
- The sprint that holds today has a tinted band with `--link` edges.
- Projected sprints are hatched.
- A gap has dashed edges and "No sprint" at the foot; under 64 px it shows no text.
- x comes from `core/planner/geometry.ts` (`dayX`). Today's line belongs to the axis (`NowLine`).
