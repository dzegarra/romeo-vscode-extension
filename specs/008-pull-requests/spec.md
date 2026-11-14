# Feature Specification: Pull requests of my work

**Feature**: `008-pull-requests` · **Created**: 2026-11-14 · **Status**: Draft · **Phase**: 2

**Input**: A work item is delivered through pull requests. The user needs to see, for their items and for themselves, which PRs exist, what blocks each one (policies, votes, conflicts, CI), and to create, publish and complete them from VS Code, using only what Azure DevOps reports.

## User Scenarios & Testing

### User Story 1: My pull requests and what blocks them (Priority: P1)

A "My pull requests" list shows the user's active PRs (all repositories of the project), each with its status and the next thing needed.

**Why this priority**: knowing why a PR is stuck is the most frequent question after "what is mine".

**Independent Test**: in `playground`, PR 4 shows "Waiting for 1 approval" and "CI: queued"; once approved and green, "Ready to complete".

**Acceptance Scenarios**:

1. **Given** a draft PR, **When** it is listed, **Then** it shows "Draft" and no policy state (drafts have none, API-PR-3).
2. **Given** a published PR, **When** it is listed, **Then** its status comes from the **blocking** policy evaluations (API-PR-3), the merge status and the votes: `Conflicts` if `mergeStatus` is `conflicts`; `Changes requested` if a reviewer voted -10 or -5; otherwise the first blocking evaluation not `approved` / `notApplicable`, named by its type ("Minimum number of reviewers", "Build: CI"…); otherwise `Ready to complete` (or `Will complete automatically` when auto-complete is set).
3. **Given** a build policy, **When** the PR is listed, **Then** the CI state of its last PR build (API-BLD-2) is shown: queued, running, failed (with the failing step's name), succeeded.
4. **Given** a PR linked to an item of the sprint list, **When** the item's card is shown, **Then** the PR appears on the card with the same status.

### User Story 2: Create a pull request from a branch or an item (Priority: P1)

**Acceptance Scenarios**:

1. **Given** the checked-out branch has no active PR, **When** the user runs **Create pull request**, **Then** the target defaults to the repository's default branch, the title to the linked item's title, the work items to those linked to the branch, and the PR is created as **draft** or published as the user chooses (setting `pullRequests.createAsDraft`, default true) (API-PR-1).
2. **Given** a draft, **When** the user runs **Publish**, **Then** it is published and its policies start (API-PR-3).

### User Story 3: Complete a pull request (Priority: P2)

**Acceptance Scenarios**:

1. **Given** a PR that is ready, **When** the user runs **Complete…**, **Then** a confirmation shows the merge strategy (allowed by policy), "delete source branch" and "complete linked work items" choices, and completes at the PR head the user saw (the server refuses if someone pushed meanwhile).
2. **Given** "complete linked work items" is checked, **When** a linked item still has open tasks, **Then** the confirmation warns that Azure DevOps will close it anyway (API-PR-6).
3. **Given** a PR not ready, **When** the user sets **Auto-complete**, **Then** the same choices apply and Azure DevOps completes it once ready.

### User Story 4: Why the CI failed (Priority: P3)

From a failed PR build, the user sees the failing task and the log lines just before its error, and can open the run in the browser.

### Edge Cases

- PRs in other repositories than the open folder: listed, but create/complete actions are limited to what needs no local git.
- Abandoned PRs: hidden from "my PRs"; shown on a card only as history.
- A build that waits for an agent indefinitely (API-BLD-2): shown as "queued since <time>", never as failed.
- PRs from forks, and GitHub PRs (Boards with GitHub): read-only, out of scope for actions.
- Required reviewer groups: their vote mirrors members' (API-PR-2).

## Requirements

### Functional Requirements

- **FR-001**: "My pull requests" MUST come from one list request per project (`searchCriteria.creatorId`, status active), not per repository; completed ones from one request with a time window.
- **FR-002**: The status of a PR MUST be computed only from Azure DevOps data: draft flag, merge status, votes, blocking policy evaluations (preview API version, API-PR-3) and PR builds; never from team conventions.
- **FR-003**: Policy evaluations and builds MUST be re-read only when the PR changed (new iteration, vote, status) or while an evaluation is `queued`/`running`, at most every 60 s (006).
- **FR-004**: Create, publish, complete and auto-complete MUST be explicit user actions with a confirmation that names the effects (constitution III); complete MUST send the last merge source commit the user saw.
- **FR-005**: CI failure details MUST be read only on demand (timeline, then a window of the log).
- **FR-006**: A pure module MUST turn the raw PR data into status and next step, tested with recorded PRs (draft, waiting, changes requested, conflicts, CI failed, ready).

## Success Criteria

- **SC-001**: For the PRs of `playground`, the status shown equals what the web UI says blocks the PR.
- **SC-002**: An idle refresh of "my PRs" costs one list request per project.
