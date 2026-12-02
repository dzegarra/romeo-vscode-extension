import type { PullRequestThread } from "../answers";
import { formatAge } from "../cards/pullRequestCard";
import { workingMsBetween } from "../reviews/waiting";
import type { PrPhaseEventKind, PrPhaseKind, PrPhasesModel } from "../../webview/protocol";
import { eventPosition, layoutBands } from "./phaseLayout";

// The phases of a completed PR (020 FR-011, ported from the old project's pullRequestPhases): how
// long it spent in draft, waiting for review, waiting for the author and waiting to be merged,
// from the system threads already read (API-PR-4). Durations are working time. Pure.

export type PhaseKind = PrPhaseKind;
export type PhaseEventKind = PrPhaseEventKind;

export const PHASE_LABELS: Record<PhaseKind, string> = {
  draft: "Draft",
  review: "In review",
  author: "Waiting for author",
  merge: "Ready to merge",
};

export interface PhasesSource {
  creationDate: string;
  closedDate?: string;
  isDraft: boolean;
  createdBy: { displayName?: string };
  reviewers: { displayName: string; isRequired?: boolean; isContainer?: boolean }[];
}

export interface PhaseSegment {
  kind: PhaseKind;
  /** ISO dates. */
  start: string;
  end: string;
  /** Working time. */
  ms: number;
  /** Of the total working time (0 to 1); the segments add up to 1. */
  share: number;
}

export interface PhaseEvent {
  kind: PhaseEventKind;
  at: string;
  /** Where it falls along the working time of the PR (0 to 1). */
  share: number;
  text: string;
}

export interface PullRequestPhases {
  segments: PhaseSegment[];
  events: PhaseEvent[];
  /** Working time from creation to completion. */
  totalMs: number;
}

type SystemType = "publish" | "draft" | "push" | "vote" | "reset" | "autoComplete";

interface SystemEvent {
  at: number;
  type: SystemType;
  vote?: number;
  voter?: string;
  count?: number;
}

const VOTE_APPROVED = 5;
const VOTE_WAITING = -5;
const VOTE_REJECTED = -10;

function property(thread: PullRequestThread, name: string): string {
  const value = thread.properties?.[name]?.$value;
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean"
    ? String(value)
    : "";
}

function voterName(thread: PullRequestThread): string | undefined {
  const key = property(thread, "CodeReviewVotedByIdentity");
  const identity = key ? thread.identities?.[key]?.displayName : undefined;
  return identity ?? /^(.+) voted -?\d+/.exec((thread.comments?.[0]?.content ?? "").trim())?.[1];
}

/** One system thread as an event; undefined for the other kinds and for a thread without a date. */
export function toSystemEvent(thread: PullRequestThread): SystemEvent | undefined {
  const at = Date.parse(thread.publishedDate ?? "");
  if (Number.isNaN(at)) return undefined;
  switch (property(thread, "CodeReviewThreadType")) {
    case "IsDraftUpdate":
      return {
        at,
        type: property(thread, "CodeReviewIsDraftNowSet") === "0" ? "publish" : "draft",
      };
    case "VoteUpdate": {
      const voter = voterName(thread);
      return {
        at,
        type: "vote",
        vote: Number(property(thread, "CodeReviewVoteResult")),
        ...(voter ? { voter } : {}),
      };
    }
    case "ResetMultipleVotes":
      return { at, type: "reset" };
    case "RefUpdate": {
      const count = Number(property(thread, "CodeReviewRefNewCommitsCount")) || undefined;
      return { at, type: "push", ...(count ? { count } : {}) };
    }
    case "AutoCompleteUpdate":
      return property(thread, "CodeReviewAutoCompleteNowSet") === "1"
        ? { at, type: "autoComplete" }
        : undefined;
    default:
      return undefined;
  }
}

function systemEvents(
  threads: readonly PullRequestThread[],
  from: number,
  to: number,
): SystemEvent[] {
  return threads
    .map(toSystemEvent)
    .filter((event): event is SystemEvent => !!event && event.at >= from && event.at <= to)
    .sort((a, b) => a.at - b.at);
}

type Relevant = (name: string | undefined) => boolean;

/**
 * Votes that move the PR between phases: the ones of the required reviewers when they voted,
 * otherwise of anybody but the author.
 */
function relevantVoter(pr: PhasesSource, events: SystemEvent[]): Relevant {
  const required = new Set(
    pr.reviewers.filter((r) => r.isRequired && !r.isContainer).map((r) => r.displayName),
  );
  if (events.some((e) => e.type === "vote" && e.voter && required.has(e.voter))) {
    return (name) => !!name && required.has(name);
  }
  return (name) => !name || name !== pr.createdBy.displayName;
}

/** The last approval after which nobody asked for changes or reset the votes. */
function mergeStart(events: SystemEvent[], isRelevant: Relevant): number | undefined {
  let start: number | undefined;
  for (const event of events) {
    const relevantVote = event.type === "vote" && isRelevant(event.voter);
    const vote = event.vote ?? 0;
    if (event.type === "reset" || (relevantVote && (vote === 0 || vote <= VOTE_WAITING))) {
      start = undefined;
    } else if (relevantVote && vote >= VOTE_APPROVED) {
      start = event.at;
    }
  }
  return start;
}

function voteKind(kind: PhaseKind, event: SystemEvent, isRelevant: Relevant): PhaseKind {
  const vote = event.vote ?? 0;
  if (!isRelevant(event.voter) || kind === "draft") return kind;
  if (vote <= VOTE_WAITING) return "author";
  return kind === "author" ? "review" : kind;
}

function nextKind(kind: PhaseKind, event: SystemEvent, isRelevant: Relevant): PhaseKind {
  switch (event.type) {
    case "publish":
      return kind === "draft" ? "review" : kind;
    case "draft":
      return "draft";
    case "push":
    case "reset":
      return kind === "author" ? "review" : kind;
    case "vote":
      return voteKind(kind, event, isRelevant);
    case "autoComplete":
      return kind;
  }
}

/** The first draft update is a publication: the PR was created as a draft. */
function createdAsDraft(events: SystemEvent[]): boolean {
  const first = events.find((e) => e.type === "publish" || e.type === "draft");
  return first?.type === "publish";
}

interface Transition {
  at: number;
  kind: PhaseKind;
}

function transitions(
  events: SystemEvent[],
  start: number,
  end: number,
  isRelevant: Relevant,
): Transition[] {
  const merge = mergeStart(events, isRelevant) ?? end;
  const result: Transition[] = [{ at: start, kind: createdAsDraft(events) ? "draft" : "review" }];
  for (const event of events.filter((e) => e.at < merge)) {
    const kind = nextKind(result[result.length - 1]!.kind, event, isRelevant);
    if (kind !== result[result.length - 1]!.kind) result.push({ at: event.at, kind });
  }
  result.push({ at: merge, kind: "merge" });
  return result;
}

const iso = (ms: number): string => new Date(ms).toISOString();

/** Working time as a fraction of the total; calendar time when there is no working time at all. */
function scaleOf(
  startMs: number,
  endMs: number,
  days: readonly string[],
): (from: number, to: number) => number {
  return workingMsBetween(startMs, endMs, days) > 0
    ? (from, to) => workingMsBetween(from, to, days)
    : (from, to) => Math.max(0, to - from);
}

function voteEvent(event: SystemEvent, who: string, at: string): PhaseEvent | undefined {
  const vote = event.vote ?? 0;
  if (vote >= VOTE_APPROVED) return { kind: "approve", at, share: 0, text: `${who} approved` };
  if (vote <= VOTE_REJECTED) return { kind: "reject", at, share: 0, text: `${who} rejected` };
  return vote <= VOTE_WAITING
    ? { kind: "wait", at, share: 0, text: `${who} is waiting for the author` }
    : undefined;
}

function eventOf(event: SystemEvent): PhaseEvent | undefined {
  const at = iso(event.at);
  switch (event.type) {
    case "publish":
      return { kind: "published", at, share: 0, text: "Published" };
    case "push":
      return {
        kind: "push",
        at,
        share: 0,
        text: event.count
          ? `${event.count} new commit${event.count === 1 ? "" : "s"} pushed`
          : "Branch updated",
      };
    case "autoComplete":
      return { kind: "autoComplete", at, share: 0, text: "Auto-complete set" };
    case "vote":
      return voteEvent(event, event.voter ?? "A reviewer", at);
    case "draft":
    case "reset":
      return undefined;
  }
}

/**
 * Segments from the creation to the completion, without gaps or overlaps, and the events to mark on
 * them. Without a completion date (or with unreadable dates) there are none; and none without the
 * threads (constitution II: never a guess).
 */
export function pullRequestPhases(
  pr: PhasesSource,
  threads: readonly PullRequestThread[] | undefined,
  workingDays: readonly string[],
): PullRequestPhases | undefined {
  if (!threads) return undefined;
  const start = Date.parse(pr.creationDate);
  const end = Date.parse(pr.closedDate ?? "");
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return undefined;
  const events = systemEvents(threads, start, end);
  const list = transitions(events, start, end, relevantVoter(pr, events));
  const measure = scaleOf(start, end, workingDays);
  const totalMs = measure(start, end);
  const share = (ms: number) => (totalMs > 0 ? ms / totalMs : 0);
  const segments = list
    .map((t, index) => ({ kind: t.kind, from: t.at, to: list[index + 1]?.at ?? end }))
    .filter(({ kind, from, to }) => to > from || kind === "merge")
    .reduce<{ kind: PhaseKind; from: number; to: number }[]>((merged, item) => {
      const last = merged.at(-1);
      if (last && last.kind === item.kind) last.to = item.to;
      else merged.push({ ...item });
      return merged;
    }, [])
    .map(({ kind, from, to }) => {
      const ms = measure(from, to);
      return { kind, start: iso(from), end: iso(to), ms, share: share(ms) };
    });
  const marks = events.flatMap((event) => {
    const mark = eventOf(event);
    return mark ? [{ ...mark, share: share(measure(start, event.at)) }] : [];
  });
  return { segments, events: marks, totalMs };
}

/** Working time per kind of phase, summed over its segments, in order of first appearance. */
export function phaseTotals(
  segments: readonly Pick<PhaseSegment, "kind" | "ms">[],
): PrPhasesModel["totals"] {
  const totals = new Map<PhaseKind, number>();
  for (const s of segments) totals.set(s.kind, (totals.get(s.kind) ?? 0) + s.ms);
  return [...totals].map(([kind, ms]) => ({
    kind,
    label: PHASE_LABELS[kind],
    duration: formatAge(ms),
  }));
}

/** What the page draws: bands and marks as fractions of the track, the total as text. */
export function phasesModel(phases: PullRequestPhases): PrPhasesModel {
  const shares = phases.segments.map((s) => s.share);
  const bands = layoutBands(shares);
  return {
    total: formatAge(phases.totalMs),
    segments: phases.segments.map((s, i) => ({
      kind: s.kind,
      label: PHASE_LABELS[s.kind],
      duration: formatAge(s.ms),
      start: s.start,
      end: s.end,
      from: bands[i]!.from,
      width: bands[i]!.width,
    })),
    events: phases.events.map((e) => ({
      kind: e.kind,
      text: e.text,
      at: e.at,
      position: eventPosition(e.share, shares, bands),
    })),
    totals: phaseTotals(phases.segments),
  };
}

/** The dates of a PR for the Sprint timeline (ported `pullRequestStamps`), from its threads. */
export interface PullRequestStamps {
  createdAt: string;
  /** When it left draft for the last time; absent when it was never a draft or the threads are unknown. */
  publishedAt?: string;
  closedAt?: string;
  /** Latest vote that sent the PR back (waiting for the author, rejected). */
  sentBackAt?: string;
  /** Latest vote of any kind. */
  lastVoteAt?: string;
  /** Latest push to the branch. */
  lastPushAt?: string;
}

function latestOf(
  threads: readonly PullRequestThread[],
  type: string,
  keep: (thread: PullRequestThread) => boolean = () => true,
): string | undefined {
  return threads
    .filter((t) => property(t, "CodeReviewThreadType") === type && keep(t) && t.publishedDate)
    .map((t) => t.publishedDate!)
    .sort()
    .at(-1);
}

export function pullRequestStamps(
  pr: { creationDate: string; closedDate?: string },
  threads: readonly PullRequestThread[] | undefined,
): PullRequestStamps {
  const known = threads ?? [];
  const publishedAt = latestOf(
    known,
    "IsDraftUpdate",
    (t) => property(t, "CodeReviewIsDraftNowSet") === "0",
  );
  const sentBackAt = latestOf(known, "VoteUpdate", (t) =>
    ["-5", "-10"].includes(property(t, "CodeReviewVoteResult")),
  );
  const lastVoteAt = latestOf(known, "VoteUpdate");
  const lastPushAt = latestOf(known, "RefUpdate");
  return {
    createdAt: pr.creationDate,
    ...(publishedAt ? { publishedAt } : {}),
    ...(pr.closedDate ? { closedAt: pr.closedDate } : {}),
    ...(sentBackAt ? { sentBackAt } : {}),
    ...(lastVoteAt ? { lastVoteAt } : {}),
    ...(lastPushAt ? { lastPushAt } : {}),
  };
}
