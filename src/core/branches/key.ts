// Branch keys (007 data-model): the repository id in lower case, the branch with its case (git
// branch names are case-sensitive).

export const branchKey = (repoId: string, branch: string): string =>
  `${repoId.toLowerCase()}/${branch}`;

const HEADS = "refs/heads/";

/** The branch name of a `refs/heads/…` ref; undefined for any other ref. */
export const headsName = (ref: string): string | undefined =>
  ref.startsWith(HEADS) ? ref.slice(HEADS.length) : undefined;
