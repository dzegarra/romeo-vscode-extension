# Board

The parts every board is made of (058 role 3): shells with slots. The shell fixes the look and behaviour (type, padding, tint, stickiness, chevron, keys); the board fills the slots with its own content and widgets. A new board fills the same slots.

## Props

- `SectionHeader`: one person's or one team's block. `placement="column"` (every board): a cell in the left column that spans `children` (the chevron and `lead`, then `title` on its own line, then `meta`), in `colour` at 8 % with a 4 px bar; beside it the section's first row, in `colour` at 4 %, with `laneLabel` pinned and `lane` over the days. Its height is `--section-lane-h` (default `--row`). Folded (`fold.open` false), the section is only that tall: the cell covers both pinned columns in place of `laneLabel`, on one line (chevron, `lead`, `title` with an ellipsis, then `foldedMeta` or else `meta` at the right, then `actions`); `foldedLine` adds a second line. A click anywhere on it unfolds. Under every section there is a 4 px groove, a step darker than the page (its bottom border): a board that computes heights adds it to the section's own. `placement="row"`: one header row (`lead`, `title`, `meta`, `actions` pinned; `lane` over the days).
- `GroupHeader`: a group of rows inside a section: `title` in capitals, `count`, `tone`, `variant` (`rest`: what fits in no other group, in italics, under a dashed line), `info` (a button at the right edge of the pinned cell), `actions` (first over the days), `lane`; 32 px.
- `RowLabel`: the left cell of one row: `lead`, `title`, `lines`, `actions`, `density` (`normal` stacks the lines, indented past the chevron or its room; `compact` puts them after the name), `strong`, `badgeTitle` (the name is a badge: never narrowed), `foldSpace` (keeps the chevron's room when rows of its kind fold), `stickyContent` (rows taller than their label: the content is at the top and stays in view while the row scrolls, below `--row-label-top`, which the board sets to the bottom of its sticky headers). One element, so a virtualised row takes it in place of its own cell.
- `bar.module.css`: the shared look of every bar (`bar`, `label`, `mark`, `focus`), taken with `composes`; the heights are in its header.
- `fold.tsx`: `Fold` (`{ open, onToggle }`), `FoldChevron`, `FoldButton` (a real button: Enter, Space, ←, →, `aria-expanded`), `rowClick` (a click on a header row folds it, except on its own buttons and links).

## Rules

- Each part's root takes the board's own attributes (`data-*`, `aria-*`, handlers, `ref`), so a board keeps its test ids and a virtualised row can measure it.

- The board sets `--label-width` (the row labels), `--section-col` (the section cells), `--axis-height` (where headers stick) and `--pinned-left` comes from the section column.
- A part whose CSS uses `--label-width` reads `var(--live-label-width, var(--label-width))` and spreads `LABEL_EDGE` (`useLiveLabelWidth.ts`): a resizable board moves only those parts during a drag. Never change `--label-width` itself on each pointer move: it is inherited, so the whole board is restyled.
- The pinned column is opaque with a strong hairline on its right (`board.module.css`), never blurred.
- A pinned cell carries `data-pinned`: the drag that pans the board (`attachPan`, `useDragPan`) ignores it. The hand cursor is in `board.module.css`, on the area that pans (`data-pan`, set by those two), so a board sets no cursor of its own.
- The stacking order is in `board.module.css`: grid 0, bars and cards 1–4, row labels 5, group headers and first rows 6, section headers 7, now line 8 (one per board, `NowLine lanes`; it disappears where the pinned columns start), axis 12, column resizer 13.
- A section's colour is its team's (`--team-N` or the user's override) or the person's avatar colour.
