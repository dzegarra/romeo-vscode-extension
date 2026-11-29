# Implementation Plan: Pull requests of my work (read slice for 010)

**Branch**: `008-pull-requests` | **Date**: 2026-11-15 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/008-pull-requests/spec.md`, limited to what 010 consumes (specs/010-sidebar/tasks.md T039).

## Summary

The **read slice** of 008: the user's pull requests and the pull requests linked to the listed work items, each with its status and what blocks it, as the `PullRequestFacts` input of [specs/010-sidebar/contracts/inputs.md](../010-sidebar/contracts/inputs.md).

- **Story 1** (my pull requests and what blocks them): scenarios 1–4.
- **Linked pull requests** (010 research R4, check V2 answered by API-PR-7): the PRs of the cards' `pullRequestRefs`, whoever made them.

Out of this plan: creating, publishing and completing PRs (stories 2, 3), CI failure details (story 4), and the PR list and card drawn by the view (010's PRs tab and PullRequestCard, designed in 010's slice B).

The approach: a pure status module (FR-006) turns a PR from the list, its policy evaluations and its threads into a `PullRequestFact`. A store reads **one list of the project's active PRs per cycle** (shared with 009), the user's completed PRs in a 14-day window every 10 minutes, closed linked PRs by id once, and the evaluations and threads of the PRs shown only when they changed.

## Technical Context

**Language/Version**: TypeScript 7 (strict); extension host on the Node of VS Code 1.95 (Node 20)

**Primary Dependencies**: VS Code API 1.95. No new dependency.

**Storage**: memory caches in the store (lists per cycle, details per PR by fingerprint, closed PRs for the session). Nothing on disk in this slice.

**Testing**: Vitest 5, unit: `core/pullRequests/*` on the recorded PRs, evaluations and threads of the five seeded projects (`test/fixtures/<project>/pullRequests/`, 010 T036); the store with a fake gateway, requests counted.

**Target Platform**: VS Code 1.95+ desktop, Azure DevOps Services

**Project Type**: VS Code extension (extension host)

**Performance Goals**: idle cycle (nothing changed): **1 request per project** (the active list, research R2), shared with 009, which makes 010's idle cost 2 per cycle (my work + this list) instead of the 3 of 010 research R9. Every 10 minutes one more (my completed PRs). Details (evaluations, threads): 2 requests per shown PR when it changes, and at most every 60 s per PR while an evaluation is `queued` or `running` (FR-003). A closed linked PR: 1 request, once per session.

**Constraints**: every request through `src/azdo/gateway.ts`, feature "pull requests"; `src/core` imports neither `vscode` nor `src/azdo`; statuses only from Azure DevOps data (FR-002), never from a team's conventions.

**Scale/Scope**: up to 100 active PRs of the user, 200 active PRs in a project (one page), 200 cards' linked PRs.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design: still passes._

| Principle                                    | How the plan meets it                                                                                                                                                                                                                                                      | Status |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| I. Any process, no configuration             | Pull requests carry no process names; policy types are named by Azure DevOps (`configuration.type.displayName`).                                                                                                                                                           | Pass   |
| II. Unknown means silent                     | Each source is `Known`; a PR whose details are not read yet has `ci: "unknown"` and `nothingBlocks: false`; a linked PR not read yet is absent from `linked` (the card shows its reference only).                                                                          | Pass   |
| III. Read first, write on purpose            | This slice only reads.                                                                                                                                                                                                                                                     | Pass   |
| IV. A small request budget                   | One project list per cycle for mine, linked and 009's reviews; details only on change; closed PRs once.                                                                                                                                                                    | Pass   |
| V. Verified facts only                       | API-PR-1…8, API-BLD-2; the project-level list, `creatorId`, `reviewerId`, the closed time window and the organization-level read by id were checked on 2026-11-15 and are added as API-PR-9 (research R2). API-PR-3 is corrected: a draft has a `queued` build evaluation. | Pass   |
| VI. Pure logic, tested on the four processes | `core/pullRequests/` is pure and tested on the recorded PRs of the five projects (draft, waiting, changes requested, CI failed, running, ready, auto-complete, completed).                                                                                                 | Pass   |
| VII. Secrets stay secret                     | Nothing beyond the gateway.                                                                                                                                                                                                                                                | Pass   |
| VIII. Specs first, design first              | No view in this slice; the PR card and list are 010's design (slice B).                                                                                                                                                                                                    | Pass   |

## Project Structure

### Documentation (this feature)

```text
specs/008-pull-requests/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R6
├── data-model.md        # PullRequestFact: how each field is computed; status ids
├── quickstart.md
└── contracts/
    └── pull-request-facts.md
```

### Source Code (repository root)

```text
src/
├── core/answers.ts                  # CHANGED: PullRequest, PolicyEvaluation, PullRequestThread shapes
├── azdo/endpoints/pullRequests.ts   # NEW: project list (criteria), by id, evaluations, threads
├── core/pullRequests/               # NEW, pure, with *.test.ts
│   ├── status.ts                    # status id and label, CI, blocks, votes (FR-002, FR-006)
│   └── facts.ts                     # PullRequestFact from a PR and its details; fingerprint
└── store/pullRequestStore.ts        # NEW: the cycle, caches, PullRequestFacts; the active list for 009
```

**Structure Decision**: `core/pullRequests/` holds 008's rules, as `core/branches/` holds 007's; 010 and 009 read their result. The store owns the project's active list so that 009 reads it from there instead of asking again.

## Complexity Tracking

No violations to justify.

## Write slice (phase two, step 5)

Planned 2026-11-16. Covers **story 2** (create, publish), **story 3** (complete, auto-complete) and **story 4** (why the CI failed). VS Code's own UI only; the owner chose a native quick pick for **Complete…** (2026-11-16). Entry points: the PR card's right-click menu (`adoKind == 'pullRequest'`, with context keys for draft, mine and ready so the menu offers only what applies), and palette commands with a PR pick (my active PRs) or, for Create, the checked-out branch.

- **Create pull request** (`romeo-azdo.createPullRequest`): for the checked-out branch of the open repository with no active PR. A branch not on the server: offer **Push** (git API) first. An input box with the title (the linked item's title, else the branch name), then a quick pick confirmation that names the effects: source → target (the default branch; an item **Change target…**), the linked work items (those linked to the branch, API-DEV-2), and two choices **Create as draft** / **Create and publish** with the setting `romeo-azdo.pullRequests.createAsDraft` (default true) first. `POST pullrequests` (API-PR-1).
- **Publish** (`romeo-azdo.publishPullRequest`): a modal naming the effect (reviewers are asked, policies start), then `PATCH { isDraft: false }` (API-PR-3).
- **Complete…** and **Auto-complete…** (`romeo-azdo.completePullRequest`, `romeo-azdo.autoCompletePullRequest`): a multi-step quick pick (one `QuickPick`, steps with a back button):
  1. Merge strategy: the strategies allowed by the target's merge-strategy policy (all four when there is none), the policy's default or the PR's `completionOptions` first.
  2. Options, `canPickMany`: **Delete source branch** (picked when the PR asked for it or the source is not the default branch), **Complete linked work items** (not picked by default). When it is picked and a linked item has open children in the sprint list, the step shows a warning item: "#12 has 2 open tasks; Azure DevOps will close it anyway" (API-PR-6). An item not in the list gives the general note instead.
  3. Confirm: one item naming every effect ("Squash #4 into main, delete `12-pay`, close #12"); Enter completes.
     Complete sends `PATCH { status: completed, lastMergeSourceCommit: <the one the user saw>, completionOptions }`; a refusal because someone pushed is shown as such (FR-004). Auto-complete sends `autoCompleteSetBy: { id: me }` with the same options (API-PR-6); on a PR with auto-complete set, the menu offers **Cancel auto-complete**.
- **Why the CI failed** (`romeo-azdo.showCiFailure`, on a PR whose CI is failed): read on demand only (FR-005): the build's timeline, the first failed `Task` record, then a window of its log (the last 50 lines before the first error line). Shown in a read-only editor tab (a `TextDocumentContentProvider`, scheme `romeo-azdo-ci`), with **Open run in browser** in the notification. No new webview.

Modules:

```text
src/core/pullRequests/create.ts     # NEW, pure: defaults of a new PR (title, target, work items)
src/core/pullRequests/complete.ts   # NEW, pure: allowed strategies from policies, option defaults, warnings, the effects text
src/core/pullRequests/ciLog.ts      # NEW, pure: failed task of a timeline, the log window
src/azdo/endpoints/pullRequests.ts  # CHANGED: create, update (publish, complete, auto-complete)
src/azdo/endpoints/builds.ts        # NEW or CHANGED: timeline, log lines
src/vscode/pullRequestActions.ts    # NEW: commands, input box, quick picks, modals
src/vscode/ciLogProvider.ts         # NEW: the read-only `romeo-azdo-ci:` documents
```

Writes go through the gateway with feature "pull requests"; after each write the PR store re-reads that PR and the sidebar refreshes. To check on the test organization first and record (constitution V): the merge-strategy policy's type and settings, `PATCH status: completed` with a stale `lastMergeSourceCommit`, and the build log endpoint's line range.
