# Contract: what 010 consumes

The pure modules of `src/core/sidebar/` take these four inputs and nothing else. 004 already produces the first. The read slices of 007, 008 and 009 produce the other three, and their own plans implement them (plan, step 6). Shapes are given as TypeScript types for precision. They hold plain data only.

## Known values

Every source is wrapped, so that the pure functions can stay silent on what they do not know (constitution II):

```ts
type Known<T> =
  | { status: "known"; value: T; asOf: string } // ISO time of the answer
  | { status: "unknown" } // not read yet, or not applicable (no repository open)
  | { status: "failed"; reason: "auth" | "throttled" | "network" | "server" | "forbidden" };
```

## 1. MyWorkList (004, exists)

The built list of `core/myWork/buildList.ts` (`SprintGroup[]` with cards, task rows, context cards and closed items), and the team models of 002 and sprints of 003 it was built with. 010 also needs, per card, from relations 004 already reads (API-DEV-1):

- `branchRefs`: the branch ArtifactLinks of the item and of its task-level rows (repository id, branch name).
- `pullRequestRefs`: the pull request ArtifactLinks of the item and of its task-level rows (repository id, pull request id).
- For each type, its states in process order with their categories (002, API-PROC-9). Check V1 confirms the order is kept.

## 2. BranchFacts (007)

```ts
interface BranchFacts {
  /** Existence of linked branches, cached 10 min per repository (007/FR-002). */
  exists: Known<Record<string /* repoId/branch */, boolean>>;
  /** The branch checked out in this window, if a repository of the project is open. */
  current: Known<{ repoId: string; branch: string } | null>;
  /** Branches checked out in other worktrees of the open repository (research R5). */
  worktrees: Known<{ repoId: string; branch: string; path: string }[]>;
  /** Branches that can be deleted: completed PR, no active PR, not the default branch (007 story 4). */
  deletable: Known<{ repoId: string; branch: string }[]>;
}
```

007 decides which item a branch belongs to (007 story 3). 010 only reads `current` and `worktrees` through that rule.

## 3. PullRequestFacts (008)

```ts
interface PullRequestFact {
  key: string; // "<repoId>/<id>"
  repoId: string;
  repoName: string;
  id: number;
  title: string;
  /** The source branch, without `refs/heads/` (`sourceRefName`, API-PR-7); 007 story 4 detection. */
  sourceBranch: string;
  mine: boolean; // created by the signed-in user
  isDraft: boolean;
  status: "active" | "completed" | "abandoned";
  publishedAt?: string; // drafts have none
  closedAt?: string;
  /** 008's computed status id, also the filter value of story 4.4. */
  statusId: string;
  /** 008's status text ("Changes requested", a policy's display name). */
  statusLabel: string;
  ci: "none" | "queued" | "running" | "failed" | "partial" | "succeeded" | "unknown";
  /** Votes of -5 or -10 still standing (API-PR-2: groups vote through members). */
  changesRequested: boolean;
  conflicts: boolean;
  unresolvedComments: number;
  /** Blocking policies (API-PR-3) and votes all satisfied. */
  nothingBlocks: boolean;
  autoComplete: boolean; // API-PR-6
  workItemIds: number[];
}

interface PullRequestFacts {
  /** The user's active PRs and those completed in 008's window (008/FR-001). */
  mine: Known<PullRequestFact[]>;
  /** PRs linked to listed work items, whoever made them (research R4, check V2). */
  linked: Known<Record<string /* key */, PullRequestFact>>;
}
```

A linked pull request whose details are not read yet is absent from `linked.value`. The card then shows its reference without stations.

## 4. ReviewFacts (009)

```ts
interface ReviewFact {
  pr: PullRequestFact; // mine = false
  required: boolean;
  publishedAt: string; // from system threads (009/FR-002)
  /** 009's urgency order; the queue keeps it (story 2.1). */
  order: number;
  /** My vote is -5 and the author pushed since (009 scenario 4). */
  updatedSinceVote?: true;
}

/** 009 story 3: a PR I voted on in the last 14 days. */
interface ReviewedFact {
  pr: PullRequestFact;
  vote: number; // never 0
  at: string; // closing date, else creation date
}

interface ReviewFacts {
  waiting: Known<ReviewFact[]>;
  /** Absent: not read. */
  reviewed?: Known<ReviewedFact[]>;
}
```

## What 010 promises in return

- It never calls Azure DevOps, git or VS Code from `core/sidebar/`.
- A `failed` or `unknown` input removes entries and hides counts. It never produces a 0 or an empty state that claims "nothing waits" (FR-003, story 2 and Edge Cases).
- It does not change the meaning of the facts: statuses, urgency and branch ownership stay 007–009's rules.
