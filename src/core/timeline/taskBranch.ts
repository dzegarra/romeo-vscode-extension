import { branchKey } from "../branches/key";
import type { BranchRef, WorkItemCard } from "../myWork/model";
import type { BranchFacts } from "../sidebar/inputs";

/**
 * The branch a task's Create pull request starts from (014 T026): the card the task belongs to
 * (or is) has exactly one linked branch that the server has. None or several: undefined, and the
 * caller uses the checked-out branch.
 */
export function branchForTask(
  cards: readonly Pick<WorkItemCard, "id" | "rows" | "branchRefs">[],
  taskId: number,
  exists: BranchFacts["exists"],
): BranchRef | undefined {
  if (exists.status !== "known") return undefined;
  const card =
    cards.find((c) => c.id === taskId) ?? cards.find((c) => c.rows.some((r) => r.id === taskId));
  const there = (card?.branchRefs ?? []).filter(
    (b) => exists.value[branchKey(b.repoId, b.branch)] === true,
  );
  return there.length === 1 ? { repoId: there[0]!.repoId, branch: there[0]!.branch } : undefined;
}
