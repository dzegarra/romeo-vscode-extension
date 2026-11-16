import type { WorkItemCard } from "../myWork/model";
import type { ProcessModel } from "../process/model";
import type { BranchRef, PullRequestFact } from "../sidebar/inputs";
import type { Sprint } from "../sprints/model";

// Plain data of the status bar item of the current branch (011, data-model.md and
// contracts/status-bar.md). No `vscode`, no `src/azdo` (docs/architecture.md).

export type StatusBarLabel = "id" | "idAndTitle";

/** Why an item belongs to the branch (tooltip of story 3). */
export type BranchItemVia = "link" | "name" | "pr";

/** One work item shown for the branch. */
export interface BranchItem {
  id: number;
  title: string;
  state: string;
  /** `System.WorkItemType`; shown in the tooltip only. */
  typeName: string;
  /** A codicon name (`icons.ts`), `issues` when the type's icon id is unknown. */
  icon: string;
  /** `#rrggbb`; absent: the theme's colour. */
  color?: string;
  assignee?: { id?: string; displayName: string };
  mine: boolean;
  iterationPath: string;
  /** `System.Parent`, remote items only (FR-005). */
  parentId?: number;
  taskLevel: boolean;
  /** Its id is the number in the branch name (tie-break, FR-004). */
  named: boolean;
  /** A card of the sidebar: decides the click (R7). */
  listed: boolean;
  via: BranchItemVia;
}

/** Where an item's iteration stands against the teams' sprints (research R4). */
export type Distance =
  | { kind: "current" }
  | { kind: "future"; days: number }
  | { kind: "past"; days: number }
  | { kind: "none" };

export type BranchItemWithDistance = BranchItem & { distance: Distance };

export interface TooltipItem {
  id: number;
  typeName: string;
  title: string;
  state: string;
  assignee?: string;
  distance: string;
}

export interface StatusBarEntry {
  /** Ordered (FR-004), all of them, for the pick list. */
  items: BranchItemWithDistance[];
  /** `min(items.length, maxItems)` (FR-006). */
  shown: number;
  text: string;
  /** "Items of branch <branch>: #12, #13". */
  accessibilityLabel: string;
  color?: string;
  tooltip: { lines: TooltipItem[]; branch?: string };
  owner?: string;
  branch: string;
}

/** An item read for a colleague's branch (story 3), before it becomes a `BranchItem`. */
export interface RemoteItem {
  id: number;
  title: string;
  state: string;
  type: string;
  assignee?: { id?: string; displayName: string };
  iterationPath: string;
  parentId?: number;
  /** Linked to the branch's active pull request. */
  inPr: boolean;
  /** Branch links of the item's relations (API-DEV-1, `ArtifactLink`), as `repoId/branch`. */
  branchLinks: string[];
}

export interface StatusBarInputs {
  /** 007's current branch; null: detached HEAD, no repository. */
  branch: BranchRef | null;
  /** 004's cards; undefined: the list is not `ready` (FR-012). */
  cards: WorkItemCard[] | undefined;
  prs: PullRequestFact[];
  process: ProcessModel;
  taskTypes: string[];
  sprints: Sprint[];
  remote?: { items: RemoteItem[]; creator?: string };
  creatorOf?: string;
  meId: string;
  /** `YYYY-MM-DD`, local. */
  today: string;
  settings: { label: StatusBarLabel; maxItems: number };
  /** False: the connection is unknown (FR-012). */
  connected: boolean;
}
