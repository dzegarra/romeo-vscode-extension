# BadgeFilter

The Badges button of a board's header and its list of checkboxes (042/FR-008), on `PopoverPanel` and `PlanBadge`. A port of the old Badges filter. The ticked badges are the page's.

## Props

`rows` (`{badge, count}[]`, what `badgeCounts` gives: in order, a ticked badge stays at 0), `ticked`, `onToggle(badge)` (`Find.toggleBadge`; Clear calls it for each ticked badge), `disabled?` (until the first plan), `defaultOpen?`.

## Rules

- The button is 112 px in every state. Ticked, it shows the worst ticked badge and "+N", and its name is "Badges: late, sprint, No sprint".
- The list stays open while ticking; Esc or a press outside closes it.
- "No sprint" shows only when the page passes that row (the Release planner).
- With no rows it says "No badges on this board".
