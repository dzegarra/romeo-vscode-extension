// When the PR readers ask Azure DevOps again for what they already hold (the request budget).
// Ported from the old project's pullRequestRefresh.ts; pure, no "vscode" import.

const MS_PER_MINUTE = 60 * 1000;
/** Longest time a held part of a PR is kept without being asked again (FR-003, FR-004). */
export const PULL_REQUEST_CACHE_TTL_MS = 10 * MS_PER_MINUTE;

/** The completed PRs are read again only when they can have changed (old MYPR-LIST-8). */
export function shouldReadCompleted(input: {
  /** Undefined: never read. */
  readAt: number | undefined;
  previousActiveIds: readonly number[];
  activeIds: readonly number[];
  now: number;
  /** Defaults to PULL_REQUEST_CACHE_TTL_MS. */
  ttlMs?: number;
}): boolean {
  const { readAt, previousActiveIds, activeIds, now, ttlMs = PULL_REQUEST_CACHE_TTL_MS } = input;
  if (readAt === undefined || now - readAt >= ttlMs) return true;
  const active = new Set(activeIds);
  return previousActiveIds.some((id) => !active.has(id));
}

/** A part of a PR read before, with the key it was read for. */
export interface CachedPart<T> {
  value: T;
  key: string;
  readAt: number;
}

/** Whether a held part can be shown as it is: same key, and younger than `ttlMs`. */
export function isFresh(
  part: CachedPart<unknown> | undefined,
  key: string,
  now: number,
  ttlMs: number,
): boolean {
  return !!part && part.key === key && now - part.readAt < ttlMs;
}

/** What the policy evaluations of a PR follow: a push, a vote, a resolved comment, a link. */
export interface PolicyInputs {
  /** Head of the PR's branch at its last push. */
  sourceCommit?: string;
  /** Head of the target branch at the last merge check: a build policy expires when it moves. */
  targetCommit?: string;
  isDraft: boolean;
  mergeStatus?: string;
  /** Id of who set auto-complete. */
  autoCompleteBy?: string;
  reviewers: readonly { id?: string; vote: number; isRequired?: boolean }[];
  /** Undefined when the threads are not read: its slot stays unknown. */
  unresolvedThreads?: number;
  /** Undefined when the links are not known: its slot stays unknown. */
  workItemIds?: readonly number[];
}

const byText = (a: string, b: string) => a.localeCompare(b);

/** The key of a PR's policy evaluations: they are asked again when it changes. Order-free. */
export function policyKey(inputs: PolicyInputs): string {
  return JSON.stringify([
    inputs.sourceCommit ?? "",
    inputs.targetCommit ?? "",
    inputs.isDraft,
    inputs.mergeStatus ?? "",
    inputs.autoCompleteBy ?? "",
    inputs.reviewers
      .map((r) => `${r.id ?? ""}:${String(r.vote)}:${r.isRequired ? "r" : "o"}`)
      .sort(byText),
    inputs.unresolvedThreads ?? null,
    inputs.workItemIds ? [...inputs.workItemIds].sort((a, b) => a - b) : null,
  ]);
}

const PENDING = new Set(["queued", "running"]);

/**
 * No enabled evaluation is queued or running (a build policy turns green a few seconds after its
 * run, so a pending one is asked at every check). Disabled ones do not count, nor an expired build
 * (queued until someone queues it again: nothing moves on its own).
 */
export function policiesSettled(
  evaluations: readonly {
    status: string;
    configuration: { isEnabled: boolean };
    context?: { isExpired?: boolean };
  }[],
): boolean {
  return !evaluations.some(
    (e) => e.configuration.isEnabled && PENDING.has(e.status) && e.context?.isExpired !== true,
  );
}
