# Contract: what the read slice of 007 gives and takes

## Gives: `BranchFacts` (to 010)

The shape is the one of [specs/010-sidebar/contracts/inputs.md](../../010-sidebar/contracts/inputs.md) §2, unchanged:

```ts
interface BranchFacts {
  exists: Known<Record<string /* repoId/branch */, boolean>>;
  current: Known<{ repoId: string; branch: string } | null>;
  worktrees: Known<{ repoId: string; branch: string; path: string }[]>;
  deletable: Known<{ repoId: string; branch: string }[]>;
}
```

`BranchStore` (`src/store/branchStore.ts`) emits a new value when an input changes (004's list, 008's facts, the git state, a refs read). It also exports `itemsOfBranch` (`core/branches/workingOn.ts`), the branch-to-item rule 010 applies to `current` and `worktrees`.

## Takes

- **From 004**: the built list (`MyWorkList`), whose cards carry `branchRefs` (010 T007).
- **From 008**: `PullRequestFacts.mine` (`Known<PullRequestFact[]>`), with one field added to `PullRequestFact`:

  ```ts
  /** The source branch, without `refs/heads/` (`sourceRefName`, API-PR-7). */
  sourceBranch: string;
  ```

  Until 008 exists, `mine` is `unknown` and `deletable` is `unknown`.

- **From the git extension**: the state of the first workspace folder's repository (research R3).

## Promises

- No request per branch; refs at most once per repository per 10 minutes (SC-002).
- A branch is never reported deleted, deletable or checked out from an unknown input.
- `core/branches/` imports neither `vscode` nor `src/azdo`.
