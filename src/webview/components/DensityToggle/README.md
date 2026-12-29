# DensityToggle

Compact cards on or off: the density of the boards (Sprint timeline, Release planner, Capacity planner; in their headers) and the PRs boxes (010 story 4.8, FR-013; not the Work tab since 031: per-card compact and Collapse/Expand level buttons). One icon button beside the funnel.

## Props

`value` (`normal` | `compact`); `onChange`; `label?` ("Compact cards"; "Compact rows" on the boards).

## Rules

- Each page keeps its own value.
- The Now queue is always compact and "Working on" always normal: they have no toggle.
- 26 × 26 px, the size of the funnel, so the search keeps the width at 260 px.

## Behaviour

- A toggle button named "Compact cards" (`aria-pressed`, pressed = compact); the tooltip says "Compact cards: on" or "off". Enter or Space toggles it.
- Pressed reads without colour: a filled, bordered square; in high contrast a 2 px outline.
