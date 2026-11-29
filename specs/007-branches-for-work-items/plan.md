# Implementation Plan: Branches for work items (read slice for 010)

**Branch**: `007-branches-for-work-items` | **Date**: 2026-11-15 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/007-branches-for-work-items/spec.md`, limited to what 010 consumes (specs/010-sidebar/tasks.md T038, research R1).

## Summary

This plan covers the **read slice** of 007: the facts the sidebar of 010 needs about branches, as the `BranchFacts` input of [specs/010-sidebar/contracts/inputs.md](../010-sidebar/contracts/inputs.md).

- **Story 1** (see an item's branches): whether each linked branch still exists on the server.
- **Story 3** (which item I am working on): the branch checked out in this window and in the other worktrees of the open repository, and the items they belong to.
- **Story 4, detection only**: which branches can be deleted (a completed pull request, no active one, not the default branch, not protected by a policy).

Out of this plan: story 2 (create a branch, check out), the delete action of story 4, the status bar of story 3, and the branch list drawn on the card. Those come with their own design and plan, after 010's slice B (010 plan, step 9).

The approach: one pure area, `core/branches/`, computes the facts from plain inputs (the cards' branch refs of 004, the refs of each repository, the git state of the window, 008's pull requests). A store reads the refs through the gateway with a 10-minute cache per repository; a thin VS Code adapter reads the git state.

## Technical Context

**Language/Version**: TypeScript 7 (strict); extension host on the Node of VS Code 1.95 (Node 20)

**Primary Dependencies**: VS Code API 1.95 and the built-in git extension API (`vscode.git`, `getAPI(1)`); `node:child_process` (`execFile`) for the worktree fallback only. No new dependency.

**Storage**: memory caches: refs per repository 10 minutes (FR-002); the repositories and branch policies of a project one hour. Nothing on disk.

**Testing**: Vitest 5, unit: `core/branches/*` on the recorded refs and pull requests of the five seeded projects (`test/fixtures/<project>/pullRequests/`, 010 T036); the store with a fake gateway (requests counted); the worktree porcelain parser.

**Target Platform**: VS Code 1.95+ desktop, Azure DevOps Services

**Project Type**: VS Code extension (extension host)

**Performance Goals**: 0 requests per refresh cycle in the steady state. At most one `refs` request per repository with linked branches per 10 minutes (SC-002), one repositories list and one policy list per project per hour. Git state comes from the git extension (no request).

**Constraints**: every request through `src/azdo/gateway.ts`, feature "branches"; `src/core` imports neither `vscode` nor `src/azdo`; no naming convention of a team (constitution I): the branch-to-item rule is the link, then the item id in the branch name, as the spec says.

**Scale/Scope**: up to 200 cards (004/SC-002), 10 repositories with linked branches, 2,000 branches per repository (paged), 5 worktrees.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design: still passes._

| Principle                                    | How the plan meets it                                                                                                                                                                                                                                        | Status |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| I. Any process, no configuration             | Branches and pull requests have no process names. The branch-to-item rule uses links first, then a number in the branch name equal to a listed item id; no prefix such as `feature/` is assumed.                                                             | Pass   |
| II. Unknown means silent                     | Every fact is a `Known` value: a repository whose refs could not be read gives no existence for its branches (not "deleted"); no repository open gives `current: known(null)`; git not loaded gives `unknown`.                                               | Pass   |
| III. Read first, write on purpose            | This slice only reads. Deletion stays out of it.                                                                                                                                                                                                             | Pass   |
| IV. A small request budget                   | Refs cached 10 minutes per repository, one request lists every branch of a repository; nothing per branch; nothing while the sidebar is hidden (010 FR-011).                                                                                                 | Pass   |
| V. Verified facts only                       | API-DEV-1 (branch links), API-GIT-1 (default branch), API-GIT-2 (refs, exact compare), API-PR-8 (policy scope), V3 (git API worktrees, 010 research R5). Paging of `refs` by continuation token follows API-ORG-7; checked on the seeded data (research R2). | Pass   |
| VI. Pure logic, tested on the four processes | `core/branches/` is pure and tested with the recorded refs and pull requests of the five projects.                                                                                                                                                           | Pass   |
| VII. Secrets stay secret                     | No token involved beyond the gateway. The git fallback runs `git worktree list` only, with no credentials.                                                                                                                                                   | Pass   |
| VIII. Specs first, design first              | No view in this slice: the facts feed 010's track and queue, whose design is 010's. The card's branch list waits for its design.                                                                                                                             | Pass   |

## Project Structure

### Documentation (this feature)

```text
specs/007-branches-for-work-items/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R6
├── data-model.md        # BranchFacts and how each part is built
├── quickstart.md        # how to check the slice on the seeded test projects
└── contracts/
    └── branch-facts.md  # what this slice gives 010, and what it takes from 004 and 008
```

### Source Code (repository root)

```text
src/
├── azdo/endpoints/git.ts          # NEW: repositories, refs (paged), policy configurations
├── core/branches/                 # NEW, pure, each with *.test.ts
│   ├── refs.ts                    # existence of linked branches from the refs of each repository
│   ├── workingOn.ts               # the items of a branch (link, then id in the name)
│   └── deletable.ts               # branches that can go (story 4 detection)
├── store/branchStore.ts           # NEW: refs cache (10 min), repositories and policies (1 h), BranchFacts
├── vscode/gitState.ts             # NEW: this window's branch and the worktrees (git API, porcelain fallback)
└── core/sidebar/inputs.ts         # CHANGED: PullRequestFact gains `sourceBranch` (from 008)
```

**Structure Decision**: the pure part sits in `core/branches/`, not in `core/sidebar/`, because the rules are 007's (010 only reads the result, 010 contracts/inputs.md). The git reader is a `vscode/` adapter since it uses the git extension and may run git. `vscode/gitState.ts` is also the worktree reader 010 planned as `vscode/worktrees.ts` (010 T058): one file serves both, and 010 T058 is reduced to wiring it.

## Complexity Tracking

No violations to justify.

## Write slice (phase two, step 5)

Planned 2026-11-16. Covers **story 2** (create a branch from an item, check it out) and the **delete action of story 4**. Still out: the status bar of story 3 (phase three, first item), the card's branch list (needs its design), GitHub branches (open question).

**UI**: VS Code's own UI only, no new webview component. Entry points: the card's right-click menu (`webview/context`, `adoKind == 'workItem'`), the command palette (an item pick from the listed cards), and the Now tab's clean row, which already posts `openCleanup`.

- **Create branch** (`romeo-azdo.createBranch`, SC-001: at most two confirmations): an input box with the proposed name (template `romeo-azdo.branches.nameTemplate`, default `{id}-{title}`), validated as it is typed by the pure git name rules; its title names the repository and the base; an input box button **Change base…** opens a quick pick of the repository's branches (from the cached refs). Then `POST refs` at the base's head (API-GIT-3), the development link on the item (`PATCH` work item, `add /relations/-` ArtifactLink "Branch", API-DEV-1), and a notification **Check out** / **Not now**. A name that exists: **Link and check out** instead. A failed link is reported, the branch stays (FR-003).
- **Check out** (FR-005): through the git extension API: fetch, then checkout. With uncommitted changes a modal asks **Stash and switch**, **Bring the changes**, **Cancel**; nothing is ever discarded (no force).
- **Delete branches** (`romeo-azdo.deleteBranches`, from the clean row or the palette): a multi-select quick pick of `deletable`; a modal confirmation that names each branch and "on the server and locally"; for each branch, re-read its head (`refs?filter=`, exact) right before deleting and skip it when it moved since the PR's `lastMergeSourceCommit` (FR-006, API-GIT-4); delete the server ref, then the local branch through the git API (never the current branch, never forced). The default branch and policy branches are never candidates (detection already excludes them).

Modules:

```text
src/core/branches/name.ts        # NEW, pure: template → name, sanitizing, git ref-name validation
src/core/branches/linkUrl.ts     # NEW, pure: the ArtifactLink URL of a branch (API-DEV-1)
src/azdo/endpoints/git.ts        # CHANGED: createRef, deleteRef, refHead (exact)
src/azdo/endpoints/workItems.ts  # CHANGED (or new): addArtifactLink
src/vscode/branchActions.ts      # NEW: the commands, input box, quick picks, modals, git API calls
```

Writes go through the gateway with feature "branches"; after each write the branch store's caches for that repository are cleared and the sidebar refreshed. Facts not yet in docs/azure-devops-api.md (the work item `PATCH` adding an ArtifactLink; the git extension's checkout with local changes) are checked on the test organization first and recorded (constitution V).
