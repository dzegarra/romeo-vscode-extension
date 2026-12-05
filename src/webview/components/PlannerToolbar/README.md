# PlannerToolbar

The row under the release strip (032 FR-005, FR-017), a port of the old toolbar with the zoom and the position controls that sat in the old axis corner.

## Props

`epics` (every group folded, unfolded or mixed: `folded`, `unfolded` or `mixed`), `density` (`compact` or `comfortable`), `groupName?` (the process's plural name of the group level, the label of the first radio group), `step` (an index of `ZOOM_STEPS` in `core/planner/geometry.ts`: 30, 40, 60, 80, 120, 160, 200, 240 px per week), `todayHidden?`, `loading?`; `onEpics`, `onDensity`, `onZoom(step)`, `onToday`, `onMove("back" | "forward")`.

## Rules

- Left: groups Folded | Unfolded and Rows Compact | Comfortable (radio groups; "mixed" turns neither on). Right: ← and → (one sprint of the first cadence), "‹ Today" only while today is out of view, then zoom out, zoom in and the pixels per week drawn.
- Zoom out is disabled at 30 px, zoom in at 240 px. Below 80 px (`isEagle`) the tooltip of the value says cards show only their titles.
- Loading disables the zoom and the moves.

## Behaviour

A toolbar; every control is a real button with a name. The value is a polite live region.
