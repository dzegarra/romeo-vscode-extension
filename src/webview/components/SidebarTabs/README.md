# SidebarTabs

The three tabs of the sidebar, Now, Work and PRs (010 story 1). The selected tab's underline slides from tab to tab (Motion `layoutId`, spring 500/40; no transition under reduced motion) and runs edge to edge of the bar.

## Props

`tabs` (each: `id`, `label`, `count?` as a number or "9+", `highlight`, `accessibleLabel`); `selected`; `onSelect`; `idPrefix?` (ties each tab to its panel: `<prefix>-tab-<id>` and `<prefix>-panel-<id>`).

## Rules

- A count of 0, or an unknown count, draws no number (FR-003): an unknown source never reads as "nothing waits".
- `highlight` draws the count in the accent: something needs the user.
- PRs shows the count of PRs with a note (052 FR-010), capped at "9+", in the accent; 0 shows none.
- The labels share the width; at 260 px they still fit with their counts.

## Behaviour

- WAI-ARIA tabs (research R6): `tablist` with `tab` buttons, one tab stop (roving tabindex), ←/→ wrapping, Home and End, and automatic activation: moving the focus selects the tab.
- Each tab's accessible name is in words ("Now, 3 need you"); the count bubble is hidden from screen readers.
- High contrast: the selected bar and the count are outlined.
