# TrackBars

The stations of one pull request as six bars, optionally their names, and under them the station to look at in words. The PR card draws it (038).

## Props

`stations` (six `Station`s of `core/track/stations.ts`: `id`, `state`, `lead?`, `detail?`, `date?`); `label` (the accessible name: "Track of 24"); `names`: `none` | `short` (Branch, PR, CI, Review, Ready, Merged: the card) | `full` (Branch, Pull request, CI, Review, Ready to be merged, Merged); `notKnown?` (why the facts are missing: "links not read").

## Rules

- Passed is green, in flight blue, your move amber (and needs attention: an expired CI run, on anyone's PR), broken red (kept for 023, not drawn yet), not reached or not known `--station-idle`. The station to look at has a 1 px outline in its colour: the first that is your move, needs attention or broken, else the first not passed (`currentStation`). With names, its name is bold and in the same colour. The tooltip of each bar and its accessible name say the station and its state ("CI: your move, failed"); an in-flight or needs-attention station says only its note ("Review: waiting for votes", "CI: expired").
- The line: "CI · failed on PR 57" (the station, then its note); "Next: Pull request · branch pushed" when the station to look at is not reached; "Merged · Mon 7 Dec" when all passed (the date of the Merged station); "Not known: links not read" with `notKnown`.
