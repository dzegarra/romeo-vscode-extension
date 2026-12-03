// What local git says about a branch. Pure: the classification of leftover worktrees joins this
// file in 026 T007.

/** What local git says about a branch. */
export interface BranchFacts {
  /** It had an upstream branch that is gone (deleted in the remote, then pruned by a fetch). */
  upstreamGone: boolean;
  /** Unix time in ms of its last commit. */
  lastCommitAt?: number;
}

/**
 * Parses `git for-each-ref --format=%(refname:short)%09%(upstream:track)%09%(committerdate:unix) refs/heads`: one
 * line per local branch.
 */
export function parseBranchFacts(output: string): Map<string, BranchFacts> {
  const facts = new Map<string, BranchFacts>();
  for (const line of output.split(/\r?\n/)) {
    const [name, track = "", date = ""] = line.split("\t");
    if (!name) continue;
    const seconds = Number(date);
    facts.set(name, {
      upstreamGone: track.includes("gone"),
      lastCommitAt: date && Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : undefined,
    });
  }
  return facts;
}
