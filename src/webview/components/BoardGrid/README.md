# BoardGrid

The one background grid of every board (058), on the axis's scale. It fills the days area of its parent (`position: absolute`) and ignores the pointer; cards sit above it.

## Props

`scale`, `height?`, `rowsBands?` (`{ top, height, sprints? }[]`: each row's own sprint cells), `currentSprint?` (the band down the current sprint), `bands?` (`{ from, to }`: weekends, team days off), `personDaysOff?` (`{ top, height, from, to, title }[]`), `today?`, `window?` (`[x0, x1]` px: draw only inside it).

## Rules

- Lines come from `scale.lines`: a faint line per day (one gradient, not an element a day), a stronger line per week or month. A 1 px hairline where each sprint of a row starts.
- Per row, only in its band: the current band (option), hatching on projected sprints, and gaps with dashed edges and "No sprint" (from 80 px). A row with no sprints gets the time lines only.
- Weekend and days-off bands, and today's column, at day precision only. A person's days off are hatched over the rows named.
- The now line is not here: the board draws one `NowLine lanes` over all its lanes.
