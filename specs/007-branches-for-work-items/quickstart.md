# Quickstart: checking the read slice of 007

## Automated

```bash
npx vitest run src/core/branches src/store/branchStore.test.ts src/vscode/gitState.test.ts
```

Expected, on the recorded data of the seeded projects (`test/fixtures/<project>/pullRequests/`):

- **Existence**: Agile #17's `feature/16-store-cards` of `playground` is known (true or false as recorded); `sidebar/12-merged-kept` exists; the deleted source branch of a completed "finish" PR is reported `false` when linked.
- **Deletable**: in each project the `*-merged-kept` branch (completed PR, branch kept, no active PR) is deletable; `main` never is; a branch with an active PR never is.
- **Working on**: a branch linked to a card gives that card; `sidebar/12-ci-pass` with no link gives #12 by its number; `release-120` gives nothing when #120 is not listed.
- **Requests**: two refreshes within 10 minutes read the refs of a repository once.
- **Porcelain**: the parser reads `worktree`, `HEAD`, `branch` and `detached` blocks.

## By hand (F5, after 008 exists)

1. Open a clone of the Agile test project's `playground`, connected to `My Agile Project`.
2. Check out `sidebar/12-ci-pass`: the sidebar's "Working on" (010) lists #12.
3. `git worktree add ../wt sidebar/12-ci-fail`: #12 is listed again as a worktree (once, under here).
4. The clean row of the Now tab counts the `*-merged-kept` branch of the project.
5. **Show request log**: one `refs` request for `playground`, none more within 10 minutes.
