# Track

The six stations a work item's work goes through (010 story 3): Branch, Pull request, CI, Review, Ready to merge, Finished. It is drawn on every requirement-level card; a task row inside a card has none.

## Props

`track` (the view model's `TrackModel`: the six stations with `state`, optional `label` and the `text` of their tooltip, `lookAt`, `caption`, `morePrs`), `density?` (`normal` or `compact`).

## Station states

Each state has its own shape, so none relies on colour alone (FR-015):

| State        | Shape                      | Meaning                                         |
| ------------ | -------------------------- | ----------------------------------------------- |
| `passed`     | filled circle with a check | done                                            |
| `inFlight`   | ring with a dot            | someone else or the CI has it                   |
| `yourMove`   | filled diamond             | the move is the user's (only on their own work) |
| `notReached` | small dashed ring          | not there yet, or not known                     |

The station to look at (`lookAt`) has a soft halo. A line joins the stations and is filled up to the last passed one.

## Variants

- **Normal**: six nodes, then the caption: the station to look at, its label ("draft", "failed", "In Review", "branch pushed"…) and "+N PRs" when two or more pull requests are open. No caption when the station to look at is unknown (constitution II).
- **Compact**: six segments and no caption. Passed is solid, in flight is striped, your move is solid and taller, not reached is a dashed outline.

## Behaviour

An ordered list named "Track". Every station is a list item whose accessible name and tooltip say its state ("CI: your move, failed", "Review: in flight, Ana's move"). Nothing is focusable: the card is. High contrast: the shapes stay and use the system colours.
