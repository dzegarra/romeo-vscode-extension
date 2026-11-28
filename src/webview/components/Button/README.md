# Button

A button: primary, secondary, ghost, link (text on a heading line), mini (a row's small outlined action), or an icon-only button.

## Props

`variant`: `primary` | `secondary` | `ghost` | `link` | `mini` | `icon`; `block`; `icon?` (a glyph name); `label` (required for `icon`: the accessible name and tooltip); `focused`; `disabled`; `busy?` + `busyLabel?` (icon: a job runs); `tabIndex?`; `children`; `onClick`.

## Rules

28 px high, `radius-sm`, 12.5 px medium label. One primary per view state. `link` is 24 px high, 6 px padding, 12 px label and 12 px icon, link colour, no fill. `mini` (013 Create PR) is 24 px high, outlined (`hairline-strong`), no fill, 11 px label and 12 px icon; it may take a `label` (name and tooltip) when its text is short, as "Today" does. Icon buttons are 24 px and always have a `label`. High contrast: every variant gets the `outline` border.

## Behaviour

A real `<button>`. Focus: 2 px `ring` outside.

`busy` (icon variant, 014 Refresh): glyph in `link` colour, no fill, no hover fill, default cursor, 360 degrees per 0.9 s linear (the footer spinner's timing); the name and tooltip become `busyLabel` (default `label` + "…"); `aria-disabled="true"` (not `disabled`, so focus stays) and presses are ignored. When `busy` ends the glyph finishes its turn, then rests. Reduced motion: nothing turns; colour and label still change. No live region: the page's own status says it.
