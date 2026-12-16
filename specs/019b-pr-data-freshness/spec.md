# Feature Specification: PR data freshness

**Feature Branch**: `sidebar-upgrade` (migration branch)

**Created**: 2026-12-01

**Status**: Implemented 2026-12-01 (live checks in plan.md)

**Input**: Migration spec 019b (specs/README.md), port first: the old project's keyed freshness of the parts of a pull request (a part read before, the key of what it was read for, and its age), for policies, threads, links and CI, shared by 020, 024 and 028. It takes in 018's thread re-read (018/FR-009). Also the PR's source branch for the here mark on PR cards (deferred from 018), and the CI runs already read so the sidebar's "Open last CI run" shows there.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - PR status that stays right without extra reads (Priority: P1)

The status of a PR card (CI, policies, "nothing blocks") follows what can change it. The policy evaluations of a shown PR are read again when something they depend on changed: a push, the target branch moving, a vote or a required reviewer added, draft or published, the count of unresolved comments, the linked work items. They are not read again otherwise, except while one is still queued or running (008/FR-003, every 60 s). The threads keep 018's re-read (about every 10 min, only while the PRs tab is shown).

**Why this priority**: a build policy can expire when the target branch moves, and a comment policy changes when a thread is resolved; today neither moves the card. 020, 024 and 028 read through the same model.

**Independent Test**: with recorded answers, a refresh where only the target head (or the unresolved count) changed reads that PR's evaluations once; a refresh where nothing changed reads none.

**Acceptance Scenarios**:

1. **Given** a PR with a passed build policy, **When** its target branch moves and the policy expires, **Then** the next refresh reads its evaluations and the card no longer says CI passed.
2. **Given** the PRs tab is shown and a thread re-read finds one comment fewer unresolved, **Then** that PR's evaluations are read again in the same cycle.
3. **Given** nothing changed on any shown PR, **When** the sidebar refreshes, **Then** no evaluation and no thread inside its age limit is read.
4. **Given** the PRs tab is hidden, **Then** no thread and no settled evaluation is read for its age alone; **When** it is shown, only those past 10 min are read.

---

### User Story 2 - The here mark on PR cards (Priority: P2)

A PR card shows the here mark of 018 (FR-002, the approved PullRequestCard) when its source branch is the branch of this window, or the worktree mark when another worktree of the open repository has it. Mine, review and reviewed cards alike.

**Why this priority**: it tells at a glance which PR the open code belongs to; the mark is built and approved, only its data is missing.

**Independent Test**: check out a PR's source branch; its card shows the here mark; in another worktree, the worktree mark.

**Acceptance Scenarios**:

1. **Given** the window is on a PR's source branch in the PR's repository, **Then** the card shows the here mark.
2. **Given** the same branch name in a different repository, **Then** no mark.
3. **Given** git was not read or no repository is open, **Then** no mark (constitution II).

---

### User Story 3 - "Open last CI run" in the sidebar (Priority: P2)

On a PR target in the sidebar (PR card, PR chip of a work item card), the menu shows 017's Open last CI run when a run of that PR is already held: the runs of the whole-team view (017/FR-012) or the builds named by the PR's build-policy evaluations already read (API-PR-3, API-BLD-2).

**Why this priority**: found missing in 018's live checks: the sidebar reads no build list, so the entry showed only after the timeline loaded.

**Independent Test**: on a PR with a build policy, with the timeline never opened, right-click its card: Open last CI run opens that build's page.

**Acceptance Scenarios**:

1. **Given** a PR whose build policy evaluation names a build, **When** I pick Open last CI run, **Then** that build's page opens.
2. **Given** two build policies, one rejected, **Then** the rejected one's build opens.
3. **Given** a PR with no build policy and no run held, **Then** the entry is hidden (as in 017).
4. **Given** the whole-team view holds runs of the PR, **Then** 017's choice over those runs applies.

### Edge Cases

- A draft's build evaluation can have no build yet (API-PR-3): no run from it.
- A failed evaluation read keeps the part as it was and is tried again at the next refresh.
- An unreadable thread read leaves the unresolved count of the policy key unknown: the key does not change for it.
- A PR leaves the shown set: its parts are dropped with it; another project clears every part.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: A part of a PR (policies, threads; later links and CI) is held with the key of what it was read for and when it was read. It is shown as held while its key is the same and it is within its age limit; else it is read again. 020, 024 and 028 use the same model for their parts.
- **FR-002**: The policy key of a PR is made of: its last-merge source commit, its last-merge target commit, draft or not, merge status, the reviewers with their vote and required flag, the auto-complete setter, the unresolved comment count when known, and the linked work item ids when known. Evaluations still queued or running are read again every 60 s (008/FR-003).
- **FR-003**: Settled evaluations also have an age limit of about 10 min, applied only while the PRs tab is shown (the same tab-shown re-read as the threads, FR-004); never while it is hidden (owner, 2026-12-01).
- **FR-004**: Threads: age limit about 10 min, read again for their age only while the PRs tab is shown (with 052/FR-013's poll on, that poll is the only age-driven re-read, also while the sidebar is hidden), and the stale ones when it becomes shown (018/FR-009 moved into FR-001's model, same counts).
- **FR-005**: A PR card's here mark: `current` when the source branch and repository match this window's branch; else `worktree` when another worktree of the open repository has it; else none. From facts already held: 0 requests.
- **FR-006**: The sidebar's run for Open last CI run: the whole-team runs held for the PR (017's choice); else among the PR's build-policy evaluations held that name a build, a rejected one first, then the newest build. The entry shows only when such a run exists. 0 requests: a PR with no build policy and no team runs held has no entry (owner, 2026-12-01).
- **FR-007**: Cost: the first sidebar refresh stays at 25 requests (018 SC-002 pin). After it: one evaluation read per shown PR whose policy key changed; while the PRs tab is shown, at most one evaluation read and one thread read per shown PR per 10 min (FR-003, FR-004), none while it is hidden, except 052/FR-013's poll (one list read and one thread read per covered PR, every `pollMinutes`). No new endpoint.
- **FR-008**: My completed PRs are read again when an active one of mine left the active list (completed or abandoned), besides every 10 min as today.

### Key Entities

- **Cached part**: a value, the key it was read for, the time it was read.
- **Policy key**: FR-002's inputs, order-free.

## Success Criteria _(mandatory)_

- **SC-001**: The request-budget test keeps the first refresh at 25 requests and an unchanged second refresh at 0 evaluation reads.
- **SC-002**: A changed target head or unresolved count re-reads exactly that PR's evaluations, once.
- **SC-003**: On the four test projects, a checked-out PR branch shows the here mark on its card within one refresh.
- **SC-004**: On a PR with a build policy, Open last CI run shows in the sidebar menu without the timeline ever opened.

## Clarifications

- 2026-12-01 (owner): FR-003 settled evaluations re-read by key and every 10 min while the PRs tab is shown; FR-006 only runs already read, 0 requests; FR-008 stays in 019b.

## Assumptions

- The last-merge target commit is in the PR list answer (present in the recorded answers; to add to docs/azure-devops-api.md, constitution V).
- Links read from the PR (PR → work items) and the CI part of a card come with 020 and 022; 019b gives them the model, not the reads.
- No new UI: the here mark and the menu entry exist (018, 017).
