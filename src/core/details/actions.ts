import type { ActionsModel, DetailsActionName } from "../../webview/detailsProtocol";
import { valueOf } from "../sidebar/inputs";
import type { DetailsInputs } from "./inputs";
import { itemBranch, itemPullRequest } from "./targets";

// The next step of a listed item (012, research R7 and R8). The followed pull request is the
// one of targets.ts (010's `followedPullRequest`), the same the flows act on. Pure.

// See in Azure DevOps is the header's own button: ⋯ does not repeat it (013 board).
const BASE: ActionsModel["more"] = ["reload"];

export function buildActions(inputs: DetailsInputs): ActionsModel {
  const card = inputs.card;
  // Not listed: See in Azure DevOps is the header's button alone (owner, 2026-11-27).
  if (!card) return { more: ["reload"] };

  const current = inputs.branchFacts ? valueOf(inputs.branchFacts.current) : undefined;
  const here = (b: { repoId: string; branch: string }) =>
    current?.repoId === b.repoId && current.branch === b.branch;
  const branch = itemBranch(inputs);
  const checkedOut = card.branchRefs.some(here);
  const worktrees = inputs.branchFacts ? valueOf(inputs.branchFacts.worktrees) : undefined;
  const inWorktree =
    !!branch &&
    !checkedOut &&
    worktrees?.some((w) => w.repoId === branch.repoId && w.branch === branch.branch) === true;
  const pr = itemPullRequest(inputs);

  const model: ActionsModel = { more: [...BASE] };
  if (branch)
    model.checkout = {
      branch: branch.branch,
      menu: ["deleteBranch"],
      ...(inWorktree ? { worktree: true as const } : {}),
    };

  if (pr) {
    if (pr.isDraft) {
      model.primary = { action: "publish", prId: pr.id };
      model.more = ["openPullRequest", ...BASE];
    } else model.primary = { action: "openPullRequest", prId: pr.id };
  } else if (card.pullRequestRefs.length > 0) {
    // Linked pull requests that are not known: no step that could duplicate one (constitution II).
  } else if (!branch) model.primary = { action: "createBranch" };
  else if (!checkedOut) model.checkout = { ...model.checkout!, primary: true };
  else model.primary = { action: "createPullRequest" };
  return model;
}

export interface HeaderButtons {
  /** In the header after See in Azure DevOps, in this order. */
  shown: ("primary" | "checkout")[];
  /** Moved into ⋯, before the model's own `more` entries, in their order, never twice. */
  overflow: DetailsActionName[];
}

// Which action buttons stay in the header (013, research R1). Narrow keeps the highlighted one;
// the rest go into ⋯. Pure.
export function headerOverflow(actions: ActionsModel, narrow: boolean): HeaderButtons {
  const { primary, checkout } = actions;
  if (!narrow) {
    const shown: HeaderButtons["shown"] = [];
    if (primary) shown.push("primary");
    if (checkout) shown.push("checkout");
    return { shown, overflow: [] };
  }
  const shown: HeaderButtons["shown"] = [];
  const moved: DetailsActionName[] = [];
  if (primary) shown.push("primary");
  if (checkout) {
    if (!primary && checkout.primary) shown.push("checkout");
    else moved.push("checkout", ...checkout.menu);
  }
  const overflow: DetailsActionName[] = [];
  for (const name of moved) {
    if (!actions.more.includes(name) && !overflow.includes(name)) overflow.push(name);
  }
  return { shown, overflow };
}
