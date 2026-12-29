# SyncDates

The header button "N dates to sync" of the Release planner and its popover (033 FR-004, 059 FR-007): Features and Epics whose Start and Target differ from the dates of their PBIs. The page shows it only while the plan is unlocked and `romeo-azdo.planner.dateFields` names a field; it renders nothing with no dates and no write.

## Props

`items` (`SyncRow`: id, type, title, text "Start date – → Nov 11"), `progress?` (`{done, total}` while writing), `stopped?` (`{done, total}` after Cancel), `onSync`, `onCancel`. `SyncList` (the rows) is shared with SyncDialog.

## Rules

- The popover (`PopoverPanel`) says "2 Features and 1 Epic have dates that don't match their PBIs", lists old and new dates and has "Sync dates", which closes it for the page's confirmation.
- Writing: the popover opens with "Writing 37 of 180…", a progress bar and Cancel, which stops after the current item. The button stays until the write ends.
- After Cancel the popover says "Cancelled after 37 of 180." above the mismatches left.
