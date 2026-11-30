# MiniTrack

The track of a card or a row in six small segments; the details are in the tooltip.

## Props

`stations` (six `Station`s of `core/track/stations.ts`: `id`, `state`, `note?`); `notKnown?` (links not read: every segment is not reached); `removed?` (the item was removed: every segment grey); `title?` (the tooltip; by default one line per station, "CI: in flight, running").

## Rules

One 8 x 4 px segment per station, in order: Branch, Pull request, CI, Review, Ready to be merged, Done. Passed is green, in flight blue, your move amber, broken red (kept for 023, not drawn yet), not reached or not known grey. The strip is an image named by its tooltip. With forced colours every segment gets a border.
