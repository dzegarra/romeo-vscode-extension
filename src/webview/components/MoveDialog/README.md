# MoveDialog

The confirmation of a move in the Release planner (032, port of the old MoveDialog): lists every write the move makes and the warnings.

## Props

`title`, `lines` (`{label, text, tone: plain | warn | error | ok}`), `dontAsk` (the kept "Don't ask for moves with no side effects"), `onConfirm(dontAsk)`, `onCancel()`.

## Rules

- 520 px wide at most, a raised dialog with a pop shadow over a dimmed overlay; the page places the overlay over the board.
- Lines: a mono label (link colour) and the text. `warn` (capacity) is amber, `error` (an order conflict) is red, `ok` is green; colour never carries the meaning alone, the text says it.
- Cancel and Move (primary); the checkbox is on the left.

## Behaviour

`role="dialog"`, named by the title. Move has the focus on opening; Escape, Cancel and a press on the overlay cancel. Move sends the checkbox as it was left.
