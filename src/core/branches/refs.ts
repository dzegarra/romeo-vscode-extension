import type { BranchRef, Known } from "../sidebar/inputs";
import { branchKey } from "./key";

// Existence of linked branches (007 story 1, FR-002, research R2): from the refs list of each
// repository, compared exactly (API-GIT-2). A repository whose refs are not known says nothing
// about its branches (constitution II).

/** The branch names of a repository; `complete: false` when the list was cut at one page. */
export interface RepoRefs {
  names: ReadonlySet<string>;
  complete: boolean;
}

/**
 * `true` or `false` per linked branch, keyed by `branchKey`. `refsByRepo` is keyed by the
 * repository id in lower case. Branches of unknown or failed repositories are absent; so is a
 * branch missing from an incomplete list.
 */
export function existence(
  linked: readonly BranchRef[],
  refsByRepo: ReadonlyMap<string, Known<RepoRefs>>,
): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const b of linked) {
    const refs = refsByRepo.get(b.repoId.toLowerCase());
    if (refs?.status !== "known") continue;
    const there = refs.value.names.has(b.branch);
    if (there || refs.value.complete) out[branchKey(b.repoId, b.branch)] = there;
  }
  return out;
}
