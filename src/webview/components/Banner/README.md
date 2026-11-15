# Banner

A message above the list about the data: throttled or not up to date.

## Props

`kind`: `throttled` | `stale`; `title`; `text`; `actionLabel?`; `remaining?` (throttled: the share of the wait left, 0–1); `onAction`.

## Texts

- throttled: "Azure DevOps asked to slow down" / "Refreshing again at 14:32." A thin line runs down to that time.
- stale: "Not up to date" / "Last refreshed 14:20. Trying again." with Retry.

## Rules

The list stays usable below. Warning tints for throttled, info tints for stale; text in `fg` and `fg-muted`.

## Behaviour

`role="status"`.
