# FilterChip

One value of a filter of the Work tab: a type, state, PR status, priority, waiting or duplicates value (010 story 4, 019).

## Props

`label`; `hidden`; `color?` (a process colour or a colour token); `marker?` (dot, swatch, hollow, glyph or node); `count?`; `focused?`; `onToggle`.

## Rules

- Shown: a pill tinted with its colour, border at 60 %, its marker and count (019 FR-013).
- Hidden: transparent, dashed border, struck-through label and an eye-off glyph, so hidden reads without colour (FR-015).
- Labels are the process's own type and state names, never typed in code.

## Behaviour

- A toggle button (`aria-pressed`, pressed = shown). Its name says the value and whether it is shown or hidden: "Bug, hidden" (FR-014).
- Enter or Space toggles it; it keeps the focus.

## Built on

A thin wrapper over `Badge` (baby-ui slug `badge`, via `Chip`): a toggle Chip. No CSS module.
