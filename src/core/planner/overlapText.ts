// The words of the sprint overlap notice (046): day ranges and the title. Pure (constitution I).
import type { Day } from "./dates";
import type { SprintOverlap } from "./cadences";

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
