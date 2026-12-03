# WorkCard

The shell every card shares (work item and pull request), in normal or compact density. It draws the frame; what goes inside is the card's.

## Props

`card` (`CardShell`: `key`, `workItem?`, `tone`, `faded?`, `dashed?`, `current?`, `finishedAt?`); `density` (`normal` | `compact`); `as` (`article`, or `li` inside a tree); `selectable`, `clickable` (the hover lights the card and the pointer is a hand); `selected`; `highlighted` (adds the global class `is-hl`); `skeleton` (3 or 4 grey lines: loading); `label`; `contextMenu` (`data-vscode-context`); `className`; `rootProps` (`onClick`, `onKeyDown`, `role`, `data-*`); `children`.

## Rules

- Tone: neutral, amber (your move), blue (in flight), green (done), red (a broken team rule, 023): the border colour and a tint of the fill.
- Completed: green and faded. Removed: dashed border. Selected: its item is in the Details panel (2 px `--ring` border and a glow). The Now queue's current card: 2 px amber border and an amber halo.
- Compact is 48 px high, always, and the content is centred.
- Loading: `skeleton` draws grey lines of different widths and sets `aria-busy`.
- Confetti (022 FR-017): a card with `finishedAt` (a merged PR's close, a finished item's state change) keeps a faint layer of falling pieces, opacity 0.30 fading to 0.12, for `confettiMinutes` (context `ConfettiMinutesContext`, 0 = off). While it runs the card is not faded. Still with reduced motion.
- A part of one card never becomes a prop here.

## Motion

On a density switch the new face is in the flow at once and the old one fades out over it, inert. The height glides from the old size to the new one (`TRANSITION` of `motion.tsx`). With reduced motion the height jumps and the faces only fade.
