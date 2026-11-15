import { itemsOfBranch } from "../branches/workingOn";
import type { WorkItemCard } from "../myWork/model";
import type { BranchFacts } from "./inputs";

// "Working on" (010 story 3, FR-007): the items of the branch checked out in this window, then
// those of the branches checked out in other worktrees, by 007's rule for which item a branch
// belongs to. No repository open (or git not read yet) gives nothing.

export interface WorkingOn {
  /** This window's branch. */
  here: number[];
  /** Other worktrees, minus `here`. */
  worktree: number[];
}

export function workingOn(
  cards: readonly Pick<WorkItemCard, "id" | "branchRefs">[],
  branches: Pick<BranchFacts, "current" | "worktrees">,
): WorkingOn {
  const here =
    branches.current.status === "known" && branches.current.value
      ? itemsOfBranch(branches.current.value, cards)
      : [];
  const inHere = new Set(here);
  const worktree: number[] = [];
  if (branches.worktrees.status === "known")
    for (const w of branches.worktrees.value)
      for (const id of itemsOfBranch(w, cards))
        if (!inHere.has(id) && !worktree.includes(id)) worktree.push(id);
  return { here, worktree };
}
