# PrBox

One box of the PRs tab (020): head (title, count, rule, `tools`), a `sub` line, an `options` row, then the cards. A tree item (`role="treeitem"`) of the tab's tree. Ported from the old project's `Panel` (`PrPanels.tsx`).

## Props

`title`; `count?`; `sub?` (shown with a count); `tools?` (head, at the right: the box's `DensityToggle`); `options?`; `loading?`; `failed?` with `onRetry?` and `retrying?`; `empty?` (the line at count 0); `children` (the card list); `className?`.

## States

- Loading: "Loading…", no count, no empty line (never "nothing" before the read ends).
- Empty: the `empty` line.
- Failed: a warning line with Retry (019), "Retrying…" while it reads; it replaces the cards of this box only.

`LateSub` is the reviews box's sub line ("1 overdue · 1 due soon", the non-zero parts); `OptionalDivider` is the "Optional" separator before the first optional review.

`BoxDivider` is the thin labelled line inside a box ("Reviewed · 2", "Completed · 1"; `OptionalDivider` is one of them), at full strength. `HiddenSub` is the mine box's sub line ("1 draft hidden · 1 completed hidden"). The options row holds `Button` (mini) and `PeriodSelect`.
