# PlanBadge

A badge of a planner card (032): `late`, `same` or `sprint`, the only three.

## Props

`kind`: `late` | `same` | `sprint`; `tip?` (the tooltip, the meaning by default; `false`: none, a hover card says it).

## Rules

`late` (a predecessor is planned in a later sprint) is red, `sprint` (its sprint is not a sprint of its team) neutral, `same` (a predecessor in the same sprint) faint. 16 px high, mono 9.5 px; the text colours keep 4.5:1 in dark and light. The badge is an image named with its meaning.

## Built on

A thin wrapper over `Badge` (baby-ui slug `badge`, `components/ui/badge`): tone danger (late), outline (same) or warning (sprint); 16 px, sans. No CSS module.
