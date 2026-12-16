# Feature Specification: Sidebar: PRs tab

**Feature Branch**: `sidebar-upgrade`

**Created**: 2026-12-02

**Status**: Design approved (canvas v211); Stage C

**Input**: Migration 020, port first: the old PrPanels (my PRs box, reviews box) and the card parts they drew. Needs 018 (cards); uses 019b's keyed freshness. 017 left Retarget and Restart merge to this spec.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - My PRs say what is next (Priority: P1)

Each card of "My pull requests" shows the reviewers and their votes (018) and a Next line: what still stops the merge, from the draft state, conflicts, reviewers who sent it back, the blocking policies not satisfied and missing approvals. A ready or auto-complete PR has no Next line: its status line says it.

**Independent Test**: Scrum, my PR with a failed build policy and one reviewer at "waiting for author": Next reads "Answer User 2's feedback · Fix the build".

**Acceptance Scenarios**:

1. **Given** a draft with conflicts, **Then** Next starts "Publish the draft · Resolve the conflicts".
2. **Given** every blocking policy satisfied, auto-complete set or not, **Then** no Next line.
3. **Given** the policies not read yet, **Then** no Next line (constitution II).
4. **Given** a ready PR, a draft and a PR with a failed build, **Then** the failed one is first, then the ready one, then the draft.

---

### User Story 2 - Behind or orphaned branches, fixed from the card (Priority: P1)

A PR whose source lacks commits of its target says "N commits behind <target>: conflicts only show after a new merge" with **Restart merge**. A PR whose target branch was merged by a completed PR, or no longer exists, says so with **Retarget to <base>**. Both ask first; both are in the right-click menu too (017).

**Independent Test**: push to the target of my PR: the card shows "1 commit behind"; Restart merge, confirm: the conflict check runs again; the note stays until a push to the source (owner, 2026-12-02).

**Acceptance Scenarios**:

1. **Given** a PR already in conflict, **Then** no behind note (the conflict says more).
2. **Given** my PR targets `feature/a` and the PR from `feature/a` was completed, **When** I pick Retarget and confirm, **Then** the PR targets the base branch (Q3).
3. **Given** someone changed the PR's target meanwhile, **Then** Retarget refuses and says why (constitution III).

---

### User Story 3 - Reviews by urgency (Priority: P1)

"Waiting for your review" lists the PRs where I am a required reviewer, oldest first, each with a review clock: a bar of the review time used, in the team's working time since publication (009/FR-003), and when it is due ("due tomorrow 14:30"), amber when due soon, red when overdue. The box head counts "2 overdue · 1 due soon". A "Show optional (N)" button adds the optional ones under an "Optional" divider.

**Independent Test**: a PR published 3 working days ago with a 2-day review time: red bar, "overdue since Mon 10:00", counted in the head.

**Acceptance Scenarios**:

1. **Given** a PR published Friday 16:00 and Mon–Fri working days, **Then** the weekend does not count.
2. **Given** optional reviews hidden, **Then** the button says how many; optional reviews are never counted late.
3. **Given** a CI run of the PR still going, **Then** no clock (the review starts after CI).

---

### User Story 4 - Review notes (Priority: P2)

A review card adds, when known: "Your approval completes it" (my approval is the only thing the blocking policies lack), "2 of your comments are still open" (its replies are 052/FR-004's "replied" note), "Auto-complete is set: your approval may merge it right away", and "Verify the acceptance criteria of #12, #15" (linked items of the requirement and bug levels; a click opens their Details panel).

**Independent Test**: only the required-reviewers policy unsatisfied, only me pending: the note shows.

**Acceptance Scenarios**:

1. **Given** a build policy also unsatisfied, **Then** no "completes it" note.
2. **Given** a required group that has not voted, **Then** no "completes it" note (who will approve is unknown).

---

### User Story 5 - Periods, drafts and a layout per box (Priority: P2)

Each box has its options row: reviews: Show optional, a Reviewed period (hidden, active, 24 h, 7 d, 14 d), layout; mine: Show drafts (the head counts hidden ones), a Completed period (hidden, 24 h, 7 d, 14 d), layout. The layout button switches its box alone; the tab has no toolbar. Reviewed PRs show under a "Reviewed · N" divider (FR-015). A completed card of mine shows the mini timeline: its phases (draft, in review, waiting for the author, ready to merge) as bands of working time, with the votes and pushes as marks, and the total ("1 d 6 h").

**Independent Test**: reviews box to compact: mine stays normal; reload keeps both.

**Acceptance Scenarios**:

1. **Given** Completed: 7 days, **Then** my PRs completed in the last 7 days are listed after the active ones, framed green, with "3 completed" in the head when hidden.
2. **Given** the threads of a completed PR not read, **Then** no mini timeline (constitution II).

### Edge Cases

- No working days known for the team: Monday to Friday (009's rule).
- Required only through a group: not required for me.
- Base branch unknown (repository not read): no Retarget note.
- A box whose read failed: its line with Retry (019/FR-009); the other box still draws.
- No PR: each box shows its empty line.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001** (Next): A card of mine MUST show Next from the PR's draft flag, merge status, reviewer votes (rejected or waiting for the author: "Answer <name>'s feedback"), the blocking policy evaluations not satisfied (API-PR-3, API-PR-10) and missing approvals; none while the evaluations are unknown, nor on a ready or auto-complete PR.
- **FR-002** (behind): An active PR without conflicts MUST show how many commits of its target its source lacks (API-GIT-5) and offer Restart merge, which only reruns the merge and its conflict check: only a push to the source clears the count (API-PR-18).
- **FR-003** (retarget): An active PR whose target is not the base branch MUST offer Retarget when a completed PR of the same repository had that target as source, or the target branch no longer exists (API-PR-11, API-GIT-8). The base is the repository's default branch (API-GIT-1) (Q3).
- **FR-004** (writes): Restart merge and Retarget MUST confirm in a modal naming the PR and the change, MUST re-read the PR and refuse when its target or source commit changed since it was shown, and refresh the box after.
- **FR-005** (reviews list): The reviews box MUST list required reviews only unless `romeo-azdo.reviews.includeOptional` is on (default off), sorted required first then by time waited; the optional ones under a divider.
- **FR-006** (clock): The review time MUST be `romeo-azdo.reviews.overdueAfterDays` working days (009) from publication; due soon in its last working day; 0 turns the clock off (Q1). Only required reviews count as late. A compact card keeps 48 px; due soon or overdue, the due text replaces the status text (amber, red).
- **FR-007** (notes): Review notes MUST follow US4; "completes it" only when the evaluations are known and every unsatisfied blocking policy is a reviewer policy that lacks exactly me or one approval; "Require a merge strategy" ignored.
- **FR-008** (to verify): The items to verify MUST be the PR's linked work items in the requirement or bug category (constitution I), not tasks.
- **FR-009** (periods): Completed and Reviewed periods MUST filter the PRs already held (the 14-day windows of 008 and 009) (Q2); Reviewed "active": still open; stored in `romeo-azdo.pullRequests.completedPeriod` (default 24 h) and `romeo-azdo.reviews.reviewedPeriod` (default hidden); drafts in `romeo-azdo.pullRequests.showDrafts` (default on). The PRs tab count counts only the cards shown (owner, 2026-12-02).
- **FR-010** (layout): Each box MUST keep its own layout, compact or normal, in the view state (Q4), default normal, switched by its own DensityToggle, which replaces the tab's toolbar; the Work tab density stays separate.
- **FR-015** (states): No card is faded. Completed: 2 px green frame; ready: 1 px green edge and tint. Reviewed PRs: the reviews box, "Reviewed · N" divider, by the Reviewed period; 009's folded section goes.
- **FR-016** (PR glyph): The PR state badge (RefBadge) MUST use the git-pr glyph for every state but draft and abandoned, wherever it is drawn (cards, fold chips, timeline PR rows, Details branch list).
- **FR-011** (mini timeline): A completed PR of mine MUST show its phases and events from its system threads (API-PR-4), durations in the team's working time.
- **FR-012** (requests): Beyond 019b: behind counts, one request per repository and target branch of my active PRs, again when a source commit changes or after 10 min while the PRs tab is shown; threads of a completed PR shown, once (cannot change); writes on click only, each with one re-read. Periods, notes, clock, Next: 0.
- **FR-014** (order): "My pull requests" MUST have a fixed order, no sort control (owner, 2026-12-02): need attention (FR-001's, plus behind and failed CI), then waiting for approval (ready ones too), then drafts; oldest first in each.
- **FR-013** (design): Views MUST follow the approved board (constitution VIII, IX).

## Success Criteria _(mandatory)_

- **SC-001**: On the four test projects, Next and the notes name only policies, people and levels, never a process's types or states.
- **SC-002**: First refresh on the fixture: 019b's count plus one behind read per repository and target; a second refresh with nothing changed adds 0 (budget test).
- **SC-003**: Restart merge and Retarget never write without a confirmation, and refuse a PR changed meanwhile (test).
- **SC-004**: A review clock agrees with the working days over a weekend (unit test on the four fixtures).

## Assumptions

- Team-rule warnings (title, files, open days, build notes) are 025; notifications and the "to review" status bar are 028; the CI foot is 024, which also adds the base-branch setting.
- No per-box "Check now": refresh and 019's Retry cover it.

## Owner questions

Answered 2026-12-02, A each (FR-006, 009, 003, 010).
