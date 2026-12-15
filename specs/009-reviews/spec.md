# Feature Specification: Pull requests waiting for my review

**Feature**: `009-reviews` · **Created**: 2026-11-14 · **Status**: Draft · **Phase**: 2

**Input**: Reviews block other people's work. The user needs a list of the PRs where they (or a group they belong to) are a reviewer and have not voted, how long each has waited, and a quick way to review: check out, read the linked items, vote.

## User Scenarios & Testing

### User Story 1: What waits for my review (Priority: P1)

**Independent Test**: with a second user creating a PR that names the first as required reviewer, the first user's list shows it with "required" and the time since it was published.

**Acceptance Scenarios**:

1. **Given** active, published PRs where I am a reviewer (directly or through a team) with vote 0, **When** the list loads, **Then** they are listed, required first, then by waiting time (oldest first).
2. **Given** a PR that is still a draft, **When** the list loads, **Then** it is not listed (reviewers are not asked to review drafts).
3. **Given** the waiting time, **When** it is shown, **Then** it counts from the PR's publication (the `IsDraftUpdate` system thread, API-PR-4, or creation when it was never a draft) in **working days of the user's team** (003, API-TEAM-4).
4. **Given** I voted -5 (waiting for the author) and the author pushed since (a new iteration, API-PR-5), **When** the list loads, **Then** the PR is listed again, with 052/FR-004's "new commits" note.

### User Story 2: Review in VS Code (Priority: P2)

**Acceptance Scenarios**:

1. **Given** a PR in the list, **When** the user runs **Review**, **Then** its source branch is checked out (or opened in a separate worktree, user's choice, never losing local changes) and the linked work items open (acceptance criteria first).
2. **Given** the review is done, **When** the user runs **Vote**, **Then** they choose approve, approve with suggestions, wait for author, reject (API-PR-2) and optionally add a comment.

### User Story 3: My review history (Priority: P3)

The PRs the user reviewed recently (completed or still active), with their vote.

### Edge Cases

- The user is the author: their own PRs never appear here (008 covers them).
- Reviews through a group: listed only when no member of the group has voted for it yet. [NEEDS CLARIFICATION: or always, marked "via <group>"?]
- Declined reviews (`hasDeclined`): hidden.
- A reviewer without a seat in the repository's project: the PR is shown read-only.

## Requirements

### Functional Requirements

- **FR-001**: The list MUST come from one request per project (`searchCriteria.reviewerId=<me>`, status active), filtered locally: not mine, not draft, vote 0 or updated since my negative vote, not declined.
- **FR-002**: Publication time MUST be read from the PR's system threads only for listed PRs, once per PR (threads of a PR are cached by its last iteration).
- **FR-003**: Waiting time MUST use the team's working days (no personal setting is needed).
- **FR-004**: Voting MUST be an explicit action (constitution III).
- **FR-005**: A notification MAY announce a new review request; it MUST be off by default and never repeat for the same PR and iteration.

## Success Criteria

- **SC-001**: An idle refresh of the review list costs one request per project.
- **SC-002**: Reviewing a PR (checkout + linked items open) takes one command.

## Assumptions

- Verifying this spec needs a second identity in the test organization (a reviewer that is not the author).
