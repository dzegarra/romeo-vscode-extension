# CapacityHeader

The header of the Capacity planner (035): title, the By team | By person switch, the warnings the board cannot show on its own, how capacity is counted and "Settings…".

## Props

`grouping`, `modeLabel?` (none: capacity is Off and the header offers "Choose how this project counts capacity…"), `unassigned?` (By person: "⚠ N unassigned · at the bottom"), `withoutSkill?` (By team: "⚠ N without skill"), `unmatchedRules?` (quiet "N skill rules match nothing"), `noVelocity?` (team names: quiet "No velocity yet"), `onGrouping`, `onSettings`.

## Rules

- Warnings in amber are only the two counts; the rest is quiet text. Off hides every warning and the mode.
- The mode label is given by the page, with the process's own level name for estimates; this component names no level.
