import type { WorkItemCard } from "../myWork/model";
import type { ProcessModel } from "../process/model";
import { firstInProgressState } from "../process/processModel";
import { prKey } from "../pullRequests/facts";
import { itemsOfBranch } from "../branches/workingOn";
import { doneCategory } from "../process/stateCategory";
import { isFinish } from "../sidebar/finish";
import type { BranchFacts, PullRequestFact, PullRequestFacts } from "../sidebar/inputs";
import {
  STATION_NAMES,
  STATIONS,
  type Station,
  type StationId,
  type StationState,
} from "./stations";
import { withStationDates } from "./stationDates";

// The track of a card (018 FR-004, ported from the old project's rules/track.ts over 010's rules):
// six stations, each passed, in flight, the user's move or not reached; "broken" exists in the type
// and is never produced until 023. Pure. A station is the user's move only on a pull request the
// user created, and Done only on an item assigned to them; the same cell on anyone else's work is
// in flight with "<author>'s move". An unknown input leaves its station not reached with no
// caption about it (constitution II). Done is passed by the state category (Completed, or Resolved
// when `resolvedCountsAsDone`), never by a state name (constitution I).

export interface TrackInput {
  card: WorkItemCard;
  process: Pick<ProcessModel, "types">;
  pullRequests: PullRequestFacts;
  branches: Pick<BranchFacts, "current" | "worktrees">;
  /** `romeo-azdo.resolvedCountsAsDone`: a Resolved item counts as Completed. Off by default. */
  resolvedCountsAsDone?: boolean;
}

/** What a station is while the rules decide it; `buildTrack` folds it into a `Station`. */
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

const recent = (a: PullRequestFact, b: PullRequestFact) =>
  (b.publishedAt ?? b.closedAt ?? "").localeCompare(a.publishedAt ?? a.closedAt ?? "") ||
  b.id - a.id;

/** The pull requests the card links that are known, by research R4's choice. */
export function followedPullRequest(
  found: readonly PullRequestFact[],
  openRepoId: string | undefined,
): { followed?: PullRequestFact; open: number } {
  const live = found.filter((p) => p.status !== "abandoned");
  const active = live.filter((p) => p.status === "active").sort(recent);
  const completed = live.filter((p) => p.status === "completed").sort(recent);
  const inRepo = (p: PullRequestFact) =>
    openRepoId !== undefined && p.repoId.toLowerCase() === openRepoId.toLowerCase();
  const followed =
    active.find(inRepo) ?? active[0] ?? completed.find(inRepo) ?? completed[0] ?? undefined;
  return { ...(followed ? { followed } : {}), open: active.length };
}

const pluralPrs = (n: number) => `+${n} PR${n === 1 ? "" : "s"}`;

export interface Track {
  stations: Station[];
  /** The key of the followed pull request. */
  followed?: string;
  lookAt: StationId;
  caption: string;
  /** Open pull requests beyond the followed one. */
  morePrs?: number;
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

/** The six stations of a pull request seen alone (a PR card): its branch and PR passed, then as `buildTrack`. */
export function pullRequestStations(pr: PullRequestFact): Station[] {
  const published = pr.isDraft ? undefined : pr;
  const drafts: Record<StationId, Draft> = {
    branch: { state: "passed" },
    pullRequest: pr.isDraft ? { state: "inFlight", label: "draft" } : { state: "passed" },
    ...publishedStations(published),
    done: pr.status === "completed" ? { state: "passed" } : notReached(),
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

export function buildTrack(input: TrackInput): Track {
  const { card, process, pullRequests, branches } = input;
  const removed = card.category === "Removed";

  // The pull requests of the card (the item and its task rows), as far as they are known.
  const facts = new Map<string, PullRequestFact>();
  for (const k of [pullRequests.linked, pullRequests.mine]) {
    if (k.status !== "known") continue;
    const list = Array.isArray(k.value) ? k.value : Object.values(k.value);
    for (const p of list) facts.set(p.key, p);
  }
  const refs = card.pullRequestRefs;
  const found = refs.flatMap((r) => facts.get(prKey(r.repoId, r.id)) ?? []);
  const prUnknown = refs.length > 0 && found.length === 0;
  const openRepoId =
    branches.current.status === "known" ? branches.current.value?.repoId : undefined;
  const { followed: pr, open } = followedPullRequest(found, openRepoId);
  const morePrs = open >= 2 ? open - 1 : undefined;

  const stations = {} as Record<StationId, Draft>;
  const published = pr && !pr.isDraft ? pr : undefined;

  // Branch
  const linkedBranch = card.branchRefs.length > 0;
  const branchName = card.branchRefs.find((b) => b.branch)?.branch;
  stations.branch =
    linkedBranch || refs.length > 0 || pr
      ? {
          state: "passed",
          ...(branchName ? { label: branchName, labelIsBranch: true } : {}),
        }
      : notReached();

  // Pull request
  stations.pullRequest = !pr
    ? notReached(prUnknown)
    : pr.isDraft
      ? { state: "inFlight", label: "draft" }
      : { state: "passed" };

  const { ci, review, readyToMerge } = publishedStations(published);
  stations.ci = ci;
  stations.review = review;
  stations.readyToMerge = readyToMerge;
  lightRules(published, stations);

  // Done (research R3)
  const merged =
    !prUnknown &&
    found.length === refs.length &&
    found.some((p) => p.status === "completed") &&
    found.every((p) => p.status !== "active");
  const type = process.types.find((t) => t.name === card.type);
  const first = type && firstInProgressState(type);
  const category = doneCategory(card.category, {
    resolvedCountsAsDone: input.resolvedCountsAsDone === true,
  });
  if (category === "Completed") stations.done = { state: "passed" };
  else if (isFinish({ ...card, notAssignedToMe: false }, process, pullRequests.linked))
    stations.done = card.notAssignedToMe
      ? { state: "inFlight", other: "Not assigned to you" }
      : { state: "yourMove" };
  else if (merged && card.category === "InProgress" && first && first.name !== card.state)
    stations.done = { state: "inFlight", label: card.state };
  else stations.done = notReached();

  // An item that was never started says how far it got (story 3.1).
  const started = card.category === "InProgress" || card.category === "Resolved";
  if (started && refs.length === 0 && !prUnknown) {
    if (linkedBranch) stations.pullRequest = { ...notReached(), label: "branch pushed" };
    else {
      const here = [branches.current, branches.worktrees].some((k) => k.status === "known");
      if (here) {
        const local = [
          ...(branches.current.status === "known" && branches.current.value
            ? [branches.current.value]
            : []),
          ...(branches.worktrees.status === "known" ? branches.worktrees.value : []),
        ].some((b) => itemsOfBranch(b, [card]).length > 0);
        stations.branch = {
          ...notReached(),
          label: local ? "local branch" : "no branch yet",
        };
      }
    }
  }

  if (removed)
    for (const id of STATIONS)
      stations[id] = id === "done" ? { ...notReached(), label: "removed" } : notReached();

  const lookAt: StationId =
    STATIONS.find((id) => stations[id].state === "yourMove") ??
    STATIONS.find((id) => stations[id].state !== "passed") ??
    "done";
  const at = stations[lookAt];
  let caption = "";
  if (removed) caption = "removed";
  else if (!at.unknown) {
    const parts = [STATION_NAMES[lookAt]];
    if (at.label) parts.push(at.label);
    else if (at.state === "yourMove") parts.push("your move");
    if (morePrs !== undefined) parts.push(pluralPrs(morePrs));
    caption = parts.join(" · ");
  }

  return {
    stations: withStationDates(toStations(stations), pr),
    ...(pr ? { followed: pr.key } : {}),
    lookAt,
    caption,
    ...(morePrs !== undefined ? { morePrs } : {}),
  };
}
