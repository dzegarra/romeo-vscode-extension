# SprintGroup

A sprint in the list: its header, then its cards (in progress first) and the closed row at the end. No state sections (018 FR-001).

## Props

Every prop of SprintGroupHeader, plus `children` (WorkItemCards in order, then the ClosedRow); `hiddenCount?` (cards plus closed, for the folded line); `stickyTop?` (px under the page top where the header sticks: the sticky toolbar's height); `allHidden?`, `hiddenByFilters?`, `onShowHidden?`.

## Rules

A sprint shared by several followed teams appears once, with every team (003/FR-004). A sprint with no card of mine keeps its header and says "Nothing assigned to you in this sprint." (004 story 2).

- Every card hidden by filters (`allHidden`): the header stays, a dashed line says "Every card of this sprint is hidden by filters.", then the ghost button "N hidden by filters" calls `onShowHidden` (the page opens the filter panel).
- Sticky (019 FR-015): with `stickyTop`, the header is `position: sticky` under the toolbar, collapsed too, until the next sprint's header pushes it out; scroll only, no animation. Only while stuck (an IntersectionObserver sentinel sets `data-stuck`): page background, a hairline and `--shadow-card`. Layers: toolbar and its open filter panel (3) above the header (2) above the cards.

## Behaviour

`treeitem` level 1, `aria-expanded`; Space, ← and → fold and unfold it.

- Lane (031 FR-001–003): the group is a framed lane with a 4 px left edge in `--lane` (set inline from `teams[0]`: its override, else `var(--team-N)`, else `--accent`): full while `status` is running, 55 % otherwise. The header carries an opaque 8 % tint of it (hover: `--raised-hover`). The edge's tooltip names every team. "Other items" is a dashed grey lane with no edge and no tint. Lanes are 10 px apart (SprintTree). `overflow: clip`, not `hidden`, so the sticky header keeps working; stuck, the header is square with the card shadow.
- Folded (031 FR-009): the body is a line "N cards hidden" that folds in and out (height and opacity, the body's `FOLD` timing, padding on an inner element so height 0 is truly 0) ("1 card hidden"; nothing when N is 0); working-on cards fold away too. Loading: the body is "Loading cards…". Stuck: the header keeps the lane's flow height (a margin of the height line 2 gives up), so nothing below moves. The team tooltip is on the edge (8 px target) and the name.
- Unfold motion (031 FR-014): a sprint opened by itself (click, Space, ←/→) cascades its cards from 5 px above (`data-enter="cascade"` on the list, 35 ms apart, timing of motion.tsx `FOLD_ROW`); a bulk expand drops them together (`together`, no delay). Not on first render, not for cards added later; reduced motion: fade only.
