# SearchField

The one search field: frame, glass, input and clear button on baby-ui `input-group` (whose docs make search a composition; the kit's `search-input` has no slots). Every other search box is composed from it.

## Props

`label` (the name, and the placeholder by default); `value?`, `onValueChange?` (uncontrolled without `value`); `placeholder?` (a text, or a list of examples shown in turn; an empty list shows none); `compact?` (24 px for toolbars; default 32 px); `hideLabel?` (default true), `hint?`, `error?`, `disabled?`; `start?` (a slot in place of the glass, which gives way once the text has no room left); `end?` (a slot); `clear?` (`{label, shown, onClear}`: a composite's own ×, which takes no room while not shown); `inputRef?`, `fieldRef?` (the text's room, to measure); native input attributes.

## Parts

- `SearchMatches` (`end`): "N matches" / "n of N" / "no match" / "not shown on this board", or "N similar" / "n of N similar" with a tooltip, and the previous and next arrows while there is a match. `result?` (`{count, position, undrawn, similarTo?}`), `onNext?`, `onPrevious?` (left out: no arrows, for a search that filters a list). Keep it mounted: its live region says the count.

## Composed from it

- The Work tab: `SearchMatches` with no arrows, only for "no match" (the list shows the rest). The glossary: the plain compact field.
- `FilterBar` (the boards' headers): compact, with the funnel and the chips as `start`, `SearchMatches` with arrows as `end`, and a `clear` that ends the filters and the chain too.
- `PickerPopover`: the plain compact field.

## Rules

- A new search feature is a slot or a part here, or a composite; never another frame or input.
- With a list, each example stays 2 s, is erased and the next one is typed (32 ms a character) behind a blinking cursor, while the field is empty. It starts with the first example whole, and pauses while the page is hidden; with reduced motion, or one example, the first stays. The cursor hides while the field has the focus. Examples are `aria-hidden`: screen readers hear `label`. After Spectrum UI's `useTypewriter`, as baby-ui's Typing Text takes one text only.
- Examples are things to type, with no "Search" in front, taken from the user's own data, so they are real in every process. A kind the data lacks is left out, never made up.
- Esc empties the text and goes no further; with no text it reaches what holds the field (a popover closes). A composite that handles Esc prevents the default in `onKeyDown`.
- The clear button gives the focus back to the field. Its room is always kept, so the input does not change width; a `clear` of a composite takes room only while shown.
