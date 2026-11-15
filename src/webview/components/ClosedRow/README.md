# ClosedRow

"3 closed": the fold that keeps finished work out of the way.

## Props

`count`, `expanded`, `children` (the closed cards), `onToggle`.

## Rules

Holds cards in Completed or Removed (004/FR-007); Resolved and Unknown stay in the sections. Closed cards are transparent with muted titles. The fold state is remembered by the webview.

## Behaviour

`treeitem` level 2, `aria-expanded`.
