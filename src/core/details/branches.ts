import type { BranchesModel, BranchRowModel } from "../../webview/detailsProtocol";
import { parseArtifactLink } from "../links/devLinks";
import { valueOf } from "../sidebar/inputs";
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
    const facts = [
      ...(prs ? (valueOf(prs.mine) ?? []) : []),
      ...(prs ? Object.values(valueOf(prs.linked) ?? {}) : []),
    ];
    return card.branchRefs.map((b) => {
      const repository = facts.find((p) => p.repoId === b.repoId)?.repoName;
      return {
        name: b.branch,
        ...(repository ? { repository } : {}),
        ...(known
          ? {
              checkedOut: current?.repoId === b.repoId && current.branch === b.branch,
            }
          : {}),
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
