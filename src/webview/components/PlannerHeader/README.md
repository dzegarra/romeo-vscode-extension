# PlannerHeader

The head of the Release planner (032 FR-002, FR-017), a faithful port of the old header: title, release menu, Changes, the lock, legend, Refresh and options.

## Props

`release` (name shown), `releasePath?` (the node chosen; none for a date range), `releases` (`{path, name}`); `loading?` (Refresh turns); `upToDate?` ("Up to date" beside Refresh); `error?` (a danger line under the title, Retry calls `onRefresh`); `lock?` (`{locked, minutesLeft?}`; left out: no Edit plan); `changes?`, `logOpen?`; slots `legend?` (`PlannerLegend` button) and `options?` (`PlannerOptions` button, last); `onChooseRelease()` (the page's choice: the button sends it at once and has no menu, the host's pick lists the releases and "Date range…"; left out: the menu below), `onRelease(path)`, `onDateRange()` (page sends `chooseRelease`), `onRefresh`, `onLock(locked)`, `onLog`.

## Rules

- The menu lists the releases, a rule, then "Date range…"; the chosen one has a check. Teams | People and Suggestions of the old header are left for later specs.
- Editing is the only filled button: `--warning` fill, text black or white by the fill.
- Changes shows only once something was written.
- Tools are 24 px high; the row wraps when narrow.

## Behaviour

The tools are a toolbar; the menu is a listbox (Escape closes, focus goes to the first entry). The lock button is `aria-pressed` while editing. The error line is an alert.
