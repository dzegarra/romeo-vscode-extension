// A move that lands in projected sprints needs them created first (040/FR-015). Only a projected sprint that
// says its cadence can be created; one without it is refused as before. Pure.
import type { Day } from "./dates";
import type { TeamSprint } from "./release";

export interface SprintNeeds {
  /** `Cadence.key`. */
  cadence: string;
  /** The starts of the projected sprints the move lands in, earliest first, each once. */
  starts: Day[];
}

export const notCreated = (name: string): string => `${name} is not created yet.`;

export const SEVERAL_CADENCES =
  "These cards need new sprints in more than one cadence: move the cards of one cadence at a time.";

/** What to create for a move that lands in these sprints; "several": more than one cadence (refused). */
export function needsOf(landing: readonly TeamSprint[]): SprintNeeds | "several" | undefined {
  const projected = landing.flatMap((s) => (s.projected && s.cadence ? [s.cadence] : []));
  const [first] = projected;
  if (!first) return undefined;
  if (projected.some((p) => p.key !== first.key)) return "several";
  const starts = [...new Set(projected.map((p) => p.start))].sort((a, b) => a - b);
  return { cadence: first.key, starts };
}
