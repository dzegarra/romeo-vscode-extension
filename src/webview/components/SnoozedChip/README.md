# SnoozedChip

054: the "N snoozed" chip of a card, shared by the work item and pull request cards. Its stories show it alone; the cards' stories show it in place.

## Props

`snoozed`: the snoozed alerts, each with its message and `until`; `noun`: `team rule alerts` or `team rule warnings` (tooltip title and aria-label). Also exports `SnoozedTip` and `snoozedLabel` for the compact card.

## Rules

A `Badge` with `tone="snoozed"` and `bell-off`, focusable, with a tooltip listing each alert and when it comes back, and the "Right-click › Unsnooze team rule alerts" foot.

## Built on

A thin wrapper over `Badge` (baby-ui slug `badge`, `components/ui/badge`): tone outline, 16 px, bell-off. No CSS module.
