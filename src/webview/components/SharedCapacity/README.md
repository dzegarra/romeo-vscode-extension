# SharedCapacity

The Members capacity view of the Capacity planner (045 T030, FR-001–FR-005, FR-015, FR-016, FR-020): the third value of the view switch (By team | By person | Members capacity). Reference: the approved boards "Capacity planner · Members capacity (045)", "… team sprint bar (045)" and "… activity palette and day card (045)". `planner/sharedBoard.ts` builds its model from the host's `sharedData` and the typed hours/days off with the pure functions of `core/planner/people/` (`totalsOf` gives the day totals); the component only draws it. Editing on the bars (T031), the exact-hours card and the repeat (T032) are below.

## Props

`state` (`ready` | `reading` | `empty` | `error`), `model` (`SharedModel`, `model.ts`), `error?`, `onRetry?`, `onChangeDaysOff?`, `onRemoveDaysOff?`, `onToggleDaysOff?(personId, days)` (the calendar's Save: ISO days flipped between day off and working day) (days off, T023/T024; ISO dates, end inclusive), `onLeave?`, `readOnly?` (the plan is locked: no edit, Add capacity…, Days off… and Copy disabled, "Click Edit plan to change capacity"), `writeStates?` and `onRetryWrite?` (a bar's or a person's days-off write: writing, not saved + Retry, conflict), `labelWidth?` and `onLabelWidth?` (the people column, T025), `initialOpen?`, `initialHover?`, `initialBand?`, `initialCalendar?: { personId, toggled? }` (stories).

## Rules

- Axis: `PlannerAxis`, from the current sprint to the last sprint the host sends; a dashed line after the release's last day; days before today dimmed; the today line, the dimming and the release-end line pass under the pinned names column. 80 px a week.
- A person's header (60 px): one 8 px bar per working day, stacked by activity (`--activity-n`, `activityColor`), from the bottom. Scale fixed 0 to 1.5 x the daily target (`dailyTarget` of the project's `planner.capacity`: 8 h, or 1 d in days); the dashed target line is labelled. Under the target: an amber gap up to the line; over: a red top; above 1.5 x: cut with a red break and the total above. Days off: hatched bands, with their editor and the Days off… calendar (T023, T024; click days to flip them, Save writes the whole list). Under the name: team badges, "▲ n over", "▽ n under".
- Hover (or ← / → on the focused header) a day: the card lists per team sprint the activities, hours and the total; team days off show 0; typed values are marked "edited".
- A person opens (click on the name) into one lane per team: a bar per team sprint, activities in proportion, labelled "Dev 3", then "3", then nothing where they do not fit (the full name is the title). A click on a writable bar (not a drag of 3 px or more, not a handle press) or Enter opens its exact-hours card. States: edited (accent ring), writing (animated border, no mark), not saved (red ring and mark, card with Retry), changed in Azure DevOps meanwhile (amber mark), past (faded, lock), no capacity or not taking part: a quiet "Add capacity…" link (saving on a skipped sprint joins it, that sprint only, FR-018). Leave… and the team's days off ("Team off: Dec 24 – 26, Jan 4") are on the lane's label.
- Every segment and boundary carries `data-person`, `data-team`, `data-sprint` and `data-activity` (boundaries `data-boundary`, `data-before`, `data-after`) for T031.
- People column (T025): `LabelResizer`, min 200 px, max 60 % of the panel.
- Library check: baby-ui's hover-card, popover and tooltip are Tailwind components and follow a trigger; the day card follows the pointer along one row, so it is built here; `HoverPopover` stays for Leave, `Hint` for days-off tooltips. No library has a stacked-bar header with a target line.

## Editing on the bars (FR-006 to FR-009)

- Drag a boundary (2 px handle with a grip) or the bar's end: steps of 0.5 h (0.1 d in a days project), stops at one step; the pure rules are in `barGesture.ts`. Plain wheel over an activity: +-one step (0.5 h, 0.1 d) per notch, a gesture that starts elsewhere keeps scrolling until the wheel pauses 0.4 s. Keys on a focused bar: Left / Right pick an activity, Up / Down +-one step.
- Exact hours: the day card (hover a day) takes a typed value for an activity. The exact-hours card shows the person's day bars and the sprint total; it lists no over-the-target days.
- Writes: an edit on a bar is shown at once and written when the pointer leaves that bar or the focus leaves it (no timer); Done, a view switch, pagehide, hidden and the lock click write too. Days off still wait for a pause.
- A person's team rows fold open and shut with Motion (`CHILD_GROUP`; reduced motion shortens it). While the capacities are read, the page shows the By team / By person skeleton.
- Repeat: `model.repeatModifier` (`romeo-azdo.planner.repeatModifier`, `ctrl` by default; `alt` or `shift`) held makes the same step on the day under the pointer in the person's other team sprints that cover it and have the activity (`repeatReadout`, `RepeatPreview`: reached sprints are marked, skipped ones say why). The key is then no zoom, pan or scroll; a trackpad pinch never edits.
- Edits are typed hours per activity and team sprint, unapplied until Apply (no split, no periods, no proposals).
