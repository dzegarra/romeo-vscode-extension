# SprintGroupHeader

The header of a sprint: name, days-left badge, progress, dates and teams.

## Props

`title`; `badge?` and `badgeTone` (`accent` | `neutral`); `subtitle?` (dates · teams); `done`, `inProgress`, `total` (the user's share); `sprint?` (`{ done, inProgress, total }` of the whole sprint, every assignee); `tooltipOpen?` (stories); `collapsed`; `variant` (`sprint` | `other`); `onToggle`.

## Rules

- Badge: accent "5 days left" or "Last day" while running; neutral "Ended 13 Nov", "Starts 23 Nov", "No dates" otherwise. The subtitle adds "next starts 16 Nov" or "no next sprint".
- Edges: the header, its bar and its subtitle have no inset: they line up with the cards (019 FR-013).
- With `sprint`: one bar on the sprint's scale, the sprint's done and in-progress as a faint layer, mine solid at the start of each; the count is the sprint's (12/40); the tooltip gives "Yours …" then "Sprint …" (019 FR-014). Without it: the bar counts my cards of the sprint alone (done, in progress, total).
- `other` is the "Other items" section: assigned to me, in a sprint, on no backlog level of my teams.
