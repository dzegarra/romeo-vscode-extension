// The model of the project-structure panel (049): tree rows × team columns, with marks and hints.
// Pure data; the functions that build it are in this folder, the reads are in `store/structureStore.ts`.

export type MarkKind =
  | "selected"
  | "current"
  | "backlog"
  | "default"
  | "ownsWithChildren"
  | "ownsOnly"
  | "inherited";

export type Hint = { kind: "noTeam" } | { kind: "shared"; teams: number };

export interface TeamColumn {
  id: string;
  name: string;
  yours: boolean;
  status: "ok" | "notSetUp" | "unreadable";
  reason?: string;
  backlogIteration?: string;
  defaultIteration?: string;
  defaultMacro?: string;
  defaultArea?: string;
}

export interface TreeRow {
  /** The path key of paths.ts: names joined, never the node's own `path`. */
  key: string;
  name: string;
  depth: number;
  hasChildren: boolean;
  start?: string;
  finish?: string;
  /** Iterations only. */
  past?: boolean;
  /** Team id → marks of that team on this row. */
  marks: Record<string, MarkKind[]>;
  hint?: Hint;
}

export type SectionState = "loading" | "ready" | "error";

export interface StructureModel {
  project: string;
  teams: TeamColumn[];
  iterations: {
    state: SectionState;
    rows: TreeRow[];
    /** Team id → sprint names the team selected that the tree does not have. */
    unknownSprints: Record<string, string[]>;
  };
  areas: { state: SectionState; rows: TreeRow[]; teamFieldIsArea: boolean };
}
