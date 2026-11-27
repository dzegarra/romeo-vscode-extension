import type { BranchesModel, BranchRowModel } from "../../webview/detailsProtocol";
import { parseArtifactLink } from "../links/devLinks";
import { branchKey } from "../branches/key";
import { valueOf } from "../sidebar/inputs";
import type { PullRequestFact } from "../sidebar/inputs";
import type { DetailsInputs } from "./inputs";

// The branches linked to the item (012, FR-010). A listed item has 007's facts; any other item has
// only its relations, so only the name. Nothing is invented: no ahead/behind (007 does not carry
// them), no repository name that no fact gives (constitution II).

export function buildBranches(inputs: DetailsInputs): BranchesModel {
  return { rows: buildRows(inputs), canNewBranch: inputs.card !== undefined };
}

function buildRows(inputs: DetailsInputs): BranchRowModel[] {
  const { card, item } = inputs;
  if (card) {
    const current = inputs.branchFacts ? valueOf(inputs.branchFacts.current) : undefined;
    const known = inputs.branchFacts?.current.status === "known";
    const prs = inputs.prFacts;
    const mine = prs ? valueOf(prs.mine) : undefined;
    const linked = prs ? valueOf(prs.linked) : undefined;
    const facts = [...(mine ?? []), ...Object.values(linked ?? {})];
    const exists = inputs.branchFacts ? valueOf(inputs.branchFacts.exists) : undefined;
    return card.branchRefs.map((b) => {
      const repository = facts.find((p) => p.repoId === b.repoId)?.repoName;
      // 013 FR-007: the PR badge or the Create PR button, never both (SC-003), neither when a
      // fact is not known (constitution II) or the branch is gone.
      const exist = exists?.[branchKey(b.repoId, b.branch)];
      const active = new Map<string, PullRequestFact>();
      for (const p of facts) {
        if (
          p.status === "active" &&
          p.repoId.toLowerCase() === b.repoId.toLowerCase() &&
          p.sourceBranch === b.branch
        )
          active.set(`${p.repoId.toLowerCase()}/${p.id}`, p);
      }
      const deleted = exist === false;
      const pullRequests = deleted
        ? []
        : [...active.values()].map((p) => ({
            id: p.id,
            isDraft: p.isDraft,
            status: p.statusLabel,
          }));
      const canCreate =
        exist === true && mine !== undefined && linked !== undefined && active.size === 0;
      return {
        name: b.branch,
        ...(repository ? { repository } : {}),
        ...(known
          ? {
              checkedOut: current?.repoId === b.repoId && current.branch === b.branch,
            }
          : {}),
        repoId: b.repoId,
        ...(deleted ? { deleted: true as const } : {}),
        ...(pullRequests.length > 0 ? { pullRequests } : {}),
        ...(canCreate ? { canCreatePullRequest: true as const } : {}),
      };
    });
  }
  const rows: BranchRowModel[] = [];
  for (const r of item?.relations ?? []) {
    if (r.rel !== "ArtifactLink") continue;
    const link = parseArtifactLink(r.url);
    if (link.kind === "branch" && !rows.some((x) => x.name === link.branch))
      rows.push({ name: link.branch });
  }
  return rows;
}
