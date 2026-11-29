import type { PullRequestIteration, PullRequestThread } from "../answers";
import { descriptorOf, type HasDescriptor, type PersonKey } from "../avatars/descriptor";
import { axisPosition } from "./axis";
import type { AxisDay, Mark, Span } from "./types";

// The row of a pull request (014 FR-005; TIMELINE-17, 27, 33, 52): Implementation → Draft →
// Review → Ready to merge, then what the merge still needs (after a merge, only the finish mark).
// Dates come from the threads (API-PR-4), the iterations (API-PR-5) and the builds (API-BLD-2);
// what is not read is drawn approximate, never guessed. An abandoned PR is not drawn. Pure: no process names.

/** A thread as this module reads it: the identities of the thread are optional (API-PR-4). */
export type PhaseThread = Omit<PullRequestThread, "comments"> & {
  /** The identities of the thread by key; `descriptor` and `_links.avatar` give the photo key (API-PR-4). */
  identities?: Record<string, ({ displayName?: string } & HasDescriptor) | undefined>;
  comments?: {
    commentType?: string;
    content?: string;
    isDeleted?: boolean;
    author?: { id?: string; displayName?: string };
  }[];
};

export interface PhaseReviewer {
  name: string;
  isRequired: boolean;
  isContainer?: boolean;
}

/** The part of a build this module reads (API-BLD-2). */
export interface PhaseBuild {
  queueTime?: string;
  startTime?: string;
  finishTime?: string;
  status?: string;
  result?: string;
  definition?: { id: number; name: string };
}

export interface PhaseFacts {
  id: number;
  status: "active" | "completed" | "abandoned";
  /** Creation, publication (when the threads are not read) and closing, in ms. */
  created: number;
  published?: number;
  closed?: number;
  isDraft: boolean;
  author?: string;
  reviewers: readonly PhaseReviewer[];
  conflicts: boolean;
  /** Not read yet: undefined. */
  threads?: readonly PhaseThread[];
  iterations?: readonly Pick<PullRequestIteration, "createdDate" | "reason">[];
  builds?: readonly PhaseBuild[];
  /** Where the implementation starts (earliest commit or task activation, TIMELINE-20). */
  implementation?: { at: number; approximate: boolean };
  /** Threads unread: the moment nothing stopped the merge (latest vote or green run). */
  readySince?: number;
  now: number;
}

export interface PhasesResult {
  spans: Span[];
  marks: Mark[];
  /** The text after the bar: what the merge still needs (none after a merge: the finish mark). */
  outcome?: { text: string; tone: "ok" | "warn" | "bad" | "muted" };
}

const DAY_MS = 86_400_000;
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

/** "We 21 16:30" for a tooltip. */
export function stampText(ms: number): string {
  const d = new Date(ms);
  const p = (n: number): string => String(n).padStart(2, "0");
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export const dayText = (ms: number): string => {
  const d = new Date(ms);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()}`;
};

const plural = (n: number, noun: string): string => `${n} ${noun}${n === 1 ? "" : "s"}`;

/* ---------- Threads ---------- */

type SystemType = "publish" | "draft" | "push" | "vote" | "reset" | "autoComplete";
interface SystemEvent {
  at: number;
  type: SystemType;
  vote?: number;
  voter?: string;
  voterKey?: PersonKey;
  count?: number;
}
interface Parsed {
  system: SystemEvent[];
  reviewers: { at: number; people: Who[]; count: number }[];
  comments: { at: number; author?: string }[];
}

const prop = (t: PhaseThread, name: string): string => {
  const v = t.properties?.[name]?.$value;
  return typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? String(v) : "";
};

interface Who {
  name: string;
  /** Only from the identity the thread names; a name read from a text has none (FR-003). */
  key?: PersonKey;
}

const identity = (t: PhaseThread, key: string): Who[] => {
  const k = prop(t, key);
  const who = k ? t.identities?.[k] : undefined;
  if (!who?.displayName) return [];
  const personKey = descriptorOf(who);
  return [{ name: who.displayName, ...(personKey ? { key: personKey } : {}) }];
};

function voter(t: PhaseThread): Who | undefined {
  const named = identity(t, "CodeReviewVotedByIdentity")[0];
  if (named) return named;
  const name = /^(.+) voted -?\d+/.exec((t.comments?.[0]?.content ?? "").trim())?.[1];
  return name ? { name } : undefined;
}

const voterOf = (v: Who | undefined): { voter?: string; voterKey?: PersonKey } =>
  v ? { voter: v.name, ...(v.key ? { voterKey: v.key } : {}) } : {};

function toSystemEvent(t: PhaseThread, at: number): SystemEvent | undefined {
  switch (prop(t, "CodeReviewThreadType")) {
    case "IsDraftUpdate":
      return {
        at,
        type: prop(t, "CodeReviewIsDraftNowSet") === "0" ? "publish" : "draft",
      };
    case "VoteUpdate":
      return {
        at,
        type: "vote",
        vote: Number(prop(t, "CodeReviewVoteResult")),
        ...voterOf(voter(t)),
      };
    case "ResetMultipleVotes":
      return { at, type: "reset" };
    case "RefUpdate": {
      const count = Number(prop(t, "CodeReviewRefNewCommitsCount")) || undefined;
      return { at, type: "push", ...(count ? { count } : {}) };
    }
    case "AutoCompleteUpdate":
      return prop(t, "CodeReviewAutoCompleteNowSet") === "1"
        ? { at, type: "autoComplete" }
        : undefined;
    default:
      return undefined;
  }
}

function parseThreads(threads: readonly PhaseThread[]): Parsed {
  const out: Parsed = { system: [], reviewers: [], comments: [] };
  for (const t of threads) {
    const at = Date.parse(t.publishedDate ?? "");
    if (Number.isNaN(at)) continue;
    const type = prop(t, "CodeReviewThreadType");
    if (type === "") {
      const first = t.comments?.[0];
      if (first && !first.isDeleted && first.commentType === "text") {
        out.comments.push({
          at,
          ...(first.author?.displayName ? { author: first.author.displayName } : {}),
        });
      }
    } else if (type === "ReviewersUpdate") {
      const count = Number(prop(t, "CodeReviewReviewersUpdatedNumAdded"));
      if (count > 0) {
        out.reviewers.push({
          at,
          count,
          people: identity(t, "CodeReviewReviewersUpdatedAddedIdentity"),
        });
      }
    } else {
      const e = toSystemEvent(t, at);
      if (e) out.system.push(e);
    }
  }
  out.system.sort((a, b) => a.at - b.at);
  out.reviewers.sort((a, b) => a.at - b.at);
  out.comments.sort((a, b) => a.at - b.at);
  return out;
}

/** Votes that move the PR: the required reviewers' when they voted, else anybody but the author. */
function relevantVoter(
  facts: PhaseFacts,
  system: readonly SystemEvent[],
): (name?: string) => boolean {
  const required = new Set(
    facts.reviewers.filter((r) => r.isRequired && !r.isContainer).map((r) => r.name),
  );
  if (system.some((e) => e.type === "vote" && e.voter && required.has(e.voter))) {
    return (n) => !!n && required.has(n);
  }
  return (n) => !n || n !== facts.author;
}

const needed = (facts: PhaseFacts): number =>
  Math.max(1, facts.reviewers.filter((r) => r.isRequired && !r.isContainer).length);

/** Latest relevant vote of each voter at `t`; a reset clears all. */
function votesAt(
  system: readonly SystemEvent[],
  relevant: (n?: string) => boolean,
  t: number,
): { blocker?: { name: string; vote: number }; approvals: number } {
  const votes = new Map<string, number>();
  for (const e of system) {
    if (e.at > t) break;
    if (e.type === "reset") votes.clear();
    else if (e.type === "vote" && relevant(e.voter))
      votes.set(e.voter ?? "A reviewer", e.vote ?? 0);
  }
  const entries = [...votes];
  const blocking = entries.find(([, v]) => v <= -5);
  return {
    ...(blocking ? { blocker: { name: blocking[0], vote: blocking[1] } } : {}),
    approvals: entries.filter(([, v]) => v >= 5).length,
  };
}

/** Draft at `t`: the first draft update says how the PR was born (a publication means a draft first). */
function draftAt(system: readonly SystemEvent[], draftNow: boolean, t: number): boolean {
  const toggles = system.filter((e) => e.type === "publish" || e.type === "draft");
  const first = toggles[0];
  if (!first) return draftNow;
  let draft = first.type === "publish";
  for (const e of toggles) {
    if (e.at > t) break;
    draft = e.type === "draft";
  }
  return draft;
}

/* ---------- Builds ---------- */

interface Run {
  pipeline: string;
  start: number;
  finish?: number;
  tone: "pass" | "fail" | "running";
}

function runsOf(facts: PhaseFacts): Run[] {
  return (facts.builds ?? []).flatMap((b): Run[] => {
    if (b.result === "canceled") return [];
    const start = Date.parse(b.startTime ?? b.queueTime ?? "");
    const finish = Date.parse(b.finishTime ?? "");
    const done = b.status === "completed" && !Number.isNaN(finish);
    return [
      {
        pipeline: b.definition?.name ?? "Build",
        start: Number.isNaN(start) ? facts.now : start,
        ...(done ? { finish } : {}),
        tone: !done ? "running" : b.result === "succeeded" ? "pass" : "fail",
      },
    ];
  });
}

type Ci = "failed" | "green" | "waiting";

/** The CI of the latest push at `t`: the latest run of each pipeline since it. */
function ciAt(runs: readonly Run[], pushes: readonly number[], created: number, t: number): Ci {
  const lastPush = pushes.filter((p) => p <= t).reduce((m, p) => Math.max(m, p), created);
  const latest = new Map<string, Run>();
  for (const r of runs) {
    if (r.start >= lastPush - 2000 && r.start <= t) {
      const known = latest.get(r.pipeline);
      if (!known || known.start < r.start) latest.set(r.pipeline, r);
    }
  }
  if (!latest.size) return runs.length ? "waiting" : "green";
  const tones = [...latest.values()].map((r) =>
    r.finish !== undefined && r.finish <= t ? r.tone : "running",
  );
  if (tones.includes("fail")) return "failed";
  return tones.every((x) => x === "pass") ? "green" : "waiting";
}

/* ---------- Phases ---------- */

type PhaseKind = "draft" | "review" | "ready";
interface Piece {
  phase: PhaseKind;
  start: number;
  end: number;
  approximate?: boolean;
}

const cap = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);
const LABEL: Record<PhaseKind | "implementation", string> = {
  implementation: cap("implementation"),
  draft: cap("draft"),
  review: cap("review"),
  ready: "Ready to merge",
};

const pushesOf = (facts: PhaseFacts, parsed: Parsed): number[] =>
  facts.iterations
    ? facts.iterations
        .filter((i) => i.reason === "push" || i.reason === "forcePush")
        .map((i) => Date.parse(i.createdDate))
        .filter((t) => !Number.isNaN(t))
    : parsed.system.filter((e) => e.type === "push").map((e) => e.at);

function piecesFromHistory(facts: PhaseFacts, parsed: Parsed, end: number): Piece[] {
  const { system } = parsed;
  const relevant = relevantVoter(facts, system);
  const runs = facts.builds ? runsOf(facts) : [];
  const pushes = pushesOf(facts, parsed);
  const stops = new Set<number>([facts.created, end, ...pushes]);
  for (const e of system) stops.add(e.at);
  for (const r of runs) {
    stops.add(r.start);
    if (r.finish !== undefined) stops.add(r.finish);
  }
  const points = [...stops].filter((t) => t >= facts.created && t <= end).sort((a, b) => a - b);
  const need = needed(facts);
  const pieces: Piece[] = [];
  points.forEach((start, i) => {
    const next = points[i + 1];
    if (next === undefined) return;
    let phase: PhaseKind;
    if (draftAt(system, facts.isDraft, start)) phase = "draft";
    else {
      const votes = votesAt(system, relevant, start);
      const ci = facts.builds ? ciAt(runs, pushes, facts.created, start) : "green";
      phase = !votes.blocker && ci === "green" && votes.approvals >= need ? "ready" : "review";
    }
    const last = pieces.at(-1);
    if (last && last.phase === phase && last.end === start) last.end = next;
    else pieces.push({ phase, start, end: next });
  });
  // Without builds the CI before the present state is part of the review phase until they are read.
  if (!facts.builds) {
    const first = pieces.find((p) => p.phase === "review");
    if (first) first.approximate = true;
  }
  return pieces;
}

/** Threads unread: the draft split when known, then review (and ready, for a closed PR), all approximate. */
function piecesWithoutHistory(facts: PhaseFacts, end: number): Piece[] {
  const pieces: Piece[] = [];
  let from = facts.created;
  if (facts.isDraft) return [{ phase: "draft", start: from, end }];
  if (facts.published !== undefined && facts.published > from) {
    const to = Math.min(facts.published, end);
    pieces.push({ phase: "draft", start: from, end: to });
    from = to;
  }
  const ready =
    facts.closed !== undefined && facts.readySince !== undefined
      ? Math.min(Math.max(facts.readySince, from), end)
      : undefined;
  if (ready === undefined) {
    pieces.push({ phase: "review", start: from, end, approximate: true });
  } else {
    pieces.push({
      phase: "review",
      start: from,
      end: ready,
      approximate: true,
    });
    pieces.push({ phase: "ready", start: ready, end, approximate: true });
  }
  return pieces;
}

/* ---------- What the merge still needs ---------- */

function mergeNeeds(facts: PhaseFacts, parsed: Parsed): PhasesResult["outcome"] {
  if (draftAt(parsed.system, facts.isDraft, facts.now)) return { text: "draft", tone: "muted" };
  if (!facts.threads) {
    // Votes unread: only what the PR itself says.
    return facts.conflicts
      ? { text: "conflicts", tone: "warn" }
      : { text: "in review", tone: "muted" };
  }
  const relevant = relevantVoter(facts, parsed.system);
  const votes = votesAt(parsed.system, relevant, facts.now);
  if (votes.blocker) {
    const rejected = votes.blocker.vote <= -10;
    return {
      text: `${votes.blocker.name} ${rejected ? "rejected" : "waits for the author"}`,
      tone: "bad",
    };
  }
  const runs = facts.builds ? runsOf(facts) : [];
  const ci = facts.builds ? ciAt(runs, pushesOf(facts, parsed), facts.created, facts.now) : "green";
  if (ci === "failed") return { text: "CI failed", tone: "bad" };
  if (facts.conflicts) return { text: "conflicts", tone: "warn" };
  if (ci === "waiting") return { text: "CI running", tone: "muted" };
  const missing = needed(facts) - votes.approvals;
  if (missing > 0) return { text: `needs ${plural(missing, "approval")}`, tone: "warn" };
  return { text: "ready to merge", tone: "ok" };
}

/* ---------- Marks ---------- */

type Draft = {
  kind: Mark["kind"];
  tone?: Mark["tone"];
  at: number;
  line: string;
  person?: string;
  personKey?: PersonKey;
  rest?: boolean;
};

function drafts(facts: PhaseFacts, parsed: Parsed, end: number): Draft[] {
  const out: Draft[] = [];
  const relevant = relevantVoter(facts, parsed.system);
  const need = needed(facts);
  for (const t of pushesOf(facts, parsed)) {
    if (t > facts.created) out.push({ kind: "push", at: t, line: `Push · ${stampText(t)}` });
  }
  for (const r of runsOf(facts)) {
    const at = r.finish ?? r.start;
    const word = r.tone === "pass" ? "passed" : r.tone === "fail" ? "failed" : "running";
    out.push({
      kind: "ci",
      at,
      ...(r.tone === "pass"
        ? { tone: "ok" as const }
        : r.tone === "fail"
          ? { tone: "bad" as const }
          : {}),
      line: `${r.pipeline} ${word} · ${stampText(at)}`,
    });
  }
  for (const a of parsed.reviewers) {
    const rest = a.count - a.people.length;
    for (const n of a.people)
      out.push({
        kind: "reviewer",
        at: a.at,
        line: `${n.name} was added · ${stampText(a.at)}`,
        person: n.name,
        ...(n.key ? { personKey: n.key } : {}),
      });
    if (rest > 0) {
      out.push({
        kind: "reviewer",
        at: a.at,
        line: `${plural(rest, "reviewer")} added · ${stampText(a.at)}`,
      });
    }
  }
  for (const e of parsed.system) {
    if (e.type === "vote" && e.vote && e.vote !== 0) {
      const who = e.voter ?? "A reviewer";
      const state = votesAt(parsed.system, relevant, e.at);
      if (e.vote >= 5) {
        out.push({
          kind: "vote",
          tone: "ok",
          at: e.at,
          ...(e.voter ? { person: e.voter } : {}),
          ...(e.voterKey ? { personKey: e.voterKey } : {}),
          line: `${who} ${e.vote === 5 ? "approved with suggestions" : "approved"} · ${stampText(e.at)} (${state.approvals} of ${plural(need, "required approval")})`,
        });
      } else {
        const rejected = e.vote <= -10;
        out.push({
          kind: "vote",
          tone: rejected ? "bad" : "warn",
          at: e.at,
          ...(e.voter ? { person: e.voter } : {}),
          ...(e.voterKey ? { personKey: e.voterKey } : {}),
          line: `${who} ${rejected ? "rejected" : "is waiting for the author"} · ${stampText(e.at)}`,
        });
      }
    } else if (e.type === "autoComplete") {
      out.push({
        kind: "autoComplete",
        at: e.at,
        line: `Auto-complete was set · ${stampText(e.at)}`,
      });
    }
  }
  for (const c of parsed.comments) {
    out.push({
      kind: "comment",
      at: c.at,
      line: `${c.author ?? "Someone"} commented · ${stampText(c.at)}`,
    });
  }
  // Azure DevOps keeps no history of conflicts: only as the open PR has them now.
  if (facts.conflicts && facts.status === "active") {
    out.push({
      kind: "conflict",
      tone: "warn",
      at: facts.now,
      line: "The branch has conflicts with its target now",
    });
  }
  return out.filter((d) => d.at >= facts.created - DAY_MS && d.at <= end + DAY_MS);
}

/** Pushes, comments... of the same kind, tone and day are one mark with a count. */
function toMarks(list: readonly Draft[], days: readonly AxisDay[]): Mark[] {
  const groups = new Map<string, { first: Draft; at: number; lines: string[] }>();
  for (const d of [...list].sort((a, b) => a.at - b.at)) {
    const at = axisPosition(d.at, days);
    const key = `${d.kind}|${d.tone ?? ""}|${Math.floor(at)}`;
    const g = groups.get(key);
    if (g) g.lines.push(d.line);
    else groups.set(key, { first: d, at, lines: [d.line] });
  }
  return [...groups.values()].map(({ first, at, lines }) => ({
    at,
    kind: first.kind,
    ...(first.tone ? { tone: first.tone } : {}),
    ...(first.person ? { person: first.person } : {}),
    ...(first.personKey ? { personKey: first.personKey } : {}),
    count: lines.length,
    tooltip: lines,
  }));
}

/**
 * At rest only the problems show (a failed CI run, conflicts) and the merge; on hover or focus every
 * mark (TIMELINE-27, TIMELINE-33).
 */
export function isRestMark(m: Pick<Mark, "kind" | "tone">): boolean {
  return m.kind === "finish" || m.kind === "conflict" || (m.kind === "ci" && m.tone === "bad");
}

export const marksAtRest = (marks: readonly Mark[]): Mark[] => marks.filter(isRestMark);

/* ---------- The row ---------- */

/** The spans and marks of a pull request row. Abandoned or undated: nothing drawn. */
export function pullRequestPhases(facts: PhaseFacts, days: readonly AxisDay[]): PhasesResult {
  if (facts.status === "abandoned" || Number.isNaN(facts.created)) return { spans: [], marks: [] };
  const end = facts.status === "completed" ? (facts.closed ?? facts.now) : facts.now;
  if (end <= facts.created) return { spans: [], marks: [] };
  const pos = (ms: number): number => axisPosition(ms, days);
  const parsed = facts.threads ? parseThreads(facts.threads) : undefined;
  const pieces = parsed ? piecesFromHistory(facts, parsed, end) : piecesWithoutHistory(facts, end);

  const spans: Span[] = [];
  const impl = facts.implementation;
  if (impl && impl.at < facts.created) {
    spans.push({
      from: pos(impl.at),
      to: pos(facts.created),
      kind: "phase",
      phase: "implementation",
      label: LABEL.implementation,
      start: impl.at,
      end: facts.created,
      ...(impl.approximate ? { approximate: true } : {}),
    });
  }
  for (const p of pieces) {
    spans.push({
      from: pos(p.start),
      to: pos(p.end),
      kind: "phase",
      phase: p.phase,
      label: LABEL[p.phase],
      start: p.start,
      end: p.end,
      ...(p.approximate ? { approximate: true } : {}),
    });
  }
  const drawn = spans.filter((s) => s.to > s.from);

  const empty: Parsed = { system: [], reviewers: [], comments: [] };
  const marks = toMarks(drafts(facts, parsed ?? empty, end), days);
  let outcome: PhasesResult["outcome"];
  if (facts.status === "completed") {
    const at = facts.closed ?? facts.now;
    marks.push({
      at: pos(at),
      kind: "finish",
      tone: "ok",
      count: 1,
      tooltip: [`Merged · ${stampText(at)}`],
    });
  } else {
    outcome = mergeNeeds(facts, parsed ?? empty);
  }
  return { spans: drawn, marks, ...(outcome ? { outcome } : {}) };
}
