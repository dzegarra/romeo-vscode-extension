# StructureMark

The mark of one team on one row of the structure matrix (049).

## Props

`kinds` (the row's `MarkKind`s for the team), `label` (accessible name), `end?` (last cell of a rail).

## Rules

- Filled pill: the team chose the node (follows the sprint, owns the area). Solid with "Current": its current sprint (always also followed). Dashed pill on a rail: covered through a parent owned with sub-areas; the rail leaves the owner's pill and stops at the last sub-area.
- Layers = backlog iteration, inbox = default (where new items go): inside the pill, or alone.
- The colour is the column's `--tc`; without it the accent. Never uppercased.
- Each mark is an image with an accessible name in words.
