# TimelineSection

The header of a group of timeline rows (In progress, Done, Waiting for review) with a fold toggle and a summary.

## Props

`section`: `id` (`inProgress` | `done` | `waiting`), `title`, `folded`, `summary`; `onFold(id)`; `children`: the rows.

## Rules

The label is blue (`--link`) for In progress, green (`--success`) for Done, muted otherwise. The summary stays visible folded or open ("4 items · 2 need you", "3 finished · 1 dropped"). Folded hides the rows. A section without rows draws only the header.

Folding animates the rows' height + opacity (`FOLD`); the chevron rotates with `TRANSITION`. The header is pinned at the left over the page's frosted strip (`.tl-pinned`).
