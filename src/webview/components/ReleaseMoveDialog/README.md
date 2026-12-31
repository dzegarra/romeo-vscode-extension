# ReleaseMoveDialog

"Move to another release…" (041/FR-002, FR-010, FR-012), over `Modal` (640 px), `TargetPicker` and `PartRow`. Its frame (`ReleaseDialog.tsx`) is shared with `SplitDialog`. A port of the old `ReleaseMoveDialog`.

## Props

`data` (`ReleaseDialogData`), `parts?` (the host's answer about a target), `checking?`, `error?`, `typeOf(name)`, `onTarget(path)`, `onConfirm(choices, signature)`, `onRetry()`, `onCancel()`, `defaultTarget?`. Mount it with a new `key` per item: it keeps the target and the choices, also when the plan changed on confirm.

## Behaviour

- `planRelease` runs on every change. No target: "Move" is off. A target whose items are being read: skeleton. Then the parts, "What happens" and "Writes N items · one group in Changes".
- Nothing to move, known on open: only "Close", no target asked.
- After "Move": "Checking the items again…" until the host closes it, sends the new plan (amber notice) or says why not.
- Items that cannot be read block, with "Try again"; so does a target that cannot be read.
- The backdrop does not close it; Escape, "Cancel" and "Close" call `onCancel`. The focus goes back where it was.
