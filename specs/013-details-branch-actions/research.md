# Research: 013 details branch actions

Read on 2026-11-27 from the code of 012 (main at 94ba06e). No new Azure DevOps fact is used: every call is one 007 or 008 already makes (API-GIT-1..3, API-DEV-1, API-PR-1).

## R1. Header actions

- **Decision**: `DetailsHeader` takes an `actions` slot rendered after See in Azure DevOps; `App.tsx` passes the existing `ActionBar` there and drops it from `next-box` and `next-bar`. The track stays where it is. The overflow of FR-002 reuses the narrow-panel rule of 012 T065: below the narrow width, Checkout and Create pull request (when not highlighted) go into ⋯.
- **Rationale**: `buildActions` (src/core/details/actions.ts) already decides the buttons; only their place changes, so the flows and their tests stay.
- **Alternatives**: a second header bar under the title line (rejected: the owner wants them next to See in Azure DevOps).

## R2. "In the workspace"

- **Decision**: a new `workspaceRepos()` in `src/vscode/gitRemotes.ts` reads the remotes of **every** repository the git extension has open (today only the first folder's), parses each with `parseRemoteUrl` (src/core/connection/remoteUrl.ts) and returns `{ org, project, repo }[]`. A pure `inWorkspace(repo, targets)` in `src/core/branches/workspace.ts` compares names case-insensitively, org and project included. Git not ready or no remote → `undefined` → nothing is marked (spec story 3, scenario 4).
- **Rationale**: local, no request; the parse already exists and is tested.
- **Alternatives**: `windowRepo` alone (rejected: a multi-root workspace has several clones).

## R3. Repository picker

- **Decision**: `createBranch(deps, id, { pick: "always", workspace })` — an option, set only by the panel. `chooseRepository` then always calls `ui.pickRepository(repos, { workspace, preselect })`: workspace repositories first (window's preselected via the quick pick's active item), the others after a separator, each with the description "not in this workspace" and a `$(warning)` icon. Without the option, 007's behaviour is unchanged (spec assumption). After a branch outside the workspace, the success message has no Check out button.
- **Rationale**: one flow, the guardrail "details panel only" kept.
- **Alternatives**: a modal "This repository is not in your workspace" after picking (rejected: the sign should be seen while choosing, story 3).

## R4. Create a PR from a branch row

- **Decision**: split `createPullRequest` (src/vscode/pullRequestActions.ts) in two: the entry that finds the checked-out branch (unchanged) and `createPullRequestFor(deps, { repoId, branch })`, which shares the rest (open-PR check, title, draft or publish, target). The row version skips the push step: a row only offers the button for a branch that exists on the server (FR-007), so no local git is needed (spec clarification).
- **Rationale**: API-PR-1 creates the PR from server refs only; 008's checked-out requirement was a choice of the entry, not of the API.
- **Alternatives**: checkout first (rejected by the owner).

## R5. Row PR badge or button

- **Decision**: a pure `branchRowActions` in `src/core/details/branches.ts` adds to each `BranchRowModel` its `repoId`, the active PRs of that repo and source branch (from `prFacts.mine` and `prFacts.linked`, status `active`), each with 008's status label (`prStatus`, src/core/pullRequests/status.ts), and `canCreatePullRequest` = listed item, `branchFacts.exists` says true, no active PR. Existence unknown → no button (constitution II).
- **Rationale**: 0 requests: the facts are 012's.

## R6. Task icons

- **Decision**: `buildChildren` (src/core/details/children.ts) adds to each task row `branches: string[]` and `pullRequests: { id, title? }[]` from the task's relations (`parseArtifactLink`, 005/FR-007); a PR title comes from the PR facts when held. The detailsStore reads its own copies with relations (EXPAND); for a task the sidebar holds without relations, `load` asks it with relations in the batch it already sends (`need(id, true)` for task children). Same request count, a larger answer.
- **Icons**: `git-branch` and `git-pr` of `icons.tsx` (lucide), already approved in the sidebar; no new icon.
- **Alternatives**: a separate batch for tasks (rejected: one more request per open).

## R7. Messages

- **Decision**: new page message `{ type: "branchAction"; action: "createPullRequest" | "openPullRequest"; repoId: string; branch: string; prId?: number }` and `{ type: "action"; action: "newBranch" }`, validated in `detailsProtocol.ts` like the others. `newBranch` runs R3's create flow for the shown item.
