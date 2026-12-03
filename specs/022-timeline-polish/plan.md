# Implementation Plan: Sprint timeline polish

**Branch**: `sidebar-upgrade` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Summary

The first column gets two lines with RefBadges carrying type abbreviations (021). The review rows, their two groups, the "Display your PRs to review" option and the footer flash are ported from OLD (= `vscode-azdo-workitems`). Sprints with the same dates merge into one bracket. The picker scales to 100+ iterations; the scope switch moves right; three Whole team fixes. Canvas first for rows, merged bracket and picker.

## Technical Context

Only what this feature adds to docs/architecture.md:

- **Performance Goals** (006 budget, SC-004):
  - "Reviewed by you" reuses 020's reads: the active list (API-PR-7, my vote) and the closed-by-reviewer list (API-PR-15). The latter's `minTime` widens from 14 days to the axis start: one read when the chosen iterations change, then every 10 minutes as today.
  - The vote moment comes from the PR's threads (API-PR-12, `VoteUpdate`): one read per reviewed PR. A closed PR's threads are final (disk cache); an active PR's are re-read on a new iteration only.
  - With the option off, none of these reads is made for the timeline. Every other change adds no request.

## Constitution Check

- I: the merged label is computed from the names (shared words), and the abbreviations come from 021's `refAbbrev`. No type, state or team name in code.
- II: review groups are hidden while unknown or failed. A missing vote moment draws the row from publication to now with no vote mark. A person whose items have no team read gets no team names.
- III: no write.
- IV: see Performance Goals.
- V: API-PR-7, -12 and -15 are already verified. Reading threads for vote moments is OLD's read on the same endpoint as API-PR-14. T-US2 records a `VoteUpdate` thread fixture of the test org before any code.
- VI: the merged-sprint grouping and label, the review rows and groups, the person's teams and picker ordering and filtering are pure functions in `src/core/timeline`, with tests on the four processes.
- IX UI: three variants with a blocking design task (rows, merged bracket, picker). The rest are ports or CSS fixes.

**Gate**: passes.

## Project Structure

```text
src/core/timeline/axis.ts            # FR-006 bracket merge (option), shared-words label, tooltip
src/core/timeline/sprintMerge.ts     # new: group by dates, shared-words label ("Sprint 3" / "N sprints")
src/core/timeline/sections.ts        # FR-002 "PLANNED"; FR-003 "waiting" + "reviewed" sections
src/core/timeline/reviewRows.ts      # new: port of OLD reviewedTimeline.ts + reviewNote (FR-003, FR-004)
src/core/timeline/viewModel.ts       # review rows via reviewRows.ts, no checkout action; label parts for FR-001
src/core/timeline/teamSections.ts    # FR-011 person's teams (from items' area paths vs teams read)
src/core/timeline/types.ts           # RowLabel line-1 parts, ReviewRow note, Bracket.names
src/store/pullRequestStore.ts        # reviewed: minTime from the axis start; vote threads
src/store/timelineController.ts      # option showReviewed, mergeSprints; skip review reads when off
src/webview/components/ TimelineRow (two-line label, review look), RefBadge (abbrev on), TimelineAxis
  (merged bracket, NOW over person headers), IterationPicker (filter, scroll, ticked first, max height),
  TimelineHeader (scope switch first on the right), TimelineOptions (new switch), TimelineSection (OFF clip)
src/webview/timeline/App.tsx, page.css  # flash (OLD row-flash, 10 s, no reduced-motion rule), z-order
package.json                         # two settings
```

**Structure Decision**: logic beside the timeline modules; UI in the existing components.

**UI**:

| Component / screen            | Path    | Reference                                                     | States                                          |
| ----------------------------- | ------- | ------------------------------------------------------------- | ----------------------------------------------- |
| TimelineRow first column      | variant | canvas (to draw), current TimelineRow                         | WI, PR row, no sprint, compact unchanged        |
| Sprint bracket (merged)       | variant | canvas (to draw), current TimelineAxis brackets               | merged, nothing shared, current, setting off    |
| IterationPicker               | variant | canvas (to draw), current IterationPicker                     | 120 items, 22 ticked, filtered, empty filter    |
| Review rows and groups        | port    | OLD `Body.tsx` (`ReviewRows`, FoldSection), `WorkItemRow.tsx` | waiting fresh/soon/overdue, reviewed, merged    |
| TimelineOptions switch        | port    | OLD `TimelineHeader.tsx` option                               | on, off                                         |
| Header right group            | port    | current header, switch moved                                  | Mine, Whole team                                |
| Row flash                     | port    | OLD `header-legend.css` `row-flash`, `row-flash-long`         | flashing                                        |
| Person header teams, NOW, OFF | port    | OLD `teamBoardModel` team badges; current TimelineSection     | one team, several, none; OFF under first column |

## Decisions

- **Merge label**: the longest run of whole words shared by every name, in order ("Team 1 Sprint 3", "Team 2 Sprint 3" → "Sprint 3"). Identical names: the name. Nothing shared, or only digits or punctuation: "N sprints". Native tooltip: every full name with its team.
- **Merge key**: equal start and finish dates (calendar days, the iteration's own dates). A merged bracket is current if any member is. It takes one lane in the stacking.
- **Groups**: "WAITING FOR REVIEW" (009's queue, as today, folded by `defaultFolded`) and "REVIEWED BY YOU" (folded at first, as OLD). The `inProgress` id stays; its title becomes "Planned".
- **Reviewed by you**: PRs of others where my vote ≠ 0, active or closed after the axis start. OLD's row: span from publication to my vote (vote mark), a thin line to close or now, "✓ merged Mon 3" / "abandoned Mon 3" at the close.
- **Time note**: OLD `reviewNote` on 021's `core/reviews/clock.ts` (fresh, soon "due Mon 10:00 · 5 h left", "overdue 3 h"), right-aligned where Checkout was.
- **Picker**: max height = the window minus the header, scroll inside, a filter box (every word must match name or team), ticked ones first. No virtual list unless the story with 150 items is slow; the button reads "Iterations N".
- **Flash**: OLD's `row-flash-long` keyframes (blink, hold, fade, 10 s) in a CSS module on tokens. The 1.6 s timer becomes 10 s. No reduced-motion override (owner).
- **NOW and OFF**: NOW's z-index goes above the sticky person headers; OFF moves to the bars' layer, under the first column.
- **Person's teams**: the teams read whose area paths hold the person's items (the snapshot's items). Names are comma-joined after the summary, with a tooltip when cut.

## Data

```ts
// types.ts
RowLabel { abbrev?: string; pr?: { id: number; abbrev: "PR" }; sprint?: string; state?: string }
Bracket { names?: string[] }          // merged: full names for the tooltip
TimelineRow { note?: { text: string; tone: "fresh" | "soon" | "overdue" | "closed" } } // replaces review action
Section["id"]: ... | "reviewed"
PersonSection { teams?: string[] }
```

## Messages

- Setting `romeo-azdo.timeline.mergeSprints` (boolean, default true).
- Setting `romeo-azdo.timeline.showReviews` (boolean, default true): "Display your PRs to review"; the options panel writes it.

## Checks

1. Test org, three teams on synced sprints: one bracket "Sprint 3", full names on hover; setting off: three brackets.
2. Scrum, normal mode: `[icon] PBI 123 [icon] PR 45 · Sprint 3 · Active` / title; first group reads PLANNED.
3. One PR waiting for me and one I approved: rows under both groups, time left and "✓ merged …", no Checkout. Option off: both groups go, and no reviewed read is logged.
4. 120 iterations: the picker fits the window and filters; 22 ticked: the button reads "Iterations 22".
5. Footer ID click: 10 s flash, also with reduced motion on.
6. Whole team: NOW over the person headers, their teams named, OFF hidden under the first column when scrolled.
