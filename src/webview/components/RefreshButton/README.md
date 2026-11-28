# RefreshButton

Refresh with a busy state: the arrows turn while a load runs. An icon button (see Button) for any view that can reload: the timeline, the sidebar, the details panel.

## Props

`busy`; `onRefresh`; `label` (default "Refresh"); `busyLabel` (default "Refreshing…"); `focused`; `tabIndex`.

## States

- Idle: the refresh glyph, name and tooltip `label`.
- Busy: the arrows turn in the `link` colour, name and tooltip `busyLabel`; presses are ignored. When `busy` ends the glyph finishes its turn, then rests.
- Pass `busy` for every load the button stands for, not only the ones it started.

## Accessibility

- `aria-disabled="true"` while busy, not `disabled`: focus stays on the button.
- No live region of its own: the footer or status text of the page is the spoken status.
- Reduced motion: nothing turns; the colour and the name still change.
- No CSS here: the look lives in Button.
