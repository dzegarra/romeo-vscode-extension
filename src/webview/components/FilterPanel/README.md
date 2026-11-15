# FilterPanel

The funnel button of the Work tab and, when open, its filters by type, state category and pull request status (010 story 4).

## Props

`open`; `groups` (each: `id` `type` | `category` | `prStatus`, `title`, `values` of `{ value, label, hidden, color? }`); `hiddenInUse`; `onToggleOpen`; `onToggleValue(group, value)`; `onShowAll`; `onReset`.

## Rules

- Each group lists only the values some card has, in process order (FR-020): a process with no `Resolved` category offers no Resolved chip. An empty group is not drawn; the PR group appears once 008 gives pull request statuses.
- The badge counts hidden values that some card still has (FR-009). A hidden value whose last card left the list is kept, but not counted.
- Footer: "N values hidden" (or "Nothing hidden"), **Reset to default** (nothing hidden; the search stays) and **Show all** (also clears the search).
- The panel opens under the toolbar, full width; the funnel sits at the end of the toolbar.

## Behaviour

- The funnel is a button with `aria-expanded` and `aria-controls`; its name says how many values are hidden ("Filters, 1 value hidden").
- Chips are toggle buttons (FilterChip) in a labelled group per filter.
- Opening and closing fold with the shared motion; nothing moves with reduced motion.
- High contrast: the panel and the open funnel are outlined; the badge has an outline.
