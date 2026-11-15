# Research: Branches for work items (read slice)

Each entry is a decision this slice relies on. API facts are cited by id from [docs/azure-devops-api.md](../../docs/azure-devops-api.md).

## R1. Scope: the read slice of 010

**Decision**: plan only what 010 consumes ([specs/010-sidebar/research.md](../010-sidebar/research.md) R1): the existence of linked branches (story 1), the branches checked out (story 3), and which branches can be deleted (detection of story 4). Story 2, the delete action, the status bar and the card's branch list come later, each with its design.

**Rationale**: 010's queue and track need facts, not 007's actions. The actions need confirmation flows and their own design (constitution III, VIII).

**Alternatives considered**: planning 007 in full first. It would hold 010's slice B behind checkout and delete flows that do not change what the sidebar draws.

## R2. Existence of a linked branch: one refs list per repository

**Decision**: `GET _apis/git/repositories/{repoId}/refs?filter=heads/&$top=1000` lists the branches of a repository. The gateway returns no headers, so the continuation token (API-ORG-7) is not followed: a full page (1,000) is marked incomplete, and a linked branch missing from an incomplete list is unknown, never "deleted". A linked branch exists when a ref named exactly `refs/heads/<branch>` is in the list (API-GIT-2: filters match by prefix, so names are compared exactly). The list is cached 10 minutes per repository (FR-002).

**Rationale**: SC-002 allows one `refs` request per repository per 10 minutes, whatever the number of linked branches. A prefix filter per branch would cost one request per branch. The repository id of a link is enough: the endpoint works at organization level, so a link to another project's repository needs no project name.

**Unknowns**: a repository the user cannot read answers 403 or 404: its branches get no existence (unknown), never "deleted". Checked on the seeded projects: every repository lists under 50 branches, one page.

## R3. The branch checked out, and the other worktrees

**Decision**: from the git extension API (`vscode.git`, `getAPI(1)`), the repository of the first workspace folder (the one 001 reads remotes from):

- **Current**: `repository.state.HEAD.name` when `HEAD.type` is a branch (detached HEAD: no current branch).
- **Worktrees**: `repository.state.worktrees` (`{ name, path, ref, detached, main }`, V3 in 010 research R5), keeping non-detached ones other than the window's own path, `ref` without `refs/heads/`.
- **Fallback** when `state.worktrees` does not exist (VS Code older than the one checked, 1.142): `git worktree list --porcelain` run with `execFile` and the git extension's `git.path`, in the repository root, at most once a minute and on HEAD changes.
- **Repository id**: the folder's Azure Repos remote gives the repository name (001's remote parsing, API-ORG-3); the project's repositories list (API-GIT-1, cached one hour) gives its id and default branch.

A repository that is not the connected project's, or a folder with no repository: `current` and `worktrees` are `known(null)` and `known([])`. Git not initialized yet: `unknown`.

**Rationale**: the git extension already watches the repository, so its state costs nothing; the porcelain format is stable and documented by git.

## R4. The items of a branch (story 3)

**Decision**: a branch belongs to the cards whose branch refs (004 cards' `branchRefs`, from the item and its task rows, 010 T007) include it, same repository and exact name. When no card links it, to the listed card whose id appears in the branch name as a whole number (`12-pay`, `feature/12-pay`, `bug_12`; not `120`, not `v12x`).

**Rationale**: spec story 3 names the two ways. The number rule needs no naming convention: it only looks for the id of a listed item, so it never guesses about items not in the list.

**Alternatives considered**: a configurable pattern. That is a team convention (constitution I), possible later as an opt-in setting.

## R5. Which branches can be deleted (story 4 detection)

**Decision**: a branch can go when all of:

- it is the source branch of one of the user's **completed** pull requests (008's `mine`, completed in 008's window);
- it still exists (R2);
- no **active** pull request has it as source (008's `mine` active PRs, and the project's active list of API-PR-7 when known);
- it is not the repository's default branch (API-GIT-1);
- no branch policy is scoped to it (`policy/configurations`, `settings.scope[].refName`, API-PR-8; cached one hour per project).

Each of these that is unknown makes the branch not deletable (constitution II).

**Rationale**: 007 story 4 and FR-006. A branch someone else still works on has an active PR; a protected branch has a policy.

**Contract change**: 008's `PullRequestFact` gains `sourceBranch` (branch name without `refs/heads/`), which the PR list carries (`sourceRefName`, API-PR-7). Written into [specs/010-sidebar/contracts/inputs.md](../010-sidebar/contracts/inputs.md).

## R6. When the facts are refreshed

**Decision**: while the sidebar is visible, on each list refresh of 004 and each refresh of 008 (no timer of its own): the refs come from the 10-minute cache, the git state from the extension. A HEAD change in the window updates `current` at once (no request). While the sidebar is hidden, nothing is read (010 FR-011).

**Rationale**: constitution IV; the budget of 010 research R9 counts branch existence as 0 per cycle.
