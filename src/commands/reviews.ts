import * as vscode from "vscode";
import { named } from "../azdo/feature";
import {
  addComment,
  pullRequestById,
  pullRequestWorkItemIds,
  setVote,
} from "../azdo/endpoints/pullRequests";
import { menuTargetKey } from "../core/menu/target";
import { checkOutBranch } from "../vscode/branchActions";
import { reviewPullRequest, votePullRequest, type ReviewDeps } from "../vscode/reviewActions";
import { checkoutMode } from "../vscode/settings";
import { openWorktreeRepo, reviewUi } from "../vscode/reviewUi";
import { branchDeps, type BranchCommandDeps } from "./branches";

// 009's write slice: `romeo-azdo.reviewPullRequest` and `romeo-azdo.votePullRequest` (the right-click menu of a
// review card and the palette). The flows are in vscode/reviewActions.ts.

const enc = encodeURIComponent;

export function registerReviewCommands(
  context: vscode.ExtensionContext,
  d: BranchCommandDeps,
): void {
  const g = d.gateway;
  const checkOutDeps = branchDeps(d);
  const deps: ReviewDeps = {
    context: () => {
      const ready = d.connection.ready;
      if (!ready) return undefined;
      const { org, project } = ready.connection;
      const { reviews } = d.sidebar.inputs;
      return {
        org,
        project,
        meId: ready.me.id,
        waiting: reviews.waiting,
        reviewed: reviews.reviewed,
      };
    },
    api: named("reviews", {
      pullRequest: (org, id) => pullRequestById(g, org, id),
      workItemIds: (org, repoId, id) => pullRequestWorkItemIds(g, org, repoId, id),
      setVote: (org, repoId, id, meId, vote, isRequired) =>
        setVote(g, org, repoId, id, meId, vote, isRequired),
      addComment: (org, repoId, id, content) => addComment(g, org, repoId, id, content),
    }),
    ui: reviewUi,
    checkOut: (remote, branch) =>
      checkOutBranch(checkOutDeps, { name: remote.repo }, branch, "here"),
    checkoutMode,
    worktree: openWorktreeRepo,
    workItemUrl: (c, id) =>
      `https://dev.azure.com/${enc(c.org)}/${enc(c.project)}/_workitems/edit/${id}`,
    changed: () => void d.refreshFacts(),
  };
  context.subscriptions.push(
    vscode.commands.registerCommand("romeo-azdo.reviewPullRequest", (arg?: unknown) =>
      reviewPullRequest(deps, menuTargetKey(arg)),
    ),
    vscode.commands.registerCommand("romeo-azdo.votePullRequest", (arg?: unknown) =>
      votePullRequest(deps, menuTargetKey(arg)),
    ),
  );
}
