# MiniTrack

The track of a card: six short bars with their short names under them, and the line naming the station to look at. `compact` keeps the bars alone (a compact row).

## Props

`stations` (six `Station`s of `core/track/stations.ts`: `id`, `state`, `note?`); `compact?` (bars only, no labels and no line); `notKnown?` (why the facts are missing, "links not read": every bar is not reached); `removed?` (every bar grey, the line "Done · removed"); `more?` ("+1 PR"); `title?` (the tooltip of the compact form; by default one line per station).

## Rules

Six 4 px bars in order, each with its short name (Branch, PR, CI, Review, Ready, Done; 10 px) under it. The station to look at (`currentStation`) has a 1 px outline in its colour and a bold label. Under the strip, the line of TrackBars: "CI · failed on PR 57", "Next: Pull request · branch pushed", "Done · removed", "Not known: links not read". Passed is green, in flight blue, your move amber, broken red (kept for 023, not drawn yet), not reached or not known grey. `compact` draws 8 x 4 px bars in a row, an image named by its tooltip.
