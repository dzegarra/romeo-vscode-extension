# PreviewLayer

What a previewed suggestion adds over the board (043, port of the old PreviewLayer). The board under it is drawn from the plan as it would be, and keeps free the places the moved cards have now.

## Props

`overlay`: `frames` (new places), `ghosts` (`{ model, rect }[]`, the cards faded where they are now), `moves` (`{ from, to }[]`), `removed` (`DrawnArrow[]`), `extension` (the part a Feature box grows by), `width`, `height`.

## Behaviour

A child of the board's positioned box. Inert and hidden from screen readers: the suggestion's card says what is written. A card that leaves the board has a ghost and no frame or move. A change of person has neither: nothing is drawn but its frame.

A move never crosses the text of a card: it runs by the row gaps and the room between two sprint columns.

## Look

The preview must not read as a card not started, which has a dashed border: the new place has a solid 2 px `--link` ring set off the card, a tint, a glow that pulses (1.6 s) and a bold "Preview". The movement line is thick, with long dashes flowing to the new place. The stretch of a Feature is a tint with a thin solid border. Red removed arrows are dashed and still. With reduced motion nothing moves; the ring, glow and line stay.
