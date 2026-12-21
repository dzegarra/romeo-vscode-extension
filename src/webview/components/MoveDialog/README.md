# MoveDialog

The confirmation of a move in the Release planner (032, port of the old MoveDialog): lists every write the move makes and the warnings.

## Props

`title`, `lines` (`{label, text, tone: plain | warn | error | ok}`), `dontAsk` (the kept "Don't ask for moves with no side effects"), `onConfirm(dontAsk)`, `onCancel()`.

## Rules

- A `Modal` (baby-ui's Dialog): `var(--dialog)` wide, the lines are its body, the checkbox and buttons its footer.
- Lines: a mono label (link colour) and the text. `warn` (capacity) is amber, `error` (an order conflict) is red, `ok` is green; colour never carries the meaning alone, the text says it.
- 033: the Feature and the Epic of the move get a line each, labelled with their type name: `<title> · Start date a → b · Target date a → b`, `<title> · dates unchanged (a – b)` or `<title> · dates left alone: <reason>`; plain tone. At 300 px the dialog narrows and lines wrap.
- Cancel and Move (primary); the checkbox is on the left.

- A drop on a Feature (033 FR-007) lists the "Parent" line (old → new, `#id title`), the "Team" line and the "Sprint" line; the host writes them as plain lines.

- Several picked cards (033 FR-010): the title says "Moved N items?"; the lines are grouped per item, each labelled "#id" or "#id · <label>" (the 66 px label column wraps), then one "stay" line for the ones already there and the dates once for all.

## Behaviour

`role="dialog"`, named by the title. Move has the focus on opening; Escape, Cancel and a press on the backdrop cancel, once each. Move sends the checkbox as it was left.
