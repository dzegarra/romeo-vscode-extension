# Modal

The modal dialog the webview's dialogs share (`MoveDialog`, `SyncDialog`, `ConfirmDialog`): baby-ui's `Dialog` with a fixed header, one scrolling body and a fixed footer.

## Props

`title`; `description?` (said under the title; describes the dialog); `children` (the body); `footer?` (the buttons); `onClose?`; `dismissOnBackdrop?` (default true); `initialFocus?` (a selector, inside the dialog, of what has the focus on open); `className?`. The parent mounts and unmounts it: it is open while it exists.

## Rules

- The kit's look: its radius and shadow, the footer 24 below the body, end-aligned, 8 apart. The box has no side padding: the header, body and footer carry the 24 px inset, so the body's scrollbar touches the box's edge. `var(--dialog)` wide, at least 16 px from the window's edges, never taller than the window.
- Only the body scrolls; the title and the footer stay.

## Behaviour

`role="dialog"`, named by the title and described by the description; the page behind is inert. Escape and a press on the backdrop call `onClose` once.
