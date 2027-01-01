# BoardFilter

The Filter button of a board's header and its panel (062/FR-001 to FR-008), on `PopoverPanel`, `PickerRow`, `SearchField` and `TextField`. Presentational: the filters are the page's (`useFind`), the values come from `propertyValues`. No library has this list-then-values composition (baby-ui, shadcn, Spectrum UI).

## Props

`properties` (`{id, name, kind}[]`, what the board offers, in order), `filters`, `values(property)` (`PropertyValues`, asked only while that list is open; pass the ticked keys to `propertyValues` so they stay at 0), `onChange(property, change)` (`Find.setFilter`), `onClear(property)` (`Find.clearFilter`), `lead?(property, key)` (type tile, state ring, person; badges draw their own), `view?` + `onViewChange?` (`"list"`, a property, or null: closed; for a page whose chips open a property), `defaultView?`, `disabled?` (no work item yet), `ref?` (the button, for `FilterChips`).

## Rules

- The button is 112 px in every state; its number is the properties in use, and its name "Filter: 3 in use".
- The panel stays open while ticking; Esc or a press outside closes it.
- A property row shows how many values are ticked ("None" counts) and its range written out.
- More than 10 values: a search box, and what was ticked when the list opened comes first.
- A number has From and To above its values; From after To is said and not applied.
- "Badges" (`id: "badges"`) keys are `FindBadge`s, drawn by `BadgeMark`.
- Not yet: "More fields…", added fields and the date range.
