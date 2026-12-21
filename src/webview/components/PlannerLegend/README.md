# PlannerLegend

What the colours, shades, arrows and badges of the Release planner mean (032 FR-017), a port of the old legend. A panel the page opens from the info button of the header; the parent places it.

## Props

`hues` (`{hue, name}` of the Epics drawn), `colourByEpic?` (default on), `light?` (the palette shows its darker hues, `themedHue`).

## Rules

- Five groups under mono captions: Colour (up to 8 hues, then "+ N more"), Shade (New dashed and light, Committed strong, Done faded; `PlanTone`), Arrows (earlier, same, late), Badges (`late`, `sprint`, `=`, from `core/planner/risks.ts`), Timeline (current sprint, projected, No sprint).
- The content of a `PopoverPanel` (`size="legend"`: `var(--sheet)` wide, the popover surface). The hues come from the data; every other colour is a token.
- The old legend's shade-by-risk, the other groupings and the Delivery Plan keys are left out (later specs).
- Nothing here moves.

## Behaviour

The panel (`PopoverPanel`) is named "Legend"; every sample is decoration (`aria-hidden`) and the text beside it carries the meaning. Closing and returning focus belong to the panel.
