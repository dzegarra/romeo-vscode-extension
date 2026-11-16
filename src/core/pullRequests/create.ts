// The defaults of a new pull request (008 story 2, FR-004): pure. The title comes from the first
// linked card, else the branch name; the target is the repository's default branch; the work items
// are the ones linked to the branch (007's `itemsOfBranch`); draft follows the setting.

export interface NewPullRequestInput {
  /** The source branch, without `refs/heads/`. */
  branch: string;
  /** The default branch of the repository, without `refs/heads/`. */
  target: string;
  /** The ids linked to the branch, in the order of the list. */
  itemIds: readonly number[];
  /** The listed cards (id and title). */
  cards: readonly { id: number; title: string }[];
  createAsDraft: boolean;
}

export interface NewPullRequest {
  title: string;
  source: string;
  target: string;
  /** Linked items with their title when listed. */
  workItems: { id: number; title?: string }[];
  isDraft: boolean;
}

export function newPullRequest(i: NewPullRequestInput): NewPullRequest {
  const workItems = [...new Set(i.itemIds)].map((id) => {
    const title = i.cards.find((c) => c.id === id)?.title;
    return title === undefined ? { id } : { id, title };
  });
  const first = workItems.find((w) => w.title !== undefined && w.title.trim() !== "");
  return {
    title: first?.title?.trim() ?? i.branch,
    source: i.branch,
    target: i.target,
    workItems,
    isDraft: i.createAsDraft,
  };
}

/** The body of `POST …/pullrequests` (API-PR-1). */
export function createBody(p: NewPullRequest): {
  sourceRefName: string;
  targetRefName: string;
  title: string;
  isDraft: boolean;
  workItemRefs: { id: string }[];
} {
  return {
    sourceRefName: `refs/heads/${p.source}`,
    targetRefName: `refs/heads/${p.target}`,
    title: p.title,
    isDraft: p.isDraft,
    workItemRefs: p.workItems.map((w) => ({ id: String(w.id) })),
  };
}

/** The lines the confirmation shows: every effect of the write (constitution III). */
export function createEffects(p: NewPullRequest): string[] {
  const items =
    p.workItems.length === 0
      ? "No work item is linked."
      : `Links ${p.workItems.map((w) => `#${w.id}`).join(", ")}.`;
  return [
    `${p.source} into ${p.target}`,
    items,
    p.isDraft
      ? "As a draft: reviewers are not asked and policies do not run until you publish."
      : "Published: reviewers are asked and policies start.",
  ];
}
