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
- Motion (`motion.tsx`: `CHILD_GROUP`, `CHILD_ELBOW`, `CHILD_STEM`, `CHILD_ENTER`, `CHILD_LANE`, `TREE_DRAW`): open = the parent's trunk draws down (scaleY, 180 ms), then each child's elbow extends right (scaleX), its label text fades in from 5 px above, its bars and marks fade a beat later; children are 35 ms apart, capped after 5 rows. Close = every row fades together in 120 ms, the trunk retracts into the chevron, height collapses. Only the wrapper animates height; rows animate transform and opacity on inner elements, never on the sticky label cell, which keeps `overflow: clip` and the frosted strip working. `AnimatePresence initial={false}` in `TimelineRow` skips the first render. Reduced motion: no stagger or draw, a 100 ms fade.
- Read-only (`row.readOnly`, another person's rows, 015): no Create pull request button even when `action` is set, and no hover read; "CI failed" has no details; `linkText` follows the bar as in `TimelineRow`; an approximate start fades in from the left; their PR is "reading history…" while its history is read (once, when the row is opened).
