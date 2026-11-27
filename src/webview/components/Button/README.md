# Button

A button: primary, secondary, ghost, link (text on a heading line), mini (a row's small outlined action), or an icon-only button.

## Props

`variant`: `primary` | `secondary` | `ghost` | `link` | `mini` | `icon`; `block`; `icon?` (a glyph name); `label` (required for `icon`: the accessible name and tooltip); `focused`; `disabled`; `tabIndex?`; `children`; `onClick`.

## Rules

28 px high, `radius-sm`, 12.5 px medium label. One primary per view state. `link` is 24 px high, 6 px padding, 12 px label and 12 px icon, link colour, no fill. `mini` (013 Create PR) is 22 px high, outlined (`hairline-strong`), no fill, 11 px label and 12 px icon. Icon buttons are 24 px and always have a `label`. High contrast: every variant gets the `outline` border.

## Behaviour

A real `<button>`. Focus: 2 px `ring` outside.
