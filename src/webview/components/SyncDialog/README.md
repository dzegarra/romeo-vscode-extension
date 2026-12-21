# SyncDialog

The confirmation of Sync dates (033 FR-004, port of the old SyncDialog): every item and old to new, "Writes N items". Nothing is written before Sync dates.

## Props

`items` (`SyncRow`), `changed?` (the host planned again and the list is not the one the person saw: a line asks to check it again), `onConfirm`, `onCancel`.

## Behaviour

`role="dialog"`, named by the title. Sync dates has the focus on opening; Escape, Cancel and a press on the backdrop cancel, once each. It is a `Modal`: the title and the footer stay, the note and the list scroll.
