# Button

A button: primary, secondary, ghost, or an icon-only button.

## Props

`variant`: `primary` | `secondary` | `ghost` | `icon`; `block`; `icon?` (a glyph name); `label` (required for `icon`: the accessible name and tooltip); `focused`; `tabIndex?`; `children`; `onClick`.

## Rules

28 px high, `radius-sm`, 12.5 px medium label. One primary per view state. Icon buttons are 24 px and always have a `label`. High contrast: every variant gets the `outline` border.

## Behaviour

A real `<button>`. Focus: 2 px `ring` outside.
