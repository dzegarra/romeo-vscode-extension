# Skeleton

One block of a loading placeholder, a thin wrapper over baby-ui `skeleton` (`components/ui/skeleton`, installed untouched), 057 T034. The component that loads owns the layout and the `aria-busy` region; the blocks are `aria-hidden`. No CSS module.

## Props

`width?` (full by default), `height?`, `shape?` (`line`, `circle`), `className?`, `style?` (a position inside a board).

## Rules

- `track` fill, because the kit's `card` fill disappears on cards and popups; a 2 s sweep, none with reduced motion.
