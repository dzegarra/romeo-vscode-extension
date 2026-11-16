import { numbersInBranch, itemsOfBranch } from "../branches/workingOn";
import type { WorkItemCard } from "../myWork/model";
import type { ProcessModel } from "../process/model";
import { codiconOf } from "./icons";
import type { BranchItem, StatusBarInputs } from "./inputs";

// The work items of the branch checked out in this window (011 R1): 007's rule for the cards of
// the list. No type, state or level name is written here (constitution I).

function typeOf(process: ProcessModel, name: string) {
  const lower = name.toLowerCase();
  return process.types.find((t) => t.name.toLowerCase() === lower);
}

function hex(color: string | undefined): string | undefined {
  return color && /^[0-9a-fA-F]{6}$/.test(color) ? `#${color}` : undefined;
}

function itemOfCard(
  card: WorkItemCard,
  process: ProcessModel,
  named: boolean,
  via: BranchItem["via"],
): BranchItem {
  const type = typeOf(process, card.type);
  const color = hex(type?.color);
  return {
    id: card.id,
    title: card.title,
    state: card.state,
    typeName: card.type,
    icon: codiconOf(type?.icon),
    ...(color ? { color } : {}),
    ...(card.assignee ? { assignee: card.assignee } : {}),
    mine: !card.notAssignedToMe,
    iterationPath: card.iterationPath,
    taskLevel: card.level === "task",
    named,
    listed: true,
    via,
  };
}

/**
 * The cards of the list that belong to the branch, as items: 007's rule, plus the cards linked to
 * the branch's active pull request (R1); [] without a branch or a list. An item of the task level
 * whose parent is also listed is left out (FR-005).
 */
export function listedItems(
  inputs: Pick<StatusBarInputs, "branch" | "cards" | "process" | "prs">,
): BranchItem[] {
  const { branch, cards, process, prs } = inputs;
  if (!branch || !cards) return [];
  const sameRepo = (repoId: string) => repoId.toLowerCase() === branch.repoId.toLowerCase();
  const numbers = numbersInBranch(branch.branch);
  const linked = (c: WorkItemCard) =>
    c.branchRefs.some((b) => sameRepo(b.repoId) && b.branch === branch.branch);
  const byRule = new Set(itemsOfBranch(branch, cards));
  const byPr = new Set(
    prs
      .filter(
        (p) => p.status === "active" && sameRepo(p.repoId) && p.sourceBranch === branch.branch,
      )
      .flatMap((p) => p.workItemIds),
  );
  const chosen = cards.filter((c) => byRule.has(c.id) || byPr.has(c.id));
  const ids = new Set(chosen.map((c) => c.id));
  return chosen
    .filter((c) => !(c.level === "task" && ids.has(c.breadcrumb.at(-1)?.id ?? -1)))
    .map((c) =>
      itemOfCard(
        c,
        process,
        numbers.has(c.id),
        byRule.has(c.id) ? (linked(c) ? "link" : "name") : "pr",
      ),
    );
}
