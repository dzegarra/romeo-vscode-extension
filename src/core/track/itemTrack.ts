import type { WorkItemCard } from "../myWork/model";
import type { ProcessModel } from "../process/model";
import { prKey } from "../pullRequests/facts";
import type { BranchFacts, PullRequestFact, PullRequestFacts } from "../sidebar/inputs";
import { nextStep } from "./nextStep";
import type { Station } from "./stations";
import { isInRepo, localBranch, pullRequestStations, recent } from "./track";

// The track of a work item (038): one track per pull request, in FR-003's order, the merged count,
// the branch hint of a started item with no PR (FR-005) and, later (nextStep.ts), the next step.
// The item has no station of its own. Pure. An unread PR is not drawn and is not claimed
// (constitution II); no process state name is used (constitution I).

export interface PrTrack {
  key: string;
  id: number;
  title: string;
  status: "active" | "draft" | "completed";
  /** `pullRequestStations`: the PR card's own stations. */
  stations: Station[];
}

export type NextKind =
  | "fixCi"
  | "answerReview"
  | "fixRule"
  | "complete"
  | "finish"
  | "inFlight"
  | "reopened";

export interface NextStep {
  kind: NextKind;
  pr?: number;
  text: string;
  yourMove: boolean;
}

export interface ItemTrack {
  /** FR-003 order; known and not abandoned. */
  prs: PrTrack[];
  /** Active + draft. */
  open: number;
  /** Completed: "2 merged". */
  merged: number;
  /** FR-005: "No branch yet" | "Local branch" | the branch name. */
  hint?: string;
  next?: NextStep;
  /** The item links PRs and none has been read. */
  notKnown?: boolean;
  removed?: boolean;
}

export interface ItemTrackInput {
  /** The card, with the PR refs of its task rows. */
  card: WorkItemCard;
  pullRequests: PullRequestFacts;
  branches: Pick<BranchFacts, "current" | "worktrees">;
  /** With it the item gets its next step (nextStep.ts); without it, none. */
  process?: Pick<ProcessModel, "types">;
  /** `romeo-azdo.resolvedCountsAsDone`: a Resolved item counts as Completed. Off by default. */
  resolvedCountsAsDone?: boolean;
}

const statusOf = (p: PullRequestFact): PrTrack["status"] =>
  p.status === "completed" ? "completed" : p.isDraft ? "draft" : "active";
const RANK: Record<PrTrack["status"], number> = { active: 0, draft: 1, completed: 2 };

/** The known pull requests the card links (item and task rows), without duplicates. */
export function linkedPullRequests(
  card: Pick<WorkItemCard, "pullRequestRefs">,
  pullRequests: PullRequestFacts,
): { found: PullRequestFact[]; linked: number } {
  const facts = new Map<string, PullRequestFact>();
  for (const k of [pullRequests.linked, pullRequests.mine]) {
    if (k.status !== "known") continue;
    const list = Array.isArray(k.value) ? k.value : Object.values(k.value);
    for (const p of list) facts.set(p.key, p);
  }
  const keys = new Set(card.pullRequestRefs.map((r) => prKey(r.repoId, r.id)));
  return { found: [...keys].flatMap((k) => facts.get(k) ?? []), linked: keys.size };
}

/** The pull requests of an item in FR-003's order: active, draft, completed; abandoned out. */
export function orderedPullRequests(
  found: readonly PullRequestFact[],
  openRepoId: string | undefined,
): PullRequestFact[] {
  return found
    .filter((p) => p.status !== "abandoned")
    .sort(
      (a, b) =>
        RANK[statusOf(a)] - RANK[statusOf(b)] ||
        Number(isInRepo(b, openRepoId)) - Number(isInRepo(a, openRepoId)) ||
        recent(a, b),
    );
}

/** FR-005: a started item with no PR says how far it got; unknown branch facts say nothing. */
function branchHint(
  card: WorkItemCard,
  branches: Pick<BranchFacts, "current" | "worktrees">,
): string | undefined {
  if (card.category !== "InProgress" && card.category !== "Resolved") return undefined;
  if (card.branchRefs.length > 0)
    return card.branchRefs.find((b) => b.branch)?.branch ?? "Branch pushed";
  const local = localBranch(card, branches);
  return local === undefined ? undefined : local ? "Local branch" : "No branch yet";
}

export function buildItemTrack(input: ItemTrackInput): ItemTrack {
  const { card, pullRequests, branches, process } = input;
  if (card.category === "Removed") return { prs: [], open: 0, merged: 0, removed: true };

  const { found, linked } = linkedPullRequests(card, pullRequests);
  const notKnown = linked > 0 && found.length === 0;
  const openRepoId =
    branches.current.status === "known" ? branches.current.value?.repoId : undefined;
  const prs: PrTrack[] = orderedPullRequests(found, openRepoId).map((p) => ({
    key: p.key,
    id: p.id,
    title: p.title,
    status: statusOf(p),
    stations: pullRequestStations(p),
  }));
  const merged = prs.filter((p) => p.status === "completed").length;
  const hint = linked === 0 ? branchHint(card, branches) : undefined;
  const next = process
    ? nextStep({
        card,
        process,
        pullRequests,
        prs,
        found,
        linked,
        ...(input.resolvedCountsAsDone ? { resolvedCountsAsDone: true } : {}),
      })
    : undefined;
  return {
    prs,
    open: prs.length - merged,
    merged,
    ...(hint ? { hint } : {}),
    ...(next ? { next } : {}),
    ...(notKnown ? { notKnown } : {}),
  };
}
