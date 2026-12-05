# SprintTree

The list of the sidebar: one ARIA tree with a single tab stop.

## Props

`label` (default "My sprint work"); `children`: SprintGroups. Lanes are 10 px apart (031).

## Behaviour

`role="tree"`, roving `tabindex`. Levels: sprint groups 1, status sections and the closed row 2, cards 3, task rows 4. Keys: ↑/↓ previous/next row; → unfold or enter; ← fold or go to the parent; Home/End; Enter opens the item; Space folds; Shift+F10 or the context menu key opens VS Code's context menu (Copy id, Copy link) (004/FR-014).
