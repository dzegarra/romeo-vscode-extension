# SprintDialog

The dialog of the sprints to create in a cadence (040/FR-001 to FR-009), over `Modal`, `DateField`, `TextField` and `TeamBadge`. A port of the old `SprintDialog`.

## Props

`data` (`SprintDialogData`), `releasePath?` (an iteration under another parent says "In …"), `moving?` (with `data.forMove`, what the move is about), `error?` (what the host refused; shown in the footer), `onCreate(drafts)` (the shown drafts as typed), `onCancel`. Mount it with a new `key` per dialog: it keeps what is typed.

## Behaviour

- Per sprint: heading and working days, start and end with their weekday (amber when not the usual one), warnings, then per iteration its team badges and its name. "x" leaves out the last added sprint, never below `data.min`; "Next sprint" adds the following one while there is one.
- The checks (`checkSprints`) run on each change. A block shows at its field and turns "Create" off; the footer counts them. An empty name shows a muted hint until its field is left.
- "Create" does not close it: the host does, or answers an error. Escape, the backdrop and "Cancel" call `onCancel`.
- Focus: the first empty name, else "Create". Only the sprints scroll.
