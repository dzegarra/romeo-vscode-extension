import type { WorkItemCard } from "../myWork/model";
import { itemsOfBranch } from "../branches/workingOn";
import type { BranchFacts, PullRequestFact } from "../sidebar/inputs";
import { STATIONS, type Station, type StationId, type StationState } from "./stations";
import { withStationDates } from "./stationDates";

// The stations of a pull request (018 FR-004, 038): six, each passed, in flight, the user's move or
// not reached; "broken" exists in the type and is never produced until 023. Pure. A station is the
// user's move only on a pull request the user created; the same cell on anyone else's is in flight
// with "<author>'s move". An unknown input leaves its station not reached with no caption about it
// (constitution II). The item's own track (one per PR) is itemTrack.ts.

/** What a station is while the rules decide it; `toStations` folds it into a `Station`. */
interface Draft {
  state: StationState;
  label?: string;
  /** The label is a branch name. */
  labelIsBranch?: boolean;
  /** Whose move it is, when it is someone else's. */
  other?: string;
  /** The input of this station is unknown: no caption about it. */
  unknown?: boolean;
}

export const recent = (a: PullRequestFact, b: PullRequestFact) =>
  (b.publishedAt ?? b.closedAt ?? "").localeCompare(a.publishedAt ?? a.closedAt ?? "") ||
  b.id - a.id;

/** The pull request belongs to the repository open in VS Code. */
export const isInRepo = (p: PullRequestFact, openRepoId: string | undefined) =>
  openRepoId !== undefined && p.repoId.toLowerCase() === openRepoId.toLowerCase();

/** The pull requests the card links that are known, by research R4's choice. */
export function followedPullRequest(
  found: readonly PullRequestFact[],
  openRepoId: string | undefined,
): { followed?: PullRequestFact; open: number } {
  const live = found.filter((p) => p.status !== "abandoned");
  const active = live.filter((p) => p.status === "active").sort(recent);
  const completed = live.filter((p) => p.status === "completed").sort(recent);
  const inRepo = (p: PullRequestFact) => isInRepo(p, openRepoId);
  const followed =
    active.find(inRepo) ?? active[0] ?? completed.find(inRepo) ?? completed[0] ?? undefined;
  return { ...(followed ? { followed } : {}), open: active.length };
}

/** The user's move on a pull request, or someone else's in flight. */
function move(p: PullRequestFact, label: string): Draft {
  return p.mine
    ? { state: "yourMove", label }
    : {
        state: "inFlight",
        label,
        other: p.author ? `${p.author}'s move` : "Someone else's move",
      };
}

const notReached = (unknown = false): Draft => ({
  state: "notReached",
  ...(unknown ? { unknown } : {}),
});

/**
 * 025: a team rule the user's PR breaks lights its station (018): the PR for a rule of the PR itself,
 * ready to merge for a mistake of its auto-complete. Only the user's own, active, published PR.
 */
function lightRules(
  p: PullRequestFact | undefined,
  stations: { pullRequest: Draft; readyToMerge: Draft },
): void {
  const warnings = p?.rules?.warnings ?? [];
  if (!p || !p.mine || p.isDraft || p.status !== "active" || warnings.length === 0) return;
  if (warnings.some((w) => w.concern === "pr")) stations.pullRequest = move(p, "team rule");
  if (warnings.some((w) => w.concern === "merge")) stations.readyToMerge = move(p, "auto-complete");
}

/** CI, review and ready to merge of a published pull request (none: all not reached). */
function publishedStations(published: PullRequestFact | undefined): {
  ci: Draft;
  review: Draft;
  readyToMerge: Draft;
} {
  if (!published) return { ci: notReached(), review: notReached(), readyToMerge: notReached() };
  const completed = published.status === "completed";
  // CI starts when the pull request is published (story 3.2).
  let ci: Draft;
  if (completed) ci = { state: "passed" };
  else
    switch (published.ci) {
      case "queued":
      case "running":
        ci = { state: "inFlight", label: published.ci };
        break;
      case "failed":
        ci = move(published, "failed");
        break;
      case "partial":
        ci = move(published, "partly failed");
        break;
      case "expired":
        // Amber on anyone's PR: the run passed but is out of date, and anyone may queue it again.
        ci = { state: "attention", label: "expired" };
        break;
      case "succeeded":
        ci = { state: "passed" };
        break;
      case "unknown":
        ci = notReached(true);
        break;
      default:
        ci = notReached(); // no build
    }
  // Review does not wait for CI (story 3.4).
  let review: Draft;
  if (completed) review = { state: "passed" };
  else if (published.changesRequested) review = move(published, "changes requested");
  else if (published.approvals === "in") review = { state: "passed" };
  else if (published.approvals === "waiting")
    review = { state: "inFlight", label: "waiting for votes" };
  else review = notReached(true);
  // Ready to merge
  let readyToMerge: Draft;
  if (completed) readyToMerge = { state: "passed" };
  else if (published.nothingBlocks)
    readyToMerge = published.autoComplete
      ? { state: "inFlight", label: "auto-complete" }
      : move(published, "ready");
  else readyToMerge = notReached();
  return { ci, review, readyToMerge };
}

/** The six stations of a pull request seen alone (a PR card): its branch and PR passed, then CI, review and the rest from the PR itself. */
export function pullRequestStations(pr: PullRequestFact): Station[] {
  const published = pr.isDraft ? undefined : pr;
  const drafts: Record<StationId, Draft> = {
    branch: { state: "passed" },
    pullRequest: pr.isDraft ? { state: "inFlight", label: "draft" } : { state: "passed" },
    ...publishedStations(published),
    merged: pr.status === "completed" ? { state: "passed" } : notReached(),
  };
  lightRules(published, drafts);
  return withStationDates(toStations(drafts), pr);
}

function toStations(drafts: Record<StationId, Draft>): Station[] {
  return STATIONS.map((id) => {
    const s = drafts[id];
    // Someone else's move alone (Done on an item not assigned to the user) is the lead.
    const lead = s.label ?? s.other;
    const detail = s.label ? s.other : undefined;
    return {
      id,
      state: s.state,
      ...(lead ? { lead } : {}),
      ...(lead && s.labelIsBranch ? { leadIsBranch: true } : {}),
      ...(detail ? { detail } : {}),
    };
  });
}

/** Is there a local branch for the card? Undefined when no branch source is known (constitution II). */
export function localBranch(
  card: WorkItemCard,
  branches: Pick<BranchFacts, "current" | "worktrees">,
): boolean | undefined {
  const here = [branches.current, branches.worktrees].some((k) => k.status === "known");
  if (!here) return undefined;
  return [
    ...(branches.current.status === "known" && branches.current.value
      ? [branches.current.value]
      : []),
    ...(branches.worktrees.status === "known" ? branches.worktrees.value : []),
  ].some((b) => itemsOfBranch(b, [card]).length > 0);
}
