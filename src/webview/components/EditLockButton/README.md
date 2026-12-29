# EditLockButton

The edit lock of the planners (032/FR-014, 059/FR-003), shared by the Release planner's and the Capacity planner's headers.

## Props

`locked`; `onLock(locked)`. The countdown is in the footer.

## Rules

Locked: `secondary` compact, lock glyph, "Edit plan". Editing: `warning` compact, check glyph, "Done". It is one button, so focus stays on it, and both faces are stacked in one cell, so the width is the longer label's. The hidden face is `aria-hidden`. A change of mode is said by a `status` region.

## Motion

On a change of mode the two faces and the amber fill crossfade (`--duration-base`, `--ease-ui-out`) and the glyph scales from 0.8; nothing else moves (059/FR-017). CSS transitions, so a quick second press turns back from where it is. Reduced motion: instant.
