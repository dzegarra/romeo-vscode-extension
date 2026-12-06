# PeopleBoard

The lanes of the Capacity planner's People layout (035), ported from the old `PeopleBoard`: a band per group ("FRONTEND", a team), a lane per person and one per pool of unassigned items; a column per sprint with a `LoadMeter` and the cards (`PlanCardItem`).

## Props

`columns` (the sprints), `colW?`, `groups` (`name`, `sub?`, `warn?`, `action?` such as "Set skills…", `lanes`), `labels` (every sentence, so the level and unit names come from the process), `loading?`, `note?` (`empty` release or no mode: a message, no lanes), `onToggleRow`, `onFoldAll`, `onOpen`, `onSelect`, `overlay?`. A lane has a `label` (`LaneLabel` props), `pool?`, `open` and `cells` (`col`, `meter?`, `items`). A cell with no `meter` draws none (capacity Off).

## Rules

- A closed row shows two cards per cell and "+N more" (red with the days over when the cell is over); a click opens the whole row. Open rows get "Show less"; "Fold all" shows in the corner while any row is open.
- `overlay` is the hook-in point of the arrows: it gets the board size and the box of every card by id, and its layer sits over the cards with the pointer going through.
- The label sticks at the left. Tokens only: both themes with no extra rule. No level, skill or process name is fixed here.
