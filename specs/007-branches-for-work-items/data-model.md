# Data model: Branches for work items (read slice)

Plain, serialisable data. The output is `BranchFacts` of [specs/010-sidebar/contracts/inputs.md](../010-sidebar/contracts/inputs.md); this file says how each part is built.

## Inputs

| Input                       | From                                                             | Shape                                                                        |
| --------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Linked branches             | 004 cards (`branchRefs` of the item and its task rows, 010 T007) | `{ repoId, branch }[]` per card                                              |
| Refs of a repository        | `refs?filter=heads/` (R2), cached 10 min                         | `Known<Set<string>>` of branch names, per repository id                      |
| Repositories of the project | `git/repositories` (API-GIT-1), cached 1 h                       | `{ id, name, defaultBranch }[]`                                              |
| Branch policies             | `policy/configurations` (API-PR-8), cached 1 h                   | the `refName`s of every scope, per repository id                             |
| Git state of the window     | git extension (R3)                                               | `Known<{ repoName, branch?, root, worktrees: { branch?, path }[] } \| null>` |
| Pull requests               | 008 `PullRequestFacts`                                           | `mine` with `status`, `repoId`, `sourceBranch`                               |

## BranchKey

`<repoId lower case>/<branch>`. The branch keeps its case: git branch names are case-sensitive.

## BranchFacts (output)

| Field       | Built by                     | Rule                                                                                                                                                                                                                                                                                            |
| ----------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `exists`    | `core/branches/refs.ts`      | For each linked branch whose repository's refs are known: `true` when `refs/heads/<branch>` is in the list, exactly; `false` otherwise. Branches of a repository whose refs are unknown or failed are absent. The whole value is `unknown` until a first read, `failed` when every read failed. |
| `current`   | store, from the git state    | `{ repoId, branch }` when the window's repository is one of the project's and HEAD is a branch; `null` when there is no repository, another project's, or a detached HEAD; `unknown` before git is ready.                                                                                       |
| `worktrees` | store, from the git state    | The other worktrees' branches with their path, same repository id; detached ones and the window's own left out.                                                                                                                                                                                 |
| `deletable` | `core/branches/deletable.ts` | R5: completed PR of mine, branch exists, no active PR from it, not the default branch, no policy on it. Unknown inputs remove candidates.                                                                                                                                                       |

## WorkingOn rule (`core/branches/workingOn.ts`)

`itemsOfBranch(ref, cards)`:

1. The cards whose `branchRefs` contain `{ repoId, branch }` (same repository, exact name).
2. Else, the cards whose id appears in the branch name as a whole number, with no letter or digit next to it (`(?<![A-Za-z0-9])<id>(?![A-Za-z0-9])`: `12-pay`, `bug_12`; not `v12x`, not `120`).
3. Else, none.

010's `workingOn.ts` calls it for `current` (here) and each worktree (worktree, minus here).

## State transitions

None stored: every fact is recomputed from its inputs. The refs cache entry of a repository expires after 10 minutes; a refused read (403, 404) is remembered for 10 minutes too, so a repository the user cannot read is not asked again on every cycle; other failures are not cached.
