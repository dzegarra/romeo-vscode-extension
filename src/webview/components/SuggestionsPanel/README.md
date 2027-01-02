# SuggestionsPanel

The Suggestions of the Release planner (043 FR-011): a sidebar of 380 px beside the board, as high as its slot.

## Props

`list` (`SuggestionList` of `core/planner/suggestions`), `kind?` (the chip on; none: All), `only?` (keys of a pin's light bulb), `selected?` (`{ key, option, lines?, refusal?, changed?, loads?, applying? }`, passed to its `SuggestionCard`), `applied?` (`{ suggestion, option, at }`), `locked?`, `onKind(kind?)`, `onShowAll`, `onSelect(key, option)`, `onApply(key, option)`, `onSecondary(key)`, `onDismiss(key, verdict)`, `onRetry(kind)`, `onClose`.

## Rules

- Head: title, the number of suggestions, close; then the chips All and one per kind with suggestions. With `only`, no kind chip is on and "Showing N here" clears it. No suggestion: no chips.
- Under the head, one line while something is read, and one with Retry for each kind that could not be.
- Only the list scrolls; applied cards stay on top. The foot says the choices of the last 30 days.
- "Nothing to suggest" waits until everything is read. With a kind not read it says no more than that.

## Behaviour

An aside named "Suggestions". Escape closes it, except from its Dismiss menu, which closes alone.
