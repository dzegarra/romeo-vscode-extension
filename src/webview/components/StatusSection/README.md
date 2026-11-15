# StatusSection

The cards of one state category inside a sprint, under a quiet header: category ring, label, count, hairline.

## Props

`category`: `InProgress` | `Proposed` | `Resolved` | `Unknown`; `count`; `expanded` (default true); `children` (the cards); `onToggle`.

## Rules

Order: In progress, Not started, Resolved, State not in the process; then the ClosedRow. Labels name the category, never a state of the process, so they read the same in every process. Cards keep the backlog order inside a section. A section with no card is not drawn (004/FR-016).

## Behaviour

`treeitem` level 2, `aria-expanded`; Space, ← and → fold it. Its fold state is remembered like the other folds.
