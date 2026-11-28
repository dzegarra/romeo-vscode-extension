import type { ActivityEvent, ActivityKind } from "../../detailsProtocol.ts";

/** Events shown before "Show all". */
export const FIRST_EVENTS = 5;

export type ActivityFilter = ActivityKind | "all";

export type ActivityRow = { type: "year"; year: number } | { type: "event"; event: ActivityEvent };

export interface ActivityRows {
  rows: ActivityRow[];
  /** Events of the chosen kind, shown or not. */
  total: number;
  /** Events the fold hides (0 when all are shown). */
  hidden: number;
}

/**
 * What the list draws: the chosen kind, the first five unless `showAll`, and a year mark before
 * an event whose year differs from the previous shown event (only when the events span years).
 * `events` are newest first and keep that order.
 */
export function activityRows(
  events: readonly ActivityEvent[],
  filter: ActivityFilter,
  showAll: boolean,
  spansYears: boolean,
): ActivityRows {
  const matching = filter === "all" ? events : events.filter((e) => e.group === filter);
  const shown = showAll ? matching : matching.slice(0, FIRST_EVENTS);
  const rows: ActivityRow[] = [];
  let year: number | undefined;
  for (const event of shown) {
    if (spansYears && year !== undefined && event.year !== year)
      rows.push({ type: "year", year: event.year });
    year = event.year;
    rows.push({ type: "event", event });
  }
  return {
    rows,
    total: matching.length,
    hidden: matching.length - shown.length,
  };
}
