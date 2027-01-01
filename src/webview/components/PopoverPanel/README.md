# PopoverPanel

The popup under a trigger that the header pickers (`PickerPopover`), the legends, the view options and the Capacity settings share: baby-ui's `Popover` with an optional header, one scrolling body and an optional footer.

## Props

`open`; `onOpenChange?(open)`; `anchor` (ref of the trigger: a press on it is not an "outside" press, it toggles itself); `returnFocus?` (what Escape gives the focus back to, when not the anchor); `sideOffset?` (px under the anchor, default 4); `container?` (where it mounts; default the body); `id?`; `label` (the accessible name of the dialog); `busy?`; `initialFocus?(panel)` (the element to focus; default the first one); `className?` (width, gap and the custom properties `--panel-inset`, the side room of the header, body and footer, and `--panel-pad-y`, the room above the first part and under the last; `--panel-max` sets the tallest it grows); `size?` (`options`: `var(--overlay)` wide, `legend`: `var(--sheet)` wide, both without padding); `align?`; `header?`; `children` (the body); `footer?`.

## Rules

- The popover surface of the kit. Header and footer keep their height; only the body scrolls. Its height stops at the room the viewport leaves.
- The panel has no side padding: the header, the body and the footer each carry `--panel-inset`, so the body's scrollbar touches the panel's edge. The panel clips to its rounded corners.
- Enters and leaves with the kit's transition (none with reduced motion). Keep it rendered and switch `open`: a parent that unmounts it on close cuts the exit.

## Behaviour

A dialog named by `label`. Escape closes it and the focus goes back to the trigger; a click outside closes it and the focus stays where it went; a press on the trigger or on a Select menu of the body does not close it.
