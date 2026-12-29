# PeopleBoard

The lanes of the Capacity planner's People layout (035), ported from the old `PeopleBoard`: a band per group ("FRONTEND", a team), a lane per person and one per pool of unassigned items; a column per sprint with a `LoadMeter` and the cards (`PlanCardItem`).

## Props

`columns` (the sprints), `colW?`, `groups` (`name`, `sub?`, `section?` (a team header: it stays on top while the groups after it scroll), `warn?`, `action?` such as "Set activities…", `lanes`), `labels` (every sentence, so the level and unit names come from the process), `loading?`, `note?` (`empty` release or no mode: a message, no lanes), `onToggleRow`, `corner?` (the `BoardCorner` in the date row), `density?` (`compact`), `onOpen`, `onSelect`, `overlay?`, `labelWidth?` (px, default `LABEL_W`), `onLabelWidth?`. A lane has a `label` (`PeopleLaneLabel`: drawn in the Board family's `RowLabel`), `pool?`, `open` and `cells` (`col`, `meter?`, `items`). A cell with no `meter` draws none (capacity Off).

## Rules

- A closed row shows two cards per cell and "+N more" (red with the days over when the cell is over); a click opens the whole row. Open rows get "Show less". The page folds and unfolds one level from the corner.
- `density="compact"`: cards are 24 px with the title alone, row labels one line (Show more at its right), a row is at least 28 px. Section and group headers and meters keep their size.
- A click on a header row (activity, person) folds or unfolds its lanes, load meters included (their hover cards still show; buttons and links keep their own action). The lanes open and close with a height animation (Motion, 200 ms, `overflow: clip` so the sticky labels keep working); a lane that opens or closes slides its top and height. Reduced motion: 100 ms.
- `overlay` is the hook-in point of the arrows: it gets the board size and the box of every card by id, and its layer sits over the cards with the pointer going through.
- The label sticks at the left; its content is at the top of the lane and stays in view under the sticky headers while a tall lane scrolls. Tokens only: both themes with no extra rule. No level, activity or process name is fixed here.

The lanes are rows of one table: a hairline between them, the page's colour (pools too). A section (`section`: a team By team, a person By person) has its cell at the left (`SectionHeader` in a column): open, at least 96 px tall; folded, 28 px, the cell on one line with the count at the right and, if it has one, the `action` button. Its name is as typed; a group's (an activity) is 32 px, its name in capitals. A foldable group row is a hair lighter than its lanes (2% of `--fg`, under a section's 4%); hovering it highlights the whole row width. Their content is centred, each row sticks under the axis (a group's under its section's) while its lanes scroll.

The axis is the shared `BoardAxis` (058): `cadences` (the cadences of the teams shown; a row each, the team badges in its pinned slot, the label column's width) and `dates` (`start`, `end`, `today?`) on a `TimeScale` at `pxPerDay` (the Capacity planner's zoom, 90/7 px a day by default: the cells' `x` and `w` in the model are already in it). The corner of the date row holds `corner`; `NowLine` crosses the date row and all the lanes at today. Behind each lane (`PeopleLaneModel.team`) a `BoardGrid` draws the time lines, the current-sprint band and that team's sprint starts, hatching and gaps. A meter with `past` (a sprint that ended) never counts as over: no red "+N more".

By person the label column is resizable (`onLabelWidth` set, no `teamColumn`): a `LabelResizer` on the column's edge over the whole board height (pinned at the left, as Members capacity's), clamped by `clampLabelWidth` (200 px to 60% of the scroller); `onLabelWidth` gets the width at the end of a drag, on a double-click (back to `PERSON_LABEL_W`, 250 px) and after the last key. Every x of the board (cells, meters, bars, today line, `overlay` boxes) counts from the live width. A person's header row crops a long name with an ellipsis and keeps its fold caret at the right of the label (8 px from the edge); By team's rows keep it at the left.
