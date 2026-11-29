# TimelineLegend

What the bars and marks of the Sprint timeline mean (014 story 4), a port of the old legend. A panel the page opens from the info button of the header.

## Props

`states?`: the states of the items on the timeline (`name`, process `colour`, `look`: proposed, progress or review); a sample when left out.

## Rules

- Four groups under mono captions: Work item rows (state bars: Proposed as a light, strong or custom solid tint with an edge, process colour, In review dashed, approximate fading in; completion and removed badges; zZ; the id badge by category; the colour of the next step), Pull request rows (task to do, phases, merged; marks; PR badges) Waiting for review and Days (two keys, 30 x 16 px swatches: the 45 degree stripes of a person's day off, and the band of a weekend or team day off).
- 760 px wide at most, a raised panel with a pop shadow; the parent places it. Colours of the states are the process's and come from the data; every other colour is a token.
- The hex colours of the sample states (`#007acc`, `#b2b2b2`...) are sample process colours, used only when the page gives no `states`.
- Nothing here moves.

## Behaviour

- A dialog named "Legend". Every sample is decoration (`aria-hidden`); the text beside it carries the meaning. Closing (Escape, the header button) and returning focus belong to the page.
