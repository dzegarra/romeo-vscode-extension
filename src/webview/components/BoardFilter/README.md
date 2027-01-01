# BoardFilter

The Filter button of a board's header and its panel (062/FR-001 to FR-008, FR-016 to FR-024), on `PopoverPanel`, `PickerRow`, `SearchField`, `TextField` and `Hint`. Presentational: the filters are the page's (`useFind`), the values come from `propertyValues`. No library has this list-then-values composition (baby-ui, shadcn, Spectrum UI).

## Props

`properties` (`{id, name, kind, state?}[]`, what the board offers, in order; `state` marks an added field), `filters`, `values(property)` (`PropertyValues`, asked only while a list or the tooltip shows it; pass the ticked keys to `propertyValues` so they stay at 0), `onChange(property, change)` (`Find.setFilter`), `onClear(property)`, `onClearAll()`, `more` (`{fields, onAdd(ref), onRemove(ref), onRetry}`: More filters… and its host; `fields` is undefined until answered), `lead?(property, key)` (type tile, state ring, person; badges draw their own), `view?` + `onViewChange?` (`"list"`, `"more"`, a property, or null: closed), `defaultView?`, `tipOpen?` (stories), `disabled?` (no work item yet).

## Rules

- The button is 112 px in every state; its number (filled blue) counts the filters applied, and its name is "Filter: 3 in use".
- The list: a property in use shows its values (two, then "+N") or range and × in place of the arrow; rows never move. "Clear all" on top, "More filters…" at the foot.
- A filter not applied (From after To, values being read or not read) says so in its row and is not counted.
- The button's tooltip, while the panel is closed: names in one column, values in the other, long ones wrapping in theirs.
- The panel stays open while ticking; Esc or a press outside closes it. After × the focus stays on the row; after "Clear all", on the first row.
- More than 10 values: a search box, and what was ticked when the list opened comes first.
- A number has From and To above its values; a date has From, To and "None". From after To is said and not applied.
- An added field has "Remove from the list" at the foot of its values.
- "Badges" (`id: "badges"`) keys are `FindBadge`s, drawn by `BadgeMark`.
