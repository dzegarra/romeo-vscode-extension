# CapacityApplyDialog

The confirmation of Apply members capacity (045 FR-013, FR-014, FR-016, board "Apply members capacity (045)"): the edits grouped by person (sorted by name; only the first is open, a chevron folds the others), each with its days off (merged across teams, scope "all teams" or the team names), then activities in planner order with a colour key, the team (TeamBadge) and its sprints as "old → new" ("not set", "removed"), then the non-blocking heads-up for days over or under the target (an info icon on the person header carries it too). Also what is left out and why, the progress, the result, and "All set" after a clean Apply. Nothing is written before Apply. The grouping is `applyGroups.ts`.

## Props

`state` (`reading`, `preview` = `ApplyPreview`, `writing`, `result` = `ApplyResult`, `saved` = a clean Apply with its count, `error`), `labels` (names and dates for the ids of the diffs, `activities` in planner order with colour), `targetNotes?` (person, team sprint, days, `over` or `under`: the note; Apply stays enabled), `onConfirm`, `onCancel`, `onRetry`, `onOpenChanges`, `onResolveConflict?` (a conflict in the result offers Take (theirs) or Keep (mine) for the next Apply). The host hosting it owns the messages.

## Behaviour

`role="dialog"`, 520 px like SyncDialog. Apply has the focus once the preview is shown; Escape, Cancel and a press on the overlay cancel. A long list scrolls inside the dialog. The result screen shows only when something was not written. After a clean Apply "All set" shows a Close (3) button that counts down and closes the dialog by itself (a press closes at once).
