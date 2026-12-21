# TimelineOptions

The view options of the Sprint timeline (014 story 4): `TimelineOptions` (also exported as `OptionsPanel`), a small panel of four switches, opened from the sliders button of the header.

## Props

`value` (`groupCompleted`, `eventsAlwaysVisible`, `showWeekends`); `onChange(name, value)`.

## Rules

- The content of a `PopoverPanel` (`size="options"`: `var(--overlay)` wide, the popover surface); the page hangs it under the header button. Padding 24 and the default `FieldGroup`, as in CapacitySettings (28 between options, 8 from switch to description). The title of each option is a 13 px label, its description 12 px muted.
- Each option is a switch (20 × 36 px): off is the track colour, on is the accent. Reading it never depends on colour alone: the thumb moves.
- The thumb slides only when motion is allowed.

## Behaviour

- Every switch is a button with `role="switch"` and `aria-checked`, named by its title; Space or Enter toggles it. Clicking the title toggles it too.
- The panel is named "View options" by its `PopoverPanel`; Escape, a click outside and the header button close it, and the focus returns to the button (`PopoverPanel`).
