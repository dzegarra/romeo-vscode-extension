import type { PullRequestFact } from "../sidebar/inputs";
import { behindNote, type BehindNote } from "./behind";
import { retargetNote, type RetargetNote } from "./retarget";

// The two notes of my active PRs (020 story 2) from what the host already holds: the store's
// behind counts and the repositories' default branches. No request. Pure.

export interface PrNoteSource {
  /** The store's count for a PR key (`PullRequestStore.behindOf`). */
  behindOf(key: string): BehindNote | undefined;
  /** The default branch of a repository (API-GIT-1), short name; unknown: undefined. */
  defaultBranch(repoId: string): string | undefined;
  /**
   * Whether the target branch of a PR key is on the server, when known (`PullRequestStore.targetExists`,
   * from the branch-stats answer already read, API-GIT-8); only false counts.
   */
  targetExists?(key: string): boolean | undefined;
}

export interface PrNotes {
  behind?: BehindNote;
  retarget?: RetargetNote;
}

/** `all`: the user's PRs, for the completed ones whose source is a target. Only mine, only active. */
export function prNotes(
  pr: PullRequestFact,
  all: readonly PullRequestFact[],
  src: PrNoteSource,
): PrNotes {
  if (!pr.mine || pr.status !== "active") return {};
  const behind = behindNote(pr, src.behindOf(pr.key));
  const retarget = retargetNote(pr, src.defaultBranch(pr.repoId), all, src.targetExists?.(pr.key));
  return { ...(behind ? { behind } : {}), ...(retarget ? { retarget } : {}) };
}
