# CapacityApplyDialog

The confirmation of Apply members capacity (045 FR-013, FR-014, board "Apply members capacity (045)"): the exact edits as lines ("Juan · Team A · Sprint 1: Development 3 → 3.5", days off added or removed), a non-blocking note of days over or under the target, what is left out and why (no dates, projected, no permission, days off beyond the last sprint), then the progress and the result. Nothing is written before Apply.

## Props

`state` (`reading`, `preview` = `ApplyPreview`, `writing`, `result` = `ApplyResult`, `error`), `labels` (names and dates for the ids of the diffs), `targetNotes?` (person, team sprint, days, `over` or `under`: the note; Apply stays enabled), `onConfirm`, `onCancel`, `onRetry`, `onOpenChanges`, `onResolveConflict?` (a conflict in the result offers Take (theirs) or Keep (mine) for the next Apply). The host hosting it owns the messages.

## Behaviour

`role="dialog"`, 520 px like SyncDialog. Apply has the focus once the preview is shown; Escape, Cancel and a press on the overlay cancel. A long list scrolls inside the dialog.
