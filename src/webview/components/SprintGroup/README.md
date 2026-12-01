# SprintGroup

A sprint in the list: its header, then its cards (in progress first) and the closed row at the end. No state sections (018 FR-001).

## Props

Every prop of SprintGroupHeader, plus `children` (WorkItemCards in order, then the ClosedRow).

## Rules

A sprint shared by several followed teams appears once, with every team (003/FR-004). A sprint with no card of mine keeps its header and says "Nothing assigned to you in this sprint." (004 story 2).

## Behaviour

`treeitem` level 1, `aria-expanded`; Space, ← and → fold and unfold it.
