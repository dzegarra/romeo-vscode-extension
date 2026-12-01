// The chip of a pull request on a card (018 FR-003). Ported from the old project's prStatusOf
// (pullRequests/pullRequestCard.ts): merged first, then a failed CI, then a draft, then ready, else in
// review. Reads only the fact the store holds (its CI status included): no request. Unknown means
// silent (constitution II): a PR the store has no fact for (a repository the user cannot read) has no
// chip, and an abandoned one has none either. Pure: no "vscode", no React.

import { prKey } from "../pullRequests/facts";
import type { PullRequestFact, PullRequestFacts } from "../sidebar/inputs";
import type { PrChipState } from "./models";

/** The chip of a pull request fact, or none when the fact is unknown or the PR was abandoned. */
export function prChipOf(
  pr: Pick<PullRequestFact, "status" | "isDraft" | "ci" | "statusId"> | undefined,
): PrChipState | undefined {
  if (!pr || pr.status === "abandoned") return undefined;
  if (pr.status === "completed") return "completed";
  if (pr.ci === "failed" || pr.ci === "partial") return "ciFailed";
  if (pr.isDraft) return "draft";
  return pr.statusId === "ready" ? "ready" : "inReview";
}

/** The facts the store holds, by key (`<repoId>/<id>`, lower case): the user's own and the linked ones. */
export function factsByKey(pullRequests: PullRequestFacts): Map<string, PullRequestFact> {
  const out = new Map<string, PullRequestFact>();
  for (const k of [pullRequests.linked, pullRequests.mine]) {
    if (k.status !== "known") continue;
    const list = Array.isArray(k.value) ? k.value : Object.values(k.value);
    for (const p of list) out.set(p.key.toLowerCase(), p);
  }
  return out;
}

/** The fact of a pull request by repository and id, from `factsByKey`. */
export const factOf = (
  facts: ReadonlyMap<string, PullRequestFact>,
  repoId: string,
  id: number,
): PullRequestFact | undefined => facts.get(prKey(repoId, id));
