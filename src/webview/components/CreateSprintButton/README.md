# CreateSprintButton

The button on every projected sprint in the Release planner's axis, while editing (040/FR-001). `CreateSprintButton` is the `content` of a `BoardAxis` cell (`cellAction`, see `planner/sprintCells.tsx`): it covers the whole cell and draws nothing. `CreateSprintMark` is the cell's `mark`: the "+" beside the name.

## Props

`CreateSprintButton`: `label` (the sprint's name; empty: "Create the next sprint…"), `onClick?`. `CreateSprintMark`: `opening?` (the dialog is being read: a spinner in place of "+").

## Rules

At rest the cell looks like any projected sprint. On hover and focus its name stays, the dates give way to "+", and the bracket takes the link colour; the background does not change. In a narrow cell the name is cut to leave room for "+". The accessible name is "Create Sprint 8…"; the cell's tooltip (`sprintActionTitle`) adds the dates and teams.
