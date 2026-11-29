# Implementation Plan: Pull requests waiting for my review (read slice for 010)

**Branch**: `009-reviews` | **Date**: 2026-11-15 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/009-reviews/spec.md`, limited to what 010 consumes (specs/010-sidebar/tasks.md T040).

## Summary

The **read slice** of 009: the pull requests waiting for the user's review, as the `ReviewFacts` input of [specs/010-sidebar/contracts/inputs.md](../010-sidebar/contracts/inputs.md) §4: story 1, scenarios 1–3.

Out of this plan: scenario 4 ("updated since your vote", research R3), reviews through a group (the spec's open question, research R4), stories 2–3 (review, vote, history) and the view (010's PRs tab).

The approach: no request of its own. The reviews are picked from the project's active list that 008's store reads each cycle (008 research R2); 008's store also reads their threads (publication time) because 009 tells it which PRs to keep fresh. A pure module filters and orders them and counts the waiting time in the team's working days.

## Technical Context

**Language/Version**: TypeScript 7 (strict); extension host on the Node of VS Code 1.95 (Node 20)

**Primary Dependencies**: VS Code API 1.95. No new dependency.

**Storage**: none of its own (008's store holds the list and the details).

**Testing**: Vitest 5, unit: `core/reviews/*` on the recorded seed of the five projects (the second identity's PRs naming the user as required and optional reviewer, 010 T035).

**Target Platform**: VS Code 1.95+ desktop, Azure DevOps Services

**Project Type**: VS Code extension (extension host)

**Performance Goals**: **0 requests** of its own per cycle: the active list is 008's (SC-001 met with one request per project shared by 008 and 009). Threads of a listed PR: read by 008's store once per change (FR-002).

**Constraints**: `src/core` imports neither `vscode` nor `src/azdo`; working days are the team's (003), no personal setting (FR-003).

**Scale/Scope**: up to 100 reviews per project.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design: still passes._

| Principle                                    | How the plan meets it                                                                                                                                                                      | Status |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| I. Any process, no configuration             | No process data involved; working days come from the team (003).                                                                                                                           | Pass   |
| II. Unknown means silent                     | A failed or unknown list gives `failed` / `unknown` reviews (never an empty "nothing waits"); group reviews and "updated since your vote" are left out until verified rather than guessed. | Pass   |
| III. Read first, write on purpose            | Read only.                                                                                                                                                                                 | Pass   |
| IV. A small request budget                   | 0 requests of its own (shared list).                                                                                                                                                       | Pass   |
| V. Verified facts only                       | API-PR-2 (votes, groups), API-PR-4 (threads), API-PR-7, API-PR-9 (`reviewerId` and the list's reviewers), seeded on 2026-11-15.                                                            | Pass   |
| VI. Pure logic, tested on the four processes | `core/reviews/` tested on the recorded seed of the five projects.                                                                                                                          | Pass   |
| VII. Secrets stay secret                     | Nothing beyond the gateway.                                                                                                                                                                | Pass   |
| VIII. Specs first, design first              | No view in this slice.                                                                                                                                                                     | Pass   |

## Project Structure

```text
specs/009-reviews/
├── spec.md
├── plan.md
├── research.md          # R1–R4
├── data-model.md
├── quickstart.md
└── contracts/review-facts.md
```

```text
src/
├── core/reviews/
│   ├── reviews.ts          # NEW: which PRs wait for me, their order (story 1)
│   └── waiting.ts          # NEW: working days since publication (FR-003)
└── store/pullRequestStore.ts   # CHANGED: watch(predicate) so 009's PRs get their details in the same cycle
```

**Structure Decision**: no store of its own: a store would only copy 008's list. `core/reviews/` holds 009's rules, and the extension computes `ReviewFacts` from 008's store after each refresh (010 T041).

## Complexity Tracking

No violations to justify.

## Write slice (phase two, step 5)

Planned 2026-11-16. Covers **story 2** (Review, Vote), **scenario 4** of story 1 ("updated since your vote", research R3, once verified on the seed) and **story 3** (review history). Still out: reviews through a group (the spec's open question, research R4) and the notification of FR-005 (phase three, status bar and notifications).

**UI**: VS Code's own UI for the actions; the history is a section of the existing PRs tab built from the existing PR card ([UI:variant] of `PullRequestCard`, docs/design-system.md), checked with the `ui-check` agent. Entry points: the review card's right-click menu (`adoKind == 'pullRequest'` with a context key `review`), and palette commands with a pick of the waiting reviews.

- **Review** (`romeo-azdo.reviewPullRequest`, SC-002: one command): a quick pick **Check out here** / **Open in a worktree**. Here: 007's checkout (fetch, the same stash / bring / cancel modal, never losing changes). Worktree: `git worktree add` in a sibling folder `<repo>.worktrees/<branch>` (git of the git extension, `execFile`), then open it in a new window; an existing worktree of that branch is reused. Then the linked work items open in the browser (the Details panel of phase three will take this over); acceptance criteria first is the panel's job.
- **Vote** (`romeo-azdo.votePullRequest`): a quick pick of the four votes (API-PR-2: 10 approve, 5 approve with suggestions, -5 wait for author, -10 reject) plus **Reset vote** when I voted, then an optional comment input box (Escape skips it). `PUT …/reviewers/{me} { vote, isRequired }` (verified, API-PR-12: without `isRequired` the server demotes a required reviewer to optional; a user who is not a reviewer yet can vote), then the comment as a new thread when given (API-PR-14). Explicit action, its effect named in the pick's detail (FR-004).
- **Updated since your vote** (scenario 4): listed again when my vote is -5 and a push iteration (API-PR-5) is later than my last `VoteUpdate` thread (API-PR-4). Only the PRs where my vote is -5 need the iterations, read with their threads when they change (008's watch).
- **History** (story 3): the PRs I voted on in the last 14 days, active or completed, with my vote, from the lists 008's store already reads (active list each cycle, completed list every 10 minutes) plus one `reviewerId` + closed-window request every 10 minutes (API-PR-15: 008's `creatorId` list does not hold other people's PRs). "Recent" is the closing date, or the creation date while the PR is open (the vote's own date would need every thread). A folded "Reviewed recently" section at the end of the PRs tab.

Modules:

```text
src/core/reviews/reviews.ts        # CHANGED: scenario 4
src/core/reviews/history.ts        # NEW, pure: the PRs I voted on, newest first
src/core/reviews/vote.ts           # NEW, pure: vote values, labels, the pick's items
src/azdo/endpoints/pullRequests.ts # CHANGED: setVote, addComment, iterations
src/vscode/reviewActions.ts        # NEW: Review, Vote, the worktree
src/webview/myWork/PrsTab.tsx      # CHANGED: the "Reviewed recently" section
```

To check first and record (constitution V), with the second identity of the test organization: a push after a -5 vote and how iterations and the `VoteUpdate` thread show it; `PUT reviewers/{me}` for a reviewer not yet on the PR; whether the completed list by `reviewerId` returns other people's PRs.
