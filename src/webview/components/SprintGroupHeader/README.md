# SprintGroupHeader

The header of a sprint: name, days-left badge, progress, dates and teams.

## Props

`title`; `badge?` and `badgeTone` (`accent` | `neutral`); `subtitle?` (dates · teams); `done`, `inProgress`, `total`; `collapsed`; `variant` (`sprint` | `other`); `onToggle`.

## Rules

- Badge: accent "5 days left" or "Last day" while running; neutral "Ended 13 Nov", "Starts 23 Nov", "No dates" otherwise. The subtitle adds "next starts 16 Nov" or "no next sprint".
- The progress counts my cards of the sprint: done, in progress, total.
- `other` is the "Other items" section: assigned to me, in a sprint, on no backlog level of my teams.
