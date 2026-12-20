# SprintChip

The sprint of a work item row on the Sprint timeline (014): "S12". Shown only when the timeline draws two or more iterations.

## Props

`name` (the iteration name or path); `start?`, `finish?` (`YYYY-MM-DD`); `status`: `current` | `finished` | `future` | `nodates`.

## Rules

- Text: `sprintShort` (core/timeline): from the last path segment, the last "word number" pair gives the initial and the number (Sprint 12 is S12, Release 2.1 S4 is S4); with no number, the first 3 letters (Hardening is Har).
- Plain text, no box, border or fill, no blue: a 10 px calendar glyph and the text in line 2's meta font (sans 400 12/16).
- `finished`, `nodates`: `fg-subtle`. `current`: `fg`, weight 500. `future`: `fg-subtle`, italic.
- Tooltip (native `title`): the full name, then "23 Nov – 4 Dec 2026 · current" (finished, not started, no dates). `aria-label` is the same on one line (role `img`).
- Not a link, not focusable, default cursor. At most one per row; normal density only, first on line 2 of an item row.

## Built on

A thin wrapper over `Badge` (baby-ui slug `badge`, `components/ui/badge`): ghost, info when current, else neutral. No CSS module.
