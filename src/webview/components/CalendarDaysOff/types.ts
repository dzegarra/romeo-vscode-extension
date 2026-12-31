import type { CalendarDifference } from "../../../core/calendar/compare.ts";
import type { Day } from "../../../core/planner/dates.ts";

/** What the user's own row and its list show while a calendar is connected (061/FR-008–FR-010). */
export interface CalendarDaysOffData {
  /** `toAdd` ranges are marked and listed; `onlyInAzureDevOps` ones are a quiet line. */
  differences: readonly CalendarDifference[];
  /** The ignored days still to come, `YYYY-MM-DD`. */
  ignored: readonly string[];
  /** The calendar could not be read: the day of the last read; `tooOld`: over 7 days ago, nothing to add shows. */
  notRead?: { since: string; tooOld?: boolean };
  /** An Add was not written: the days off changed in Azure DevOps meanwhile. */
  conflict?: boolean;
  onAdd: (difference: CalendarDifference) => void;
  onIgnore: (days: string[]) => void;
  onRestore: (days: string[]) => void;
  onRetry: () => void;
  onConnectAgain: () => void;
  /** The range (its `start`) whose confirmation is open at first (stories). */
  initialConfirm?: string;
}

/** A team sprint Add can write to, for the confirmation's lines; `end` is exclusive. */
export interface CalendarSprint {
  teamId: string;
  sprintId: string;
  team: string;
  name: string;
  start: Day;
  end: Day;
}

/** The ranges that are marked on the row and offered in the list. */
export const toAdd = (data: CalendarDaysOffData): CalendarDifference[] =>
  data.notRead?.tooOld ? [] : data.differences.filter((d) => d.kind === "toAdd");
