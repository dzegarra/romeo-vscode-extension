import type { PullRequestAnswer, PullRequestThread } from "../answers";
import { devRefs } from "../myWork/buildList";
import type { WorkItem } from "../myWork/model";

// The pull requests of the others' items (015 FR-006, FR-008; TEAM-3, TEAM-7) and their CI state
// (API-BLD-8). Pure: no vscode, nothing of the timeline. Unknown stays unknown (constitution II).

/** `<repoId lower-cased>/<id>`, as 008 keys a PR. */
export const prKeyOf = (repoId: string, id: number): string => `${repoId.toLowerCase()}/${id}`;

export interface LinkedPr {
  key: string;
  repoId: string;
  id: number;
  /** The items (and tasks) that link it. */
  workItemIds: number[];
}

/** The PRs these items link (development links already read with the relations), each once. */
export function linkedFromItems(items: readonly WorkItem[]): Map<string, LinkedPr> {
  const out = new Map<string, LinkedPr>();
  for (const w of items)
    for (const r of devRefs([w]).pullRequestRefs) {
      const key = prKeyOf(r.repoId, r.id);
      const entry = out.get(key) ?? {
        key,
        repoId: r.repoId,
        id: r.id,
        workItemIds: [],
      };
      if (!entry.workItemIds.includes(w.id)) entry.workItemIds.push(w.id);
      out.set(key, entry);
    }
  return out;
}

/** The first start of the chosen iterations (`YYYY-MM-DD`); undefined when none has a date. */
export function earliestStart(starts: readonly (string | undefined)[]): string | undefined {
  return starts
    .filter((d): d is string => d !== undefined && !Number.isNaN(Date.parse(d)))
    .sort()
    .at(0);
}

/** The page size of the completed list (API-PR-9, API-PR-17). */
export const COMPLETED_PAGE = 200;

/** A full page may have a next one; a shorter page is the last (API-PR-17). */
export const isFullPage = (count: number, page = COMPLETED_PAGE): boolean => count >= page;

/** From the completed list: the PRs linked to the items shown and really closed since `since`. */
export function keepCompleted(
  listing: readonly PullRequestAnswer[],
  wanted: ReadonlySet<string>,
  since: string,
): PullRequestAnswer[] {
  const from = Date.parse(since);
  return listing.filter(
    (pr) =>
      pr.status === "completed" &&
      wanted.has(prKeyOf(pr.repository.id, pr.pullRequestId)) &&
      (pr.closedDate === undefined || Number.isNaN(from) || Date.parse(pr.closedDate) >= from),
  );
}

export interface PlanInput {
  linked: ReadonlyMap<string, LinkedPr>;
  /** 008's active list (reused, never read again here). */
  active: ReadonlyMap<string, unknown>;
  /** Closed PRs read before: kept for the session. */
  closed: ReadonlyMap<string, unknown>;
  /** Linked PRs that could not be read: not asked again. */
  unreachable: ReadonlySet<string>;
}

/** The linked PRs that neither the active list nor the memory of closed ones has. */
export function planPrReads(input: PlanInput): LinkedPr[] {
  return [...input.linked.values()].filter(
    (l) => !input.active.has(l.key) && !input.closed.has(l.key) && !input.unreachable.has(l.key),
  );
}

// ---- CI (API-BLD-8)

export type CiState = "succeeded" | "failed" | "running" | "none";

/** What is read of a build of the project-wide list. */
export interface BuildLite {
  id: number;
  status?: string;
  result?: string;
  queueTime?: string;
  definition?: { id: number };
  sourceBranch?: string;
  /** The merge commit the run built: the PR's `lastMergeCommit` (API-BLD-2). */
  sourceVersion?: string;
}

const PR_REF = /^refs\/pull\/(\d+)\/merge$/;

/** The builds grouped by the PR their merge ref names; other branches are ignored. */
export function buildsOfPrs(builds: readonly BuildLite[]): Map<number, BuildLite[]> {
  const out = new Map<number, BuildLite[]>();
  for (const b of builds) {
    const m = PR_REF.exec(b.sourceBranch ?? "");
    if (!m) continue;
    const id = Number(m[1]);
    out.set(id, [...(out.get(id) ?? []), b]);
  }
  return out;
}

/** The earliest creation of these PRs: where the build list must start to hold all their runs. */
export function buildsSince(
  prs: readonly Pick<PullRequestAnswer, "creationDate">[],
): string | undefined {
  const times = prs.map((p) => Date.parse(p.creationDate)).filter((t) => !Number.isNaN(t));
  return times.length ? new Date(Math.min(...times)).toISOString() : undefined;
}

/** A PR younger than this may not have been given its build yet: "none" would be a guess. */
export const BUILD_GRACE_MS = 10 * 60_000;

export interface CiContext {
  /** The list held every build of this PR (not cut by its page size). */
  complete: boolean;
  createdMs: number;
  nowMs: number;
}

const RUNNING = new Set(["notStarted", "inProgress", "cancelling", "postponed"]);

/**
 * The CI state of a PR from its builds: the latest run of each definition, the worst of them
 * (failed, then running, then unknown). `final`: no run is pending, so the answer may be kept for
 * the PR's commit. A cancelled or partly failed run is unknown: undefined, never a claim.
 */
export function ciOf(
  builds: readonly BuildLite[] | undefined,
  ctx: CiContext,
): { state: CiState; final: boolean } | undefined {
  if (!builds || builds.length === 0)
    return ctx.complete && ctx.nowMs - ctx.createdMs >= BUILD_GRACE_MS
      ? { state: "none", final: true }
      : undefined;
  const latest = new Map<number, BuildLite>();
  for (const b of builds) {
    const def = b.definition?.id ?? -1;
    const held = latest.get(def);
    const t = Date.parse(b.queueTime ?? "") || 0;
    const ht = held ? Date.parse(held.queueTime ?? "") || 0 : -1;
    if (!held || t > ht || (t === ht && b.id > held.id)) latest.set(def, b);
  }
  const states = [...latest.values()].map((b): CiState | undefined => {
    if (RUNNING.has(b.status ?? "")) return "running";
    if (b.result === "succeeded") return "succeeded";
    if (b.result === "failed") return "failed";
    return undefined;
  });
  const final = !states.includes("running");
  if (states.includes("failed")) return { state: "failed", final };
  if (states.includes("running")) return { state: "running", final };
  if (states.includes(undefined)) return undefined;
  return { state: "succeeded", final };
}

// ---- Waiting for review, per person (015 US3; TIMELINE-58)

/** Who is looked for among the reviewers: the identity id, else the sign-in name. */
export interface WhoWaits {
  id?: string;
  uniqueName?: string;
}

export interface WaitingMatch {
  key: string;
  pr: PullRequestAnswer;
  /** The person is a required reviewer. */
  required: boolean;
  /** The user wrote it. */
  yours: boolean;
}

const same = (a: string | undefined, b: string | undefined): boolean =>
  !!a && !!b && a.toLowerCase() === b.toLowerCase();

const isPerson = (who: WhoWaits, x: { id?: string; uniqueName?: string }): boolean =>
  same(who.id, x.id) || same(who.uniqueName, x.uniqueName);

/**
 * The PRs that wait for a person's review, from the project's active list (no request per
 * person): open and published, the person a reviewer who is not a group, has not voted and has
 * not declined, and is not the author. The longest wait first.
 */
export function waitingFor(
  active: readonly PullRequestAnswer[],
  who: WhoWaits,
  user: WhoWaits,
): WaitingMatch[] {
  const out: WaitingMatch[] = [];
  for (const pr of active) {
    if (pr.status !== "active" || pr.isDraft === true) continue;
    if (isPerson(who, pr.createdBy)) continue;
    const r = (pr.reviewers ?? []).find(
      (x) => !x.isContainer && x.vote === 0 && x.hasDeclined !== true && isPerson(who, x),
    );
    if (!r) continue;
    out.push({
      key: prKeyOf(pr.repository.id, pr.pullRequestId),
      pr,
      required: r.isRequired === true,
      yours: isPerson(user, pr.createdBy),
    });
  }
  const at = (m: WaitingMatch): number => Date.parse(m.pr.creationDate) || 0;
  return out.sort((a, b) => at(a) - at(b) || a.pr.pullRequestId - b.pr.pullRequestId);
}

/** "<author> · required", "<author>", "your PR" (and "your PR · required"). */
export function waitingLabel(m: { author: string; required: boolean; yours: boolean }): string {
  return `${m.yours ? "your PR" : m.author}${m.required ? " · required" : ""}`;
}

/** Thread reads for publication dates, at most this many per load (TEAM-6). */
export const PUBLICATION_READS = 20;

/**
 * When the PR last left draft: its last `IsDraftUpdate` thread (API-PR-4). Undefined when it has
 * none: it never was a draft (a draft has no such thread until published, API-PR-7).
 */
export function draftPublication(threads: readonly PullRequestThread[]): string | undefined {
  return threads
    .filter((t) => t.properties?.["CodeReviewThreadType"]?.$value === "IsDraftUpdate")
    .map((t) => t.publishedDate ?? t.lastUpdatedDate)
    .filter((d): d is string => d !== undefined)
    .sort((a, b) => a.localeCompare(b))
    .at(-1);
}

/** What was read of publications: a date, or null for "never was a draft"; and what failed. */
export interface PublicationMemory {
  known: ReadonlyMap<string, string | null>;
  failed: ReadonlySet<string>;
}

/** The PRs whose threads to read now: not read nor failed before, the oldest first, at most `limit`. */
export function planPublicationReads(
  wanted: readonly { key: string; creationDate: string }[],
  memory: PublicationMemory,
  limit = PUBLICATION_READS,
): string[] {
  const seen = new Set<string>();
  return wanted
    .filter((w) => {
      if (seen.has(w.key) || memory.known.has(w.key) || memory.failed.has(w.key)) return false;
      seen.add(w.key);
      return true;
    })
    .sort((a, b) => (Date.parse(a.creationDate) || 0) - (Date.parse(b.creationDate) || 0))
    .slice(0, limit)
    .map((w) => w.key);
}
