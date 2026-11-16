import type { MissingSource, NeedsYouVerb } from "../../webview/protocol";
import type { BranchFacts, Known, PullRequestFact, PullRequestFacts, ReviewFacts } from "./inputs";

// The Now queue (010 story 2, data-model.md NeedsYouEntry): what waits for the user's move, in
// the order review, unblock, finish, ship, clean. Each subject once, under its first verb. A
// source that is failed or unknown adds nothing and is named in `missing`, so the page never
// claims "nothing needs you" on a guess (constitution II).

export type NeedsYouSubject =
  | { kind: "pr"; key: string }
  | { kind: "workItem"; id: number }
  | { kind: "branches"; count: number };

export interface NeedsYouEntry {
  verb: NeedsYouVerb;
  subject: NeedsYouSubject;
  reason: string;
  /** Inside a verb: review in 009's order, unblock and ship oldest first, finish in backlog order. */
  order: number;
}

export interface Queue {
  entries: NeedsYouEntry[];
  missing: MissingSource[];
  /** Entries without clean (story 2.4). */
  count: number;
}

export interface QueueInput {
  reviews: ReviewFacts;
  pullRequests: PullRequestFacts;
  branches: Pick<BranchFacts, "deletable">;
  /**
   * The cards that hold finish (finish.ts), in backlog order, with the keys of their PRs. Ignored
   * when the linked PRs are not known.
   */
  finish: readonly { id: number; prKeys: readonly string[] }[];
}

export const FINISH_REASON = "PR merged · every task closed";
export const SHIP_REASON = "Nothing blocks";

const comments = (n: number) => `${n} unresolved comment${n === 1 ? "" : "s"}`;

/** Why the user's PR waits for them (008), or undefined when nothing does. */
export function unblockReason(pr: PullRequestFact): string | undefined {
  if (pr.status !== "active" || pr.isDraft) return undefined;
  if (pr.changesRequested) return "Changes requested";
  if (pr.conflicts) return "Conflicts";
  if (pr.ci === "failed") return "CI failed";
  if (pr.ci === "partial") return "CI partly failed";
  if (pr.unresolvedComments > 0) return comments(pr.unresolvedComments);
  return undefined;
}

const isShip = (pr: PullRequestFact) =>
  pr.status === "active" && !pr.isDraft && pr.nothingBlocks && !pr.autoComplete;

/** Oldest publication first, then id. */
const byPublication = (a: PullRequestFact, b: PullRequestFact) =>
  (a.publishedAt ?? "").localeCompare(b.publishedAt ?? "") || a.id - b.id;

const isMissing = (k: Known<unknown>) => k.status !== "known";

export function buildQueue(input: QueueInput): Queue {
  const entries: NeedsYouEntry[] = [];
  const seen = new Set<string>();
  const add = (verb: NeedsYouVerb, subject: NeedsYouSubject, reason: string) => {
    const id =
      subject.kind === "pr"
        ? `pr:${subject.key}`
        : subject.kind === "workItem"
          ? `wi:${subject.id}`
          : "branches";
    if (seen.has(id)) return;
    seen.add(id);
    const order = entries.filter((e) => e.verb === verb).length;
    entries.push({ verb, subject, reason, order });
  };

  const missing: MissingSource[] = [];
  const { reviews, pullRequests, branches } = input;

  // review: 009's order.
  if (reviews.waiting.status === "known") {
    const sorted = reviews.waiting.value.slice().sort((a, b) => a.order - b.order);
    for (const r of sorted)
      add(
        "review",
        { kind: "pr", key: r.pr.key },
        r.updatedSinceVote
          ? "Updated since your vote"
          : r.required
            ? "Required review"
            : "Optional review",
      );
  } else missing.push("reviews");

  const mine =
    pullRequests.mine.status === "known"
      ? pullRequests.mine.value.slice().sort(byPublication)
      : undefined;
  if (isMissing(pullRequests.mine) || isMissing(pullRequests.linked)) missing.push("pullRequests");

  // unblock: the user's published active PRs with something to fix.
  for (const pr of mine ?? []) {
    const reason = unblockReason(pr);
    if (reason) add("unblock", { kind: "pr", key: pr.key }, reason);
  }

  // finish: only with the linked PRs known; a work item whose PR is already listed is not repeated.
  if (pullRequests.linked.status === "known")
    for (const f of input.finish) {
      if (f.prKeys.some((k) => seen.has(`pr:${k}`))) continue;
      add("finish", { kind: "workItem", id: f.id }, FINISH_REASON);
    }

  // ship: nothing blocks and no auto-complete.
  for (const pr of mine ?? [])
    if (isShip(pr)) add("ship", { kind: "pr", key: pr.key }, SHIP_REASON);

  const count = entries.length;

  // clean: one row with the count.
  if (branches.deletable.status === "known") {
    const n = branches.deletable.value.length;
    if (n > 0)
      add(
        "clean",
        { kind: "branches", count: n },
        n === 1 ? "1 branch can go" : `${n} branches can go`,
      );
  } else missing.push("branches");

  return { entries, missing, count };
}
