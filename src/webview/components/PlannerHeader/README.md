# PlannerHeader

The head of the Release planner (032 FR-002, FR-017), a faithful port of the old header: title and release menu, "Up to date", compact rows, zoom, legend, Refresh and options, then Capacity planner, Changes, the dates button and the lock (059 FR-006).

## Props

`release` (name shown), `releasePath?` (the node chosen; none for a date range), `releases` (`{path, name}`); `loading?` (Refresh turns); `upToDate?` ("Up to date" before the view tools; its room is kept when not said); `error?` (a danger line under the title, Retry calls `onRefresh`); `lock?` (`{locked}`; left out: no Edit plan); `changes?`, `logOpen?`; `density?` (`"normal" \| "compact"`, left out: no toggle) with `onDensity(value)`; slots `zoom?` (`BoardZoom`), `dates?` (`SyncDates`, just before the lock), `legend?` (`PlannerLegend` button) and `options?` (`PlannerOptions` button, last); `search?` (`FindBox` and `BoardFilter`, in that order); `onChooseRelease()` (the page's choice: the button sends it at once and has no menu, the host's pick lists the releases and "Date range…"; left out: the menu below), `onRelease(path)`, `onDateRange()` (page sends `chooseRelease`), `onRefresh`, `onLock(locked)`, `onLog`, `onCapacityPlanner?` (left out: no Capacity planner button).

## Rules

- The menu lists the releases, a rule, then "Date range…"; the chosen one has a check. Teams | People and Suggestions of the old header are left for later specs.
- The lock is `EditLockButton`.
- Two rows at 700 px: title, release and view tools; Capacity planner and Changes at the left, dates and lock at the right. From 1140 px of header (a 1180 px panel) one row, in the same order, by a container query. The number of rows depends only on the width, and row heights are fixed. The DOM order is the order seen; the lock is last.
- A release name that does not fit ends in an ellipsis; its tooltip has all of it.
- With `search` (042), it sits in the second row between the planner tools and the dates, the box as narrow as about 250 px at 700 px. In two rows Capacity planner and Changes are icon buttons (a `history` glyph and the count for Changes), their words kept as accessible names and in the tooltips; one row starts at 1530 px of header, with the words, instead of 1140 px. Without `search` nothing changes.
- Capacity planner is first in the second row: its icon (the tab icon of the Capacity planner, glyph `capacity-planner`) and its name. The host opens it as a tab of its own in the active group.
- Changes shows only once something was written. It is the anchor (`logRef`) of the popover and is `expanded` while it is open.
- Tools are 24 px high.

## Behaviour

There are two toolbars, "View tools" and "Planner tools" (Capacity planner and Changes); the menu is a Menu (components/Menu; checkbox rows, Escape closes). The error line is an alert.
