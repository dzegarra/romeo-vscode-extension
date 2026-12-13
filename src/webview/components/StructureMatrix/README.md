# StructureMatrix

The matrix of the "Teams, areas and iterations" panel (049): the project's tree on the left, one column per team, a `StructureMark` where the team follows or owns a node. The Iterations and Areas tabs draw the same component; only rows and marks differ.

## Props

`rows` (`TreeRow[]`), `teams` (`TeamColumn[]`, in the order to draw), `corner` (heading of the tree column), `mode` (`iterations` | `areas`, the words of the tooltips), `teamColours?` (default on), `folded?` / `defaultFolded?` / `onToggle?` (fold state: the page's, or the matrix's own), `headerMenu?` (a slot for the header's "…" button; the page fills it with `TeamLinksMenu`), `maxHeight?`, `tooltips?`.

## Rules

- The tree column and the header row are sticky; horizontal scroll, columns keep 84 px (the tree column 256 px) whatever the count. The panel is at least 600 px wide.
- `role="treegrid"`, rows with `aria-level` and `aria-expanded`; each mark is an image with its name in words.
- Each column draws in its team colour (the palette every view shares) with a stripe on its header; off: the one accent. Names appear exactly as Azure DevOps gives them, never uppercased; long ones are cut with an ellipsis and the tooltip has the full name or path.
- A folded row hides its children in every column and keeps its own marks. Each row with children folds on its own.
- Header: "Your team" under the name; "Not set up" quiet and dotted; "Couldn't read" with an amber alert glyph and the column on a faint tint with no marks.
- Tooltips come from one `HoverCardHost` (`data-tip="structure"`): header (backlog iteration, default iteration, default area, or why it is not set up or unreadable), tree cell (full path), mark cell (the mark in words). Hover, and keyboard focus on a header or a fold button.
- Hints: "No team" and "Shared by N teams" at the end of the tree cell, as the model gives them.

## TeamLinksMenu

The header's "…" menu (049 FR-014): `teamName`, `items` (`{ text, onPick }`), `open?` (stories). The page's items are "Open team iterations in Azure DevOps" and "Open team areas in Azure DevOps"; each sends `openLink` with the team id. A Radix popover with `role="menu"` items; the "…" stays visible while the menu is open.
