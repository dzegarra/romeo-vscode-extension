# ConfirmDialog

A yes/no question before an action that cannot be undone, such as Discard edits in the Members capacity view.

- Library check: baby-ui's Alert Dialog (and shadcn's) are Tailwind components; the webview uses no Tailwind. Built here with MoveDialog's look.

## Props

`title`, `text` (what the action does), `confirmLabel` (the action, e.g. "Discard edits"), `onConfirm()`, `onCancel()`.

## Rules

- 400 px wide at most, a raised dialog with a pop shadow over a dimmed overlay; the page places the overlay over its content.
- Cancel (secondary), then the action (primary), on the right.

## Behaviour

`role="alertdialog"`, named by the title and described by the text. Cancel has the focus on opening, so Enter does not destroy anything; Escape, Cancel and a press on the overlay cancel.
