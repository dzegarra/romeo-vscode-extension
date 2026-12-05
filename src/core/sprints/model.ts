// Teams and sprints as the extension understands them (003).
import type { StateCategory } from "../answers";

export interface AreaValue {
  value: string;
  includeChildren: boolean;
}

/** A sprint of a team, with paths in the work item format (API-TEAM-8) and date-only days (API-TEAM-9). */
export interface Sprint {
  id: string;
  name: string;
  path: string;
  /** `YYYY-MM-DD`, or undefined when the sprint has no dates (API-TEAM-10). */
  start?: string;
  finish?: string;
  timeFrame?: "past" | "current" | "future";
}

export type SprintStatus =
  | { kind: "running"; daysLeft: number }
  | { kind: "ended"; ended: string; nextStart?: string }
  | { kind: "notStarted"; start: string }
  | { kind: "noDates" };

export type TeamProblem = "noSprints" | "noArea" | "noBacklogIteration";

export interface Team {
  id: string;
  name: string;
  member: boolean;
  /** The team field (`System.AreaPath` in the four processes, API-TEAM-6). */
  teamField: string;
  areas: AreaValue[];
  /** The team field value a new item of the team gets (API-TEAM-6). */
  defaultValue?: string | null;
  workingDays: string[];
  sprints: Sprint[];
  /** The sprint Azure DevOps calls current (API-TEAM-11), undefined when there is none. */
  current?: Sprint;
  problems: TeamProblem[];
}

/** One sprint and every followed team that selected it (003/FR-004). */
export interface SprintGroup {
  sprint: Sprint;
  teams: Team[];
}

/** Work items of a whole sprint (every assignee) per state category: the bar of its header (019). */
export interface SprintCounts {
  byCategory: Partial<Record<StateCategory, number>>;
  total: number;
}
