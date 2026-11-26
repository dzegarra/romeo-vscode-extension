# WorkItemCard

A work item at the requirement level (or a task with no requirement above it): status ring, title, parents, meta, chips, and its tasks.

## Props

`id`, `title`, `type` (`{ name, color, icon }`), `state` (`{ name, category, color }`), `assignee?` (shown only when not you), `breadcrumb?`, `tasks?` (TaskRow props), `expanded?`, `markers?` (Marker props), `predecessors?` (`{ id, title, state }[]`, for the waiting tooltip), `effort?`, `tags?`, `devLinkCount?`, `changed`, `changedAt?`, `density` (`normal` | `compact`, default normal), `level` (default 3), `selected`, `focused`, `hovered`; `onOpen`, `onOpenDetails?` (id), `onToggle`, `onCopyLink`, `onSelectId`.

## Layout

1. Status ring (with a small clock badge when waiting), title (2 lines, then an ellipsis), the assignee's avatar when it is not you. The title comes first.
2. Breadcrumb as a quiet line under the title: "in" + parents.
3. Meta: type tile, `#id`, the state name as text (the ring already shows the category), the effort pill; at the right the task mini-bar ("1/3" with a fold chevron) and the development link count.
4. Chips: assigned to someone else, waiting for N, duplicates, on no sprint board; then up to two tags and "+N".
5. Task rows on a `sunken` strip. Folded by default when every task is done.

## Density (010 FR-013)

- **Normal**: everything above.
- **Compact**: the title on one line, then one line of signals: type tile, `#id`, state, the tasks bar (without its fold chevron) and the development link count. No parents, effort, chips or task rows.
- The page decides the density of each card: a click on a compact card unfolds it to normal; a click on the top part of a normal card (its title line, `data-card-head`) folds it back. Enter and Space do the same. The unfolded cards are kept by the view.

## Track and working on

`track` draws the Track under the signals line (full in Normal, six segments in Compact; see Track). `workingOn` (`here` or `worktree`) adds a branch icon, or a worktree icon, after the title: the item's branch is checked out in this window, or in another worktree of the open repository (010 FR-007). Both are absent when their facts are not known.

## States

Rest; hover (lift, spotlight, quick actions); selected (accent soft fill, `accent-line` border, glow); keyboard focus (2 px ring, quick actions); changed since you last looked (6 px accent dot left of the title); closed (transparent, muted title, inside the ClosedRow fold).

## Quick actions

Open details (only with `onOpenDetails`), Open in browser and Copy link, as icon buttons at the top right on hover and focus. Pointer shortcuts: not in the tab order and hidden from screen readers, because Enter and the context menu do the same (004/FR-020). Open details is the first one (012). With `onOpenDetails`, the `#id` is also a link (a button out of the tab order, underlined in the link colour while the card is hovered) that calls it; a click on it neither unfolds nor selects the card. The context menu entry Open comes from the page (`data-vscode-context` with `adoKind: workItem`, set on `[data-id]` by `markMenuTargets`). "Start a branch" joins them in phase two.

## Motion

When the page bumps `changedAt` (a refresh raised this item's revision), the card flashes the accent tint once (600 ms); the changed dot pops in; when the state changed too, the ring turns into its new shape (400 ms). Nothing moves with reduced motion (004/FR-021).

## Waiting tooltip

The "Waiting for N" chip opens a WaitingTooltip (a Radix tooltip) on hover, and while the card has keyboard focus; Escape closes it. Needs `predecessors`.

## Behaviour

`treeitem` level 3, `aria-expanded` when it has tasks; its name reads "Product Backlog Item 24, Pay with a saved card, Committed", the changed dot is the description "Changed since you last looked". Enter opens it in the browser, Space or → shows the tasks.
