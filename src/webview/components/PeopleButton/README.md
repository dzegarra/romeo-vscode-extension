# PeopleButton

The button "People N ▾" of the Whole team view (015 US1): it opens the people picker. The old PeopleButton, on our tokens.

## Props

`count` (the people shown, hand-picked and by team, once each); `open?` (the picker is open); `disabled?`; `controls?` (the id of the picker); `onClick?`. It forwards a `ref` to the button.

## Rules

- 28 px high, a 1 px `hairline-strong` border, radius-sm, 500 13 "People", a count pill (18 px, `track`, mono 500 11) that is always drawn, 0 too, then a chevron.
- Hover: `raised-hover`. Open: `accent-soft` with the `accent-line` border. Disabled: 40 %.
- The width does not change at runtime but with the digits of the count: nothing else is added.

## Behaviour

A real button with `aria-haspopup="dialog"` and `aria-expanded`. Its name says the count ("People, 4 chosen", "People, nobody chosen"); the tooltip says what it opens.
