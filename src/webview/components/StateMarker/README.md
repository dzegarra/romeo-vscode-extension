# StateMarker

The state: a ring that fills by category, in the state colour, with the state name.

## Props

`state: { name, category, color }`, `ringOnly`, `size`.

## Rules

The category decides the shape (dashed: not started; half: in progress; most: resolved; check: done; cross: removed); the process decides the colour and the name. `Unknown` (a state no longer in the process, 002/FR-005): dotted ring with a question mark, italic name, no colour; no rule treats it as open or closed.
