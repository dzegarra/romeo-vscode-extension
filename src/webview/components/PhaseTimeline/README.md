# PhaseTimeline

The mini timeline of a merged pull request (020 US5, FR-011), ported from the old project's `PhaseTimeline`. Drawn on the merged card in place of its stations, normal density only. `PhaseTimelineSkeleton` is its loading look while the threads are read (the same three rows, ViewState's shimmer).

## Props

`phases` (`PrPhasesModel`, built by `core/pullRequests/phases.ts`): `total` ("1 d 6 h"), `segments` (kind, label, duration, ISO start and end, `from` and `width` as fractions of the track), `events` (kind, text, ISO `at`, `position`), `totals` (the legend). The card passes it only when the threads are known; without `phases` nothing is drawn (constitution II).

## Behaviour

1. Head: "Took 1 d 6 h" (bold) and the range, "Mon 9:00 – Tue 15:00" (local time).
2. Track (6 px): a band per phase, draft grey, in review blue, waiting for the author amber, ready to merge green; the ends are rounded.
3. Marks (8 px) on the track: publication blue, approval green, waits for the author amber, rejection red, push grey, auto-complete in the text colour. Each has the event text and its time as title and accessible name; bands too ("In review: 1 d").
4. Legend: one swatch, label and duration per kind, in order of first appearance.

The whole timeline is a group named "Took 1 d 6 h". Tokens only; dark and light themes.
