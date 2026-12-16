import type {
  PolicyEvaluation,
  PullRequestAnswer,
  PullRequestIteration,
  PullRequestThread,
} from "../answers";
import { reviewUrgency, timeLeftMs, type ReviewRules } from "../reviews/clock";
import { workingMsBetween } from "../reviews/waiting";
import type { CiStatus } from "../sidebar/inputs";
import { prStatus } from "./status";

// What changed on a PR since a mark (052 FR-001 to FR-005), from its threads, the PR answer, the
// held evaluations and the iterations. Pure: the store keeps the records and does the reading.
// Unknown threads mean silence (constitution II): no comment, resolution or waiting event.

export type EventKind =
  | "newComments"
  | "openCount"
  | "reopened"
  | "vote"
  | "reviewers"
  | "readyToMerge"
  | "merged"
  | "replied"
  | "resolved"
  | "newCommits"
  | "requested"
  | "dueSoon"
  | "overdue"
  | "digest";
export type StateKind = "needsMe" | "toReview" | "waitingForFeedback" | "waitingForReviewers";

/** What was seen of a PR at one moment. Ids, counts, statuses, votes, a commit and dates: no text. */
export interface PrMark {
  /** `<threadId>:<commentId>` of the text comments not by me. */
  commentIds: string[];
  openCount: number;
  /** Status of each text thread. */
  threadStatus: Record<number, string>;
  /** The person reviewers other than containers, by id. */
  votes: Record<string, { vote: number; required: boolean; declined?: true; name?: string }>;
  sourceCommit?: string;
  status: "active" | "completed" | "abandoned";
  ready: boolean;
  clock?: { stage: "dueSoon" | "overdue"; at: string };
  /** False when the threads were not read when the mark was taken and no earlier mark filled in. */
  threadsKnown?: false;
  at: string;
}

export interface PrRecord {
  /** The baseline of the cards. */
  card: PrMark;
  /** The mark notified up to. */
  notified: PrMark;
  lastDigestDay?: string;
}

export type ReviewerChange = {
  change: "added" | "removed" | "declined" | "required" | "optional";
  name: string;
};

export type PrEvent =
  | { kind: "newComments"; count: number; authors: string[] }
  | { kind: "openCount"; from: number; to: number }
  | { kind: "reopened"; count: number }
  | { kind: "vote"; votes: { name: string; vote: number }[] }
  | { kind: "reviewers"; changes: ReviewerChange[] }
  | { kind: "replied"; count: number }
  | { kind: "resolved"; count: number }
  | { kind: "newCommits" }
  /** 020's ready, no auto-complete; `sourceCommit` is the poll's head, for Complete… (FR-006). */
  | { kind: "readyToMerge"; sourceCommit?: string }
  /** A PR of mine left the active list as completed (FR-007). */
  | { kind: "merged"; sourceCommit?: string }
  /** A review shown by 020/FR-005 that was not there before (FR-008). */
  | { kind: "requested"; required: boolean }
  | { kind: "dueSoon"; leftMs: number }
  /** `reminder`: it was already notified as overdue; `leftMs` is negative or 0. */
  | { kind: "overdue"; leftMs: number; reminder: boolean };

/** The events a card draws as notes (FR-003, FR-004); the others only notify or badge. */
export type CardEvent = Exclude<
  PrEvent,
  { kind: "readyToMerge" | "merged" | "requested" | "dueSoon" | "overdue" }
>;

const NOTIFY_ONLY = new Set<string>(["readyToMerge", "merged", "requested", "dueSoon", "overdue"]);
export const isCardEvent = (e: PrEvent): e is CardEvent => !NOTIFY_ONLY.has(e.kind);

export interface PrSignals {
  events: PrEvent[];
  states: StateKind[];
}

/** What the module reads of a PR. */
export interface PrInput {
  pr: PullRequestAnswer;
  meId: string;
  /** Undefined: not read. */
  threads?: readonly PullRequestThread[] | undefined;
  iterations?: readonly PullRequestIteration[] | undefined;
  evaluations?: readonly PolicyEvaluation[] | undefined;
  /** CI from 024's runs (failed, partial…); absent: the evaluations' reading. */
  ci?: CiStatus | undefined;
  /** What the review clock needs (FR-008); absent: no review event, no toReview state. */
  review?: ReviewInput | undefined;
}

export interface ReviewInput {
  /** When the review waited from: the PR's publication (020/FR-005). */
  publishedAt: string | number;
  /** Epoch ms. */
  now: number;
  /** The clock's rules: `overdueAfterDays`, the team's working days (009), `dueSoonHours`. */
  rules: ReviewRules;
  /** `romeo-azdo.reviews.includeOptional`. */
  includeOptional: boolean;
  /** `romeo-azdo.reviews.remindOverdueEveryHours` (working hours; 0 = once). */
  remindOverdueEveryHours: number;
}

export type NeedsMeReason =
  | { kind: "rejected" | "waitingForAuthor"; names: string[] }
  | { kind: "conflicts" | "ciFailed" | "ciPartial" }
  | { kind: "unresolved"; count: number };

const OPEN = new Set(["active", "pending"]);
const RESOLVED = new Set(["fixed", "closed", "wontFix", "byDesign"]);
const APPROVED = 5;
const REJECTED = -10;
const WAITING_FOR_AUTHOR = -5;
const HOUR_MS = 3_600_000;

const threadType = (t: PullRequestThread) => t.properties?.["CodeReviewThreadType"]?.$value;
const time = (d: string | undefined) => (d === undefined ? NaN : Date.parse(d));

type Comment = NonNullable<PullRequestThread["comments"]>[number];
const textOf = (t: PullRequestThread): Comment[] =>
  (t.comments ?? []).filter((c) => c.commentType === "text" && c.isDeleted !== true);

/** A text thread: its first comment is text and not deleted. */
const isTextThread = (t: PullRequestThread): boolean => {
  const first = (t.comments ?? []).at(0);
  return first?.commentType === "text" && first.isDeleted !== true;
};

const idOf = (t: PullRequestThread, c: Comment) =>
  `${t.id}:${c.id ?? (t.comments ?? []).indexOf(c)}`;

const isMineThread = (t: PullRequestThread, meId: string) =>
  isTextThread(t) && t.comments?.[0]?.author?.id === meId;

/** The `publishedDate` of my latest `VoteUpdate` thread (API-PR-12); the comment's author is the voter. */
export function latestVoteMoment(
  threads: readonly PullRequestThread[],
  meId: string,
): string | undefined {
  return threads
    .filter(
      (t) =>
        threadType(t) === "VoteUpdate" &&
        t.comments?.[0]?.author?.id === meId &&
        t.publishedDate !== undefined,
    )
    .map((t) => t.publishedDate as string)
    .sort()
    .at(-1);
}

/**
 * My comments still open (020 FR-007): the text threads whose first comment is mine and whose
 * status is active, pending or unknown. Undefined when the threads are unknown or none is open.
 */
export function myComments(
  threads: readonly PullRequestThread[] | undefined,
  meId: string,
): { open: number } | undefined {
  if (!threads) return undefined;
  const open = threads.filter(
    (t) => isMineThread(t, meId) && (OPEN.has(t.status ?? "active") || t.status === "unknown"),
  ).length;
  return open ? { open } : undefined;
}

const unresolved = (threads: readonly PullRequestThread[]) =>
  threads.filter((t) => isTextThread(t) && OPEN.has(t.status ?? "")).length;

const reviewersOf = (pr: PullRequestAnswer) =>
  (pr.reviewers ?? []).filter((r) => r.isContainer !== true);

/**
 * Why my PR needs me (FR-006, STATUSBAR-MYPR-2), in order: rejected, waiting for author, conflicts,
 * CI failed or partly failed, unresolved comments. Unknown threads or CI give no reason. Empty for
 * a PR not mine, a draft or a closed one.
 */
export function needsMeReasons(input: PrInput): NeedsMeReason[] {
  const { pr, meId, threads } = input;
  if (pr.status !== "active" || pr.isDraft === true || pr.createdBy.id !== meId) return [];
  const people = reviewersOf(pr);
  const named = (vote: number) => people.filter((r) => r.vote === vote).map((r) => r.displayName);
  const rejected = named(REJECTED);
  const waiting = named(WAITING_FOR_AUTHOR);
  const ci = input.ci ?? (input.evaluations ? prStatus(pr, input.evaluations).ci : undefined);
  const open = threads ? unresolved(threads) : 0;
  return [
    ...(rejected.length ? [{ kind: "rejected" as const, names: rejected }] : []),
    ...(waiting.length ? [{ kind: "waitingForAuthor" as const, names: waiting }] : []),
    ...(pr.mergeStatus === "conflicts" ? [{ kind: "conflicts" as const }] : []),
    ...(ci === "failed" ? [{ kind: "ciFailed" as const }] : []),
    ...(ci === "partial" ? [{ kind: "ciPartial" as const }] : []),
    ...(open > 0 ? [{ kind: "unresolved" as const, count: open }] : []),
  ];
}

/** 020's ready, no auto-complete and no reason left (FR-006); false while the evaluations are unknown. */
function isReady(input: PrInput): boolean {
  const { pr } = input;
  return (
    pr.status === "active" &&
    pr.isDraft !== true &&
    !pr.autoCompleteSetBy &&
    input.evaluations !== undefined &&
    prStatus(pr, input.evaluations).statusId === "ready" &&
    needsMeReasons(input).length === 0
  );
}

/**
 * The review clock now: `stage` is dueSoon, overdue or undefined (fresh, optional, no clock);
 * `reminder` when the overdue stage was notified at least `remindOverdueEveryHours` working hours
 * ago. Undefined when unknown (no review input, CI going): the mark keeps its clock.
 */
function clockOf(
  input: PrInput,
  previous: PrMark["clock"],
): { stage: "dueSoon" | "overdue" | undefined; reminder: boolean; leftMs: number } | undefined {
  const r = input.review;
  if (!r) return undefined;
  const me = reviewing(input.pr, input.meId);
  const none = { stage: undefined, reminder: false, leftMs: Infinity };
  if (!me || me.isRequired !== true || r.rules.overdueAfterDays <= 0) return none;
  const ci = input.ci ?? (input.evaluations ? prStatus(input.pr, input.evaluations).ci : undefined);
  if (ci === "queued" || ci === "running") return undefined;
  const urgency = reviewUrgency(r.publishedAt, r.now, r.rules);
  const leftMs = timeLeftMs(r.publishedAt, r.now, r.rules);
  if (urgency === "fresh") return { ...none, leftMs };
  const every = r.remindOverdueEveryHours;
  const reminder =
    urgency === "overdue" &&
    previous?.stage === "overdue" &&
    every > 0 &&
    workingMsBetween(Date.parse(previous.at), r.now, r.rules.workingDays) >= every * HOUR_MS;
  return { stage: urgency, reminder, leftMs };
}

/** The mark of a PR now. `previous` fills the thread parts in when the threads were not read. */
export function markOf(input: PrInput, at: string, previous?: PrMark): PrMark {
  const { pr, threads, meId } = input;
  const text = (threads ?? []).filter(isTextThread);
  const votes: PrMark["votes"] = {};
  for (const r of reviewersOf(pr)) {
    votes[r.id] = {
      vote: r.vote,
      required: r.isRequired === true,
      ...(r.hasDeclined === true ? { declined: true as const } : {}),
      name: r.displayName,
    };
  }
  // Evaluations not read: the earlier answer stands, so a later read does not look like a change.
  const ready = input.evaluations === undefined && previous ? previous.ready : isReady(input);
  const c = clockOf(input, previous?.clock);
  const clock = !c
    ? previous?.clock
    : c.stage === undefined
      ? undefined
      : previous?.clock?.stage === c.stage && !c.reminder
        ? previous.clock
        : { stage: c.stage, at: new Date(input.review?.now ?? Date.parse(at)).toISOString() };
  const base = {
    votes,
    ...(pr.lastMergeSourceCommit ? { sourceCommit: pr.lastMergeSourceCommit.commitId } : {}),
    status: pr.status,
    ready,
    ...(clock ? { clock } : {}),
    at,
  };
  if (!threads) {
    return previous
      ? {
          ...base,
          commentIds: previous.commentIds,
          openCount: previous.openCount,
          threadStatus: previous.threadStatus,
          ...(previous.threadsKnown === false ? { threadsKnown: false as const } : {}),
        }
      : { ...base, commentIds: [], openCount: 0, threadStatus: {}, threadsKnown: false };
  }
  return {
    ...base,
    commentIds: text.flatMap((t) =>
      textOf(t)
        .filter((c) => c.author?.id !== meId)
        .map((c) => idOf(t, c)),
    ),
    openCount: unresolved(threads),
    threadStatus: Object.fromEntries(text.map((t) => [t.id, t.status ?? "active"])),
  };
}

/** Newly written text comments not by me, by thread (FR-003): not in the baseline. */
function freshComments(threads: readonly PullRequestThread[], base: PrMark, meId: string) {
  const seen = new Set(base.commentIds);
  return threads
    .filter(isTextThread)
    .map((t) => ({
      thread: t,
      comments: textOf(t).filter((c) => c.author?.id !== meId && !seen.has(idOf(t, c))),
    }))
    .filter((x) => x.comments.length);
}

function reviewersUpdates(
  threads: readonly PullRequestThread[],
  since: number,
  meId: string,
  votes: PrMark["votes"],
  now: PullRequestAnswer,
): { found: boolean; changes: ReviewerChange[] } {
  const updates = threads.filter(
    (t) => threadType(t) === "ReviewersUpdate" && time(t.publishedDate) > since,
  );
  const changes: ReviewerChange[] = [];
  const required = (id: string | undefined) =>
    id === undefined
      ? true
      : (votes[id]?.required ?? now.reviewers?.find((r) => r.id === id)?.isRequired === true);
  for (const t of updates) {
    const p = (k: string) => {
      const v = t.properties?.[`CodeReviewReviewersUpdated${k}`]?.$value;
      return typeof v === "string" ? v : "";
    };
    const who = (k: string) =>
      p(k)
        .split(",")
        .map((s) => t.identities?.[s.trim()])
        .filter((i) => i !== undefined);
    if (t.identities?.[p("ByIdentity")]?.id === meId) continue;
    for (const i of who("AddedIdentity"))
      if (required(i.id)) changes.push({ change: "added", name: i.displayName ?? "" });
    for (const i of who("RemovedIdentity"))
      if (required(i.id)) changes.push({ change: "removed", name: i.displayName ?? "" });
    for (const i of who("ChangedIdentity")) {
      const name = i.displayName ?? "";
      if (p("ChangedDecline").toLowerCase() === "true") changes.push({ change: "declined", name });
      else if (p("ChangedToRequired") !== "")
        changes.push({
          change: p("ChangedToRequired").toLowerCase() === "true" ? "required" : "optional",
          name,
        });
    }
  }
  return { found: updates.length > 0, changes };
}

/** The reviewer list against the record, when no thread explains it. */
function reviewersDiff(now: PullRequestAnswer, base: PrMark, meId: string): ReviewerChange[] {
  const out: ReviewerChange[] = [];
  const current = reviewersOf(now).filter((r) => r.id !== meId);
  for (const r of current) {
    const was = base.votes[r.id];
    const required = r.isRequired === true;
    if (!was) {
      if (required) out.push({ change: "added", name: r.displayName });
    } else if (r.hasDeclined === true && was.declined !== true) {
      if (was.required || required) out.push({ change: "declined", name: r.displayName });
    } else if (was.required !== required) {
      out.push({ change: required ? "required" : "optional", name: r.displayName });
    }
  }
  for (const [id, was] of Object.entries(base.votes)) {
    if (id !== meId && was.required && !current.some((r) => r.id === id))
      out.push({ change: "removed", name: was.name ?? "" });
  }
  return out;
}

function mineEvents(input: PrInput, base: PrMark): PrSignals {
  const { pr, meId, threads } = input;
  const events: PrEvent[] = [];
  const states: StateKind[] = [];
  const known = threads !== undefined && base.threadsKnown !== false;

  if (known) {
    const reopened = new Set<number>();
    for (const t of threads.filter(isTextThread)) {
      const was = base.threadStatus[t.id];
      if (was !== undefined && RESOLVED.has(was) && OPEN.has(t.status ?? "")) reopened.add(t.id);
    }
    const fresh = freshComments(threads, base, meId).filter((x) => !reopened.has(x.thread.id));
    const count = fresh.reduce((n, x) => n + x.comments.length, 0);
    if (count) {
      const authors = [
        ...new Set(fresh.flatMap((x) => x.comments.map((c) => c.author?.displayName ?? ""))),
      ].filter(Boolean);
      events.push({ kind: "newComments", count, authors });
    }
    const open = unresolved(threads);
    if (open !== base.openCount) events.push({ kind: "openCount", from: base.openCount, to: open });
    if (reopened.size) events.push({ kind: "reopened", count: reopened.size });
  }

  const votes = reviewersOf(pr)
    .filter(
      (r) =>
        r.id !== meId &&
        r.isRequired === true &&
        r.vote !== 0 &&
        r.vote !== (base.votes[r.id]?.vote ?? 0),
    )
    .map((r) => ({ name: r.displayName, vote: r.vote }));
  if (votes.length) events.push({ kind: "vote", votes });

  const update = known ? reviewersUpdates(threads, time(base.at), meId, base.votes, pr) : undefined;
  const changes = update?.found ? update.changes : reviewersDiff(pr, base, meId);
  if (changes.length) events.push({ kind: "reviewers", changes });

  if (isReady(input) && !base.ready)
    events.push({
      kind: "readyToMerge",
      ...(pr.lastMergeSourceCommit ? { sourceCommit: pr.lastMergeSourceCommit.commitId } : {}),
    });
  if (needsMeReasons(input).length) states.push("needsMe");

  if (known) {
    const text = threads.filter(isTextThread);
    const open = text.filter((t) => OPEN.has(t.status ?? ""));
    const lastIsMine = (t: PullRequestThread) => textOf(t).at(-1)?.author?.id === meId;
    const approved = reviewersOf(pr).some((r) => r.id !== meId && r.vote >= APPROVED);
    if (text.length && (open.length ? open.every(lastIsMine) : !approved))
      states.push("waitingForReviewers");
  }
  return { events, states };
}

/** The later of my last vote and my last text comment (FR-005), in ms. */
function sinceMyReview(threads: readonly PullRequestThread[], meId: string): number | undefined {
  const dates = [
    time(latestVoteMoment(threads, meId)),
    ...threads
      .filter(isTextThread)
      .flatMap((t) => textOf(t).filter((c) => c.author?.id === meId))
      .map((c) => time(c.publishedDate)),
  ].filter((n) => !Number.isNaN(n));
  return dates.length ? Math.max(...dates) : undefined;
}

/** The latest push by date, never by `CodeReviewRefNewCommitsCount` (API-PR-13). */
function latestPush(
  threads: readonly PullRequestThread[],
  iterations: readonly PullRequestIteration[] | undefined,
): number {
  const dates = [
    ...threads.filter((t) => threadType(t) === "RefUpdate").map((t) => time(t.publishedDate)),
    ...(iterations ?? []).filter((i) => i.reason === "push").map((i) => time(i.createdDate)),
  ].filter((n) => !Number.isNaN(n));
  return dates.length ? Math.max(...dates) : -Infinity;
}

/** A PR I review that 020/FR-005 shows: not mine, active, published, my vote not 10, 5 or -10. */
function reviewing(pr: PullRequestAnswer, meId: string) {
  if (pr.status !== "active" || pr.isDraft === true || pr.createdBy.id === meId) return undefined;
  const me = reviewersOf(pr).find((r) => r.id === meId);
  if (!me || me.hasDeclined === true) return undefined;
  if (me.vote >= APPROVED || me.vote === REJECTED) return undefined;
  return me;
}

/** Whether the baseline held the review as 020/FR-005 shows it (not approved, rejected or declined). */
function wasShown(base: PrMark, meId: string, includeOptional: boolean): boolean {
  const was = base.votes[meId];
  return (
    base.status === "active" &&
    was !== undefined &&
    was.declined !== true &&
    was.vote < APPROVED &&
    was.vote !== REJECTED &&
    (was.required || includeOptional)
  );
}

/** requested, dueSoon and overdue (FR-008) and the toReview state of a review shown. */
function requestSignals(input: PrInput, base: PrMark, me: { isRequired?: boolean }): PrSignals {
  const r = input.review;
  const events: PrEvent[] = [];
  const states: StateKind[] = [];
  if (!r || (me.isRequired !== true && !r.includeOptional)) return { events, states };
  states.push("toReview");
  if (!wasShown(base, input.meId, r.includeOptional)) {
    events.push({ kind: "requested", required: me.isRequired === true });
    return { events, states };
  }
  const c = clockOf(input, base.clock);
  const was = base.clock?.stage;
  if (c?.stage === "dueSoon" && was === undefined)
    events.push({ kind: "dueSoon", leftMs: c.leftMs });
  if (c?.stage === "overdue" && (was !== "overdue" || c.reminder))
    events.push({ kind: "overdue", leftMs: c.leftMs, reminder: was === "overdue" });
  return { events, states };
}

function reviewEvents(
  input: PrInput,
  base: PrMark,
  me: NonNullable<ReturnType<typeof reviewing>>,
): PrSignals {
  const { pr, meId, threads, iterations } = input;
  const { events, states } = requestSignals(input, base, me);
  if (threads === undefined || base.threadsKnown === false) {
    // The list's source commit stands in, for a reviewer who voted (FR-005).
    if (me.vote !== 0 && base.sourceCommit && pr.lastMergeSourceCommit)
      if (pr.lastMergeSourceCommit.commitId !== base.sourceCommit)
        events.push({ kind: "newCommits" });
    return { events, states };
  }
  const mine = threads.filter((t) => isMineThread(t, meId));
  const seen = new Set(base.commentIds);

  const replied = mine.filter((t) => {
    if (!OPEN.has(t.status ?? "")) return false;
    const comments = textOf(t);
    const lastOwn = comments.map((c) => c.author?.id).lastIndexOf(meId);
    return comments.slice(lastOwn + 1).some((c) => c.author?.id !== meId && !seen.has(idOf(t, c)));
  }).length;
  if (replied) events.push({ kind: "replied", count: replied });

  const resolved = mine.filter((t) => {
    const was = base.threadStatus[t.id];
    return was !== undefined && OPEN.has(was) && !OPEN.has(t.status ?? "active");
  }).length;
  if (resolved) events.push({ kind: "resolved", count: resolved });

  const since = sinceMyReview(threads, meId);
  if (since === undefined) return { events, states };
  const push = latestPush(threads, iterations);
  if (push > Math.max(since, time(base.at))) events.push({ kind: "newCommits" });

  const open = mine.filter((t) => OPEN.has(t.status ?? ""));
  const answered = (t: PullRequestThread) => {
    const ids = textOf(t).map((c) => c.author?.id);
    return ids.slice(ids.lastIndexOf(meId) + 1).some((id) => id !== meId);
  };
  if (push > since || (open.length > 0 && open.every(answered))) states.push("waitingForFeedback");
  return { events, states };
}

/**
 * The events since `base` and the states now. Mine: active, published PRs; reviewing: FR-004's PRs.
 * Without a baseline (first poll) there is no event (FR-001); the states still hold.
 */
export function prEvents(input: PrInput, base: PrMark | undefined): PrSignals {
  const { pr, meId } = input;
  if (pr.status !== "active" || pr.isDraft === true) return { events: [], states: [] };
  const empty: PrMark = {
    commentIds: [],
    openCount: 0,
    threadStatus: {},
    votes: {},
    status: "active",
    ready: false,
    at: "",
  };
  const withBase = (f: (b: PrMark) => PrSignals): PrSignals => {
    const out = f(base ?? empty);
    return base ? out : { events: [], states: out.states };
  };
  if (pr.createdBy.id === meId) return withBase((b) => mineEvents(input, b));
  const me = reviewing(pr, meId);
  return me ? withBase((b) => reviewEvents(input, b, me)) : { events: [], states: [] };
}

export interface PollSignals {
  record: PrRecord;
  /** Events against the card baseline. */
  card: PrSignals;
  /** Events against the notified mark. */
  notified: PrSignals;
}

/**
 * One PR's poll (FR-001): the first poll sets card and notified with no event; later ones compare
 * the PR with both marks. The record is returned as it was, with the notified mark moved to now:
 * the caller moves the card mark (open, dismiss, `nextRead`) through `moveMark`.
 */
export function pollSignals(record: PrRecord | undefined, input: PrInput, at: string): PollSignals {
  if (!record) {
    const mark = markOf(input, at);
    return {
      record: { card: mark, notified: mark },
      card: prEvents(input, undefined),
      notified: prEvents(input, undefined),
    };
  }
  // A card baseline set while the threads were unknown takes them from the first read, silently
  // (constitution II): otherwise it would hide every comment event until opened or dismissed.
  const card =
    record.card.threadsKnown === false && input.threads !== undefined
      ? withThreadsOf(record.card, markOf(input, at))
      : record.card;
  return {
    record: { ...record, card, notified: markOf(input, at, record.notified) },
    card: prEvents(input, card),
    notified: prEvents(input, record.notified),
  };
}

function withThreadsOf(mark: PrMark, from: PrMark): PrMark {
  const { threadsKnown: _unknown, ...rest } = mark;
  return {
    ...rest,
    commentIds: from.commentIds,
    openCount: from.openCount,
    threadStatus: from.threadStatus,
  };
}

/** The record with one or both marks moved to `mark`. */
export function moveMark(
  record: PrRecord,
  which: "card" | "notified" | "both",
  mark: PrMark,
): PrRecord {
  return {
    ...record,
    ...(which !== "notified" ? { card: mark } : {}),
    ...(which !== "card" ? { notified: mark } : {}),
  };
}

/** The records of the PRs checked in the last poll; the others are dropped (FR-001). */
export function pruneRecords(
  records: Readonly<Record<string, PrRecord>>,
  checked: ReadonlySet<string>,
): Record<string, PrRecord> {
  return Object.fromEntries(Object.entries(records).filter(([key]) => checked.has(key)));
}

/**
 * The merged event (FR-007): a PR of mine the record knew as active (the notified mark) that the
 * completed read now reports as completed. `completed` is that read's answer; no record (never
 * polled) or a PR that was not active gives nothing.
 */
export function mergedEvent(
  record: PrRecord | undefined,
  completed: PullRequestAnswer | undefined,
  meId: string,
): PrEvent | undefined {
  if (!record || record.notified.status !== "active") return undefined;
  if (!completed || completed.status !== "completed" || completed.createdBy.id !== meId)
    return undefined;
  return {
    kind: "merged",
    ...(completed.lastMergeSourceCommit
      ? { sourceCommit: completed.lastMergeSourceCommit.commitId }
      : {}),
  };
}

/** One notification of every review shown, on the first poll of a local day (FR-008). */
export interface DigestEvent {
  kind: "digest";
  /** The PR keys of the reviews shown. */
  keys: string[];
}

const REQUEST_KINDS = new Set<string>(["requested", "dueSoon", "overdue"]);

/** The local calendar day of a moment, `YYYY-MM-DD` (what `PrRecord.lastDigestDay` holds). */
export function localDay(ms: number): string {
  const d = new Date(ms);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/**
 * The digest of a poll (REVIEW-NOTIF-6): when `lastDay` is not today and a review is shown, one
 * digest of all the shown reviews replaces this poll's requested, dueSoon and overdue events.
 * `lastDay` is the latest `lastDigestDay` of the records; the caller stamps `day` on them when
 * `digest` is set. The other events (replied, resolved, newCommits) stay.
 */
export function reviewDigest<T extends { key: string; events: readonly PrEvent[] }>(
  polls: readonly T[],
  shown: readonly string[],
  day: string,
  lastDay: string | undefined,
): { digest?: DigestEvent; polls: { key: string; events: PrEvent[] }[] } {
  const kept = polls.map((p) => ({ key: p.key, events: [...p.events] }));
  if (lastDay === day || shown.length === 0) return { polls: kept };
  return {
    digest: { kind: "digest", keys: [...shown] },
    polls: kept.map((p) => ({
      key: p.key,
      events: p.events.filter((e) => !REQUEST_KINDS.has(e.kind)),
    })),
  };
}
