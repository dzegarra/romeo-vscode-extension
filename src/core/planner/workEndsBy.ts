// "Work must end by" (043/FR-010): the setting `romeo-azdo.planner.workEndsBy`, a day per release keyed as the
// change log is (`releaseKey`). A value that is not a day is ignored. Pure.
import { dayToIso, parseDay, type Day } from "./dates";

const asObject = (raw: unknown): Record<string, unknown> =>
  typeof raw === "object" && raw !== null && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};

/** `YYYY-MM-DD` of a day that exists: `parseDay` rolls "2027-02-30" over to March. */
function dayOf(text: string): Day | undefined {
  const day = parseDay(text);
  return day !== undefined && dayToIso(day) === text ? day : undefined;
}

/** The release's day in the setting; undefined: none, or not a day. */
export function workEndDay(raw: unknown, key: string): Day | undefined {
  const value = asObject(raw)[key];
  return typeof value === "string" ? dayOf(value) : undefined;
}

/** The setting with the release's day set, or removed with none. */
export function withWorkEndDay(
  raw: unknown,
  key: string,
  day: Day | undefined,
): Record<string, unknown> {
  const { [key]: _old, ...rest } = asObject(raw);
  return day === undefined ? rest : { ...rest, [key]: dayToIso(day) };
}

/** What is wrong with the typed text; undefined: empty (clears) or a day within the release's range. */
export function workEndProblem(text: string, range: { start: Day; end: Day }): string | undefined {
  const value = text.trim();
  if (value === "") return undefined;
  const day = dayOf(value);
  if (day === undefined) return "Use YYYY-MM-DD, or leave empty to clear";
  return day < range.start || day > range.end
    ? `Use a day of the release, ${dayToIso(range.start)} to ${dayToIso(range.end)}`
    : undefined;
}
