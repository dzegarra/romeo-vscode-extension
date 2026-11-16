# WaitingTooltip

What a waiting card waits for: each open predecessor with its ring, id, title and state.

## Props

`predecessors: { id, title, state }[]`.

## Behaviour

Opens from the waiting chip on hover and while the card has keyboard focus (004/FR-019), as a Radix tooltip around a Tooltip bubble (the card owns the trigger).
