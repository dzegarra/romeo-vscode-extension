# Spinner

The one loading spinner, a thin wrapper over baby-ui `spinner` (`components/ui/spinner`, installed untouched), 057 T034. No CSS module.

## Props

`size?` (14, the default, beside 13 px text; 12 beside 12 px text and on cards), `label?` (what is loading; without it the spinner is `aria-hidden`, for a place whose text already says it), `onFill?` (on a filled button it takes the button's text colour).

## Rules

- Blue (`link`), 850 ms a turn; 2 s with reduced motion.
- A busy `Button` draws its own; `RefreshButton` turns its own glyph.
