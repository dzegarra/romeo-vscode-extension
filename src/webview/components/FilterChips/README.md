# FilterChips

The chip row of a board's header (062/FR-016 to FR-018, FR-024): one `Chip` per property in use, then "Clear all". Draws nothing while nothing is filtered. The header gives it its side padding.

## Props

`properties`, `filters` and `values` (as given to `BoardFilter`), `onOpen(property)` (the chip's text: open that property), `onRemove(property)` (`Find.clearFilter`), `onClearAll()` (`Find.clearFilters`), `filterButton` (the ref of `BoardFilter`).

## Rules

- A chip reads `chipText`; its tooltip and accessible name have every value. It is 344 px at most. The row wraps.
- Ticked badges show as badges, two at most, then "+N".
- After ×, the focus goes to the next chip, or to the Filter button; after "Clear all", to the button.
