# ScopeToggle

Whose work a view draws: **Mine** or **Whole team** (015 FR-001). One choice kept per user, shared by the Sprint timeline and the future Track board.

## Props

`value` (`mine` | `team`); `onChange?(value)`; `disabled?` (not connected); `disabledReason?` (the tooltip of the disabled group).

## Rules

- 28 px high, a 1 px `hairline-strong` box with 1 px inner padding; each value 24 px high, 6 px left and 8 px right padding, 500 12/16.
- Each value: a 14 px icon (`user` for Mine, `users` for Whole team), a 4 px gap, then the label. The icon is decorative (`aria-hidden`) and takes the text colour: `fg-muted` off, `fg` on. One look at every width, no icon-only mode.
- On: `accent-soft` fill, `accent-line` border, `fg`. Off: `fg-muted`, `raised-hover` on hover.
- Disabled: 40 % opacity, nothing changes; the reason is the tooltip.
- Sits right after the iteration picker, which stays the title of the page.

## Behaviour

A radio group named "Whose work" (`role="radiogroup"`, `aria-checked`): one tab stop on the value that is on; the arrow keys move the focus and choose. Pressing the value that is on does nothing.
