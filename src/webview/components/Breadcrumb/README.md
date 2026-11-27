# Breadcrumb

The parents of an item, as a quiet line under its title: "in", type tiles and ids, and the nearest parent's title.

## Props

`items: { id, type, title }[]`, top first; optional `onOpen(id)`: the crumbs become buttons that open their item (same look; hover raises, focus rings).

## Rules

Ancestors show tile and `#id` (title in the tooltip); the nearest parent adds its title, the only part that shortens. Stops silently at a parent the user cannot read. Custom levels show like any other.
