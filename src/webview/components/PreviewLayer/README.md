# PreviewLayer

What a previewed suggestion adds over the board (043, port of the old PreviewLayer). The board under it is drawn from the plan as it would be.

## Props

`overlay`: `frames` (new places), `ghost` (`{ model, rect }`, the card where it was), `move` (`{ from, to }`), `removed` (`DrawnArrow[]`), `extension` (the part a Feature box grows by), `width`, `height`.

## Behaviour

A child of the board's positioned box. Inert and hidden from screen readers: the suggestion's card says what is written. A change of person has no move: nothing is drawn but its frame.
