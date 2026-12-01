# NeedsYouQueue

The Now tab's queue (010 story 2): everything waiting for the user's move, one group per verb in the order **review, unblock, finish, ship**, then the clean row.

## Props

- `NeedsYouQueue`: the container. Props: `missing?` (`"reviews" | "pullRequests" | "branches"`: sources that failed), `onRetry?` (Retry on each failed line), `noRetry?` (failed lines drawn without Retry: branches while the PR list is what failed) and `retrying?` (sources being read again: a turning glyph and "Retrying…" (tooltip too), until the host says the read ended), `loading?` (reviews or pull requests not read yet), `children` (the groups, then a CleanRow), `workingOn?` (one `NeedsYouGroup` with `verb="workingOn"`, drawn under the queue and its empty state).
- `NeedsYouGroup`: one verb. Props: `verb` (`review` | `unblock` | `finish` | `ship` | `workingOn`), `hint?` (a quiet line after the count: "PR merged · every task closed", "Nothing blocks"), `children` (compact cards, level 2).

## Layout

A group is a header (the verb's glyph, the verb, its count, the hint, a hairline) over its cards. The cards are always compact (FR-013): PullRequestCard for review, unblock and ship, WorkItemCard for finish. The page unfolds a card on a click. Each subject appears once, under its first verb (story 2.6).

## States

- **Entries**: the groups that have entries, in verb order; a verb with nothing is not drawn.
- **Loading**: "Loading pull requests and reviews…" with a turning glyph (still with reduced motion), and no empty state until the first read.
- **Empty**: "Nothing needs you right now", with a line on what shows up here.
- **A source failed or is not known yet**: a warning line per source ("Couldn't load reviews", "Couldn't load your pull requests", "Couldn't load branches") above the groups. The empty state is never shown while a source is missing (constitution II, FR-005): "nothing" would be a guess.

## Working on

Under the queue, even when it is empty, a "Working on" group lists the items of the branch checked out in this window, then those of other worktrees (010 story 3, FR-007). Its cards are Normal, with their track, and are not folded by a click: a click opens the item.

## Behaviour

A `tree` named "Needs you". Each group is a `treeitem` level 1 named "Review, 2"; its cards are level 2. The tab's count is the number of cards, without the clean row (story 2.4).

The Retrying line follows the width of the failed list (not the viewport): under 324 px (a sidebar page under 340 px) only the turning glyph is drawn, and the word stays for screen readers and as the title; from 324 px, glyph and word. With reduced motion the glyph does not turn.
