import { axisPosition } from "./axis";
import type { AxisDay, Span } from "./types";

// When coding starts on a PR row (014 TIMELINE-20, TIMELINE-39) and the spans of the task
// linked to it (TIMELINE-15). Pure: times are ms, spans are in days of the axis.

/** Where the start of the coding span comes from (the tooltip says it). */
export type CodingStartSource = "firstCommit" | "task" | "workItem";

export interface CodingStart {
  at: number;
  source: CodingStartSource;
  /** A guess: the item's activation says nothing of the PR. */
  approximate: boolean;
}

export interface CodingStartInput {
  /** Creation of the PR: coding never starts after it, so a later source is ignored. */
  prCreated?: number;
  /** Date of the oldest commit of the PR (undefined while unread). */
  firstCommit?: number;
  /** Activation of the task linked to the PR. */
  taskActivated?: number;
  /** Activation of the work item, the last resort. */
  workItemActivated?: number;
}

/** The earlier of the first commit and the task's activation; else the item's activation. */
export function codingStartOf(input: CodingStartInput): CodingStart | undefined {
  const usable = (t: number | undefined): number | undefined =>
    t !== undefined && (input.prCreated === undefined || t <= input.prCreated) ? t : undefined;
  const commit = usable(input.firstCommit);
  const task = usable(input.taskActivated);
  if (commit !== undefined && (task === undefined || commit <= task)) {
    return { at: commit, source: "firstCommit", approximate: false };
  }
  if (task !== undefined) return { at: task, source: "task", approximate: false };
  const item = usable(input.workItemActivated);
  return item === undefined ? undefined : { at: item, source: "workItem", approximate: true };
}

/** A commit of the pull request commits answer (the fields read). */
export interface CommitRef {
  author?: { date?: string };
  committer?: { date?: string };
}

/** When each commit was made, oldest first: the committer date (a rebase moves it), else the author's. */
export function commitTimes(commits: readonly CommitRef[]): number[] {
  return commits
    .flatMap((c) => {
      const t = Date.parse(c.committer?.date ?? c.author?.date ?? "");
      return Number.isNaN(t) ? [] : [t];
    })
    .sort((a, b) => a - b);
}

export interface TaskSpansInput {
  /** Creation and activation of the task (ms). */
  createdAt?: number;
  activatedAt?: number;
  /** Where the bar ends (now, or the end of the task's row). */
  until: number;
  days: readonly AxisDay[];
  /** The look of the Proposed state of the task's type (`notStartedLook`); light, no color when unknown. */
  notStarted?: Pick<Span, "notStarted" | "colour">;
}

/** "not started" in the Proposed look from creation, then "started" from activation. */
export function taskSpans(input: TaskSpansInput): Span[] {
  const { createdAt, activatedAt, until, days } = input;
  const look = input.notStarted ?? { notStarted: "light" as const };
  const pos = (ms: number): number => axisPosition(ms, days);
  const spans: Span[] = [];
  const doEnd = activatedAt !== undefined ? Math.min(activatedAt, until) : until;
  if (createdAt !== undefined && pos(doEnd) > pos(createdAt)) {
    spans.push({
      from: pos(createdAt),
      to: pos(doEnd),
      kind: "state",
      label: "Not started",
      ...look,
    });
  }
  if (activatedAt !== undefined && pos(until) > pos(activatedAt)) {
    spans.push({
      from: pos(activatedAt),
      to: pos(until),
      kind: "state",
      label: "Started",
    });
  }
  return spans;
}
