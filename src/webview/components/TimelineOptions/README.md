# TimelineOptions

The view options of the Sprint timeline (014 story 4): `TimelineOptions` (also exported as `OptionsPanel`), a small panel of four switches, opened from the sliders button of the header.

## Props

`value` (`groupCompleted`, `eventsAlwaysVisible`, `showWeekends`); `onChange(name, value)`.

## Rules

- 360 px wide, a raised panel with a pop shadow; the parent places it under the header button. Padding 16; `FieldGroup size="sm"` (10 between options, 6 from switch to description). The title of each option is a 13 px label, its description 12 px muted.
- Each option is a switch (20 × 36 px): off is the track colour, on is the accent. Reading it never depends on colour alone: the thumb moves.
- The thumb slides only when motion is allowed.

## Behaviour

- Every switch is a button with `role="switch"` and `aria-checked`, named by its title; Space or Enter toggles it. Clicking the title toggles it too.
- Closing (Escape, the header button) and returning focus to that button belong to the page.
