# PullRequestCard

A pull request: the user's own (008) or one waiting for their review (009). The same surface as WorkItemCard, so a list of both reads as one.

## Props

`id`, `repoName`, `title`, `statusLabel` (008's status text), `tone` (`yourMove` | `inFlight` | `ready` | `auto` | `done`), `mine`, `author?` (someone else's pull request), `isDraft`, `completed`, `required?` and `waitedDays?`, `overdue?` (reviews), `updatedSinceVote?` (009 scenario 4), `vote?` (`{ label, kind: approve | wait | reject }`, the history), `workItemIds?`, `density` (`normal` | `compact`, default normal), `level` (default 2), `selected`, `focused`, `hovered`; `onOpen`, `onCopyLink`.

## Layout

1. The pull request glyph in the tone's colour (draft, open, merged or closed shape: the shape tells the state without colour), the title (2 lines, then an ellipsis), the author's avatar on a review.
2. Meta: `!id`, the status text (in the tone's colour when it is your move or ready), on a review the waiting time ("Waiting 3 days", in the warning colour with its clock when overdue: after the user's `romeo-azdo.reviews.overdueAfterDays`, 010 FR-022).
   On a review the author pushed to after my -5 vote, the meta also says "Updated since your vote" (accent, with the refresh glyph; "Updated" in compact). In the history ("Reviewed recently", a folded section at the end of the PRs tab) it says my vote after the fact ("You approved", success; "You are waiting for the author", warning; "You rejected it", danger), each with its own glyph (check, alert, x) so the shape tells it without colour.
3. Chips: "Required" (accent) or "Optional" on a review; the linked work items `#id`, up to two and "+N"; the repository as quiet text at the right of that line.

## Tones

The core maps 008's status to a tone: **your move** (changes requested, conflicts, CI failed) in the danger colour, **in flight** (draft, CI running, waiting for approval or a policy) muted with an accent glyph, **ready** and **auto** (will complete automatically) in the success colour, **done** (completed, abandoned) faded like a closed work item.

## Density (010 FR-013)

- **Normal**: everything above.
- **Compact**: the title on one line, then `!id`, the status and the waiting time as "3d". No repository or chips.
- As for WorkItemCard, the page unfolds a compact card on a click, and a click on the title line (`data-card-head`) folds it back. Enter and Space do the same.

## States

Rest; hover (lift, spotlight, quick actions); selected; keyboard focus (2 px ring); completed (transparent, muted title).

## Behaviour

`treeitem` (level 2 by default). Its name reads "Pull request 51, Tokenize cards before saving them, by User 2, Waiting for approval, required, waiting 3 days". Enter opens it in the browser. The quick actions (Open in browser, Copy link) are pointer shortcuts, out of the tab order (004/FR-020).
