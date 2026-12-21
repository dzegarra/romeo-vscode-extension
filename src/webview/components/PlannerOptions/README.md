# PlannerOptions

The options of the Release planner (032 FR-006, FR-017): a panel opened from the sliders button of the header. Same look as TimelineOptions, with Levels on top.

## Props

`levels` (`Levels` of `plannerProtocol`: the portfolio levels, highest first), `value` (`levels: {cardId, groupId}`, `colourByEpic`, `hideTitlePrefixes`, `refreshOnReturn`, `genericLinks`), `onChange(option)` (one `PlannerOption`; the page sends it as `setOptions`).

## Rules

- The content of a `PopoverPanel` (`size="options"`: `var(--overlay)` wide, the popover surface); the page hangs it under the header button. Padding 24 and the default `FieldGroup`, as in CapacitySettings (28 between fields, 16 inside the Levels group, 8 inside a field).
- Levels: "Cards" picks any portfolio level, "Grouped in" one of the levels above it or None. Changing the card level keeps the group level while it is still above, else takes the one just above. With one portfolio level (Basic) both are disabled and a note says so.
- Three switches (20 x 36 px): Colours by Epic, Hide title prefixes, Refresh on return. The thumb moves, so reading it never depends on colour.
- The old panel's colour-by, shade-by, show checks, capacity and read-only settings are left out (later specs).

## Behaviour

The panel (`PopoverPanel`) is named "View options"; each switch is a `role="switch"` named by its title (Space or Enter toggles; the title toggles it too); the two level pickers are native selects. Closing and returning focus belong to the panel.
