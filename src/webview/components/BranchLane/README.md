# BranchLane

The runs of a watched branch under the Sprint timeline's work rows (024 US3, TIMELINE-38), ported from the old `DevelopRow`: a pinned label "Pipelines on <branch>" (with the repository when several are watched) and, on the lane, green and red spans, a tick per merged PR and the PR merged before each red span.

## Props

`lane` (a `BranchLaneView` of `core/branches/branchLane.ts`), `dayCount`.

## Rules

- The parent sets `--day-width` (px) and `--label-width`; every position is `day * --day-width`. The timeline is its own width (at least 600 px), not the sidebar's 300 px.
- Green is `--success` mixed 45% into `--bg`, red `--danger`. A red span has "PR n → red" above its start ("PR n +2 → red" for a batch).
- A branch broken now says "broken 3 h · after PR n" after its last span.
- No finished run: the lane says so instead of drawing nothing.
- Hovering a span says its colour and days; hovering a tick says the PR and its day.
