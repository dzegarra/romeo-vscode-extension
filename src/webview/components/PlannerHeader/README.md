# PlannerHeader

The head of the Release planner (032 FR-002, FR-017), a faithful port of the old header: title, release menu, Capacity planner, Changes, the lock, compact rows, zoom, legend, Refresh and options.

## Props

`release` (name shown), `releasePath?` (the node chosen; none for a date range), `releases` (`{path, name}`); `loading?` (Refresh turns); `upToDate?` ("Up to date" before the board tools); `error?` (a danger line under the title, Retry calls `onRefresh`); `lock?` (`{locked, minutesLeft?}`; left out: no Edit plan); `changes?`, `logOpen?`; `density?` (`"normal" \| "compact"`, left out: no toggle) with `onDensity(value)`; slots `zoom?` (`BoardZoom`), `legend?` (`PlannerLegend` button) and `options?` (`PlannerOptions` button, last); `onChooseRelease()` (the page's choice: the button sends it at once and has no menu, the host's pick lists the releases and "Date range…"; left out: the menu below), `onRelease(path)`, `onDateRange()` (page sends `chooseRelease`), `onRefresh`, `onLock(locked)`, `onLog`, `onCapacityPlanner?` (left out: no Capacity planner button).

## Rules

- The menu lists the releases, a rule, then "Date range…"; the chosen one has a check. Teams | People and Suggestions of the old header are left for later specs.
- Editing is the only filled button: `--warning` fill, text black or white by the fill.
- Capacity planner is the first tool: its icon (the tab icon of the Capacity planner, glyph `capacity-planner`) and its name. The host opens it as a tab of its own in the active group.
- Changes shows only once something was written. It is the anchor (`logRef`) of the popover and is `expanded` while it is open.
- Tools are 24 px high; the row wraps when narrow.

## Behaviour

The tools are a toolbar; the menu is a Menu (components/Menu; checkbox rows, Escape closes). The lock button is `aria-pressed` while editing. The error line is an alert.
