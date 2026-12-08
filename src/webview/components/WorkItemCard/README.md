# WorkItemCard

A work item as a card, drawn from the shared `WorkItemCardModel` (018 FR-002): the same card in the Work tab, the Now queue and Working on. Ported from the old project's WorkItemCard; no PR rows, no "you" pills, no CI foot, no confetti.

## Props

`card` (`WorkItemCardModel`), `type` (`{ name, color, icon }`) and `state` (`{ name, category, color }`): the model carries only their names, so the process's colours and icon come as props; `menuLevel?` (017); `density` (`normal` | `compact`); `selected?`, `highlighted?`, `skeleton?` (loading); `level?` (tree level, default 3); `onOpenDetails?` (the id becomes a link) and `onChangeState?` (the state pill becomes a button; without it, or with `card.readOnly`, it is a label). The track area reads `card.itemTrack` (038): nothing to pass.

## Normal

Shell: WorkCard (tone, faded, removed, selected, current). Then, top to bottom, each line only when it has content:

1. Head: RefBadge (type icon and id), TeamBadge (only when the model has a team), the xs Avatar of the assignee (the empty avatar when unassigned); at the right (wraps below when the width is short) the here mark (branch pulses here, worktree icon still), then the StateButton.
2. Title (2 lines at most).
3. Parent line: the up-arrow, "#22 Title" when the parent is not a card of the view.
4. MetaBadges: priority (P1 red, P2 amber), then tags.
5. Blockers (alert-triangle, one line each, cut with an ellipsis): "Waits on #16 · User 2 · Active" (id, assignee and state of the predecessor; the tooltip has the titles); amber when resolving it is your move.
6. The PR tracks (`PrTracks`, under a hairline): one quiet row per open PR (`!123`, compact MiniTrack, station), the branch hint, then the caption naming the next step with "N merged" and "+N more".
7. Tasks line: the bar, "1 of 4 tasks done · 2 in progress" (green when all done), effort at the right ("5 pts"); "no tasks yet" without tasks. With tasks or pull requests the left part is a button (PR count, chevron) that opens the fold: a row per task (id, its PR chips, title, assignee) then a row per PR linked to no task (chip, title, author); FOLD motion with CHILD_ENTER stagger (cap 4), a short fade with reduced motion. Nothing to fold: no button. Chips and ids post openPullRequest / openDetails; task rows and chips are 017 targets.

## Compact

Two lines, every card exactly 48 px: id, title, here mark, state dot (process colour, hollow for an unknown state) and avatar; then the first PR's row (`PrTracksCompact`: `!123`, compact bars, station, "+N", merged count), a waiting mark and the tasks count. On a density switch the card's real height tweens 0.20 s and the two faces crossfade (WorkCard); with reduced motion the height jumps and the new face fades in 0.10 s.

## Right-click and clicks

The root carries the 017 target (`data-id`, `data-level`, `data-type-name`; `markMenuTargets` adds `data-vscode-context`), and every part inside inherits it. `data-card-head` marks the head: the page folds a card back by a click on it. The id button and the state pill stop the click, so the card is not selected by them. The page keeps the tree's one tab stop (the root has `tabIndex` -1).
