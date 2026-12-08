import type { WorkItemCard } from "../myWork/model";
import type { ProcessModel } from "../process/model";
import { firstInProgressState } from "../process/processModel";
import { doneCategory } from "../process/stateCategory";
import { isFinish, movedAfterMerge } from "../sidebar/finish";
import type { PullRequestFact, PullRequestFacts } from "../sidebar/inputs";
import type { NextKind, NextStep, PrTrack } from "./itemTrack";
import { STATION_NAMES, stationNote, type Station } from "./stations";

// The next step of an item (038 FR-006, FR-007): the most urgent action across its pull requests
// and its state. Every your-move station of every PR is a candidate; they rank fix CI, answer
// review, fix team rule, complete, finish, then in flight. FR-003's order breaks ties. Pure; no
// process state name is used, only the state categories and the type's first InProgress state
// (constitution I). Nothing unknown is claimed (constitution II).

export interface NextStepInput {
  card: WorkItemCard;
  process: Pick<ProcessModel, "types">;
  pullRequests: PullRequestFacts;
  /** The item's known, non-abandoned PRs in FR-003's order. */
  prs: readonly PrTrack[];
  /** Every known PR the card links (abandoned included), and how many it links. */
  found: readonly PullRequestFact[];
  linked: number;
  /** `romeo-azdo.resolvedCountsAsDone`: a Resolved item counts as Completed. */
  resolvedCountsAsDone?: boolean;
}

const RANKED: readonly NextKind[] = ["fixCi", "answerReview", "fixRule", "complete"];
const CAPTIONS: Partial<Record<NextKind, string>> = {
  fixCi: "Fix CI",
  answerReview: "Answer review",
  fixRule: "Fix team rule",
  complete: "Complete",
};

/** The kind of a your-move station (the "ready" lead is the PR's own; other leads are rule breaks). */
function yourMoveKind(s: Station): NextKind | undefined {
  if (s.state !== "yourMove") return undefined;
  switch (s.id) {
    case "ci":
      return "fixCi";
    case "review":
      return "answerReview";
    case "pullRequest":
      return "fixRule";
    case "readyToMerge":
      return s.lead === "ready" ? "complete" : "fixRule";
    default:
      return undefined;
  }
}

export function nextStep(input: NextStepInput): NextStep | undefined {
  const { card, process, pullRequests, prs, found, linked } = input;
  const category = doneCategory(card.category, {
    resolvedCountsAsDone: input.resolvedCountsAsDone === true,
  });
  if (category === "Completed" || category === "Removed") return undefined;

  // Your move on a PR: the best-ranked kind wins; the first PR in order wins within a kind.
  for (const kind of RANKED) {
    for (const pr of prs) {
      if (pr.status === "completed") continue;
      if (pr.stations.some((s) => yourMoveKind(s) === kind))
        return { kind, pr: pr.id, text: `${CAPTIONS[kind]} · !${pr.id}`, yourMove: true };
    }
  }

  if (isFinish(card, process, pullRequests.linked))
    return { kind: "finish", text: "Finish", yourMove: true };

  // FR-007: back in a starting state after the last merge, with no PR open.
  const type = process.types.find((t) => t.name === card.type);
  const first = type && firstInProgressState(type);
  const merged =
    linked > 0 &&
    found.length === linked &&
    found.some((p) => p.status === "completed") &&
    found.every((p) => p.status !== "active");
  if (
    merged &&
    (card.category === "Proposed" ||
      (card.category === "InProgress" && first?.name === card.state)) &&
    movedAfterMerge(card, found)
  )
    return { kind: "reopened", text: "Reopened after merge", yourMove: false };

  // In flight: each open PR's first in-flight (or needs-attention) station; the first PR in order wins.
  for (const pr of prs) {
    if (pr.status === "completed") continue;
    const s = pr.stations.find((st) => st.state === "inFlight" || st.state === "attention");
    if (!s) continue;
    const note = stationNote(s);
    const text = [STATION_NAMES[s.id], note, `!${pr.id}`].filter(Boolean).join(" · ");
    return { kind: "inFlight", pr: pr.id, text, yourMove: false };
  }
  return undefined;
}
