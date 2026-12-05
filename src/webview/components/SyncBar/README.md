# SyncBar

The "Sync dates" bar of the Release planner (033 FR-004, port of the old SyncBar): Features and Epics whose Start and Target differ from the dates of their PBIs. Shown only while the plan is unlocked and `romeo-azdo.planner.dateFields` names a field; the page decides, it renders nothing for zero mismatches.

## Props

`features`, `epics` (counts), `items` (`SyncRow`: id, type, title, text "Start date – → Nov 11"), `progress?` (`{done, total}` while writing), `stopped?` (`{done, total}` after Cancel), `onSync`, `onCancel`. `SyncList` is shared with SyncDialog.

## Rules

- "3 Features and 1 Epic have dates that don't match their PBIs." with Show them (the list opens inside the bar) and Sync dates.
- Writing: "Writing 37 of 180…", a progress bar and Cancel, which stops after the current item.
- After Cancel the bar says "Cancelled after 37 of 180." and keeps the mismatches left.
