import type { StationId, StationState, TrackModel } from "../../webview/protocol";
import type { WorkItemCard } from "../myWork/model";
import type { ProcessModel } from "../process/model";
import { firstInProgressState } from "../process/processModel";
import { prKey } from "../pullRequests/facts";
import { itemsOfBranch } from "../branches/workingOn";
import { isFinish } from "./finish";
import type { BranchFacts, PullRequestFact, PullRequestFacts } from "./inputs";

// The track of a card (010 story 3, FR-006, data-model.md Track): six stations, each passed, in
// flight, the user's move or not reached. Pure: the station rules are the table of data-model.md.
// A station is the user's move only on a pull request the user created, and Finished only on an
// item assigned to them; the same cell on anyone else's work is in flight with "<author>'s move".
// An input that is unknown makes its station "not reached" with no caption about it
// (constitution II).

export const STATIONS: readonly StationId[] = [
  "branch",
  "pullRequest",
  "ci",
  "review",
  "readyToMerge",
  "finished",
];

export const STATION_NAMES: Record<StationId, string> = {
  branch: "Branch",
  pullRequest: "Pull request",
  ci: "CI",
  review: "Review",
  readyToMerge: "Ready to merge",
  finished: "Finished",
};

const STATE_WORDS: Record<StationState, string> = {
  passed: "passed",
  inFlight: "in flight",
  yourMove: "your move",
  notReached: "not reached",
};

export interface TrackInput {
  card: WorkItemCard;
  process: Pick<ProcessModel, "types">;
  pullRequests: PullRequestFacts;
  branches: Pick<BranchFacts, "current" | "worktrees">;
}

interface Station {
  state: StationState;
  label?: string;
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

export function buildTrack(input: TrackInput): TrackModel {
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

  const stations = {} as Record<StationId, Station>;
  const notReached = (unknown = false): Station => ({
    state: "notReached",
    ...(unknown ? { unknown } : {}),
  });
  /** The user's move on a pull request, or someone else's in flight. */
  const move = (p: PullRequestFact, label: string): Station =>
    p.mine
      ? { state: "yourMove", label }
      : {
          state: "inFlight",
          label,
          other: p.author ? `${p.author}'s move` : "Someone else's move",
        };
  const published = pr && !pr.isDraft ? pr : undefined;

  // Branch
  const linkedBranch = card.branchRefs.length > 0;
  stations.branch = linkedBranch || refs.length > 0 || pr ? { state: "passed" } : notReached();

  // Pull request
  stations.pullRequest = !pr
    ? notReached(prUnknown)
    : pr.isDraft
      ? { state: "inFlight", label: "draft" }
      : { state: "passed" };

  // CI starts when the pull request is published (story 3.2).
  if (!published) stations.ci = notReached();
  else if (published.status === "completed") stations.ci = { state: "passed" };
  else
    switch (published.ci) {
      case "queued":
      case "running":
        stations.ci = { state: "inFlight", label: published.ci };
        break;
      case "failed":
        stations.ci = move(published, "failed");
        break;
      case "partial":
        stations.ci = move(published, "partly failed");
        break;
      case "succeeded":
        stations.ci = { state: "passed" };
        break;
      case "unknown":
        stations.ci = notReached(true);
        break;
      default:
        stations.ci = notReached(); // no build
    }

  // Review does not wait for CI (story 3.4).
  if (!published) stations.review = notReached();
  else if (published.status === "completed") stations.review = { state: "passed" };
  else if (published.changesRequested) stations.review = move(published, "changes requested");
  else if (published.approvals === "in") stations.review = { state: "passed" };
  else if (published.approvals === "waiting")
    stations.review = { state: "inFlight", label: "waiting for votes" };
  else stations.review = notReached(true);

  // Ready to merge
  if (!published) stations.readyToMerge = notReached();
  else if (published.status === "completed") stations.readyToMerge = { state: "passed" };
  else if (published.nothingBlocks)
    stations.readyToMerge = published.autoComplete
      ? { state: "inFlight", label: "auto-complete" }
      : move(published, "ready");
  else stations.readyToMerge = notReached();

  // Finished (research R3)
  const merged =
    !prUnknown &&
    found.length === refs.length &&
    found.some((p) => p.status === "completed") &&
    found.every((p) => p.status !== "active");
  const type = process.types.find((t) => t.name === card.type);
  const first = type && firstInProgressState(type);
  if (card.category === "Resolved" || card.category === "Completed")
    stations.finished = { state: "passed" };
  else if (isFinish({ ...card, notAssignedToMe: false }, process, pullRequests.linked))
    stations.finished = card.notAssignedToMe
      ? { state: "inFlight", other: "Not assigned to you" }
      : { state: "yourMove" };
  else if (merged && card.category === "InProgress" && first && first.name !== card.state)
    stations.finished = { state: "inFlight", label: card.state };
  else stations.finished = notReached();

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
      stations[id] = id === "branch" ? { ...notReached(), label: "removed" } : notReached();

  const lookAt: StationId =
    STATIONS.find((id) => stations[id].state === "yourMove") ??
    STATIONS.find((id) => stations[id].state !== "passed") ??
    "finished";
  const at = stations[lookAt];
  const named = (id: StationId): string => {
    const s = stations[id];
    const words = [
      STATE_WORDS[s.state],
      ...(s.label ? [s.label] : []),
      ...(s.other ? [s.other] : []),
    ];
    return `${STATION_NAMES[id]}: ${words.join(", ")}`;
  };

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
    stations: STATIONS.map((id) => ({
      id,
      state: stations[id].state,
      ...(stations[id].label ? { label: stations[id].label } : {}),
      text: named(id),
    })),
    ...(pr ? { followed: pr.key } : {}),
    lookAt,
    caption,
    ...(morePrs !== undefined ? { morePrs } : {}),
  };
}
