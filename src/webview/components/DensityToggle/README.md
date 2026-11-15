# DensityToggle

Compact cards on or off: the density of the cards of the Work tab, and later of the PRs tab (010 story 4.8, FR-013). One icon button beside the funnel.

## Props

`value` (`normal` | `compact`); `onChange`.

## Rules

- One value for the Work and PRs tabs, kept by the view (webview state), the same for every project (FR-009).
- The Now queue is always compact and "Working on" always normal: they have no toggle.
- 26 × 26 px, the size of the funnel, so the search keeps the width at 260 px.

## Behaviour

- A toggle button named "Compact cards" (`aria-pressed`, pressed = compact); the tooltip says "Compact cards: on" or "off". Enter or Space toggles it.
- Pressed reads without colour: a filled, bordered square; in high contrast a 2 px outline.
