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

/** The cards of the list that belong to the branch, as items; [] without a branch or a list. */
export function listedItems(
  inputs: Pick<StatusBarInputs, "branch" | "cards" | "process">,
): BranchItem[] {
  const { branch, cards, process } = inputs;
  if (!branch || !cards) return [];
  const ids = new Set(itemsOfBranch(branch, cards));
  const numbers = numbersInBranch(branch.branch);
  const linked = (c: WorkItemCard) =>
    c.branchRefs.some(
      (b) => b.repoId.toLowerCase() === branch.repoId.toLowerCase() && b.branch === branch.branch,
    );
  return cards
    .filter((c) => ids.has(c.id))
    .map((c) => itemOfCard(c, process, numbers.has(c.id), linked(c) ? "link" : "name"));
}
