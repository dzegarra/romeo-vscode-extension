# SplitDialog

"Split into another release…" (041/FR-006 to FR-012). A port of the old `SplitDialog`, in the frame of `ReleaseMoveDialog` (`ReleaseDialog`: target picker, part rows, reads, errors and footer).

## Props

Those of `ReleaseMoveDialog`, plus `defaultTicked?`. Mount it with a new `key` per item: it keeps the target, the ticks and the choices, also when the plan changed on confirm.

## Behaviour

- No target: "Split" is off and only the picker shows. With one: the PBIs and Bugs (none ticked; those that cannot go are off, with the reason), the parts, the result in both releases, then the red, unknown-order and date lines.
- Nothing ticked: "Split" is off and the footer says "Tick what goes to …". Then "Creates N items, moves …" with the process's level names.
- An item that is joined counts only what it gets: "2 PBIs more than now".
- Nothing to split, known on open: only "Close". Read errors, "the items changed" and the close rules are those of `ReleaseMoveDialog`.
