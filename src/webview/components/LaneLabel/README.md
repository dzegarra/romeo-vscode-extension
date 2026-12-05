# LaneLabel

The label of a lane of the Release planner (032): fixed at the left while the lane scrolls, and under the axis while it scrolls up.

## Props

`name`; `lead?` (an avatar, left of the name); `onToggle?` + `folded?` (the name becomes a button with a triangle); `sub?`; `teams?` (names, drawn as `TeamBadge`); `stats?` (`counts`: value, label and `alert?` for each count the process names, `days`, `tip`); `progress?` (`pct`, `tip`: the 64 px bar and "53% done"); `lines?` (`text`, `alert?`); `action?` (`text`, `onClick`: "Show more").

## Rules

No background: it lies on the see-through strip of the column. The parent sets `--label-width` and `--axis-height` (the sticky offset). Content is indented 16 px under the name. Counts are mono; an alert count and alert lines are red. Counts and their labels come from the process, none is fixed here. Tokens only: both themes with no extra rule.
