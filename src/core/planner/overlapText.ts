// The words of the sprint overlap notice (046): day ranges and the title. Pure (constitution I).
import type { Day } from "./dates";
import type { SprintOverlap } from "./cadences";
import type { NestedSelection } from "./release";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const EN_DASH = "–";

function parts(day: Day): { d: number; m: number } {
  const date = new Date(day * 86_400_000);
  return { d: date.getUTCDate(), m: date.getUTCMonth() };
}

/** "2 Mar", "2–13 Mar" (one month), "25 Mar–7 Apr" (two months). */
export function formatDayRange(from: Day, to: Day): string {
  const a = parts(from);
  const b = parts(to);
  if (to <= from) return `${String(a.d)} ${MONTHS[a.m]}`;
  if (a.m === b.m) return `${String(a.d)}${EN_DASH}${String(b.d)} ${MONTHS[b.m]}`;
  return `${String(a.d)} ${MONTHS[a.m]}${EN_DASH}${String(b.d)} ${MONTHS[b.m]}`;
}

/** The title of the notice: one overlap in one team names it; else the counts. */
export function overlapTitle(overlaps: readonly SprintOverlap[]): string {
  const teams = [...new Set(overlaps.map((o) => o.team))];
  const [first] = teams;
  if (overlaps.length === 1 && first !== undefined) return `Iteration overlap in ${first}`;
  if (teams.length === 1 && first !== undefined)
    return `${String(overlaps.length)} iteration overlaps in ${first}`;
  return `${String(overlaps.length)} iteration overlaps in ${String(teams.length)} teams`;
}

/** The sentence form is used when no path of the overlap is longer than this. */
export const SENTENCE_MAX = 40;

export const isShortOverlap = (o: SprintOverlap): boolean =>
  [o.kept, ...o.others].every((p) => p.length <= SENTENCE_MAX);

/** The title of the nested-selection error (050): the team when one, else the count of teams. */
export function nestedTitle(nested: readonly NestedSelection[]): string {
  const teams = [...new Set(nested.map((n) => n.team))];
  const [first] = teams;
  if (teams.length === 1 && first !== undefined) return `Nested iterations in ${first}`;
  return `Nested iterations in ${String(teams.length)} teams`;
}

/** A nested pair reads as a sentence when neither path is longer than `SENTENCE_MAX`. */
export const isShortNested = (n: NestedSelection): boolean =>
  n.outer.length <= SENTENCE_MAX && n.inner.length <= SENTENCE_MAX;
