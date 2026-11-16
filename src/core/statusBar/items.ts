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

/**
 * The items read for a colleague's branch (story 3, FR-011): those of the branch's active pull
 * request, and the item whose id is in the branch name only when it links the branch, so a number
 * such as `release/2026` never shows an unrelated item. A task-level item whose parent is shown is
 * dropped (FR-005).
 */
export function remoteItems(
  inputs: Pick<StatusBarInputs, "branch" | "remote" | "process" | "taskTypes" | "meId">,
): BranchItem[] {
  const { branch, remote, process, taskTypes, meId } = inputs;
  if (!branch || !remote) return [];
  const numbers = numbersInBranch(branch.branch);
  const mine = `${branch.repoId}/${branch.branch}`.toLowerCase();
  const kept = remote.items.filter(
    (r) => r.inPr || (numbers.has(r.id) && r.branchLinks.some((l) => l.toLowerCase() === mine)),
  );
  const ids = new Set(kept.map((r) => r.id));
  const taskLevel = (type: string) => taskTypes.some((t) => t.toLowerCase() === type.toLowerCase());
  return kept
    .filter((r) => !(taskLevel(r.type) && r.parentId !== undefined && ids.has(r.parentId)))
    .map((r): BranchItem => {
      const type = typeOf(process, r.type);
      const color = hex(type?.color);
      return {
        id: r.id,
        title: r.title,
        state: r.state,
        typeName: r.type,
        icon: codiconOf(type?.icon),
        ...(color ? { color } : {}),
        ...(r.assignee ? { assignee: r.assignee } : {}),
        mine: r.assignee?.id !== undefined && r.assignee.id === meId,
        iterationPath: r.iterationPath,
        ...(r.parentId !== undefined ? { parentId: r.parentId } : {}),
        taskLevel: taskLevel(r.type),
        named: numbers.has(r.id),
        listed: false,
        via: r.inPr ? "pr" : "link",
      };
    });
}
