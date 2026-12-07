# EditLockButton

The edit lock of the planners (032/FR-014), shared by the Release planner's and the Capacity planner's headers.

## Props

`locked`; `minutesLeft?` (minutes before it locks itself, while editing); `onLock(locked)`.

## Rules

Locked: an outlined tool button "Edit plan" with the lock glyph. Editing: the one filled button of the header, in the amber of a warning, "Editing · locks in N min" with the unlock glyph. The title says what each state means in words.
