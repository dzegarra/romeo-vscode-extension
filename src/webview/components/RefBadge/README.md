# RefBadge

The id of a work item or a pull request: icon plus id without `#`, the one badge for every id in the webviews.

## Props

`kind`: `item` (`type`, `category?`, `stateName?`) | `pr` (`state`: `draft` | `active` | `merged` | `abandoned`, `needsYou?`); `id`; `size`: `sm` (16) | `md` (20); `title?`; `onClick?`; `tabIndex?` (`-1` inside a card).

## Rules

An item without `category` is neutral; with one it takes the category colour (Proposed dashed, Removed struck). An unknown icon id draws a dot. A PR needing the user is amber (`--warning-fg`), with the reason in the tooltip. The native tooltip reads type, id, title, state. With `onClick` it is a button and the click stops at the card around it.
