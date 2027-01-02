# SuggestionPins

The marks of the open Suggestions on the board (043, port of the old SuggestionPins): a number on a card, or a light bulb with a count where several are folded together.

## Props

`pins` (`Pin[]`: `number` with `n`, `key`, `x`, `y`, `selected`, `title`; `bulb` with `count`, `keys`, `x`, `y`, `title`), `clip` (the pixels on screen), `onSelect(key)`, `onBulb(keys)`.

## Behaviour

Each pin is a button named by its title; the selected one is pressed. A pin stays at full strength over a faded card.
