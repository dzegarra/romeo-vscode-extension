# Toast

The message after a card move made without a dialog (059/FR-013), on Base UI's toast (not `sonner`, which injects styles the webview CSP blocks).

## Props

`toast` (`{ id, message }` or `null`), controlled by the caller: a new `id` or message replaces the one shown and restarts the time, `null` takes it away. `onUndo` adds the "Undo" button, after which it goes. `onDismiss` says it went by itself or by Undo; it is not called for a `null` from the caller. `offset` is the distance from the bottom of the view, to clear the panel footer. `timeout` is 8000 ms; `0` keeps it.

## Rules

One message at a time, fixed at the bottom, centred. The Popover surface: no border, `--popover`, `--shadow-pop`. The time pauses while the pointer or the keyboard focus is on it (and while the window has no focus). Base UI's polite live region says it; F6 moves to it and Escape closes it.

## Motion

It fades and rises in, and leaves the same way (`--duration-base`, `--ease-ui-out`). Reduced motion: instant.
