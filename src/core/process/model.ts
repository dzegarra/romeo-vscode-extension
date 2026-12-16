import type { StateCategory } from "../answers";

// The process as the extension understands it (002). Built from metadata only: no type,
// state or level name is written in the code (constitution I).

export type { StateCategory };
export type Classified = StateCategory | "Unknown";

export const STATE_CATEGORIES: readonly StateCategory[] = [
  "Proposed",
  "InProgress",
  "Resolved",
  "Completed",
  "Removed",
];

export interface StateInfo {
  name: string;
  category: StateCategory;
  color?: string;
  /** The color comes from the user's `romeo-azdo.states.colors` setting, not from Azure DevOps. */
  overridden?: true;
  /** The category comes from `romeo-azdo.states.categories`, not from Azure DevOps (039). */
  categoryOverridden?: true;
}

export interface WorkItemTypeInfo {
  name: string;
  referenceName?: string;
  color?: string;
  icon?: string;
  disabled: boolean;
  /** The process backlog behavior of the type (API-PROCX-2): its default one, else the first; none for Bug and the like. */
  behavior?: string;
  /** Visible states, in process order (API-PROC-9). Hidden states are left out (API-PROCX-7). */
  states: StateInfo[];
}

/** Per project. */
export interface ProcessModel {
  templateTypeId?: string;
  types: WorkItemTypeInfo[];
  /** `Microsoft.BugCategory` (FR-003). */
  bugTypes: string[];
  /** `Microsoft.HiddenCategory`: ignored by phase-one features (FR-008). */
  hiddenTypes: string[];
}

export type LevelKind = "portfolio" | "requirement" | "task";

export interface BacklogLevel {
  /** `Microsoft.*Category` or `Custom.<guid>` (API-PROCX-5). */
  id: string;
  name: string;
  rank: number;
  kind: LevelKind;
  types: string[];
  defaultType?: string;
  color?: string;
  hidden: boolean;
}

export type BugPlacement = "requirements" | "tasks" | "off";

export interface FieldRoles {
  effort?: string;
  order?: string;
  activity?: string;
  remainingWork?: string;
  team?: string;
}

/** Per team. */
export interface TeamBacklogModel {
  /** Portfolio levels by rank (highest first), then requirement, then task. */
  levels: BacklogLevel[];
  bugPlacement: BugPlacement;
  bugTypes: string[];
  fieldRoles: FieldRoles;
  /** Types on no level of this team and not hidden (FR-008, API-PROC-7). */
  otherTypes: string[];
}
