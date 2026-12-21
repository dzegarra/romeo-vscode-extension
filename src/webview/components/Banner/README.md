# Banner

A message above the list about the data: throttled, not up to date, or (025) items that need attention.

## Props

`kind`: `throttled` | `stale` | `alerts`; `title`; `text`; `actionLabel?`; `remaining?` (throttled: the share of the wait left, 0–1); `resolved?` (alerts: nothing left, muted); `snoozed?` (alerts: the items with snoozed alerts, "· M snoozed" with a bell-off glyph and a native tooltip, after the text); `onAction`.

## Texts

- throttled: "Azure DevOps asked to slow down" / "Refreshing again at 14:32." A thin line runs down to that time.
- stale: "Not up to date" / "Last refreshed 14:20. Trying again." with Retry.

- alerts: "3 work items need attention" in bold red, "(2 hidden by filters)" in normal weight, and Show only these / Show all. Resolved: "No work items need attention", muted.

## Rules

The list stays usable below. baby-ui `alert` (057 T035): `warning` for throttled, `info` on the `info-soft` fill for stale, `destructive` for alerts, the `raised` fill when resolved; tint with no edge, 16 px icon, title in the text colour at weight 500.

## Behaviour

`role="status"`.
