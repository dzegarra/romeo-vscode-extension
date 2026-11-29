# Feature Specification: Sprint timeline (first slice)

**Feature Branch**: `main` (solo project) | **Created**: 2026-11-27 | **Status**: Designs approved 2026-11-28

**Input**: "Start the Sprint Timeline, migrated from the old project, reusing its React components first." Old rules: `docs/rules/5-sprint-timeline.md` (`TIMELINE-n`).

An editor tab with the user's work of the chosen iterations on a days axis: one row per work item, drawn with the states it went through, and under it its pull requests with their phases and events. **Later spec (slice 2)**: past sprints as they were (moved-out items), Whole team and days off, Reviewed by you, the base-branch lane with CI and coverage, and their view options.

**UI path**: ports of the old timeline components ("port and generalize"); table in [plan.md](plan.md); approved boards on the canvas page "Sprint timeline".

## User Scenarios & Testing _(mandatory)_

### User Story 1 - My work items on the axis of the chosen iterations (Priority: P1)

**Open Sprint Timeline** (sidebar title button, command palette) opens one editor tab. An **Iterations** picker in the header lists the iterations of the user's teams (by team, with dates); several can be ticked; at first the current sprint of each followed team. The axis runs from the first chosen start to the last chosen finish (+2 days, TIMELINE-31) and draws every day; days no chosen iteration covers look like any other day (weekends and team days off are a solid band). Above the axis, a bracket per iteration (overlapping ones stack) shows name and dates, plus days left for a current one; the label hugs its own bracket; current iterations' brackets are in an accent colour. The header repeats no dates. With two teams drawn, a row's tooltip names its team. A NOW line marks the present.

Each row is a work item. **Normal**: line 1 its `RefBadge` without state colour (FR-012) and title; line 2 its `StateMarker`, a "here" mark when a linked branch is checked out in this window, and the next step: the sidebar track's caption (010), shown only when it says more than a station name and never for Completed or Removed items, coloured by its station: the user's move amber (as the PRs' "Needs you"), not reached blue, in flight (others' move, running) muted. **Compact**: one shorter line, the state-coloured `RefBadge` and title. The bar draws the states the item went through, day by day.

**Acceptance Scenarios**:

1. **Given** the default choice, **When** the tab opens, **Then** every item of 004's list has one row in 004's order: ongoing ones under IN PROGRESS, finished ones under DONE (US4).
2. **Given** a past or future iteration ticked, **Then** every item of the user whose iteration is that one today is added, and the axis grows to its dates.
3. **Given** an item that moved Proposed → InProgress → Completed, **Then** its bar has one span per state in the process colour (Proposed a light tint), and the Completed or Removed moment is a round badge, nothing after it (TIMELINE-35).
4. **Given** the history not read yet, **Then** the row shows the current state since its state change date, approximate, redrawn when the history arrives.
5. **Given** the `RefBadge` hovered, **Then** a native tooltip names type, id, title and state; clicked, the Details panel (012) opens.

---

### User Story 2 - A work item's pull requests and tasks (Priority: P2)

A click expands a row to its PRs, then its tasks without a PR (TIMELINE-18). A task with a PR shows through the PR row: line 1 holds the PR's and the task's `RefBadge` side by side and the PR title, line 2 the task's title (empty when no task is linked); the bar starts "task to do" (light tint) from the task's creation, then "task in progress" from its activation (TIMELINE-15, TIMELINE-39). A PR row draws Implementation → Draft → Review → Ready to merge, then "✓ merged Fr 16" or what its merge still needs (TIMELINE-17, TIMELINE-52). At rest only problems show (✕ failed CI, ⚠ conflicts); on hover or focus every event (TIMELINE-27, TIMELINE-33).

**Acceptance Scenarios**:

1. **Given** an expanded row, **When** its PRs' histories are read, **Then** each PR row shows its phases with dates from its threads and pushes; merged PRs are faded; abandoned ones are not drawn.
2. **Given** a PR row hovered the first time, **When** its commits and its task's history are read, **Then** Implementation starts at the earlier of its first commit and the task's activation (TIMELINE-20, TIMELINE-39).
3. **Given** a task without PR, **Then** it is drawn in progress (with Create pull request, 008), to do (light tint) or done (faded).
4. **Given** rows that need the user (FR-012), **When** the tab opens, **Then** they are expanded; the user's expand and collapse choices are remembered per id; Collapse all folds every row.
5. **Given** an item still InProgress after one of its PRs was published, **Then** that span reads "In review", dashed (generalized TIMELINE-36).

---

### User Story 3 - Waiting for my review (Priority: P3)

Under WAITING FOR REVIEW, each PR that waits for the user's review (009) is a row from its publication to now, with Checkout (009) (TIMELINE-11, TIMELINE-55). Folded it says "2 waiting".

1. **Given** no PR waits, **Then** the section is folded and says "none waiting".
2. **Given** Checkout clicked, **Then** it runs 009's review checkout.

---

### User Story 4 - Reading the timeline comfortably (Priority: P4)

Zoom (− + reset, wheel with a modifier) from "fit" to 1000 % (TIMELINE-48, TIMELINE-49); Normal / Compact (TIMELINE-32); a legend (TIMELINE-34); view options (TIMELINE-45): group completed items, PR events always visible, show weekends (TIMELINE-53), dim completed (TIMELINE-46). The completion badge colour (success, or the state's process colour) is a setting only. IN PROGRESS (label blue) and DONE (label green) fold (TIMELINE-56): IN PROGRESS open at first, folded "4 items · 2 need you"; DONE folded at first, "3 Done · 1 Removed" by state.

1. **Given** a zoom change, **Then** it applies at once and is saved; the label column stays sticky while the grid scrolls sideways.
2. **Given** a view option toggled, **Then** the view redraws without a request.

---

### User Story 5 - Forgotten work (opt-in) (Priority: P5)

With `asleepAfterDays` set (0, off, by default), an InProgress item whose fields and tasks were not updated for that many working days gets the zZ mark on the spans without update, listed in the footer, where a click flashes its row (TIMELINE-8, TIMELINE-51). Off by default: one team's rule (constitution I).

### Edge Cases

- A chosen iteration without dates: "no dates" in the picker, not drawn; none with dates: the tab says so (constitution II).
- Nothing in the chosen iterations: the tab says so, with the picker.
- An unreadable history: the approximate bar stays; a PR row says "History could not be read".
- A state not in the metadata (API-PROCX-7): neutral colour with its name; no warning.
- Teams with different working days: a working day of any chosen team counts; moments on a day off move to the next one unless weekends are shown.

## Requirements _(mandatory)_

- **FR-001**: One editor tab (reused), opened from a sidebar title button and a command.
- **FR-002**: Rows MUST be 004's items for the current sprints, plus the user's items now in any other chosen iteration, in 004's order.
- **FR-003**: The axis MUST follow US1 (2 days after only while a chosen iteration is current; up to 1 day before when a PR started earlier, TIMELINE-2); NOW line within it. The choice is kept per workspace.
- **FR-004**: State spans MUST come from the item's updates (API-WI-6, API-WI-19) in the process state colour, or the user's colour from `romeo-azdo.states.colors`; categories, never state names, decide the not-started tint, badges and "In review" (constitution I).
- **FR-005**: PR phases MUST come from the PR, its threads (API-PR-4), iterations (API-PR-5) and builds (API-BLD-2); the unknown is drawn approximate, never guessed.
- **FR-006**: A PR's first commit MUST be read only on first hover or focus of its row (or with events always visible). The commits endpoint is verified before use (constitution V).
- **FR-007**: Actions MUST reuse 012, 008 and 009 flows. No new write.
- **FR-008**: Expansion (per id), density, zoom and view options MUST persist.
- **FR-009**: zZ MUST be off unless `asleepAfterDays` > 0.
- **FR-010**: The footer MUST say what loads (TIMELINE-50); first load shows header, axis and skeleton rows.
- **FR-011**: Every component MUST handle loading, empty and error, in dark and light; nothing animates with reduced motion. Amber text uses a text token that passes AA in light.
- **FR-012**: Every work item and PR id in the webviews MUST be one shared `RefBadge`: type icon (by process icon id) + id without `#`, coloured by state category (a PR by its state); native tooltip: type, id, title, state and, for a PR that needs the user, why. A PR needs the user when it waits for their review, or is theirs with failed CI, conflicts or changes requested. Sidebar cards keep their state ring and name.

### Request budget (constitution IV)

- Opening: 0 new list requests for the current sprints; one WIQL and one batch read per choice change that adds an iteration; one updates read per visible item, keyed by `id:rev`, on disk.
- Expanding: per PR, threads, iterations and builds once, keyed by last commit and votes; a closed PR once per session (TIMELINE-29). Collapsed rows cost nothing.
- Hovering a PR row: its commits and its task's updates once.
- No polling; nothing while hidden; feature `sprintTimeline` in the request log.

## Success Criteria _(mandatory)_

- **SC-001**: On the four test projects, every row's spans match the item's history in Azure DevOps.
- **SC-002**: Opening with 20 items costs at most 20 requests the first time, 0 the second.
- **SC-003**: Expanding a row with 3 PRs costs at most 9 requests, none the second time.
- **SC-004**: No type, state or field name of one process appears in the timeline's code.

## Assumptions

- Iteration choice per the owner's answers of 2026-11-27.
- Team days off are in slice 2; weekends come from the team's working days.
