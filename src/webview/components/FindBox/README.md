# FindBox

The search box of a board's header (042/FR-002, FR-003): text, the chain or item chip, the count, the arrows and the clear button in one 24 px frame, composed from `SearchField`, `SearchChip` and `SearchMatches`. One component for the three boards; it holds no state.

## Props

`value` (`Find.typed`), `onChange(text)`, `onClear()`, `onEscape()`, `onNext()`, `onPrevious()`; `inputRef?` (`Find.inputRef`); `result?` (`{count, position, undrawn}`, left out while the board is not searching); `focus?` (`Find.state.focus`: `{id, chain}`); `disabled?` (until the first plan).

## Rules

- Keys in the box: Down and Enter next, Up and Shift + Enter previous, Esc `onEscape`.
- The arrows show when there is a match to walk; the clear button when there is text or a chip.
- The count is "N matches", "n of N", "no match" (red) or "not shown on this board" (muted). Pass `result` only while searching, so there is none under 2 characters without a badge or chain.
- A polite live region says the count. It changes with `result`, after the text has settled, not at every letter.
- The chip is "Chain of #id", or "#id" for one item. Under 280 px of box the chain chip keeps its link icon and id.
- It grows to 360 px.
