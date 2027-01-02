// What the person did with the suggestions of a release (043/FR-016, PLANNER-122, PLANNER-123): the ones dismissed
// ("not now", "wrong") and when one was applied. A dismissal holds while the signature is the same; the counts look
// back 30 days, like the change log. Pure.
import { LOG_DAYS } from "../changes";
import type { DismissVerdict, Suggestion, SuggestionLog, SuggestionStats } from "./types";

const OLDEST_MS = LOG_DAYS * 86_400_000;

type Card = Pick<Suggestion, "key" | "signature">;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isTime = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** The stored log; what is not well formed is left out. */
export function readLog(raw: unknown): SuggestionLog {
  const stored = isObject(raw) ? raw : {};
  const dismissed = Object.entries(
    isObject(stored["dismissed"]) ? stored["dismissed"] : {},
  ).flatMap(([key, value]) => {
    if (!isObject(value)) return [];
    const { signature, verdict, at } = value;
    return typeof signature === "string" &&
      (verdict === "notNow" || verdict === "wrong") &&
      isTime(at)
      ? [[key, { signature, verdict: verdict as DismissVerdict, at }] as const]
      : [];
  });
  const applied = Array.isArray(stored["applied"]) ? stored["applied"].filter(isTime) : [];
  return { dismissed: Object.fromEntries(dismissed), applied };
}

/** Applied times older than 30 days are dropped; a dismissal stays until its suggestion changes. */
export const pruneLog = (log: SuggestionLog, now: number): SuggestionLog => ({
  dismissed: log.dismissed,
  applied: log.applied.filter((at) => at >= now - OLDEST_MS),
});

/** The same key replaces an older verdict. */
export const dismiss = (
  log: SuggestionLog,
  { key, signature }: Card,
  verdict: DismissVerdict,
  now: number,
): SuggestionLog => ({
  ...log,
  dismissed: { ...log.dismissed, [key]: { signature, verdict, at: now } },
});

export const recordApplied = (log: SuggestionLog, now: number): SuggestionLog => ({
  ...log,
  applied: [...log.applied, now],
});

export const isDismissed = (log: SuggestionLog, { key, signature }: Card): boolean =>
  log.dismissed[key]?.signature === signature;

export function statsOf(log: SuggestionLog, now: number): SuggestionStats {
  const recent = Object.values(log.dismissed).filter((d) => d.at >= now - OLDEST_MS);
  return {
    applied: pruneLog(log, now).applied.length,
    notNow: recent.filter((d) => d.verdict === "notNow").length,
    wrong: recent.filter((d) => d.verdict === "wrong").length,
  };
}
