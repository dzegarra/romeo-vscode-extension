# FilterChip

One value of a filter of the Work tab: a type, a state category or a pull request status (010 story 4).

## Props

`label`; `hidden`; `color?` (a type's process colour); `focused?`; `onToggle`.

## Rules

- Shown: a filled pill, with the type's colour swatch for a type.
- Hidden: transparent, dashed border, struck-through label and an eye-off glyph, so hidden reads without colour (FR-015).
- Labels are the process's type names and the category labels of 004 ("Not started", "In progress"…), never state names (FR-020).

## Behaviour

- A toggle button (`aria-pressed`, pressed = shown). Its name says the value and whether it is shown or hidden: "Bug, hidden" (FR-014).
- Enter or Space toggles it; it keeps the focus.
