# ScopeToggle

Whose work a view draws: **Mine** or **Whole team** (015 FR-001). One choice kept per user, shared by the Sprint timeline and the future Track board.

## Props

`value` (`mine` | `team`); `onChange?(value)`; `disabled?` (not connected); `disabledReason?` (the tooltip of the disabled group).

## Rules

- 28 px high, a 1 px `hairline-strong` box with 1 px inner padding; each value 24 px high, 8 px side padding, 500 12/16.
- On: `accent-soft` fill, `accent-line` border, `fg`. Off: `fg-muted`, `raised-hover` on hover.
- Disabled: 40 % opacity, nothing changes; the reason is the tooltip.
- Sits right after the iteration picker, which stays the title of the page.

## Behaviour

A radio group named "Whose work" (`role="radiogroup"`, `aria-checked`): one tab stop on the value that is on; the arrow keys move the focus and choose. Pressing the value that is on does nothing.
