# SprintOverlapNotice

Notices above the Release planner and the Capacity planner: a warning when a team's iterations overlap (046), an error when a team selects iterations that nest (050). Information only: nothing to click but fold.

## Props

`overlaps`: the `SprintOverlap` list; `folded`; `onToggle`. `nested`: the `NestedSelection` list (team, outer, inner), with `nestedFolded` and `onNestedToggle`. Either list may be empty; the error shows first.

## Texts

- Title: "Iteration overlap in Team", "N iteration overlaps in Team", or "N iteration overlaps in M teams".
- Short paths (40 characters or fewer): a sentence per overlap, paths in bold, dates as "2–13 Mar".
- Long paths: a "Same dates, 2–13 Mar" or "Share 25–27 Mar" line, then each path with a tag: Shown, Hidden, or From 28 Mar.
- Several teams: a block per team, with its TeamBadge and name.
- Nested error (`role="alert"`): title "Nested iterations in Team" or "in N teams". One team: "Team has both A and B selected." Several teams: a block per team (TeamBadge, name) with "Both A and B are selected." Long paths (over 40): "Both selected, one inside the other" and the inner path indented under the outer. Then "Its sprints and capacity are hidden, and its changes are blocked." ("Their ... their" for several teams) and "Keep one level in Project settings → Team configuration → Iterations, then refresh."
- Hint: "Fix the dates in Azure Boards, then refresh."

## Rules

Warning tints as Banner; the error uses `--danger` (55 % border, 13 % fill, 22 % icon disc, `circle-x` glyph). The two notices fold on their own. Paths wrap after each backslash. Folded: only the title row stays.

## Behaviour

`role="status"`. The fold button is an icon Button named Fold or Unfold.
