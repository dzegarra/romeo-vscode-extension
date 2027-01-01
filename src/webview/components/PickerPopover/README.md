# PickerPopover

The trigger button and popup the Sprint timeline header's pickers share: `IterationPicker` (014) and `PeoplePicker` (015). A trigger and a `PopoverPanel` (baby-ui's `Popover`). baby-ui has no ready-made filtered checkbox picker, so this composition is ours.

## Props

`open`; `onOpenChange?`; trigger: `text`, `count?` (count pill, 0 too; leave out for the text alone), `glyph?`, `ariaLabel?`, `title?`, `disabled?`, `compact?` (passed to `Button`); popup: `label` (dialog name), `filterLabel`, `query`, `onQueryChange`, `filterEnd?` (after the filter box), `empty?` (a status at the top of the list), `children` (the list), `footer?`, `busy?`. The parent owns `open` and the query.

Parts: `PickerGroup` (`title`, `count?`, `label?`, `separated?`, `busy?`), `PickerRow` (`checked`, `onCheckedChange`, `name`, `leading?`, `trailing?`, `trailingTitle?`, `locked?`, `title?`, `emphasis?`), `PickerSeparator`, `PickerSkeleton`, and `Marked` (typed words in `<mark>`; text nodes only, never markup from the data).

## Rules

- Trigger: `Button` secondary, 32 px or 24 px with `compact` (the header pickers pass theirs on), optional leading glyph, text, optional count `Badge`, chevron.
- Popup: `min(var(--overlay), window - 8 px a side)` wide, at most 75 % of the window high, `bg-popover` surface; the filter row is the panel's header and the footer its footer; it mounts inside this component's root (not on the body), so it stays under the header. Only the list scrolls (the panel's body); the filter row and the footer stay.
- Rows: one height (`--row`), a checkbox, an optional leading visual, the name, trailing text.

## Behaviour

`aria-haspopup="dialog"` and `aria-expanded` on the trigger; the popup is a dialog. The filter has the focus when it opens; Escape empties the filter if it has text, else closes it and the focus goes back to the trigger; a click outside closes it and the focus stays where the reader clicked.
