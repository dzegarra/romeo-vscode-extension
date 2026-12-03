# Implementation Plan: Sprint timeline polish

**Branch**: `sidebar-upgrade` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Summary

Two-line first column (021 abbreviations); OLD (= `vscode-azdo-workitems`) review rows, groups, option and flash; merged sprint brackets; a picker for 100+ iterations; scope switch right; Whole team fixes. Second list: FR-013–FR-022.

## Technical Context

Only what this feature adds to docs/architecture.md:

- **Performance Goals** (006 budget, SC-004):
  - "Reviewed by you" reuses 020's reads: the active list (API-PR-7, my vote) and the closed-by-reviewer list (API-PR-15). The latter's `minTime` widens from 14 days to the axis start: one read when the chosen iterations change, then every 10 minutes as today.
  - The vote moment comes from the PR's threads (API-PR-12, `VoteUpdate`): one read per reviewed PR. A closed PR's threads are final (disk cache); an active PR's are re-read on a new iteration only.
  - Days off (FR-022): API-TEAM-15/-18/-19 per team and chosen iteration, not only the current one. A past sprint's are final: read once, disk cache; current/future keep the hourly read.
  - With the option off, none of these reads is made for the timeline. Every other change adds no request.

## Constitution Check

- I: merged label from the names; abbreviations from 021's `refAbbrev`; no type, state or team name in code.
- II: unknown or failed review data → no group; no vote moment → no vote mark; no team read → no team names.
- III: no write. IV: Performance Goals. V: API-PR-7, -12, -15 verified; T006 records a `VoteUpdate` fixture.
- VI: merge, review rows and segments, teams, picker order/filter, confetti strength are pure, tested on the four processes.
- IX UI: three canvas variants (rows, merged bracket, picker); the rest ports or fixes the owner described.

**Gate**: passes.

## Project Structure

```text
# built (US1–US3): axis.ts, sprintMerge.ts, sections.ts, reviewRows.ts, viewModel.ts, types.ts,
#   pullRequestStore.ts, timelineController.ts, TimelineRow, RefBadge, TimelineAxis, IterationPicker,
#   TimelineHeader, TimelineOptions; package.json (three settings)
src/core/timeline/teamSections.ts    # FR-011 person's teams (items' area paths vs teams read)
src/webview/timeline/App.tsx, page.css, TimelineAxis, PersonSection  # flash, NOW z-order, OFF clip
src/core/timeline/rows.ts, teamSections.ts  # FR-018 no Removed; FR-020 others' Done bars
src/core/timeline/reviewRows.ts      # FR-021 OLD reviewRow segments + forecast; FR-015 optional filter
src/core/sidebar/viewModel.ts        # FR-015 Now tab follows includeOptional
src/core/cards/confetti.ts           # new: port of OLD fun/cardConfetti.ts, duration from the setting
src/webview/components/ WorkCard (CardConfetti), SidebarView (overlay scrollbar), IterationPicker
  (draft + Apply, width, max height, bold range), TimelineSection (FR-019 fold)
src/store/timelineController.ts      # FR-014 loading state before every read; FR-022 days-off targets
src/store/daysOffStore.ts            # FR-022 sprint per target, past sprints cached on disk
```

**UI** (built rows of US1–US3 removed: their stories are the reference):

| Component / screen            | Path | Reference                                                 | States                                          |
| ----------------------------- | ---- | --------------------------------------------------------- | ----------------------------------------------- |
| Row flash                     | port | OLD `header-legend.css` `row-flash`, `row-flash-long`     | flashing                                        |
| Person header teams, NOW, OFF | port | OLD `teamBoardModel` team badges; current TimelineSection | one team, several, none; OFF under first column |
| Waiting-review bars           | port | OLD `reviewRow` segments, `Legend.tsx` colours            | fresh, due soon, overdue, forecast              |
| Card confetti                 | port | OLD `CardConfetti.tsx` + `.module.css`                    | just finished, fading, gone                     |
| Picker Apply, scrollbar       | fix  | owner's description (no canvas)                           | draft, applied; overflow, none                  |

## Decisions

- **Built (US1–US3)**: merge label = longest run of whole words all names share, else "N sprints", tooltip with teams; merge key = equal start and finish days, current if any member is, one lane. Groups "WAITING FOR REVIEW" and "REVIEWED BY YOU" (folded first); reviewed = others' PRs with my vote ≠ 0, span publication → vote, thin line to close/now. Time note = OLD `reviewNote` on 021's clock. Picker: filter, ticked first, "Iterations N".
- **Flash**: OLD's `row-flash-long` (10 s) in a CSS module on tokens; no reduced-motion override (owner).
- **NOW and OFF**: NOW's z-index above the sticky person headers; OFF on the bars' layer, under the first column.
- **Person's teams**: teams read whose area paths hold the person's items; comma-joined after the summary, tooltip when cut.
- **Apply**: the picker keeps a draft of ticks (and Reset changes the draft); Apply posts one iterations message and closes; closing drops the draft. Width +30 px; max height `min(75vh, window − header)`. Current: date range bold, badge removed.
- **Loading**: footer loading state set before every timeline read, cleared when drawn.
- **Optional reviews**: one source, `PrOptions.includeOptional`, applied by 021's `clock.ts` filter in the PRs tab, the Now tab and "Waiting for review".
- **Scrollbar**: native bar hidden (`scrollbar-width: none`); a thin thumb in VS Code's `scrollbarSlider` colours drawn over the right edge, only while the content overflows.
- **Confetti**: OLD's pieces and opacity (0.30 → 0.12) for `cards.confettiMinutes` after the PR's close or the item's finish; 0 = off.
- **Review bars**: due = publication + `maxWaitHours` in working time (021 clock). Segments `wait` (or `dueSoon` when late) publication → min(now, due); `overdue` due → now; else a dashed `wait` now → due (the forecast).
- **Background**: new token `page` (theme var, no palette): sidebar `--vscode-sideBar-background`, panels `--vscode-editor-background`. `html`/`body` and the page's sticky surfaces use it; `--bg` and all component colours keep 021's values.
- **Removed / Done / fold**: Removed rows dropped in the model; others' Done items get bars from the state history already read for them (a new read only if T024 finds none, checked against 006); "reviewed" gets the fold handling of the other group ids.

## Data

`RowLabel { abbrev?, pr?, sprint?, state? }`, `Bracket.names?`, `TimelineRow.note? { text, tone }`, section id `reviewed`, `PersonSection.teams?` (built, `types.ts`).

## Messages

Settings: `romeo-azdo.timeline.mergeSprints` (default true), `romeo-azdo.timeline.showReviews` (default true, written by the options panel), `romeo-azdo.cards.confettiMinutes` (default 60, 0 = off).

## Checks

1. Test org, three teams on synced sprints: one bracket "Sprint 3", full names on hover; setting off: three brackets.
2. Scrum, normal mode: `[icon] PBI 123 [icon] PR 45 · Sprint 3 · Active` / title; first group reads PLANNED.
3. One PR waiting for me and one I approved: rows under both groups, time left and "✓ merged …", no Checkout. Option off: both groups go, and no reviewed read is logged.
4. 120 iterations: the picker fits the window and filters; 22 ticked: the button reads "Iterations 22".
5. Footer ID click: 10 s flash, also with reduced motion on.
6. Whole team: NOW over the person headers, their teams named, OFF hidden under the first column when scrolled.
7. Picker: ticks load nothing until Apply; footer loading note after Apply; bold current range.
8. One optional review: hidden in PRs, Now and timeline; shown after "Show optional". Overflowing sidebar keeps its width. Merged PR card: confetti for the set minutes.
9. A past sprint with my days off chosen: its OFF days drawn; one read pair, none on redraw.
10. No Removed rows; "Reviewed by you" opens; colleague's Done item has bars; waiting PR: due-soon / overdue colours and forecast.

**Live results (2026-12-03)**, test org, real Gateway, stores and controller: 1 one bracket "Iteration 2" (2 names), off: 3. 3 waiting PR 46, reviewed 72/74 "✓ merged", no Checkout; off: no reviewed reads. 4 order, filter, "Iterations 4" (120 items: owner). 8 optional PR 47 hidden in Now, PRs, timeline until on; PR 87 card `finishedAt`. 9 past sprint OFF drawn, one read pair, 0 on redraw and rerun. 10 no Removed rows; segments overdue / due soon + forecast / fresh. Owner (VS Code): 2, 5–7, the look and others' Done bars OK; fixed: a jump into a folded person and folded section stopped after the first unfold.
