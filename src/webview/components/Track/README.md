# Track

The six stations a work item's work goes through (010 story 3): Branch, Pull request, CI, Review, Ready to merge, Finished. It is drawn on every requirement-level card; a task row inside a card has none.

## Props

`track` (the view model's `TrackModel`: the six stations with `state`, optional `label` and the `text` of their tooltip, `lookAt`, `caption`, `morePrs`), `density?` (`normal` or `compact`).

## Station states

Six equal segments, one per station, and a caption under them. The state is the segment's colour and its shape, so none relies on colour alone (FR-015):

| State        | Segment              | Meaning                                         |
| ------------ | -------------------- | ----------------------------------------------- |
| `passed`     | solid green          | done                                            |
| `inFlight`   | striped blue         | someone else or the CI has it                   |
| `yourMove`   | solid amber, taller  | the move is the user's (only on their own work) |
| `notReached` | hollow, grey outline | not there yet, or not known                     |

The station to look at (`lookAt`) has a thin outline around its segment.

## Variants

- **Normal**: the segments, each with its short name under it and aligned to it (Branch, PR, CI, Review, Merge, Done; the tooltips have the full names), then the caption, placed under the segment it is about (growing to the right from the first three segments, to the left from the last three): the station to look at in its colour, then its label ("draft", "failed", "In Review", "branch pushed"…) and "+N PRs" when two or more pull requests are open. A station not reached yet reads "Next: Branch · no branch yet"; all passed reads "Done". No caption when the station to look at is unknown (constitution II).
- **Compact**: the six segments smaller, all the same height (your move is not taller here), with no caption.

## Behaviour

An ordered list named "Track". Every segment is a list item whose accessible name and tooltip say its state ("CI: your move, failed", "Review: in flight, Ana's move"). Nothing is focusable: the card is. High contrast: segments get a border and the shapes stay, in system colours.
