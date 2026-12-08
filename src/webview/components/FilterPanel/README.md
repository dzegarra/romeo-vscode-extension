# FilterPanel

The funnel button of the Work tab and, when open, its filters by type, state, PR status, priority, waiting and duplicates (010 story 4, 019).

## Props

`open`; `groups` (each: `id` `type` | `state` | `prStatus` | `priority` | `waiting` | `duplicates`, `values` of `{ value, label, hidden, color?, count?, icon?, glyph?, hollow?, notInProcess? }`); `hiddenInUse`; `openGroup?` (`FilterGroupId` | `none`) and `onOpenGroup(choice)`; `onToggleOpen`; `onToggleValue(group, value)`; `onShowAll`; `onReset`.

## Rules

- Each group lists only the values some card has, in process order (FR-020): a process with no `Resolved` category offers no Resolved chip. An empty group is not drawn (no priority field: no Priority group). One line per group (a button: chevron, name in sentence case, and at the end "3 shown" or, when something is hidden, "1 of 6 hidden" in bold); only the open group draws its chips under its line, 20 px in. Each chip carries the marker its cards use (type tile, state dot, PR glyph or hollow dot, priority swatch, waiting dot, duplicate glyph) and its count. A state the process no longer lists comes last under a "Not in the process" line.
- The badge counts hidden values that some card still has (FR-009). A hidden value whose last card left the list is kept, but not counted.
- Footer: "N values hidden" (or "Nothing hidden"), **Reset to default** (nothing hidden; the search stays) and **Show all** (also clears the search).
- One group is open at a time: Type first (else the first drawn group; a choice whose group is not drawn falls back to it). Pressing the open line closes it, with no group open. The choice (`openGroup`) belongs to the page: it survives tab switches, closing the panel and refreshes, is not saved and not in the UI state, so a reload opens Type.
- The box is at most half the view high (`50vh`): the group list scrolls, the footer (count, Reset, Show all) stays below it. In a view under 360 px high the footer does not wrap and the count is visually hidden (still read out).
- The panel opens under the toolbar, full width; the funnel sits at the end of the toolbar.

## Behaviour

- The funnel is a button with `aria-expanded` and `aria-controls`; its name says how many values are hidden ("Filters, 1 value hidden").
- Each line is a button with `aria-expanded` and `aria-controls` (the chip group); Enter and Space toggle it. Tab goes line by line, the open group's chips right after their line, then Reset to default, then Show all. The chips of a closed group are not Tab stops, not even while they fold away (`inert`).
- Chips are toggle buttons (FilterChip) in a labelled group per filter.
- Opening and closing fold with the shared motion (`Fold`, `together`): the group that closes and the one that opens move at the same time, so the panel does not grow then shrink; nothing moves with reduced motion (`instantWhenReduced`).
- High contrast: the panel and the open funnel are outlined; the badge has an outline.
