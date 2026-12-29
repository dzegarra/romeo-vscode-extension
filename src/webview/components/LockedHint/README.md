# LockedHint

The hint of a drag on a locked planner (059 FR-011), on baby-ui's Popover anchored on a point.

## Props

`point` (viewport `{x, y}` of the pointer, or `null`; a new object restarts the time), `open`, `onEdit()` ("Edit plan"), `onClose()` (Escape, press outside, time up), `duration` (ms, default 4000; `Infinity` in stories).

## Rules

- "The plan is locked" and "Edit plan", as wide as its line, under the point and flipping or shifting to stay inside the panel.
- Closes on Escape, a press outside, or after 4 s; the time stops while it is hovered or holds the focus.
- Takes no focus; a `status` live region announces it.
- A change of lock closing it is the caller's job: `onEdit` does not close it.
