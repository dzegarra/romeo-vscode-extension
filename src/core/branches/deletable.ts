import type { GitRepository } from "../answers";
import type { BranchRef, Known, PullRequestFact } from "../sidebar/inputs";
import { branchKey } from "./key";
import type { RepoRefs } from "./refs";

// Branches that can go (007 story 4, detection only; research R5): the source branch of one of
// my completed pull requests that still exists, has no active pull request, is not the default
// branch and has no policy on it. An unknown input never makes a branch deletable.

export interface DeletableInput {
  /** 008: my active PRs and those completed in its window. */
  mine: Known<PullRequestFact[]>;
  /** The refs of each repository, keyed by repository id in lower case. */
  refs: ReadonlyMap<string, Known<RepoRefs>>;
  repositories: Known<GitRepository[]>;
  /** Refs named by a branch policy's scope, per repository id in lower case (API-PR-8). */
  protectedRefs: Known<ReadonlyMap<string, ReadonlySet<string>>>;
}

export function deletableBranches(input: DeletableInput): Known<BranchRef[]> {
  const { mine } = input;
  if (mine.status !== "known") return mine;
  const repos = input.repositories.status === "known" ? input.repositories.value : undefined;
  const policies = input.protectedRefs.status === "known" ? input.protectedRefs.value : undefined;
  if (!repos || !policies) return { status: "known", value: [], asOf: mine.asOf };

  const active = new Set(
    mine.value.filter((p) => p.status === "active").map((p) => branchKey(p.repoId, p.sourceBranch)),
  );
  const out = new Map<string, BranchRef>();
  for (const p of mine.value) {
    if (!p.mine || p.status !== "completed") continue;
    const key = branchKey(p.repoId, p.sourceBranch);
    const repoKey = p.repoId.toLowerCase();
    const refs = input.refs.get(repoKey);
    const repo = repos.find((r) => r.id.toLowerCase() === repoKey);
    const ref = `refs/heads/${p.sourceBranch}`;
    if (
      refs?.status !== "known" ||
      !refs.value.names.has(p.sourceBranch) ||
      active.has(key) ||
      !repo ||
      repo.defaultBranch === undefined ||
      repo.defaultBranch === ref ||
      (policies.get(repoKey)?.has(ref) ?? false)
    )
      continue;
    out.set(key, { repoId: p.repoId, branch: p.sourceBranch });
  }
  return { status: "known", value: [...out.values()], asOf: mine.asOf };
}
