// The cautions of a PR card (025 FR-006, ported from the old project's pullRequestCautions and
// sizeCaution, MYPR-CAUTION-1, 2): its age and its file count highlighted, the rule in the tooltip.
// Never a warning: nothing blocks the PR. Pure, no vscode import.

import { workingMsBetween } from "../reviews/waiting";

export interface Caution {
  kind: "age" | "size";
  text: string;
}

const MS_PER_DAY = 24 * 60 * 60_000;

/** More files than the team allows (`max` 0 or undefined: unchecked); undefined within the limit or not counted. */
export function sizeCaution(
  size: { files: number; capped: boolean } | undefined,
  max: number | undefined,
): Caution | undefined {
  if (!max || !size || size.files <= max) return undefined;
  return {
    kind: "size",
    text: `${size.files}${size.capped ? "+" : ""} files · team rule: keep PRs small, at most ${max}`,
  };
}

/** Open for more working days than allowed (`max` 0 or undefined: unchecked). */
export function ageCaution(
  publishedAt: string | undefined,
  now: number,
  workingDays: readonly string[],
  max: number | undefined,
): Caution | undefined {
  const since = publishedAt === undefined ? NaN : Date.parse(publishedAt);
  if (!max || Number.isNaN(since)) return undefined;
  const days = Math.floor(workingMsBetween(since, now, workingDays) / MS_PER_DAY);
  if (days <= max) return undefined;
  return {
    kind: "age",
    text: `Published ${days} working days ago · team rule: keep PRs short-lived, at most ${max}`,
  };
}

export interface CautionInput {
  status: "active" | "completed" | "abandoned";
  isDraft: boolean;
  /** The age counts for the user's own published PR only. */
  mine: boolean;
  publishedAt?: string;
  size?: { files: number; capped: boolean };
  now: number;
  workingDays: readonly string[];
  maxOpenDays: number;
  maxFilesChanged: number;
}

/** The cautions of an active PR: the age (the user's published one), the size (any active one, drafts too). */
export function prCautions(i: CautionInput): Caution[] {
  if (i.status !== "active") return [];
  const age =
    i.mine && !i.isDraft
      ? ageCaution(i.publishedAt, i.now, i.workingDays, i.maxOpenDays)
      : undefined;
  const size = sizeCaution(i.size, i.maxFilesChanged);
  return [...(age ? [age] : []), ...(size ? [size] : [])];
}
