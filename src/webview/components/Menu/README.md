# Menu

An action menu over baby-ui `dropdown-menu` (`components/ui/dropdown-menu`, installed untouched), 057 FR-004, board "Catalogue · Menus and tabs". One menu replaces the hand-made ones (ActionBar, PlannerHeader release, TeamLinksMenu, DetailsTaskRow states).

## Props

`Menu`: `trigger` (a `Button`), `compact?`, `align?` (`start` | `end`), `open?` / `defaultOpen?` / `onOpenChange?`, `label?`, `children`.
`MenuItem`: `icon?` (a glyph name) or `lead?`, `end?` (a muted mark after the text), `destructive?`, `disabled?`, `state?`, `title?`, `testId?`, `onSelect?`.
`MenuCheckItem`: `checked`, `disabled?`, `state?`, `title?`, `testId?`, `onSelect?`. `MenuLabel`, `MenuSeparator`.

## Rules

Rows follow the trigger: 30 px under an `sm` 32 px trigger, 28 px (`compact`) under an `xs` 24 px one; in the 300 px sidebar every menu is compact. No edge: depth from the shadow. A checked row shows the kit's check at the start (all rows of that menu are inset). Only a row that reports a state ("Checked out", a task's current state) also takes the accent-soft fill (`state`); plain choices get the check only. Destructive rows are coloured where they stand. Disabled rows stay visible at 50 % and the arrow keys skip them. Long text ends in an ellipsis.
