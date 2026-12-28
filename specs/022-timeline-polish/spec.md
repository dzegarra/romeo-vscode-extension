# Feature Specification: Sprint timeline polish

**Feature Branch**: `sidebar-upgrade`

**Created**: 2026-12-03

**Status**: US1–US3 built; second list added 2026-12-03 (FR-013–FR-021, US6, US7)

**Input**: The owner's change list of 2026-12-03 (Sprint timeline part); port first from the old project (`vscode-azdo-workitems`). Needs 014, 015 and 021 (RefBadge type abbreviation, FR-005).

## Old files (port source)

- Review rows and groups: `pullRequests/reviewedTimeline.ts`, `reviewedRequests.ts`, `reviewDue.ts`, `teamReviewsTimeline.ts`; `views/timeline/sprintTimelineModel.ts` (the `reviewed` rows), `webview/components/Sections.tsx`.
- View option: `views/timeline/timelineView.ts` (`showReviewed`, setting `appearance.timelineShowReviewed`), `webview/components/TimelineHeader.tsx`.
- Footer flash: `webview-shared/flash.ts`, `views/timeline/webview/timeline.tsx` (`flashRow`), `media/timeline/header-legend.css` (`row-flash`, keyframes `row-flash-long`; its reduced-motion rule is not ported).
- People's teams: `views/board/teamBoardModel.ts` (team badges of a person's items, "3 teams" in the summary).
- Card confetti: `fun/cardConfetti.ts` (`CARD_CONFETTI_MS` becomes the setting), `webview-shared/components/WorkCard/CardConfetti.tsx` + `.module.css`; not gated by OLD's fun setting.
- Waiting-review bars: `views/timeline/sprintTimelineModel.ts` (`reviewRow`: `wait` / `dueSoon` / `overdue` segments, dashed forecast to due), `pullRequests/reviewDue.ts`.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Rows that say what they are (Priority: P1)

FR-001, FR-002.

**Independent Test**: open the timeline on a Scrum and a Basic project at 300 px: rows read `[icon] PBI 123 · Sprint 3 · Committed` / title, PR rows `[icon] PBI 123 [icon] PR 45 · Sprint 3 · Active` / title; the first group reads PLANNED.

**Acceptance Scenarios**:

1. **Given** a row without a sprint (backlog), **Then** no SprintChip and the state follows the badges.
2. **Given** compact mode, **Then** the row is the one line of 014, abbreviation off.

---

### User Story 2 - Pull requests to review as in the old timeline (Priority: P1)

FR-003–FR-005.

**Independent Test**: on the test organization with one PR waiting for the user and one the user approved this sprint: one row under each group; switch the option off: both groups go.

**Acceptance Scenarios**:

1. **Given** a waiting PR due tomorrow, **Then** its row shows the time left with the old review-clock colour (021/FR-009); past due, "overdue" in the old wording.
2. **Given** a reviewed PR that was merged, **Then** its row shows "✓ merged <day>" at that day; abandoned shows "abandoned <day>".
3. **Given** a reviewed PR the user voted on in a chosen iteration, **Then** it is under "Reviewed by you" with the user's vote events drawn the old way.

---

### User Story 3 - A header that fits (Priority: P2)

FR-006–FR-008, FR-013, FR-014.

**Independent Test**: three teams with "Team N Sprint 3" on the same dates: by default one bracket "Sprint 3"; setting off, three stacked brackets (014).

**Acceptance Scenarios**:

1. **Given** merged sprints with nothing in common in their names, **Then** the label is "N sprints" and the tooltip lists them.
2. **Given** one of the merged sprints is current, **Then** the bracket is in the current accent and shows the days left.
3. **Given** 120 iterations, **When** the picker opens, **Then** it fits the window, scrolls inside, and a filter box narrows the list.
4. **Given** 22 iterations ticked, **Then** the picker button stays one line ("Iterations 22") and the ticked ones are listed first.
5. **Given** ticks changed, **Then** nothing loads until Apply; closing without Apply drops them (FR-013, FR-014).

---

### User Story 4 - Find the row (Priority: P2)

FR-009.

**Independent Test**: click an ID in the footer: the row flashes as in the old timeline; it animates under reduced motion too.

---

### User Story 5 - Whole team headers (Priority: P3)

FR-010–FR-012.

**Independent Test**: Whole team with someone who has items in two teams: their header names both; scroll a day off under the first column: its OFF label is hidden by it.

---

### User Story 6 - Sidebar: optional reviews, scrollbar, confetti (Priority: P2)

FR-015–FR-017, FR-023.

**Independent Test**: one optional review: hidden in PRs, Now and the timeline; "Show optional": shown in all three. An overflowing list keeps its width. A PR merged on the test org: confetti fading, gone after the set minutes (0: none). Sidebar, timeline and details take the theme's background.

---

### User Story 7 - Timeline rows fixed (Priority: P1)

FR-018–FR-022.

**Independent Test**: test org: a Removed item is gone; "Reviewed by you" opens; Whole team shows a colleague's Done item with bars; a PR due in 3 h has a due-soon bar and a dashed forecast, one past due an overdue segment; days off of a past chosen sprint are drawn.

### Edge Cases

- Review list not read yet or failed: no review groups (unknown means silent); an empty group is not shown.
- A PR to review that also links one of the user's work items: it shows once, in its review group.
- Merge setting on and sprints with equal dates but one name: one bracket, the name once.
- A person whose items have no team read (area outside the teams): no team names.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: In normal mode, a row's first column (the Board family's row label, 058) has line 1: work item RefBadge with type abbreviation (021/FR-005), PR RefBadge with abbreviation on PR rows, and the title; line 2: SprintChip, state. Compact mode unchanged.
- **FR-002**: The group of non-finished work items is labelled "Planned".
- **FR-003**: PRs to review are drawn with the old review rows (own look and events), in "Waiting for review" (009's queue) and "Reviewed by you" (PRs the user voted on in the chosen iterations' dates), ported from the old project.
- **FR-004**: Review rows have no Checkout button; they show the time left, overdue (old review-clock rules) or the merged/abandoned day.
- **FR-005**: View option "Display your PRs to review", on by default, kept as a user setting, shows or hides both review groups.
- **FR-006**: A setting (on by default) merges sprints with the same start and finish dates into one bracket, labelled with the words their names share ("Sprint 3"), else "N sprints"; full names in a native tooltip. Current and days left as 014.
- **FR-007**: The Iterations picker keeps within the window, scrolls its list, has a filter box, lists ticked ones first, and stays responsive with 100+ iterations and 22 ticked.
- **FR-008**: The Mine / Whole team switch is the first control of the header's right-hand group.
- **FR-009**: A footer ID click scrolls to the row and plays the old `row-flash` highlight (10 s), always, reduced motion included (owner, 2026-12-03).
- **FR-010**: Whole team: the NOW line is drawn above the people's headers.
- **FR-011**: Whole team: a person's header names the teams their work items belong to (teams read, matched by area path), no request added.
- **FR-012**: Whole team: OFF labels are clipped by the first column like the bars.
- **FR-013**: Picker: "Apply" beside "Reset" commits the ticks (nothing read or redrawn before; closing drops them); the popup is as wide as the People picker (`PickerPopover`); max height 75 % of the window; current iterations: bold date range, no "Current" badge.
- **FR-014**: Every timeline read (iteration change included) shows the footer's loading note.
- **FR-015**: `romeo-azdo.reviews.includeOptional` (020's "Show optional", already a setting) drives the PRs tab, the Now tab and the timeline's "Waiting for review".
- **FR-016**: The sidebar's vertical scrollbar is an overlay, shown only on overflow; the content width never changes.
- **FR-017**: Cards of a merged PR or finished work item keep OLD's confetti for `romeo-azdo.cards.confettiMinutes` (default 60; 0 = off) after the merge or finish.
- **FR-018**: The timeline draws no Removed work items (Mine and Whole team).
- **FR-019**: "Reviewed by you" folds and unfolds from its label like the other groups.
- **FR-020**: Whole team: Done items of every person get their state bars.
- **FR-021**: Waiting-review rows: OLD's `reviewRow` segments (`wait` / `dueSoon` / `overdue`) and dashed forecast from NOW to due.
- **FR-023**: The page background (not cards, rows or other components) is the theme's: sidebar background in the sidebar, editor background in the panels (timeline, details). Component colours are unchanged.
- **FR-022**: Days off are drawn for every chosen iteration, past ones included, not only each team's current sprint (bug, also in OLD).

## Success Criteria _(mandatory)_

- **SC-001**: With three synced teams, the header is two bracket rows shorter by default than with the merge setting off.
- **SC-002**: At 300 px the rows, review rows and flash match the old timeline in both themes (ui-check against the approved boards and the old components).
- **SC-003**: The picker opens and filters 120 iterations without visible delay and never leaves the window.
- **SC-004**: "Reviewed by you" costs at most the old project's reads (one per chosen period, kept as 019b); hiding the option makes no review read; FR-022 adds 2 reads per team and past chosen sprint, once (final, disk cache); all other changes add no request.

## Assumptions

- Canvas round before code (owner, 2026-12-03): the two-line first column, the merged sprint bracket and the Iterations picker. The review rows, groups, option, flash and Whole team fixes are faithful ports or fixes, checked in stories.
- Merged label is the shared part only, never a list (owner, 2026-12-03).
- "Reviewed by you" uses the reads verified for the old project; any not in docs/azure-devops-api.md is checked on the test organization before code (constitution V).
- Second list (owner, 2026-12-03): the owner described the picker, scrollbar and bold range exactly, so no canvas round; confetti and review bars are faithful ports.
- The setting names follow the extension's settings; type abbreviations come from 021, no type names in code.
