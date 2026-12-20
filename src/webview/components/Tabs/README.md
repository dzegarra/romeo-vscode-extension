# Tabs

Underline tabs over baby-ui `tabs` (`components/ui/tabs`, installed untouched), 057 FR-004, board "Catalogue · Menus and tabs".

## Props

`tabs` (each: `value`, `label`, `count?` as a number or "9+", `highlight?`, `ariaLabel?`, `disabled?`, `id?`, `controls?`), `value`, `onValueChange`, `label?` (the list's name).

## Rules

The list is 32 px with a hairline under it; the tabs share the width. Labels in the display face, fg-muted to fg when selected, the weight stays; no hover fill. The 2 px accent underline slides between tabs on the kit's 200 ms measured slide (none under reduced motion). The count is a `Badge` (`count`, `sm`); `highlight` makes it solid accent. Arrow keys move and select (kit); a disabled tab is skipped. Focus: the kit's ring inside the tab.
