# PlanCardItem

A requirement or a bug of the Release planner (032): a grey card with a border in the hue of its grouping. `PlanCard` renders it for those two levels.

## Props

`model` (`PlanItemModel`: `level` `requirement` | `bug`, `id`, `title`, `type`, `category?`, `hue`, `tone`, `shade?`, `badges`, `error?`, `unplanned?`, `width?`, `eagle?`, `skill?`, `effort`, `effortTip?`, `who?`, `picked?`, `selected?`, `pending?` `move` | `link`, `spinner?`); `onOpen(id)` (the RefBadge becomes a button); `onSelect(id, shift)` (a click on the card, not on a button; Shift picks).

## Rules

First line: RefBadge, skill (requirements only), at most two badges (none under 150 px, only "+N"), effort at the right, assignee avatar; second line: the title on one line. New is dashed, Committed stronger, Done faded. In the eagle view only the title, up to three lines. Pending `move` fades the card and runs dashes round it; with `spinner` the days give way to a spinner; `link` is the dashes alone. Picked (Shift + click, 033 FR-009) has a ring outside, and when it is dragged with the other picked ones its place is dashed and faded like the dragged card's; selected a focus ring. The effort `–` is faint. Moving and linking by drag come with the move story (US3).
