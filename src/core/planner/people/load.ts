// Loads and meters (035/FR-004, FR-007, FR-008). Pure: the caller picks the items of the sprint.
import type { Classified } from "../../process/model";

/** A Task (Task hours: its Remaining Work) or a PBI (PBI estimates: its estimate). */
export interface LoadItem {
  id: number;
  /** Person key (identity id, else sign-in name); none: unassigned. */
  assignee?: string;
  /** The Task's Activity; null or none: the unassigned activity. */
  activity?: string | null;
  /** Remaining Work or estimate; none: not estimated. */
  amount?: number;
  category: Classified;
}

export interface Meter {
  done: number;
  inProgress: number;
  notStarted: number;
  capacity?: number;
  over: boolean;
  notEstimated: number;
  /** The label after the numbers: the short form of the time unit, or of the estimate unit with PBI estimates. */
  unit: string;
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

/** The meter of a set of items against a capacity. Removed items do not count; "over" looks at the total, done included. */
export function meterOf(
  items: readonly LoadItem[],
  capacity: number | undefined,
  unit: string,
): Meter {
  let done = 0;
  let inProgress = 0;
  let notStarted = 0;
  let notEstimated = 0;
  for (const item of items) {
    if (item.category === "Removed") continue;
    if (item.amount === undefined) {
      notEstimated++;
      continue;
    }
    if (item.category === "Completed") done += item.amount;
    else if (item.category === "InProgress" || item.category === "Resolved")
      inProgress += item.amount;
    else notStarted += item.amount;
  }
  done = round1(done);
  inProgress = round1(inProgress);
  notStarted = round1(notStarted);
  return {
    done,
    inProgress,
    notStarted,
    ...(capacity === undefined ? {} : { capacity: round1(capacity) }),
    over: capacity !== undefined && done + inProgress + notStarted > round1(capacity),
    notEstimated,
    unit,
  };
}

/** Items assigned to a person: Tasks (Task hours) or PBIs (PBI estimates), the activity not mattering. */
export const itemsOf = (items: readonly LoadItem[], person: string): LoadItem[] =>
  items.filter((i) => i.assignee === person);

/** The activity of an item as a key: "" for the unassigned activity. */
const activityKey = (item: LoadItem): string => item.activity ?? "";

/** A person's items in one activity (the "check each person's activities" option). */
export const itemsOfPersonIn = (
  items: readonly LoadItem[],
  person: string,
  activity: string,
): LoadItem[] => items.filter((i) => i.assignee === person && activityKey(i) === activity);

/** The Remaining Work of the open and done Tasks of an activity, assigned or not (never the unassigned activity). */
export const itemsInActivity = (items: readonly LoadItem[], activity: string): LoadItem[] =>
  activity === "" ? [] : items.filter((i) => activityKey(i) === activity);

export interface ActivityNeed {
  activity: string;
  /** Remaining Work of the Tasks of the activity. */
  need: number;
  /** Hours of the people with capacity in it. */
  hours: number;
  short: boolean;
  /** How many hours short (0 when not short). */
  missing: number;
}

/** Task hours, per activity: what the Tasks need against the hours of the team. Activity bars and the drawer's rows. */
export function activityNeeds(
  tasks: readonly LoadItem[],
  hoursByActivity: Readonly<Record<string, number>>,
): ActivityNeed[] {
  const names = new Set(Object.keys(hoursByActivity).filter((a) => a !== ""));
  for (const t of tasks) if (activityKey(t) !== "") names.add(activityKey(t));
  return [...names].map((activity) => {
    const need = round1(
      itemsInActivity(tasks, activity)
        .filter((t) => t.category !== "Removed")
        .reduce((s, t) => s + (t.amount ?? 0), 0),
    );
    const hours = round1(hoursByActivity[activity] ?? 0);
    const missing = round1(Math.max(0, need - hours));
    return { activity, need, hours, short: need > hours, missing };
  });
}
