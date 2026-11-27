# Breadcrumb

The parents of an item, as a quiet line under its title: "in", type tiles and ids, and the nearest parent's title.

## Props

`items: { id, type, title }[]`, top first; optional `onOpen(id)`: the crumbs become buttons that open their item (same look; hover raises, focus rings); `titles`: `nearest` (default, the cards) or `all` (the details header).

## Rules

By default, ancestors show tile and `#id` (title in the tooltip) and the nearest parent adds its title, the only part that shortens. With `titles="all"` every parent shows its title: an ancestor's stops at 220 px with an ellipsis, the nearest parent's takes the space left and shortens first; tiles and ids never shrink; one line, never wrapped. Stops silently at a parent the user cannot read. Custom levels show like any other.
