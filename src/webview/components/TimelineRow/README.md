# TimelineRow

One row of the Sprint timeline (014): a pinned (sticky) label on the left, over the page's one frosted strip (`.tl-pinned`, as the old Planner, PLANNER-34), whose chevron slot is always reserved so labels align, the item's bars and marks on the lane. Two densities; children when the parent gives them.

## Props

`row` (a `TimelineRow` of `core/timeline/types.ts`); `density` (`normal` | `compact`); `dayCount`; `flashed?`; `level?` (children); `onOpenItem(id, kind)`.

## Rules

- The parent sets `--day-width` (px) and `--label-width`; every position is `day * --day-width`.
- Normal (022): two lines. Line 1 (12/16, `--fg-muted`): chevron, the work item `RefBadge` with its type abbreviation (state-coloured, Completed filled), on a PR row the PR badge ("PR") after it, then " · " separated `SprintChip` (rows with a sprint), the state (ring and name; a PR says it as text), "here" and the next step (amber when it is your move, blue when not reached, grey when in flight; cut with "…" first). Line 2: the title (13/18, under the first badge; 600 when expanded). Compact: one line, the same `RefBadge` (its tooltip then carries the sprint line, no chip), bars 14 px (PR bars 6 px).
- Bars: Proposed a solid tint of its colour over `--bg` with a 1 px inset edge (`notStarted`: light 18 %, strong 38 % dark / 50 % light, custom 55 %, T052); in progress 55 %, its label black or white by the fill; dashed for review; approximate fades in from the left; asleep shows "zz". Task to do: fg 10 % with a solid `--hairline-strong` edge. Implementation and Draft labels are `--fg`. Only days off are striped.
- Marks at rest: problems only (conflicts, a failed CI run). Completed and Removed end in a round badge.
- a busy row says it loads; a flashed row is highlighted for a moment.
- Expanding: the chevron turns and the trunk line grows down from it on the same 180 ms (`TREE_DRAW`, `TRUNK`); the children animate as in `TimelineChildRows`. Story `ExpandCollapse` replays it.
- Read-only (`row.readOnly`, another person's row, 015): no button (Checkout, whatever `action` says), no hover read of commits; `linkText` is said after the bar, amber when it is the user's move (`linkTone` "need": "your review 5 h", "Ana waits") and in link colour when only their work waits ("your #124 waits on it"); a `side` text ("CI failed") comes first.
