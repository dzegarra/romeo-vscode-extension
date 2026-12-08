# MiniTrack

The track of one pull request in a row: six 8 x 4 px bars, an image named by its tooltip (one line per station).

## Props

`stations` (six `Station`s of `core/track/stations.ts`); `notKnown?` (why the facts are missing, "links not read": every bar is not reached); `removed?` (every bar grey); `title?` (the tooltip, by default one line per station).

## Rules

Passed is green, in flight blue, your move amber (and needs attention: an expired CI run, on anyone's PR), broken red (kept for 023, not drawn yet), not reached or not known `--station-idle`. The names of the stations and the line naming the one to look at belong to TrackBars (the PR card) and to the rows of `PrTracks`.

`PrTracks` (038, same folder) draws the track area of a work item card and of its hover: one quiet row per open PR (`!123`, the bars, the station to look at; 3 at most, then "+N more"), the branch hint of a started item with no PR, then one caption: "+N more" and "N merged" on the left, under the rows' ids, then the next step (FR-006). `PrTracksCompact` is the signals line of a compact card: the first PR's row, "+N" and the merged count.
