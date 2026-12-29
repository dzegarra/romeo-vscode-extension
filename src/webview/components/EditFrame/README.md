# EditFrame

The amber frame that says a planner is being edited (059/FR-002, FR-017).

## Props

`editing`: the frame shows. Keep it mounted and change the prop, so it can move. The parent must be positioned (`position: relative`).

## Rules

- An overlay over the whole panel, footer included: 4 px at the top, 2 px at the sides and bottom, `--warning`.
- Takes no space, lets every click through (`pointer-events: none`), covers no text or control.
- Above the board (`z-index: 20`), under popovers and dialogs.
- Decoration only (`aria-hidden`): the footer's `EditingLine` and the lock button say it in words.
- Built here: baby-ui, shadcn and Spectrum UI have no such overlay.

## Behaviour

Entering: the top edge draws from the right (the lock button's side) in 400 ms; the sides and bottom fade in from 100 ms. Leaving: everything fades quickly, then the top edge resets. Only `transform` and `opacity`, as CSS transitions, so a quick toggle carries on from where it is. Reduced motion: instant.
