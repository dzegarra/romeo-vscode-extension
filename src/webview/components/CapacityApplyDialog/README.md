# CapacityApplyDialog

The confirmation of Apply members capacity (045 FR-011, board `capacity-apply`): what changes per team sprint and person (activity old to new, days off added or removed), what is left out and why (no dates, projected, no permission, days off beyond the last sprint), then the progress and the result. Nothing is written before Apply.

## Props

`state` (`reading`, `preview` = `ApplyPreview`, `writing`, `result` = `ApplyResult`, `error`), `labels` (names and dates for the ids of the diffs), `note` (what the demand was by), `onConfirm`, `onCancel`, `onRetry`, `onOpenChanges`. The host hosting it owns the messages.

## Behaviour

`role="dialog"`, 520 px like SyncDialog. Apply has the focus once the preview is shown; Escape, Cancel and a press on the overlay cancel. A long list scrolls inside the dialog.
