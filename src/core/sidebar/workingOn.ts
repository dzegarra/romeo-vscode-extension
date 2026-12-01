import { itemsOfBranch } from "../branches/workingOn";
import type { WorkItemCard } from "../myWork/model";
import { prHereKind } from "../cards/pullRequestCard";
import type { BranchFacts, PullRequestFacts } from "./inputs";

// "Working on" (010 story 3, FR-007): the items of the branch checked out in this window, then
// those of the branches checked out in other worktrees, by 007's rule for which item a branch
// belongs to. No repository open (or git not read yet) gives nothing.

export interface WorkingOn {
  /** This window's branch. */
  here: number[];
  /** Other worktrees, minus `here`. */
  worktree: number[];
}

export interface WorkingOnOptions {
  /** Active pull requests whose source branch is checked out also mark their items (default: none known). */
  pullRequests?: Pick<PullRequestFacts, "mine" | "linked">;
  /** false: no worktree level (default true). */
  showWorktrees?: boolean;
  /** false: only the branches the card links count, no pull requests, no id in a branch name (default true). */
  includeLinked?: boolean;
}

export function workingOn(
  cards: readonly Pick<WorkItemCard, "id" | "branchRefs">[],
  branches: Pick<BranchFacts, "current" | "worktrees">,
  options: WorkingOnOptions = {},
): WorkingOn {
  const includeLinked = options.includeLinked !== false;
  const showWorktrees = options.showWorktrees !== false;
  const byName = { byName: includeLinked };
  const here =
    branches.current.status === "known" && branches.current.value
      ? itemsOfBranch(branches.current.value, cards, byName)
      : [];
  const worktree: number[] = [];
  if (showWorktrees && branches.worktrees.status === "known")
    for (const w of branches.worktrees.value)
      for (const id of itemsOfBranch(w, cards, byName))
        if (!worktree.includes(id)) worktree.push(id);
  if (includeLinked && options.pullRequests) {
    const { mine, linked } = options.pullRequests;
    const prs = [
      ...(mine.status === "known" ? mine.value : []),
      ...(linked.status === "known" ? Object.values(linked.value) : []),
    ];
    const listed = new Set(cards.map((c) => c.id));
    for (const pr of prs) {
      if (pr.status !== "active") continue;
      const kind = prHereKind(pr, branches);
      if (!kind || (kind === "worktree" && !showWorktrees)) continue;
      const target = kind === "current" ? here : worktree;
      for (const id of pr.workItemIds) if (listed.has(id) && !target.includes(id)) target.push(id);
    }
  }
  const inHere = new Set(here);
  return { here, worktree: worktree.filter((id) => !inHere.has(id)) };
}
