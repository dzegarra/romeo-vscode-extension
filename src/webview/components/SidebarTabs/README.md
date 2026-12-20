# SidebarTabs

The three tabs of the sidebar, Now, Work and PRs (010 story 1). A thin wrapper of `Tabs` (components/Tabs, baby-ui `tabs`, underline): the selected tab's underline slides from tab to tab on the kit's 200 ms measured slide (none under reduced motion) and runs edge to edge of its tab.

## Props

`tabs` (each: `id`, `label`, `count?` as a number or "9+", `highlight`, `accessibleLabel`); `selected`; `onSelect`; `idPrefix?` (ties each tab to its panel: `<prefix>-tab-<id>` and `<prefix>-panel-<id>`).

## Rules

- A count of 0, or an unknown count, draws no number (FR-003): an unknown source never reads as "nothing waits".
- `highlight` draws the count in the accent: something needs the user.
- PRs shows the count of PRs with a note (052 FR-010), capped at "9+", in the accent; 0 shows none.
- The labels share the width; at 260 px they still fit with their counts.

## Behaviour

- WAI-ARIA tabs from the kit: `tablist` with `tab` buttons, one tab stop, ←/→ wrapping, Home and End, and automatic activation: moving the focus selects the tab.
- Each tab's accessible name is in words ("Now, 3 need you"); the count bubble is hidden from screen readers.
