# Feature Specification: The sidebar: Now, Work and PRs

**Feature Branch**: `010-sidebar`

**Created**: 2026-11-15

**Status**: Built

**Input**: User description: "The Sidebar feature: one view that answers 'what needs me now' and 'how is my work going', bringing together my sprint work (004), the branches of my items (007), my pull requests (008) and the reviews waiting for me (009)."

Specs 004, 007, 008 and 009 say what data the sidebar holds and what each item and pull request shows. This spec covers what they do not: how the sidebar puts them together. That means three tabs, a sprint strip, a "Needs you" queue, the track of a work item, the work items being worked on, and the search, filters and density of the Work tab. It adds no new kind of data, so its request cost is mostly that of the specs it builds on.

"Sprint" means an iteration a team selected, in every process, and the sidebar shows it by the iteration's own name (glossary of specs/README.md).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Three tabs under a sprint strip (Priority: P1)

The user opens the sidebar and sees a strip for the current sprint, with its name, the working days left and one segment per working day. Under the strip are three tabs: **Now** (what needs the user), **Work** (their work items of the sprint, as in 004) and **PRs** (pull requests waiting for their review, 009, then their own, 008). Each tab shows a count. Only the selected tab draws its content, and the sidebar remembers that tab.

**Why this priority**: the tabs are the frame that every other story fills. Without them the sidebar would be one long scroll, with reviews and pull requests pushing the work items out of sight.

**Independent Test**: on the Agile test project, with one item in progress, one pull request of the user and one pull request waiting for their review, the strip shows the sprint of the followed team with its days left, and the tabs read "Now 1", "Work N" and "PRs 1 · 1". Switching to PRs, reloading the window and reopening the sidebar shows PRs again.

**Acceptance Scenarios**:

1. **Given** a followed team whose current sprint has start and finish dates and is not over, **When** the sidebar loads, **Then** the strip shows the sprint name, "N days left" (the working days of 003/FR-006, today and the last day included), one segment per working day with the past ones filled and today half filled, and the teams of that sprint.
2. **Given** the sprint's last working day, **When** the strip is shown, **Then** it reads "Last day", and with 2 working days left or fewer the text is highlighted.
3. **Given** a current sprint whose finish date has passed, because Azure DevOps keeps a sprint current until the next one starts (003/FR-003, API-TEAM-11; on 2026-11-14 Scrum Sprint 2 had ended on 13 November and was still current), **When** the strip is shown, **Then** every segment is past, it reads "Ended · next starts <date>" ("Ended" when no next sprint has dates), and nothing is highlighted.
4. **Given** followed teams in different current sprints (for example the Scrum project's default team and Team B), **When** the strip is shown, **Then** it shows the sprint with both dates that ends first, and the line of teams adds "· M with other dates". Its tooltip lists every team with its sprint and dates.
5. **Given** no followed team has a current sprint with dates, **When** the sidebar has loaded, **Then** no strip is drawn and nothing is shown as an error (constitution II). While the sidebar is still loading, a skeleton holds the strip's place.
6. **Given** the tabs, **When** their counts are drawn, **Then** Now counts the rows of the queue (story 2), Work counts the cards of the Work tab after its filters (story 4), and PRs reads the number of pull requests with something new for the user (052/FR-010), in the accent colour and capped at 9+. A tab with nothing reads without a number.
7. **Given** a request to reveal a work item (from a command or a link), **When** it arrives, **Then** the Work tab opens, scrolls to the item's card and flashes it once.

---

### User Story 2 - "Needs you": everything waiting for my move (Priority: P1)

The Now tab lists everything that waits for the user, one entry per thing, grouped by what the user has to do:

- **review**: a pull request waiting for their review (009).
- **unblock**: one of their published pull requests is held by them. A reviewer asked for changes, there are conflicts, the CI failed, or comments are unresolved (008). A "waiting for author" vote (-5) no longer holds it once it is answered: a push came after that reviewer's latest vote and no thread that reviewer started is active or pending (threads read; a -10 never is). A group's -5 counts only when no person reviewer has -5.
- **finish**: a work item whose pull requests are all completed and whose tasks are all closed, but which is still in a `Proposed` or `InProgress` state.
- **ship**: one of their pull requests that nothing blocks and that has no auto-complete, so it waits for the user to complete it.
- **clean**: one row that counts the merged branches that can be deleted (007 story 4).

Each entry is the card the other tabs draw, in its compact density. A click unfolds it.

**Why this priority**: this answers the first question of the day without opening anything else, and it is what makes the sidebar more than a list.

**Independent Test**: on the Scrum test project, prepare a pull request where the user is a reviewer who has not voted, one of the user's pull requests with a reviewer vote "waiting for author", and one ready pull request without auto-complete. The Now tab then shows three cards under review, unblock and ship, in that order, and its count is 3.

**Acceptance Scenarios**:

1. **Given** pull requests waiting for the user's review, **When** the queue is built, **Then** they are listed under review, in the order of the review list (009: most urgent first).
2. **Given** one of the user's pull requests is a draft or is completed, **When** the queue is built, **Then** it is never listed under unblock or ship.
3. **Given** a card assigned to the user whose linked pull requests are all completed and whose task-level children are all `Completed` or `Removed`, while the item is in a `Proposed` state or in the **first** `InProgress` state of its type (in the type's state order, API-PROC-9), **When** the queue is built, **Then** it is listed under finish with "PR merged · every task closed". An item in a later `InProgress` state has already been moved on by someone, so it is not listed. Neither is an item whose pull requests or children cannot be read (constitution II).
4. **Given** deletable merged branches (007 story 4), **When** the queue is built, **Then** one clean row reads "N branches can go" and opens the cleanup of 007. The clean row is not counted in the tab.
5. **Given** nothing waits for the user, **When** the Now tab is shown, **Then** it says so in one line ("Nothing needs you right now") and still lists the items being worked on (story 3).
6. **Given** a pull request that is both a review and blocked (it cannot be both mine and waiting for my review), or a work item whose own pull request is listed under unblock, **When** the queue is built, **Then** each thing appears once, under its first verb in the order review, unblock, finish, ship, clean.

---

### User Story 3 - The track of a work item, and what I am working on (Priority: P2)

Every requirement-level card shows a **track**: six stations its work goes through. They are Branch, Pull request, CI, Review, Ready to merge and Finished. Each station is passed, in flight (someone else or the CI has it), the user's move, or not reached. A station is the user's move only when the move is theirs: on a pull request they created, or for Finished on an item assigned to them. The same station on someone else's pull request is in flight, with "<author>'s move" in its tooltip. A caption names the station to look at. Under the queue, the Now tab lists the work items the user is working on, as full cards with their track. These are the items of the checked-out branch first (007 story 3), then those of branches checked out in other worktrees.

**Why this priority**: the track turns the pull request, CI and review data of 008 into one picture of "where is this item". It matters once the queue exists, but the queue works without it.

**Independent Test**: on the Agile test project, check out the branch of story #12 with an active pull request whose build failed. The Now tab lists #12 under "Working on", its track shows Branch and Pull request passed and CI as the user's move, and the caption names the CI.

**Acceptance Scenarios**:

1. **Given** an item with no branch and no pull request, **When** its track is drawn, **Then** every station is not reached, and a started item (`InProgress`) says how far it got: "no branch yet", "local branch" or "branch pushed".
2. **Given** an item with a draft pull request, **When** its track is drawn, **Then** Branch is passed, Pull request is in flight ("draft") and CI is not reached (CI starts when the pull request is published).
3. **Given** one of the user's published pull requests with a failed build, a running one, or a passing one, **When** the track is drawn, **Then** CI is the user's move, in flight, or passed.
4. **Given** a reviewer voted to request changes on one of the user's pull requests, **When** the track is drawn, **Then** Review is the user's move. Once the required approvals are in, Review is passed. Review does not wait for CI.
5. **Given** one of the user's pull requests that nothing blocks, **When** the track is drawn, **Then** Ready to merge is in flight with auto-complete set and the user's move without it. Once the pull request is completed, the station is passed.
6. **Given** the same situations on a pull request someone else created (for example a teammate's pull request linked to the user's item), **When** the track is drawn, **Then** those stations are in flight, never the user's move, and the tooltip names whose move it is ("Ana's move"). A card that is not assigned to the user (a context card, 004/FR-004) never shows Finished as the user's move.
7. **Given** the item's state category is `Resolved` or `Completed`, **When** the track is drawn, **Then** Finished is passed. When the item meets the finish condition of story 2 (scenario 3), Finished is the user's move. When its pull requests are completed but the item is in a later `InProgress` state, Finished is in flight ("<state name>"). A `Removed` item shows every station as not reached and the caption "removed".
8. **Given** an item with two or more open pull requests, **When** the track is drawn, **Then** it follows the pull request of the repository open in VS Code (else the most recent active one), and the caption adds "+N PRs".
9. **Given** a compact card, **When** it is drawn, **Then** the track is a strip of six small segments, and each station with its state is in the tooltip.

---

### User Story 4 - Find and filter my work items (Priority: P2)

The Work tab has a search box and a filter panel, folded behind a funnel button. The search finds cards by id, title or branch name. The filters hide cards by work item type, by state category and by the status of their main pull request. The funnel's badge counts the values that are hidden. A "Compact cards" toggle button sets the density of the cards. While the search is empty, its placeholder rotates through examples of what to type, taken from the user's own list: a card's id, another card's title, and a linked branch when one exists.

**Why this priority**: with several sprints and closed items, the list grows past one screen. Searching and filtering is how users get back to one item.

**Independent Test**: on the CMMI test project, typing an item id in the search leaves only that card. Hiding the `Proposed` category in the filters removes every not-started card and the funnel badge reads 1.

**Acceptance Scenarios**:

1. **Given** a search text, **When** it is typed, **Then** only the cards that have every word of it, in any order, in their id, title or linked branch names (capitals and accents ignored) stay, and the sprint groups and sections with no card left are not drawn.
2. **Given** the type filter, **When** it is shown, **Then** it lists only the types that have cards in the list, and the types of my rows inside a card assigned to someone else, with the process's names and colours (002/FR-006). Task-level rows are never filtered: they stay inside their card. A card assigned to someone else, listed only for my rows inside it, is hidden when every type of those rows is hidden.
3. **Given** the state filter, **When** it is shown, **Then** it offers the state categories present in the list (002/FR-004), never the state names of one process.
4. **Given** the pull request filter, **When** it is shown, **Then** it offers the statuses of 008 present in the list plus "No PR". A card is matched by its main pull request: the active one, else the most recent.
5. **Given** an item being worked on (story 3), **When** a state or pull request filter would hide it, **Then** it stays visible. The search and the type filter still apply to it.
6. **Given** some filter is set, **When** the panel is open, **Then** it shows "N values hidden" with **Show all**, which clears every filter and the search, and **Reset to default**, which puts back the default filters (nothing hidden: closed items are already folded by 004/FR-007).
7. **Given** cards hidden by the filters, **When** the end of the list is reached, **Then** a note says "N hidden by filters" and opens the filter panel.
8. **Given** the Compact density, **When** the cards are drawn, **Then** each card is its title line and one line of signals (track, pull request status, tasks bar). A click unfolds one card to Normal, and a click on its top part folds it back. The density and the unfolded cards are remembered by the view.

---

### User Story 5 - The health of the base branch (Withdrawn)

Withdrawn (2026-11-15): the area above the tabs that shows the default branch's last runs belongs to the later "CI of the base branch" spec (specs/README.md, Later). It needs build reads that 008 does not specify. That spec places it above the tabs, under the sprint strip, on every tab.

---

### User Story 6 - The same sidebar in every process (Priority: P1)

The tabs, queue, track and filters behave the same in Basic, Agile, Scrum, CMMI and inherited processes. They follow each project's levels, bug setting and state categories (docs/process-matrix.md), never its names. The scenarios below use the seeded items of docs/phase-one-validation.md: R1 is the in-progress requirement, B1 the related bug, B2 the bug that is a child of R1.

**Why this priority**: constitution I and V. A spec holds only when it holds on all four test projects and the inherited one.

**Independent Test**: run scenarios 1–5 on the five test projects. Each shows the expected cards, tracks, filter values and finish entries, built by the same code.

**Acceptance Scenarios**:

1. **Basic** (no bug type, bug setting `off`, no `Resolved` or `Removed` category): **Given** Issue #2 with tasks #3, #4, #5, **When** the sidebar loads, **Then** #2 is a card with its track, the state filter offers only Not started, In progress and Completed, and Finished is passed only at Done. "Working on" and the queue need no bug rules.
2. **Agile** (bugs `asTasks`; "Resolved" is `InProgress` on a User Story and `Resolved` on a Bug): **Given** bug B2 #21 inside story #12, **When** the sidebar loads, **Then** #21 is a row of #12's card with no track of its own, and its pull requests count for #12's track. **Given** bug #20 with no parent, **Then** it is its own card with a track, and in "Resolved" its Finished station is passed. **Given** story #12 moved to "Resolved" after its PRs merged, **Then** it is not listed under finish (story 2, scenario 3), and its Finished station is in flight ("Resolved").
3. **Scrum** (bugs `asRequirements`; "Approved" is `Proposed`; no `Resolved` category; two teams): **Given** the default team and Team B in different current sprints, **When** the sidebar loads, **Then** the strip follows story 1, scenario 4. **Given** Bug #33 under PBI #24, **When** the sidebar loads, **Then** #33 is a card with its own track, and the state filter offers no Resolved. **Given** PBI #24 in "Committed" (the first `InProgress` state) with its PRs merged and tasks done, **Then** it is listed under finish, and Finished is passed only at Done.
4. **CMMI** (bugs `asTasks`; new items assigned to their creator, API-WI-10; overlapping sprints): **Given** Requirement #36 in "Resolved" (`InProgress`), **When** the queue is built, **Then** it is not listed under finish. **Given** Iteration 1 and Iteration 2 overlap in dates, **Then** the strip shows the one sprint Azure DevOps says is current for the team (a team has one, 003/FR-003), whatever the dates. Which one that is during the overlap is not verified yet (API-TEAM-12), so the test uses the recorded answer and asserts only that one strip is shown.
5. **Inherited** ("Agile Custom": custom `InProgress` state "In Review" after "Active" on User Story, custom `Completed` state "Released" on Bug, custom requirement type Spike, custom portfolio level Initiatives, requirement level renamed "Work items"): **Given** User Story #51 in "In Review", **When** the sidebar loads, **Then** it is not listed under finish, and its Finished station is in flight ("In Review"). **Given** Spike #56, **Then** it is a card with a track, and the type filter lists Spike with its own colour. **Given** a Bug in "Released", **Then** Finished is passed and the card is folded as closed (004/FR-007).

---

### Edge Cases

- A team with no current sprint, or a sprint without dates: no strip for it. The tabs and lists still work, and its items appear under 004's "no sprint" rules.
- Pull request or review data that failed to load: the PRs tab says what failed for its section. The queue leaves out the verbs that depend on it and does not show an empty state as if nothing waited. The count of the failed part is not shown, rather than shown as 0.
- No repository is open in VS Code: the track and the queue still work from the server data. "Working on" is empty, and the clean row counts only server branches (007).
- The user is not a reviewer anywhere and has no pull requests: the PRs tab shows its two sections with their empty states, and its count reads without a number.
- A filter value whose last card leaves the list, for example after a refresh: the value drops from the panel, and the badge counts only hidden values that some card still has.
- A revealed item that a filter hides: the filters let it through until the user changes them, so a reveal never ends on nothing.
- A sidebar narrower than 300 px: the tab labels keep their counts and the strip's teams line is cut with "…", with the full text in its tooltip (004/FR-015).

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The sidebar MUST have three tabs in this order: Now, Work, PRs. Only the selected tab draws its cards, so each card is on the page once. The selected tab MUST be remembered by the view across reloads, and the first open MUST show Now.
- **FR-002**: The sprint strip MUST be drawn above the tabs on every tab for the sprint of story 1 (scenarios 1–4). It MUST be built from the sprints and working days of 003 (003/FR-004, FR-005, FR-006) with no request of its own.
- **FR-003**: The tab counts MUST follow story 1, scenario 6. A count MUST NOT be shown for a part whose data could not be read.
- **FR-004**: The Now queue MUST be built by a pure function from the data of 004, 007, 008 and 009 only. The rules are the verbs, order and deduplication of story 2. It MUST NOT add a request and MUST NOT depend on any team convention (constitution I).
- **FR-005**: The finish verb and the Finished station MUST be decided only by state categories (002/FR-004, FR-005), the order of the type's states (API-PROC-9) and links (005), as story 2 scenario 3 and story 3 scenario 7 say. They MUST stay silent when any linked pull request or child could not be read, or when the type's states are unknown (constitution II).
- **FR-006**: The track MUST be computed by a pure function from data 007 and 008 already hold (branch links, pull request status, builds, votes, policies), using the station rules of story 3. A station MUST be the user's move only on a pull request the user created, or for Finished on an item assigned to the user; otherwise it is in flight (constitution II). The same rules MUST give the caption and the station to look at: the first that is the user's move, else the first not passed.
- **FR-007**: "Working on" MUST list the items of the branches checked out in this window and in the other worktrees of the open repository, using 007's rule for which item a branch belongs to (007 story 3): this window's first, as Normal cards with their track. In the Work tab these items stay in place, marked with a branch icon.
- **FR-008**: Search MUST match the id, title and linked branch names, case-insensitive. Filters MUST be by work item type (the types present), by state category (the categories present) and by main pull request status (008's statuses present, plus "No PR"). Each filter hides the values the user unchecks, and tasks are never filtered (story 4).
- **FR-009**: The filter choices MUST be personal and kept per organization and project, never in workspace settings, because type names differ between projects. The density, the selected tab and the unfolded cards are personal view state, the same for every project. The funnel badge MUST count only hidden values that some card has.
- **FR-010**: The Work tab MUST keep the grouping, sections, order and folds of 004 (004/FR-006, FR-007, FR-016) after search and filters. Groups and sections that end up empty MUST NOT be drawn.
- **FR-011**: The data of all three tabs MUST be read while the sidebar is visible, whatever the tab, because the counts and the queue need it. Nothing MUST be polled while the sidebar is hidden (006/FR-006). Switching tabs MUST NOT cost a request.
- **FR-012**: The PRs tab MUST show two sections, "Waiting for your review" (009) and "My pull requests" (008), as plain titled sections with their counts, the cards and empty states those specs define, and the same card density toggle as the Work tab.
- **FR-013**: A card MUST look and behave the same in every tab: the same work item card and pull request card, with Normal and Compact densities (Work tab: no density switch, each card folds on its own: 031 FR-010). Clicking a Compact card unfolds it, and clicking the top part of a Normal card folds it. Enter and Space do the same. The unfolded state is remembered per card by the view.
- **FR-014** (accessibility): The tabs MUST be an ARIA tablist (←/→ move between tabs, Home/End), and each tab's accessible name MUST include its count in words ("Now, 3 need you"). The strip MUST expose its text ("<iteration name>, 6 days left", for example "Iteration 2, 6 days left") and not only its segments. The search box and the filter chips MUST be keyboard operable, and each chip MUST state whether its value is shown or hidden. Each track station MUST have an accessible name with its state. The lists keep 004/FR-014.
- **FR-015** (theming and width): Everything MUST use the design system's tokens and work in dark, light and both high contrast themes from 260 to 340 px wide without horizontal scrolling (004/FR-015). Station states MUST NOT rely on colour alone: each has a distinct shape or mark.
- **FR-016** (motion): Cards, sections and the clean row fold in when they are added to a list (a filter or a search changing, a new pull request) and fold out when they are removed; a card changing between Normal and Compact folds its breadcrumb and chips in or out. Unfolding and folding a card, opening the filter panel and switching tabs MAY animate with the shared motion presets. A re-posted model with nothing new MUST NOT animate, and nothing moves with reduced motion (004/FR-021).
- **FR-017** (design): Before the view code, the design MUST add these components with stories for each of their states: SidebarTabs, SprintStrip, NeedsYouQueue, CleanRow, Track (full and compact), FilterPanel (with SearchField and FilterChip), DensityToggle and PullRequestCard. It MUST add the changes to WorkItemCard (density, track, working-on icon) and screens of the three tabs with Agile, Scrum and inherited-process data (constitution VIII).
- **FR-018**: Withdrawn (2026-11-15): the base branch area moves to a later spec (story 5).
- **FR-019** (bug placement): The track and the queue MUST work on 004's cards. Every card has a track, including a requirement-level bug (`asRequirements`) and a task-level item with no parent. A task-level row inside a card has none, and its linked pull requests and branches count for the card's track. The bug setting MUST be read per team (002/FR-002), never assumed from the process.
- **FR-020** (categories present): Filter values, section labels and station captions MUST come only from the categories, types and states the project defines. A category a process lacks (Basic has no `Resolved` or `Removed`, Scrum no `Resolved`) is never offered or named.
- **FR-021** (tests on every process): The pure modules of FR-004 and FR-006, and the filters, MUST be tested with the recorded answers of the four system processes and the inherited one (constitution VI), including the scenarios of story 6.
- **FR-022** (overdue reviews): A review MUST read as overdue once it has waited the number of the team's working days set by the user in `romeo-azdo.reviews.overdueAfterDays` (default 2; `0` turns it off). Azure DevOps has no such setting, and the threshold is personal, so the extension never guesses one for the team.

### Key Entities

- **SidebarState**: the selected tab, the density, the unfolded cards, the search text and the filter choices. It is personal and costs no request.
- **SprintStrip**: the sprint shown, its working days (past, today, left), its teams, and the teams on other dates.
- **NeedsYouEntry**: a verb (review, unblock, finish, ship, clean), the work item or pull request it is about, and its order. The clean entry is a count of deletable branches instead.
- **Track**: six stations, each with a state (passed, in flight, your move, not reached), the followed pull request, the station to look at, and the caption.
- **FilterSet**: the hidden types, hidden state categories and hidden pull request statuses, and the count of hidden values in use.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: On each of the four test projects and the inherited one, with the prepared items and pull requests of docs/phase-one-validation.md, the Now queue, the tab counts and the tracks equal the expected ones written there.
- **SC-002**: Opening the sidebar and switching between its tabs costs no request beyond 004, 007, 008 and 009. An idle refresh of the whole sidebar costs at most 1 request for work items (006/FR-008) plus the idle cost 008 and 009 state for pull requests and reviews.
- **SC-003**: A user can see whether anything needs them, and what, within 2 seconds of opening the sidebar once data is cached, with no scrolling and no click.
- **SC-004**: A user can get to any work item of their sprint by typing its id or a word of its title in at most one action after opening the Work tab.
- **SC-005**: The same code builds the queue, tracks and filters of the four processes, with no branch on a process, type or state name (constitution I, 002/FR-010).
- **SC-006**: No false "needs you": every entry of the queue on the test projects corresponds to something the user can act on, and an input that cannot be read removes entries rather than adding them (constitution II).

## Assumptions

- This spec builds the view. The data, actions and card contents of 004, 007, 008 and 009 stay in those specs, and their open questions are not repeated here.
- Team-specific checks (title formats, required tags, notes files, a field that must be set before a state) are not part of the queue. They can come later as opt-in rules (constitution I), and then add a verb of their own.
- No Priority filter or sort: 002 defines no Priority role, and the order inside a group stays the team's backlog order (004/FR-006).
- Worktree cleanup is out of scope until a worktree spec exists. The clean row counts branches only.
- The whole-team view (other people's work), boards, timelines, the status bar and notifications are separate specs.
- The track's Finished station is reached at the `Resolved` or `Completed` category, because some processes hand fixed bugs to others at `Resolved`. Only the first `InProgress` state is treated as "still the developer's". A later `InProgress` state ("Resolved" on an Agile User Story or CMMI Requirement, a custom "In Review") means someone moved the item on, so the sidebar stays silent instead of guessing whose move comes next.
- A task-level child in the `Resolved` category (a bug inside a card of an `asTasks` team) does not count as closed for the finish verb. That can miss a finish entry, but it never shows a false one (constitution II).
- Pull requests and builds are not seeded on the test projects yet. The scenarios of stories 2, 3 and 6 that need them are prepared as part of the plan of this spec, and their results are added to docs/phase-one-validation.md.
