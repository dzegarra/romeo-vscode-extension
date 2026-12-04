// The defaults of a new pull request (008 story 2, FR-004): pure. The title comes from the first
// linked card, else the branch name; the target is the repository's default branch; the work items
// are the ones linked to the branch (007's `itemsOfBranch`); draft follows the setting.

import { fillTemplate } from "../naming/fill";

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
  /** 025 FR-014: `pullRequests.titleTemplate`; blank keeps the default title. */
  titleTemplate?: string;
  /**
   * Values of the template's other placeholders (`type`, `user`, list values, `text`), as typed.
   * `{id}` is the first linked id, `{title}` the default title, `{ids}` every linked id.
   */
  values?: Readonly<Record<string, string>>;
  /** 025 FR-016: the comments of the branch's commits not in the target, newest first (API-PR-23). */
  commitComments?: readonly string[];
}

export interface NewPullRequest {
  title: string;
  /** A bullet list of the commit subjects, oldest first; empty when there is no commit to list. */
  description: string;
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
  const defaultTitle = first?.title?.trim() ?? i.branch;
  const template = i.titleTemplate?.trim() ?? "";
  const ids = workItems.map((w) => w.id);
  const title =
    template === ""
      ? defaultTitle
      : fillTemplate(template, {
          ...i.values,
          id: ids.length > 0 ? String(ids[0]) : "",
          ids: ids.join(","),
          title: defaultTitle,
        })
          .replace(/\s+/g, " ")
          .trim() || defaultTitle;
  return {
    title,
    description: commitDescription(i.commitComments ?? []),
    source: i.branch,
    target: i.target,
    workItems,
    isDraft: i.createAsDraft,
  };
}

/** The subject (first line) of each comment as a bullet, oldest first (the API lists newest first). */
export function commitDescription(commentsNewestFirst: readonly string[]): string {
  return commentsNewestFirst
    .map((c) => c.split(/\r?\n/)[0]!.trim())
    .filter((s) => s !== "")
    .reverse()
    .map((s) => `- ${s}`)
    .join("\n");
}

/** The body of `POST …/pullrequests` (API-PR-1); `description` only when there are commits to list. */
export function createBody(p: NewPullRequest): {
  sourceRefName: string;
  targetRefName: string;
  title: string;
  description?: string;
  isDraft: boolean;
  workItemRefs: { id: string }[];
} {
  return {
    sourceRefName: `refs/heads/${p.source}`,
    targetRefName: `refs/heads/${p.target}`,
    title: p.title,
    ...(p.description === "" ? {} : { description: p.description }),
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
