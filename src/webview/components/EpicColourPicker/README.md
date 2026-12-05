# EpicColourPicker

The colour square of an Epic (032 FR-017, PLANNER-40), a port of the old picker: a click opens the palette of `core/planner/colours.ts` and "Back to automatic". The choice is a user setting (`setEpicColour`).

## Props

`name` (for the label "Colour of <name>"), `hue`, `custom` (the user chose it), `light?`, `size?` (10 px), `open?` (stories), `onPick(colour | null)` (null: back to automatic).

## Rules

- The square is 10 px by default, the hue of the theme (`themedHue`); the palette is 8 swatches of 22 px in a raised popover with a pop shadow. The chosen one has a ring (only when `custom`). "Back to automatic" is disabled when the colour is automatic.
- The popover is drawn in place (no portal), so it takes the tokens of the page.

## Behaviour

Trigger named "Colour of <name>"; swatches are toggle buttons named by their hex; Escape closes and returns focus to the square.
