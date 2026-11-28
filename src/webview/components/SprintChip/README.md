# SprintChip

The sprint of a work item row on the Sprint timeline (014): "S12". Shown only when the timeline draws two or more iterations.

## Props

`name` (the iteration name or path); `start?`, `finish?` (`YYYY-MM-DD`); `status`: `current` | `finished` | `future` | `nodates`.

## Rules

- Text: `sprintShort` (core/timeline): from the last path segment, the last "word number" pair gives the initial and the number (Sprint 12 is S12, Release 2.1 S4 is S4); with no number, the first 3 letters (Hardening is Har).
- 16 px high, `radius-xs`, mono 500 11/14, `hairline-strong` edge, `fg-muted` text.
- `current`: `info-soft` fill, `link` text, `link` edge at 55 %. `future`: dashed edge. `finished` and `nodates`: the plain outline.
- Tooltip (native `title`): the full name, then "23 Nov – 4 Dec 2026 · current" (finished, not started, no dates). `aria-label` is the same on one line (role `img`).
- Not a link, not focusable, default cursor. At most one per row; normal density only, first on line 2 of an item row.
