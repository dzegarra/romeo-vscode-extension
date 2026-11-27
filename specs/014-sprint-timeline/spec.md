# Feature Specification: Sprint timeline (first slice)

**Feature Branch**: `main` (solo project)

**Created**: 2026-11-27

**Status**: Draft

**Input**: "Start the Sprint Timeline, migrated from the old project (README section 5, `docs/rules/5-sprint-timeline.md`), reusing as much as possible, its React components first."

An editor tab with the user's work of the current sprint on a working-days axis: one row per work item, drawn with the states it went through, and under it its pull requests with their phases and events. This is the first slice of the migration (specs/README.md, phase three). **Later spec**: past sprints and moved-out items, Whole team and days off, Reviewed by you, the base-branch (develop) lane, which comes with CI and coverage. Old rule ids are cited as `TIMELINE-n`.

**UI path**: every piece is a port of the old timeline components ("port and generalize", design-system.md): header, axis and NOW line, work item / PR / task rows, sections, legend, skeletons, footer, the zZ mark. The table with references is in [plan.md](plan.md).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - My work items on the sprint axis (Priority: P1)

**Open Sprint Timeline** (a button in the sidebar title, and the command palette) opens one editor tab. The axis has one column per working day of the team (API-TEAM-4) of the current sprint that ends first, among the user's teams, plus 2 days after it (TIMELINE-2, TIMELINE-31); every work item of the user's sprint list (004) is drawn on that axis, whatever its sprint. A NOW line marks the present. Each row is a work item: type marker, `#id`, state, title; its bar draws the states it went through day by day.

**Why this priority**: it is the timeline; everything else hangs under these rows.

**Independent Test**: on each of the four test projects, open the timeline: one row per item of the sidebar list, each bar coloured by its states, with the item's final completion as a round badge.

**Acceptance Scenarios**:

1. **Given** items in the current sprints, **When** the tab opens, **Then** every item of 004's list has one row in 004's order, finished ones under DONE THIS SPRINT (US4).
2. **Given** an item that moved Proposed → InProgress → Completed, **When** its history is read, **Then** its bar has one span per state in the state's process colour (Proposed hatched), and the Completed or Removed moment is a round badge (tooltip: state, time, who), nothing after it (TIMELINE-35).
3. **Given** the history is not read yet, **When** the row draws, **Then** it shows the current state since its state change date, approximate (left edge fades, tooltip says so), and is redrawn when the history arrives.
4. **Given** the `#id`, **When** clicked, **Then** the Work Item Details panel (012) opens on it.

---

### User Story 2 - A work item's pull requests and tasks (Priority: P2)

A click on a row expands it to its pull requests, then its tasks without a pull request (TIMELINE-18). A PR row draws its phases: Implementation → Draft → Review → Ready to merge, then "✓ merged Fr 16" or what stops its merge (TIMELINE-17, TIMELINE-52). At rest only problems show (✕ failed CI, ⚠ conflicts); on hover or focus every event shows: pushes, CI runs, reviewers, votes, comments, auto-complete (TIMELINE-27, TIMELINE-33).

**Why this priority**: the PR phases are what the old timeline was used for most, but rows without them already help.

**Independent Test**: on the Agile test project (repository `playground`), expand an item with one merged and one open PR and one task without a PR: two PR rows with their phases and one task row.

**Acceptance Scenarios**:

1. **Given** an expanded row, **When** its PRs' histories are read, **Then** each PR row shows its phases with dates from its threads (publication, votes) and its pushes; merged PRs are faded; abandoned ones are not drawn.
2. **Given** a PR row hovered for the first time, **When** its commits and its linked task's history are read, **Then** Implementation starts at the earlier of its first commit and its task's activation (TIMELINE-20, TIMELINE-39).
3. **Given** a task without PR, **When** shown, **Then** it is drawn in progress (with Create pull request, 008), to do (hatched) or done (faded).
4. **Given** the user's rows that need them (010's needs-you), **When** the tab opens, **Then** those rows are expanded; the user's own expand and collapse choices are remembered per id; Collapse all folds every row.
5. **Given** a work item still InProgress after one of its PRs was published, **When** drawn, **Then** that span reads "In review", dashed (generalized TIMELINE-36).

---

### User Story 3 - Waiting for my review (Priority: P3)

Under WAITING FOR REVIEW, each PR that waits for the user's review (009) is a row from its publication to now, with Checkout (009) (TIMELINE-11, TIMELINE-55). Folded it says "2 waiting".

**Acceptance Scenarios**:

1. **Given** no PR waits, **When** drawn, **Then** the section is folded and says "none waiting".
2. **Given** Checkout clicked, **When** it runs, **Then** it runs 009's review checkout.

---

### User Story 4 - Reading the timeline comfortably (Priority: P4)

Zoom (− + reset, and the wheel with a modifier) from "fit" to 1000 % (TIMELINE-48, TIMELINE-49); Normal / Compact rows (TIMELINE-32); a legend (TIMELINE-34); view options (TIMELINE-45 minus those of the later spec): group completed items, PR events always visible, show weekends (TIMELINE-53), dim completed (TIMELINE-46). DONE THIS SPRINT folds, folded at first, and says "3 Done · 1 Removed" by state (TIMELINE-56).

**Acceptance Scenarios**:

1. **Given** a zoom change, **When** done, **Then** it applies at once and is saved; the label column stays sticky while the grid scrolls sideways.
2. **Given** any view option toggled, **When** done, **Then** the view redraws without a request.

---

### User Story 5 - Forgotten work (opt-in) (Priority: P5)

With `asleepAfterDays` set (0, off, by default), an InProgress item whose fields and tasks were not updated for that many working days gets the zZ mark on the spans without update, and the footer lists it; a click on its id there scrolls to and flashes the row (TIMELINE-8, TIMELINE-51). Off by default because it encodes one team's rule (constitution I).

### Edge Cases

- No sprint dates on any current sprint: no axis; the tab says so (constitution II).
- No current sprint or empty list: the tab says "Nothing in the current sprint", like the sidebar.
- A history that cannot be read: the row keeps its approximate bar; a PR row says "History could not be read".
- A state not in the metadata (hidden, API-PROCX-7): drawn in a neutral colour with its name; no warning.
- Moments on a day off: drawn at the start of the next working day unless weekends are shown.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The timeline MUST open in one editor tab (reused), from a sidebar title button and a command.
- **FR-002**: Rows MUST be the items of 004's list, in its order; no other item source.
- **FR-003**: The axis MUST follow US1 (sprint ending first, team working days, 2 days after, up to 1 day before when a PR started earlier, TIMELINE-2); a NOW line within it.
- **FR-004**: State spans MUST come from the item's updates (API-WI-6, API-WI-19), coloured by the process state colour; categories, never state names, decide hatching (Proposed), badges (Completed, Removed) and "In review" (InProgress) (constitution I).
- **FR-005**: PR phases MUST come from the PR, its threads (API-PR-4), iterations (API-PR-5) and PR builds (API-BLD-2); what is not known is drawn approximate, never guessed as a fact.
- **FR-006**: The first commit of a PR MUST be read only on first hover or focus of its row (or when events are always visible). The commits endpoint is not yet in docs/azure-devops-api.md: it is verified before use (constitution V).
- **FR-007**: Actions MUST reuse existing flows: Details (012), Create pull request (008), review Checkout (009), open PR. No new write.
- **FR-008**: Expansion state, density, zoom and view options MUST persist (expansion per id in webview state; the others as settings).
- **FR-009**: The zZ mark MUST be off unless the user sets `asleepAfterDays` > 0.
- **FR-010**: The footer MUST say what loads ("the state history of 3 work items and the PR events of 2 PRs") (TIMELINE-50); first load shows header, axis and skeleton rows.
- **FR-011**: Every component MUST handle loading, empty and error states, in dark and light themes, and nothing animates with reduced motion.

### Request budget (constitution IV)

- Opening the tab: 0 new list requests (004, 008, 009 data are reused); one updates read per visible work item, keyed by `id:rev`, kept on disk (a revision never changes).
- Expanding a row: per PR, its threads, iterations and builds once, keyed by its last commit and votes; a closed PR once per session (TIMELINE-29). Collapsed rows cost nothing.
- Hovering a PR row: its commits and its task's updates once.
- No polling; nothing while the tab is hidden; reads go under the feature `sprintTimeline` in the request log.

## Success Criteria _(mandatory)_

- **SC-001**: On the four test projects, every item of the sidebar list has a row whose spans match its history in Azure DevOps.
- **SC-002**: Opening the tab with 20 items costs at most 20 requests the first time and 0 the second (cache).
- **SC-003**: Expanding a row with 3 PRs costs at most 9 requests, and none the second time.
- **SC-004**: No type, state or field name of one process appears in the timeline's code.

## Assumptions

- The old components are good-looking and are ported, generalized to the process (design-system.md), not redesigned.
- The axis follows the old behaviour (one merged axis, the sprint that ends first), as the owner chose on 2026-11-27.
- Team days off (capacity) are left for the later spec; weekends come from the team's working days.
