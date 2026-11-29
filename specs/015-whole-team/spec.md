# Feature Specification: Whole team in the Sprint timeline (014, slice 2a)

**Feature Branch**: `main` (solo project) | **Created**: 2026-11-28 | **Status**: Designs approved 2026-11-28

**Input**: "Whole team in the Sprint timeline, the second slice of 014", migrated from the old project. Old rules: `docs/rules/1-general.md` (`TEAM-1..8`) and `docs/rules/5-sprint-timeline.md` (`TIMELINE-21..26, 58, 60..62`).

The Sprint timeline (014) shows the user's own work. This spec adds a **Whole team** scope: the work of people the user chooses, one section per person, under the same axis, and the days they are off. The scope, the people and the loading of their work are a **data layer of their own, shared with the future Track board** (phase three), which draws the same people as swimlanes. **Out of scope**: past sprints as they were, Reviewed by you / Reviewed this sprint (TIMELINE-59), the base-branch lane, the Track board itself.

**UI path**: ports of the old `PeopleButton`, `PeoplePicker`, `Segment` and person sections; table in plan.md; approved boards "015 Whole team" on the canvas page "Sprint timeline".

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Choose the scope and the people (Priority: P1)

The timeline header gets a **Mine / Whole team** toggle and, in Whole team, a **People N ▾** button. The picker has a filter box (every typed word must be in the name or sign-in name), a Clear link, then two lists: **Teams** (the user's teams; ticking one follows its members, so who joins or leaves later follows too) and **People** (chosen first, then candidates: members of the user's teams and people already chosen, by name). The user is never listed: they are always in the view.

**Independent Test**: tick a team and a person, reload: choice and scope are kept.

**Acceptance Scenarios**:

1. **Given** the picker open, **When** a person is ticked, **Then** the choice is saved at once, without a confirm button.
2. **Given** a ticked team, **When** a member is added to it in Azure DevOps, **Then** after the members cache expires (FR-003) that person has a section.
3. **Given** a person both picked and in a ticked team, **Then** they appear once, ticked and locked "via <team>".

---

### User Story 2 - One section per person (Priority: P1)

In Whole team, the timeline shows one section per person: **You** first (the 014 view, buttons included), then each chosen person by name, also without work items ("No work item in these iterations"). Each section has a header (`Avatar`, name, summary) and its rows indented under a rail in the person's avatar colour. Others' rows are the same rows as the user's, grouped into IN PROGRESS and DONE as in Mine (014 US4), but read-only (no buttons, no Create pull request, no Checkout, "CI failed" without details), collapsed at first, and say after the bar what links them to the user: "your review 5 h", "<name> waits" (on the user's review), "your #N waits on it". Their implementation starts at their task's activation, else the item's, approximate; their commits are never read (TIMELINE-24).

**Independent Test**: with two people chosen on the test organization, each has a section with exactly their items of the chosen iterations.

**Acceptance Scenarios**:

1. **Given** a section header, **Then** its summary says: for the user "2 need you · 1 asleep"; for another person up to three of "your #N waits on <name>", "N reviews for you", "N PRs wait for <name>'s review", "waiting on reviewers", "N asleep" (TIMELINE-25).
2. **Given** another person's row expanded, **Then** its PR history is read as in 014 US2 (threads, iterations, builds), and only then.
3. **Given** nobody chosen, **Then** only the user's section shows, and the footer says "Only your work is shown. Choose teammates or a whole team with People to see their work under yours."
4. **Given** the team data loading or failed, **Then** the footer says so, with Retry on failure; the user's section is unaffected.
5. **Given** a section header clicked, **Then** the section folds; the fold is remembered per person.

---

### User Story 3 - What waits for each person's review (Priority: P2)

Under each other person's rows, **WAITING FOR REVIEW** (sub heading, open at first, absent when empty) lists the open, published PRs where that person is a reviewer (not a group) who has neither voted nor declined, not authored by them. Each is a read-only row from its publication to now; its label is "<author> · required" or "your PR" when the user wrote it (TIMELINE-58).

**Independent Test**: the second identity reviewer of a PR of the user: the row shows in their section, labelled "your PR".

**Acceptance Scenarios**:

1. **Given** a PR that was a draft, **Then** the row starts when it was published (from its threads, read once per PR), the creation date until then.
2. **Given** the axis does not contain today, **Then** no waiting list is shown.

---

### User Story 4 - Days off (Priority: P3)

The days off people entered on the sprint's Capacity page in Azure DevOps are striped over their rows (45 degrees; weekends and whole-team days off are a solid band instead), the pointer going through. In Whole team: over each section, "OFF" over those days in the person's header (tooltip "<name> · off We 4 – Th 5"), "2 days off" in its summary, and above each axis day the avatars of who is off (the user's in amber, three at most then "+N"; tooltip "Off on We 4: <name>, You"). In Mine: the user's own days off over all rows, "OFF" at the top (TIMELINE-60..62).

**Independent Test**: enter a day off for the second identity in a test project's current sprint; it is striped in their section.

**Acceptance Scenarios**:

1. **Given** a team day off shared by every chosen team, **Then** it is a day off of the axis like a weekend (014); one only some teams have is a day off of their members instead.
2. **Given** a Capacity that cannot be read, **Then** that team gives no days off, silently.

### Edge Cases

- A chosen person no longer in the organization: section with their stored name, no items.
- An unreadable team: its members are not offered; chosen people stay.
- A setting entry without id or name, or a repeated id: ignored.

## Requirements _(mandatory)_

- **FR-001**: The scope (Mine / Whole team) MUST be a UI choice kept per user, shared by the timeline and the future Track board.
- **FR-002**: The chosen people and teams MUST be a user setting (`people`: id, name, sign-in name; `teams`: id, name), written by the picker at once and editable by hand; invalid or repeated entries are ignored (TEAM-1).
- **FR-003**: Team members MUST come from the teams' member lists (API-PPL-1): one read per team, at most 6 in flight, kept one hour.
- **FR-004**: Others' work MUST be one query: the requirement-level items (and bugs where the team shows them with requirements, 002) assigned to the chosen people, in the chosen iterations (014), not Removed; then batch reads. Nobody chosen: no request at all (TEAM-2).
- **FR-005**: Items already in the user's store MUST NOT be read again; the user's items stay drawn from 004/014 (TEAM-4).
- **FR-006**: Others' PRs MUST come from one list of the project's active PRs (API-PR-9) and one list of the PRs completed since the first chosen iteration's start, kept to those linked to the items shown; a linked PR neither list has is read once, at most 6 in flight (TEAM-3). The per-person waiting lists come from the same active list: no request per person.
- **FR-007**: The team data MUST load only while a whole-team view (the timeline now, the Track board later) is visible and in Whole team, and only when the user's data loaded again, the people changed or Refresh was pressed (one attempt key: two views never load twice). Never on a timer; a failed attempt is not repeated alone (TEAM-8).
- **FR-008**: Closed PRs MUST be read once and kept; CI of an active PR kept by last commit while no run is pending; members and other teams' iterations kept one hour (TEAM-7).
- **FR-009**: The data layer MUST NOT depend on the timeline: it gives a snapshot (people, their items, tasks, PRs, CI, waiting lists, state: idle / loading / failed / ready) that any view draws.
- **FR-010**: Others' rows MUST follow FR-012 of 014 (RefBadge) and 014's density; no action, no write, no alert beyond the CI state.
- **FR-011**: Days off MUST come from the Capacity and team days off of the current sprint of the teams read (API-TEAM-15, API-TEAM-18), one read per set of team sprints, kept one hour; matched by identity id, else sign-in name. Only for the current sprint.
- **FR-012**: Loading text, load errors (with Retry) and the nobody-chosen hint MUST appear only in the footer (014 FR-010): nothing is added to the header or above the rows at runtime, so nothing jumps. In Whole team, the asleep list names the owners.
- **FR-013**: New components MUST handle loading, empty and error, dark and light.

### Request budget (constitution IV)

- Mine: no new request (days off, US4: one Capacity and one team days off read per team, hourly).
- Whole team, first load: members 1 per team (hourly), 1 WIQL, ⌈items/200⌉ batch reads, 2 PR lists per project, a few single PRs; draft publication dates at most 20 thread reads (TEAM-6). Feature `teamView` in the request log.
- Expanding another person's row: as 014 (threads, iterations, builds once per PR).

## Success Criteria _(mandatory)_

- **SC-001**: On the four test projects, each chosen person's section lists exactly their items of the chosen iterations.
- **SC-002**: A first Whole team load with 5 people and 40 items costs at most 12 requests; reopening the tab within the hour, 0 new members reads.
- **SC-003**: With the tab hidden or in Mine, the usage report shows no `teamView` request.
- **SC-004**: The data layer has no import from the timeline code, and no type, state or field name of one process.

## Assumptions

- Others' work is in the iterations chosen in 014's picker; the teams read are those of the sidebar.
- Hand-picked people and team choice per the owner's decision of 2026-11-16 (specs/README.md).
- The member shape of the Capacity answer with days off is verified on the test organization before use (constitution V).
