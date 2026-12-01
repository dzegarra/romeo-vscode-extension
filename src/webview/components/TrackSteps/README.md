# TrackSteps

The track of the Details panel: a variant of TrackBars with the full names, a glyph and the note of each station.

## Props

`track` (the `Track` of `core/track/track.ts`: stations, `lookAt`, `morePrs`); `label?` (accessible name, "Track").

## Rules

- Each station is a 6 px bar, its full name and a glyph (check when passed, alert when it is your move), then its note, in the colour of the state. Passed is green, in flight blue, your move amber, broken red (not drawn before 023), not reached grey. The station to look at is outlined, and its name takes the colour.
- A fact that is not known leaves its station not reached, with no line about it.
- "+N more PRs" follows in the mono font. Completed: every bar green. Removed (nothing reached, Done says "removed"): grey bars and that note.
- Six columns; three under 520 px, two under 360 px (its own container). No motion.
