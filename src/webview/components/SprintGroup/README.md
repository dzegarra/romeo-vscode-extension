# SprintGroup

A sprint in the list: its header, then its cards (in progress first) and the closed row at the end. No state sections (018 FR-001).

## Props

Every prop of SprintGroupHeader, plus `children` (WorkItemCards in order, then the ClosedRow); `kept?` (the working-on cards, here first, drawn under the header only while it is folded; 019 FR-006); `stickyTop?` (px under the page top where the header sticks: the sticky toolbar's height); `allHidden?`, `hiddenByFilters?`, `onShowHidden?`.

## Rules

A sprint shared by several followed teams appears once, with every team (003/FR-004). A sprint with no card of mine keeps its header and says "Nothing assigned to you in this sprint." (004 story 2).

- Every card hidden by filters (`allHidden`): the header stays, a dashed line says "Every card of this sprint is hidden by filters.", then the ghost button "N hidden by filters" calls `onShowHidden` (the page opens the filter panel).
- Sticky (019 FR-015): with `stickyTop`, the header is `position: sticky` under the toolbar, collapsed too, until the next sprint's header pushes it out; scroll only, no animation. Only while stuck (an IntersectionObserver sentinel sets `data-stuck`): page background, a hairline and `--shadow-card`. Layers: toolbar and its open filter panel (3) above the header (2) above the cards.

## Behaviour

`treeitem` level 1, `aria-expanded`; Space, ← and → fold and unfold it.
