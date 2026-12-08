# SprintGroupHeader

The header of a sprint, two lines: boxed fold button, name, badge; then the progress bar and count.

## Props

`title`; `badge?` and `badgeTone` (`accent` | `neutral`); `teams?`, `status?` (lane colour, read by SprintGroup); `dates?` ("11–24 Nov", the hover face of the badge); `datesFull?` (the badge tooltip); `loading?`; `done`, `inProgress`, `total` (the user's share); `sprint?` (`{ done, inProgress, total }` of the whole sprint, every assignee); `tooltipOpen?` (stories); `collapsed`; `variant` (`sprint` | `other`); `onToggle`.

## Rules

- Badge: accent "5 days left" or "Last day" while running; neutral "Ended 13 Nov", "Starts 23 Nov", "No dates" otherwise.
- Edges: the header and its bar have no inset: they line up with the cards (019 FR-013).
- With `sprint`: one bar on the sprint's scale, the sprint's done and in-progress as a faint layer, mine solid at the start of each; the count is the sprint's (12/40); the tooltip gives "Yours …" then "Sprint …" (019 FR-014). Without it: the bar counts my cards of the sprint alone (done, in progress, total).
- `other` is the "Other items" section: assigned to me, in a sprint, on no backlog level of my teams.
- Hover (031 FR-006), each element on its own: over the badge, the dates replace it; over the bar, with `sprint`, the bar and count are the sprint's with the user's share in front; both faces of the badge slot and of the count are always rendered, stacked in one grid cell (the slot is as wide as the wider face, nothing moves) and roll by CSS at `DURATION.medium` (200 ms): the resting face fades out upwards while the hover face rises from below, reversed on leave; fade only with reduced motion; the idle face is `aria-hidden`. Without `sprint` the bar stays the user's; without `dates` the badge stays. The Progress fill tweens its width (none with reduced motion). The bar's tooltip opens after 1 s. The fold chevron is one glyph that turns −90° when folded (200 ms; no turn with reduced motion).
- Badge tooltip: `datesFull`. Stuck (an ancestor has `data-stuck`): one line, fold button, name, count, badge. Loading: an empty track and no count.
