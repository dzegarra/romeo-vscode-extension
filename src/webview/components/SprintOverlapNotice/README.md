# SprintOverlapNotice

A warning above the Release planner and the Capacity planner when a team's iterations overlap (046). Information only: nothing to click but fold.

## Props

`overlaps`: the `SprintOverlap` list; `folded`; `onToggle`.

## Texts

- Title: "Iteration overlap in Team", "N iteration overlaps in Team", or "N iteration overlaps in M teams".
- Short paths (40 characters or fewer): a sentence per overlap, paths in bold, dates as "2–13 Mar".
- Long paths: a "Same dates, 2–13 Mar" or "Share 25–27 Mar" line, then each path with a tag: Shown, Hidden, or From 28 Mar.
- Several teams: a block per team, with its TeamBadge and name.
- Hint: "Fix the dates in Azure Boards, then refresh."

## Rules

baby-ui `alert` `warning`, as Banner. Paths wrap after each backslash. Folded: only the title row stays.

## Behaviour

`role="status"`. The fold button is an icon Button named Fold or Unfold.
