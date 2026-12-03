// The PRs merged into a watched branch, read from its commits (OLD baseBranchMerges). A run of a
// batched CI does not say which PR it built; the squash commits do. "Merged PR n: ..." is a team
// convention (024 FR-003): a commit whose message has another form names no merge. Pure.

/** What is used of a commit of `git/repositories/{id}/commits`. */
export interface BranchCommit {
  commitId: string;
  /** First line "Merged PR 14002: [67560] ..." (the API truncates it) */
  comment?: string;
  committer?: { date?: string };
  author?: { date?: string };
}

/** A PR merged into the branch, with the squash commit that merged it. */
export interface BranchMerge {
  pullRequestId: number;
  /** Committer date (ISO) of the merge commit */
  at: string;
  commit: string;
  /** The PR title after "Merged PR n: " */
  title?: string;
}

const MERGED_PULL_REQUEST = /^Merged PR (\d+):\s*(.*)$/;

/** The PR number of a squash merge message ("Merged PR 14002: ..."); undefined for any other form. */
export function mergedPullRequestOfMessage(message: string | undefined): number | undefined {
  const match = MERGED_PULL_REQUEST.exec(message?.split("\n")[0] ?? "");
  return match ? Number(match[1]) : undefined;
}

/** The merges among the commits, in the order given (the API lists the newest first). */
export function mergesOfCommits(commits: readonly BranchCommit[]): BranchMerge[] {
  return commits.flatMap((commit) => {
    const match = MERGED_PULL_REQUEST.exec(commit.comment?.split("\n")[0] ?? "");
    const at = commit.committer?.date ?? commit.author?.date;
    if (!match || at === undefined || Number.isNaN(Date.parse(at))) return [];
    const title = match[2]?.trim();
    return [
      {
        pullRequestId: Number(match[1]),
        at,
        commit: commit.commitId,
        ...(title ? { title } : {}),
      },
    ];
  });
}

/**
 * The merges between two heads: after `previous` (exclusive) up to `head` (inclusive), newest first.
 * `merges` is newest first. Undefined when either head is not among them (the range cannot be told);
 * empty when both are the same commit.
 */
export function mergesBetween(
  merges: readonly BranchMerge[],
  previous: string,
  head: string,
): readonly BranchMerge[] | undefined {
  const newer = merges.findIndex((merge) => merge.commit === head);
  const older = merges.findIndex((merge) => merge.commit === previous);
  return newer < 0 || older < 0 || newer > older ? undefined : merges.slice(newer, older);
}
