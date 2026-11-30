# TrackBars

The stations of a work item as six bars, optionally their names, and under them the station to look at in words.

## Props

`stations` (six `Station`s of `core/track/stations.ts`: `id`, `state`, `note?`); `label` (the accessible name: "Track of 24"); `names`: `none` | `short` (Branch, PR, CI, Review, Ready, Done: the card) | `full` (Branch, Pull request, CI, Review, Ready to be merged, Done); `more?` ("+1 PR": what the track does not show when several PRs are open); `notKnown?` (why the facts are missing: "links not read"); `removed?` (grey segments, the line "Done · removed").

## Rules

- Passed is green, in flight blue, your move amber, broken red (kept for 023, not drawn yet), not reached or not known grey. The station to look at has a 1 px outline in its colour: the first that is your move or broken, else the first not passed (`currentStation`). With names, its name is bold and in the same colour. The tooltip of each bar and its accessible name say the station and its state.
- The line: "CI · failed on PR 57" (the station, then its note); "Next: Pull request · branch pushed" when the station to look at is not reached; "Done · PR merged, every task done" when all passed (the note of the Done station); "Done · removed" with `removed`; "Not known: links not read" with `notKnown`.
- "+1 PR" follows the line in the mono font.
