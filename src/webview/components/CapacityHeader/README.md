# CapacityHeader

The header of the Capacity planner (035): title, the By team | By person switch, the warnings the board cannot show on its own, the people filter, Refresh, how capacity is counted and the Capacity settings button.

## Props

`grouping`, `modeLabel?` (none: capacity is Off and the header offers "Choose how this project counts capacity…"), `unassigned?` (By person: "⚠ N unassigned · at the bottom"), `withoutActivity?` (By team: "⚠ N without activity"), `unmatchedRules?` (quiet "N activity rules match nothing"), `noVelocity?` (team names: quiet "No velocity yet"), `onGrouping`, `onSettings`, `lock?`, `onLock?`; the people filter: `people?` (a `PeoplePicker` model with no teams: every person the board knows, `chosen` = shown, `count` = shown), `peopleOpen?`, `onPeopleOpen?`, `onTogglePerson?`, `onShowEveryone?`; Refresh: `loading?` (the plan or the capacity is being read), `upToDate?`, `onRefresh?`.

## Rules

- Warnings in amber are only the two counts; the rest is quiet text. Off hides every warning and the mode.
- The mode label is given by the page, with the process's own level name for estimates; this component names no level.
- The people filter is the Whole team control (`PeoplePicker`, no Teams section): ticked = shown. Clear reads "Show everyone" and is off while nobody is hidden. A tick saves at once (the page sends `hiddenPeople`).
- Refresh is `RefreshButton`: it turns while `loading`; "Up to date" shows when `upToDate` and not loading.
- The Capacity settings button is an icon button (`sliders`) with the mode label before it, in every view (Members capacity too, before Save changes); Off shows the "Choose how this project counts capacity…" prompt instead (not in Members capacity, which says "Capacity is Off").
- Members capacity (045): Discard edits, Apply…; "⚠ N items assigned outside" (`assignedOutside`) shows in every view. `pendingApply` draws "Unapplied capacity edits · Apply…" in By team and By person.
