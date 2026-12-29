# Button

A thin wrapper over baby-ui `button` (`components/ui/button`, installed untouched), narrowed to the approved set (057 FR-002, board "Catalogue · Buttons"). No CSS of its own: style comes from the kit's variants and sizes, and our tokens through the Tailwind theme.

## Props

`variant`: `primary` | `secondary` | `warning` | `ghost` | `link` | `icon` | `raw`; `compact`; `inline`; `block`; `icon?` (a glyph name); `label` (required for `icon`: the accessible name and tooltip); `focused`; `pressed`; `expanded`; `folds`; `controls`; `disabled`; `busy?` + `busyLabel?`; `tabIndex?`; `title?` (tooltip of a text button with no `label`); `haspopup?`; `ariaLabel?`; `testId?`; `children`; `onClick`.

## Rules

Kit mapping: primary = `default`, secondary = `outline`, ghost = `ghost`, link = `link`, warning = `warning` (solid amber, only for the way out of a mode, e.g. the planners' "Done"), raw = `raw`, icon = `ghost` at an icon size.
Sizes: `sm` 32 px is the default, `compact` is `xs` 24 px (icon: `icon-sm` 32 / `icon-xs` 24). `link` is `xs` by default; `link inline` and `raw` sit in a line of text, with no box. `pressed` and `expanded` draw the on state: blue tint (`accent-soft` fill, `accent-line` edge). One focus ring, 50 % disabled, one busy look. A row's small outlined action is `secondary compact`. Menu rows, tabs and switches are not Buttons.

## Behaviour

`busy`: text variants show the kit's spinner and `busyLabel`. Icon variant: the glyph turns in `link` colour (0.9 s linear), the name and tooltip become `busyLabel` (default `label` + "…"), `aria-disabled` (not `disabled`, so focus stays), presses ignored; when `busy` ends the glyph finishes its turn. Reduced motion: nothing turns; colour and label still change.

## Segments

`Segments` (`Segments.tsx`) is a row of toggle segments over baby-ui `toggle-group` (`components/ui/toggle-group`, installed untouched). Props: `label` (the group's accessible name), `value`, `onChange(value)`, `options: {value, label, icon?, title?, disabled?}[]`, `compact?` (24 px; default 32), `disabled?`, `multiple?` (then `value` and `onChange` carry arrays). The selected segment is the blue tint (`accent-soft` fill, `accent-line` edge). Arrow keys move focus (kit roving focus).

## SplitButton

`SplitButton` (`SplitButton.tsx`) is a main action with a chevron that opens its alternatives, over baby-ui `split-button` (`components/ui/split-button`, with `button-group`, installed untouched). Props: `variant` (`primary` for the next step, `secondary` beside it), `icon?`, `children` (the main text), `onClick`, `menu` (`MenuItem`s of components/Menu), `menuLabel?` (the chevron's name), `busy?` + `busyLabel?` (only the busy main button shows), `disabled?`, `tabIndex?`, `open?` / `defaultOpen?` / `onOpenChange?`, `testId?`. Size `sm` 32 px for both segments; the chevron turns while the menu is open (a flip under reduced motion). With no alternatives use a plain `Button`; the "Checked out" state is text with a check, not a control.
