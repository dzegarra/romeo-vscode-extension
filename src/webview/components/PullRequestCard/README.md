# PullRequestCard

A pull request as a card, drawn from the shared `PullRequestCardModel` (018 FR-005): the same card in the PRs tab (mine, to review, reviewed recently) and the Now queue. Ported from the old project's PullRequestCard; no CI foot, no size, no review clock, no team-rule notes.

## Props

`card` (core `PullRequestCardModel`), `statusLabel` and `tone` (008's status text and reading: the glyph and colour of the status line), `autoComplete?` and `ciFailed?` (flags of the right-click menu), `updatedSinceVote?` (009 scenario 4), `vote?` (`{ label, kind }`, the history), `linked?` (the work item the PR links to as the page holds it: `{ id, title, type, state, team? }`; without it the head draws no work item badge), `density` (`normal` | `compact`), `level` (default 2), `selected`, `focused`, `hovered`, `ringHover?` (draws that reviewer's ring as on hover: stories); `onOpen`, `onCopyLink`.

## Normal

Shell: WorkCard (tone, completed, selected, current). Tone: your move amber, ready green, in flight or a review you owe blue (required review: amber), draft neutral; a completed PR keeps the normal background with a 2 px green frame, and nothing is faded (a reviewed PR is neutral, at full strength); ready: 1 px green edge and tint.

1. Head, left to right: the PR chip (state glyph and number; a click opens the PR), the linked work item's RefBadge, its TeamBadge, the author's xs Avatar (yours on your own PR); at the right the here mark.
2. Title (2 lines at most).
3. People line: "Required" (accent) or "Optional" on a review, the age on yours, your vote on a PR you reviewed; at the right every reviewer's avatar in a ring, required first. Colour is the vote (green approved, pale green with suggestions, amber waits for the author, red rejected, grey no vote); the line is the role (solid required, dashed optional). Your own PR without reviewers says "no reviewers yet".
4. The track, under a hairline: `TrackBars` of the PR (six bars, short names, the caption "CI · failed", "Merged · Mon 7 Dec"). The status text stays in the card's tooltip and accessible name. A merged PR draws its phases here instead (item 7).
5. Review notes (020 US4, review cards only, after the clock): "Your approval completes it" (green check), "N of your comments are still open" with "replies since your last comment" in blue, "Auto-complete is set: your approval may merge it right away" (amber merge glyph), "Verify the acceptance criteria of" and ID badges that open Details. Props `reviewNotes` and `verify`. Not in compact.
6. Notes: "3 open comments" (comment glyph); "Updated since your vote".

7. Phases (020 US5, any merged PR, normal only): prop `phases`, drawn by PhaseTimeline in place of the track. Their threads cost requests, so they are read only when the card is unfolded: the normal face calls `onReadPhases` once per unfold while `phases` is absent, and `phasesPending` draws `PhaseTimelineSkeleton` meanwhile. Neither (the read failed, or the dates are missing): the track. Compact keeps its MiniTrack and reads nothing.

## Vote rings

An `outline` (2 px, 1 px offset), so the avatar's box and its neighbours never move. On hover or focus the outline grows to 3 px and the offset to 0 inside the same footprint: a CSS transition of `outline-width` and `outline-offset`, 0.15 s on the design system's ease; with reduced motion it is instant. The tooltip (Hint) and the accessible name say the vote, then the role: "User 4 rejected · required", "You have not voted · optional". Rings take focus by script or click only (`tabIndex` -1: the page keeps the tree's one tab stop); the card's own name lists every reviewer.

## Compact (010 FR-013)

Two lines, every card 48 px: PR chip, title, here mark, the linked item's state dot; then the strip, status glyph and text, and a comment glyph when there are open comments. No rings: the page unfolds a compact card on a click and a click on the head (`data-card-head`) folds it back; Enter and Space do the same.

## Right-click and behaviour

The root is a `treeitem` and the 017 target: `data-pr`, `data-pr-key`, `data-pr-items` and the `data-pr-*` flags (open, draft, mine, ready, auto, ci-failed, review), read by `markMenuTargets`. Enter opens the PR in the browser; there are no quick actions: Enter and the context menu offer Open in browser and Copy link (canvas v208).

## Team rules (025)

Mine: `card.warnings` draw one line each before the clock (errors red with circle-x, warnings amber with alert-triangle; one clipped line, text in the tooltip). `card.cautions` draw the age (head) and the file count (foot) as OLD's soft amber chip (tinted background, bold); the rule is the tooltip. Review and reviewed: `card.reviewerNote` draws one amber line per rule, same look as a warning. No "Add label" button yet.

The caution chips are focusable (`tabIndex` 0) with the rule as `aria-label` as well as the tooltip, so the reason is not hover-only. The size chip sits in the existing foot row (no extra row). Compact cards draw neither warnings, cautions nor the reviewer note (two lines only), so there is no compact story.
