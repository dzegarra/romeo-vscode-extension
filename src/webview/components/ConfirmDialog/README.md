# ConfirmDialog

A yes/no question before an action that cannot be undone, such as Discard edits in the Members capacity view.

- A `Modal` (baby-ui's Dialog) with the text as its description and no body.

## Props

`title`, `text` (what the action does), `confirmLabel` (the action, e.g. "Discard edits"), `onConfirm()`, `onCancel()`.

## Rules

- The width and look of `Modal`, over its backdrop.
- Cancel (secondary), then the action (primary), on the right.

## Behaviour

`role="dialog"` (the kit's), named by the title and described by the text. Cancel has the focus on opening, so Enter does not destroy anything; Escape, Cancel and a press on the backdrop cancel, once each.
