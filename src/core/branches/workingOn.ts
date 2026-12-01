import type { WorkItemCard } from "../myWork/model";
import type { BranchRef } from "../sidebar/inputs";

// The items of a branch (007 story 3, research R4): the cards that link it (the item or a task
// row of the card), else the listed card whose id is a whole number in the branch name. No
// naming convention is assumed (constitution I).

const sameRepo = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The whole numbers of a branch name: a number with no letter or digit next to it (`12-pay`, `bug_12`; not `v12x`, not `120`). */
export const numbersInBranch = (branch: string): Set<number> =>
  new Set((branch.match(/(?<![A-Za-z0-9])\d+(?![A-Za-z0-9])/g) ?? []).map(Number));

export function itemsOfBranch(
  ref: BranchRef,
  cards: readonly Pick<WorkItemCard, "id" | "branchRefs">[],
  options: { byName?: boolean } = {},
): number[] {
  const linked = cards
    .filter((c) =>
      c.branchRefs.some((b) => sameRepo(b.repoId, ref.repoId) && b.branch === ref.branch),
    )
    .map((c) => c.id);
  if (linked.length || options.byName === false) return [...new Set(linked)];
  const numbers = numbersInBranch(ref.branch);
  return [...new Set(cards.filter((c) => numbers.has(c.id)).map((c) => c.id))];
}
