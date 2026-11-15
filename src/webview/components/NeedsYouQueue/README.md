# NeedsYouQueue

The Now tab's queue (010 story 2): everything waiting for the user's move, one group per verb in the order **review, unblock, finish, ship**, then the clean row.

## Props

- `NeedsYouQueue`: the container. Props: `missing?` (`"reviews" | "pullRequests" | "branches"`: sources that failed), `loading?` (reviews or pull requests not read yet), `children` (the groups, then a CleanRow).
- `NeedsYouGroup`: one verb. Props: `verb` (`review` | `unblock` | `finish` | `ship`), `hint?` (a quiet line after the count: "PR merged · every task closed", "Nothing blocks"), `children` (compact cards, level 2).

## Layout

A group is a header (the verb's glyph, the verb, its count, the hint, a hairline) over its cards. The cards are always compact (FR-013): PullRequestCard for review, unblock and ship, WorkItemCard for finish. The page unfolds a card on a click. Each subject appears once, under its first verb (story 2.6).

## States

- **Entries**: the groups that have entries, in verb order; a verb with nothing is not drawn.
- **Loading**: "Loading pull requests and reviews…" with a turning glyph (still with reduced motion), and no empty state until the first read.
- **Empty**: "Nothing needs you right now", with a line on what shows up here.
- **A source failed or is not known yet**: a warning line per source ("Couldn't load reviews", "Couldn't load your pull requests", "Couldn't load branches") above the groups. The empty state is never shown while a source is missing (constitution II, FR-005): "nothing" would be a guess.

## Behaviour

A `tree` named "Needs you". Each group is a `treeitem` level 1 named "Review, 2"; its cards are level 2. The tab's count is the number of cards, without the clean row (story 2.4).
