import type { ActionsModel } from "../../webview/detailsProtocol";
import type { TrackModel } from "../../webview/protocol";
import type { PullRequestFact } from "../sidebar/inputs";
import { valueOf } from "../sidebar/inputs";
import type { DetailsInputs } from "./inputs";
import { itemBranch } from "./targets";

// The next step of a listed item (012, research R7 and R8). It reads 010's track, so the track
// and the buttons never disagree: the followed pull request is the track's. Pure.

const BASE: ActionsModel["more"] = ["reload", "openWeb"];

function followedFact(inputs: DetailsInputs, track: TrackModel): PullRequestFact | undefined {
  if (!track.followed || !inputs.prFacts) return undefined;
  const mine = valueOf(inputs.prFacts.mine) ?? [];
  return (
    valueOf(inputs.prFacts.linked)?.[track.followed] ?? mine.find((p) => p.key === track.followed)
  );
}

export function buildActions(inputs: DetailsInputs, track: TrackModel | undefined): ActionsModel {
  const card = inputs.card;
  // Not listed: See in Azure DevOps is the header's button alone (owner, 2026-11-27).
  if (!card || !track) return { more: ["reload"] };

  const current = inputs.branchFacts ? valueOf(inputs.branchFacts.current) : undefined;
  const here = (b: { repoId: string; branch: string }) =>
    current?.repoId === b.repoId && current.branch === b.branch;
  const branch = itemBranch(inputs);
  const checkedOut = card.branchRefs.some(here);
  const pr = followedFact(inputs, track);

  const model: ActionsModel = { more: [...BASE] };
  if (branch) model.checkout = { branch: branch.branch, menu: ["deleteBranch"] };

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
