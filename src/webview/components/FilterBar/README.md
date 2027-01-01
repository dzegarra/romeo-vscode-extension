# FilterBar

The one field of a board's header that filters it (062/FR-001, FR-016 to FR-018, FR-024), composed from `SearchField`; `FilterList` (on `PopoverPanel`, `PickerRow`, `SearchField`, `TextField`) hangs under it. No library has this composition (baby-ui, shadcn, Spectrum UI). Presentational: the text, filters and chain are the page's (`useFind`), the values come from `propertyValues`.

## Props

The search: `value`, `onChange(text)`, `onClear()` (×: `Find.clear`), `onEscape()` (`Find.escape`), `onNext()`, `onPrevious()`, `inputRef?`, `result?` (`SearchResult`; left out while nothing is searched or filtered), `focus?` (the chain chip), `examples?` (what to type, from the board's own work items), `disabled?` (no work item yet).

The filters: `properties`, `filters`, `values(property)`, `onFilterChange(property, change)` (`Find.setFilter`), `onFilterClear(property)` (`Find.clearFilter`), `more`, `lead?(property, key)`, `view?` + `onViewChange?` (`"list"`, `"more"`, a property, or null: closed), `tipOpen?` (stories).

## Rules

- 24 px high, fills its place up to 480 px and never changes width. In order: funnel, chain chip, what is filtered, text, matches, ×.
- Empty it reads "Filter by id, title, person…" and then `examples` in turn (`RotatingPlaceholder`, as in `SearchField`); with a chain or a filter, only "Id, title…".
- What is filtered: one property "Type: Bug" (two values at most, then "+N"; badges as badges), two "Type, Tags"; three or more, or less than 80 px left for the text, a funnel and their number. A filter not applied is not in it.
- The matches take 120 px: the count right-aligned and two arrows; 152 px for similar matches ("3 similar", "1 of 3 similar", with a tooltip that says nothing has the words typed); "no match" (red) and "not shown on this board" (muted) are centred, without arrows.
- × shows while there is text, a filter or a chain, and ends them together.
- The list has no "Clear all": a property in use shows its values (two, then "+N") or range and × in place of the arrow; rows never move; "More filters…" at the foot. A filter not applied (From after To, values being read or not read) says so in its row.
- More than 10 values: a search box, and what was ticked when the list opened comes first.
- A number has From and To above its values; a date has From, To and "None". From after To is said and not applied.
- A property's values have "Clear" in their header; an added field has "Remove from the list" at their foot.
- "Badges" keys are `FindBadge`s, drawn by `BadgeMark`, in the bar, the rows and the tooltip.
- The chain and what is filtered are 18 px chips as the board draws them, not the 20 px `Chip`.

## Behaviour

The funnel toggles the list; a click on what is filtered, or Alt + Down in the text, opens it. It stays open while ticking; Esc, a press outside and typing close it. Enter and Shift + Enter in the text close it and walk the matches; Up and Down walk while it is closed and move through the properties while it is open. Esc goes one step at a time (the list, the text, the chain) and never removes a filter. After a property's × the focus stays on its row; after the bar's, it goes to the text. The tooltip of what is filtered, while the list is closed, has a line per property with all its values, names and values each wrapping in its column.
