# Button

A thin wrapper over baby-ui `button` (`components/ui/button`, installed untouched), narrowed to the approved set (057 FR-002, board "Catalogue · Buttons"). No CSS of its own: style comes from the kit's variants and sizes, and our tokens through the Tailwind theme.

## Props

`variant`: `primary` | `secondary` | `ghost` | `link` | `icon` | `raw`; `compact`; `inline`; `block`; `icon?` (a glyph name); `label` (required for `icon`: the accessible name and tooltip); `focused`; `pressed`; `expanded`; `folds`; `controls`; `disabled`; `busy?` + `busyLabel?`; `tabIndex?`; `children`; `onClick`.

## Rules

Kit mapping: primary = `default`, secondary = `outline`, ghost = `ghost`, link = `link`, raw = `raw`, icon = `ghost` at an icon size.
Sizes: `sm` 32 px is the default, `compact` is `xs` 24 px (icon: `icon-sm` 32 / `icon-xs` 24). `link` is `xs` by default; `link inline` and `raw` sit in a line of text, with no box. `pressed` and `expanded` draw the on state: blue tint (`accent-soft` fill, `accent-line` edge). One focus ring, 50 % disabled, one busy look. A row's small outlined action is `secondary compact`. Menu rows, tabs and switches are not Buttons.

## Behaviour

`busy`: text variants show the kit's spinner and `busyLabel`. Icon variant: the glyph turns in `link` colour (0.9 s linear), the name and tooltip become `busyLabel` (default `label` + "…"), `aria-disabled` (not `disabled`, so focus stays), presses ignored; when `busy` ends the glyph finishes its turn. Reduced motion: nothing turns; colour and label still change.
