---
description: "Tasks of 007, read slice: the BranchFacts that 010 consumes"
---

# Tasks: Branches for work items (read slice)

**Input**: [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/branch-facts.md](contracts/branch-facts.md), [quickstart.md](quickstart.md), [spec.md](spec.md)

**Scope**: story 1 (existence of linked branches), story 3 (branches checked out, items worked on) and the detection of story 4 (branches that can go). Story 2, the delete action, the status bar and the card's branch list are not in these tasks (plan, Summary).

**Tests**: included (constitution VI). A test task comes before its implementation and must fail first.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1, US3, US4 (the spec's numbers)

## Phase 1: Setup

- [x] T001 [P] Add the answer shapes to `src/core/answers.ts`: `GitRepository` (`id`, `name`, `defaultBranch?`, `project: { id, name }`), `GitRef` (`name`, `objectId`), `PolicyConfiguration` (`id`, `isEnabled`, `type: { id }`, `settings: { scope?: { repositoryId?: string; refName?: string; matchKind?: string }[] }`). Plain data only.
- [x] T002 [P] Create `src/azdo/endpoints/git.ts` (no logic): `repositories(gateway, org, project)` (`GET {project}/_apis/git/repositories`, API-GIT-1); `refs(gateway, org, repoId)` (`GET _apis/git/repositories/{repoId}/refs?filter=heads/&$top=1000`), returning `{ names, complete }` where `complete` is false when the page is full: the gateway gives no headers, so no continuation (API-ORG-7); an unlisted branch of an incomplete list is unknown, never deleted; `policyConfigurations(gateway, org, project)` (`GET {project}/_apis/policy/configurations`, API-PR-8). Check how `src/azdo/gateway.ts` returns headers for paging, as `src/azdo/endpoints/teams.ts` or `core.ts` do.
- [x] T003 [P] Create `test/support/pullRequestFixtures.ts`: loaders for the recorded `refs.json` and `pullrequests-all.json` of `test/fixtures/<slug>/pullRequests/<repo>/` (slugs basic, agile, scrum, cmmi, agile-custom), and `factOf(pr, meId)`: a `PullRequestFact` with the fields 007 reads (`key`, `repoId`, `id`, `sourceBranch` without `refs/heads/`, `status`, `isDraft`, `mine` = `createdBy.id === meId`, the rest from `pullRequest()` of `src/core/sidebar/testing/facts.ts`). Header comment: a test helper, not 008's mapping.

## Phase 2: Foundational

- [x] T004 Create `src/core/branches/key.ts`: `branchKey(repoId, branch)` = `<repoId lower case>/<branch>` (branch case kept, data-model.md BranchKey) and `headsName(ref)` (strips `refs/heads/`, undefined for anything else), with `key.test.ts`.
- [x] T005 Create `src/store/branchStore.ts` with its test `src/store/branchStore.test.ts`:
  - Holds `BranchFacts` (all four parts `unknown` at start) and emits on change, as the other stores (`src/core/emitter.ts`).
  - Caches, through `src/store/cache.ts` `TtlCache`: refs per repository 10 minutes; repositories and policies per project one hour. Every request named with feature "branches" (`withFeature`).
  - `update(input)` takes the inputs of data-model.md (list, PR facts, git state, connection) and recomputes; `clear()` empties the caches (Refresh).
  - Test: with no linked branch and no PR facts, no request is made.

**Checkpoint**: the store exists and costs nothing.

## Phase 3: User Story 1 - Existence of linked branches (P1)

**Goal**: `exists` for every linked branch whose repository's refs are known.

**Independent Test**: on the recorded Agile refs, `feature/16-store-cards` of `playground` is `true` and an invented branch is `false`; a repository whose refs failed gives its branches no entry.

- [x] T006 [P] [US1] Test `src/core/branches/refs.test.ts`: `existence(linked, refsByRepo)` with the recorded refs of the five projects: exact comparison (`sidebar/12-ci` is not `sidebar/12-ci-pass`, API-GIT-2); a branch with a slash; a repository `unknown` or `failed` leaves its branches out; linked refs of several cards counted once.
- [x] T007 [US1] Implement `src/core/branches/refs.ts` (T006).
- [x] T008 [US1] In `src/store/branchStore.ts`: read the refs of each repository that has linked branches (the cards' `branchRefs`, 010 T007), at most once per 10 minutes per repository; a 403 or 404 makes that repository `failed` for 10 minutes too (no retry loop); fill `exists` (`unknown` before the first read, `failed` only when every repository failed). Tests in `branchStore.test.ts`: two updates within 10 minutes read once; another repository's failure leaves the first one's branches known; SC-002 counted with the fake gateway.

**Checkpoint**: 010's Branch station can tell "pushed" from "deleted".

## Phase 4: User Story 3 - Which item I am working on (P2)

**Goal**: `current` and `worktrees`, and the branch-to-item rule.

**Independent Test**: a fake git state with HEAD `sidebar/12-ci-pass` and a worktree on `sidebar/12-ci-fail` gives `current` and one worktree, same repository id, and `itemsOfBranch` gives #12 for both.

- [x] T009 [P] [US3] Test `src/core/branches/workingOn.test.ts`: `itemsOfBranch({ repoId, branch }, cards)` per data-model.md: a linked branch gives its cards (item or task row link); else the listed card whose id is a whole number in the name (`12-pay`, `feature/12-pay`, `bug_12` give #12; `120-x` and `v12x` do not); else none. On the Agile list of `test/support/myWorkFixtures.ts`.
- [x] T010 [US3] Implement `src/core/branches/workingOn.ts` (T009).
- [x] T011 [P] [US3] Test `src/vscode/gitState.test.ts` for the pure porcelain parser `parsePorcelain(text)`: blocks of `worktree <path>`, `HEAD <sha>`, `branch refs/heads/<name>` or `detached`, separated by blank lines; a bare repository block; Windows paths.
- [x] T012 [US3] Create `src/vscode/gitState.ts` (research R3):
  - The repository of the first workspace folder (as `src/vscode/gitRemotes.ts` finds it), its HEAD branch, its Azure Repos remote's repository name (`parseRemoteUrl` of `src/core/connection/remoteUrl.ts`), and its worktrees: `state.worktrees` when the API has it (non-detached, not the window's root, `ref` without `refs/heads/`), else `git worktree list --porcelain` with `execFile` and the git extension's `git.path`, at most once a minute.
  - Emits on HEAD and repository changes. Read-only. The parser `parsePorcelain` sits in `src/vscode/porcelain.ts` (no `vscode` import), so T011 runs in the unit tests.
- [x] T013 [US3] In `src/store/branchStore.ts`: `current` and `worktrees` from the git state: the repository id from the project's repositories by name (cached one hour); `known(null)` / `known([])` for no repository, another project's repository or a detached HEAD; `unknown` before git is ready. Tests in `branchStore.test.ts` with a fake git state.

**Checkpoint**: 010's "Working on" has its input (010 T056, T059).

## Phase 5: User Story 4 - Branches that can go (detection) (P2)

**Goal**: `deletable` (research R5).

**Independent Test**: on each seeded project's recorded data, the `*-merged-kept` branch is deletable; `main`, a branch with an active PR, a deleted branch and a branch under a policy are not.

- [x] T014 [P] [US4] Test `src/core/branches/deletable.test.ts` on the recorded refs and PRs of the five projects (T003, me = User 1): candidates are source branches of my completed PRs; kept when the branch exists, no active PR has it as source, it is not the default branch, and no policy scope names it (`refs/heads/<branch>`, exact). An unknown refs, PR or policy input gives no candidate from that repository. Expected per project: the branch `sidebar/<R1>-merged-kept` (R1: Basic 2, Agile 12, Scrum 24, CMMI 36, Custom 51) and nothing else from the seed.
- [x] T015 [US4] Implement `src/core/branches/deletable.ts` (T014).
- [x] T016 [US4] In `src/store/branchStore.ts`: read the policies of the project (one hour) and the refs of the repositories of my completed PRs too, then fill `deletable`; `unknown` while 008's `mine` is unknown. Tests in `branchStore.test.ts`.

**Checkpoint**: the clean row of 010 has its count.

## Phase 6: Polish

- [x] T017 [P] Update `docs/architecture.md` Modules (`core/branches/`, `vscode/gitState.ts`, `store/branchStore.ts`, `azdo/endpoints/git.ts`) and `specs/README.md` (007: read slice planned and built).
- [x] T018 [P] In `specs/010-sidebar/tasks.md`, note on T058 that `src/vscode/gitState.ts` (007 T012) is the worktree reader, so T058 only wires it.
- [x] T019 Run `npm run check`: 0 problems apart from formatting already present in specs/010.

## Dependencies and execution order

- Setup (T001–T003) in parallel; Foundational (T004, T005) after it.
- US1 (T006–T008), US3 (T009–T013) and US4 (T014–T016) after Foundational. US4 needs `exists` (US1) for "the branch still exists".
- T008, T013 and T016 change the same file: in that order.
- Polish last. Wiring the store into the extension and the sidebar is 010 T041.

## Parallel example

```text
Task: "T006 Test src/core/branches/refs.test.ts"
Task: "T009 Test src/core/branches/workingOn.test.ts"
Task: "T011 Test src/vscode/gitState.test.ts"
Task: "T014 Test src/core/branches/deletable.test.ts"
```

## Implementation strategy

US1 first (existence: the smallest fact, used by 010's Branch station), then US3, then US4. Each is testable alone on the recorded data.

## Write slice (phase two, step 5)

See plan.md, "Write slice". Tests first; the test organization `dzegarra` may be written to (the `playground` repository of `My Agile Project` is for throwaway branches).

- [x] T020 Verify on the test organization and record in docs/azure-devops-api.md (API-DEV-4…): adding a branch ArtifactLink to a work item by `PATCH` (`add /relations/-`, `rel: ArtifactLink`, `attributes.name: Branch`), and what a second identical link answers
- [x] T021 [P] [US2] Test + implement `src/core/branches/name.ts`: `{id}`, `{title}`, `{type}`, `{user}`; lower case, non-alphanumerics to `-`, no leading/trailing/double `-`, at most 50 characters, slashes of the template kept; `validRefName(name)` with git's rules (no `..`, `~^:?*[\`, space, control characters, `@{`, leading `-` or `/`, trailing `.` `/` `.lock`) [FR-004]
- [x] T022 [P] [US2] Test + implement `src/core/branches/linkUrl.ts`: the branch ArtifactLink URL of API-DEV-1, inverse of 005's parser (round trip test with it)
- [x] T023 [US2] Endpoints: `createRef`, `deleteRef`, `refHead(repo, branch)` (exact compare of API-GIT-2) in `src/azdo/endpoints/git.ts`; `addArtifactLink` for work items; tests with the fake gateway
- [x] T024 [US2] `src/vscode/branchActions.ts`: `romeo-azdo.createBranch` (input box, **Change base…**, create, link, **Check out** / **Not now**, existing name → **Link and check out**); setting `romeo-azdo.branches.nameTemplate` (default `{id}-{title}`); menu entry on the work item card and palette pick [FR-003, SC-001]
- [x] T025 [US2] Check out through the git extension: fetch, checkout; uncommitted changes → **Stash and switch** / **Bring the changes** / **Cancel**, never discarding [FR-005]
- [x] T026 [US4] `romeo-azdo.deleteBranches`: multi-select pick of `deletable`, modal naming the branches, fresh head check per branch (skip and say so when it moved), server ref then local branch (not the current one, no force); the clean row's `openCleanup` runs it [FR-006, SC-003]
- [x] T027 After each write: clear the branch store's caches of that repository and refresh; F5 or harness check on `playground`: create, link, check out, delete; record in docs/phase-one-validation.md
