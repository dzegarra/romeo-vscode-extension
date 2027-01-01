# Chip

A value you can toggle, open or remove: a legend filter, a chosen sprint or team. Built on the baby-ui `badge` (`components/ui/badge`) with a baby-ui `button` (ghost, icon-xs) for the x.

## Props

`label`; `count?`; `color?` (the chip's colour: `#rrggbb` or a token); `dot?`; `lead?`; `trail?` (after the label: the badges of a filter chip); `off?` (a toggle that is off: dashed, struck label, hollow dot); `onClick?` (the whole chip is one button; `pressed?` for a toggle); `onRemove?` + `removeLabel?`; `disabled?`; `focused?`; `title?` (the tooltip; the label by default); `aria-label?`.

## Rules

20 px high, radius-full, fill and edge from the chip's colour. Hover steps the fill and edge; disabled is 45 % opacity with no pointer. Without `onClick` and `onRemove` use a `Badge`.
