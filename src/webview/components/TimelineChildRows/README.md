# TimelineChildRows

The children of an expanded item on the Sprint timeline (014): its pull requests, then its tasks without one. Port of the old `ChildRows`, `Action` and `PRSideInfo`.

## Props

`rows` (`TimelineRow[]`); `density`; `dayCount`; `colour?` (the parent's process colour, for the tree lines); `eventsAlwaysVisible?`; `dimMerged?` (default on); `onOpenItem(id, kind)`; `onAction(action)` (Create pull request); `onHoverPr(key)` (key is `String(prId)`, the host's key).

## Rules

- Rows hang from the parent on a tree line. Heights: PR 54 px, task 46 px, compact 28 px (PR bar 6 px).
- Events: a failed CI run and conflicts at rest; every other event (pushes, comments, CI, reviewers as `Avatar`, votes, auto-complete) on hover or focus of the row, or always by option. Each has a `Tooltip`.
- Merged PR and done task: faded, with "merged <day>" in green after the bar.
- Reading: a light sweeps the lane and "reading history…" shows. Failed: "History could not be read" in red; the bars drawn so far stay.
- A task without a PR carries the Create pull request button after its bar.
- Expanding or collapsing the children animates height + opacity (`FOLD` of `motion.tsx`, `AnimatePresence`); it clips (not hidden) so the sticky labels keep working. The label is pinned like the row's, over the page's frosted strip.
