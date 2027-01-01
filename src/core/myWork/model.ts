import type { PersonKey } from "../avatars/descriptor";
import type { Relation } from "../links/model";
import type { Classified, LevelKind } from "../process/model";
import type { Sprint } from "../sprints/model";

// The sprint list (004): built by a pure function, drawn by the webview through its view model.

/** A work item as read with the batch (fields, and relations when expanded). */
export interface WorkItem {
  id: number;
  rev?: number;
  fields: Record<string, unknown>;
  relations?: Relation[];
}

export interface Person {
  id?: string;
  displayName: string;
  /** The sign-in name of the identity, when the answer has it. */
  uniqueName?: string;
  /** The photo key; absent when the identity read has no descriptor (016 FR-003). */
  personKey?: PersonKey;
}

export interface Crumb {
  id: number;
  type: string;
  title: string;
}

export interface TaskRow {
  id: number;
  title: string;
  type: string;
  state: string;
  category: Classified;
  assignee?: Person;
  mine: boolean;
  /** `System.Tags`, for the board filters (062/FR-003); absent: none. */
  tags?: string[];
  /** 1 under the card, 2 under a task-level item of the card (004 Edge Cases). */
  depth: 1 | 2;
  /** The pull requests linked to this row itself (018 FR-003); absent: none. */
  pullRequestRefs?: PullRequestRef[];
  /** The branches linked to this row itself (021 FR-014); absent: none. */
  branchRefs?: BranchRef[];
  /** For 025's notInSprintPlan rule: the row's own area and iteration. */
  areaPath?: string;
  iterationPath?: string;
}

export interface BoardMarker {
  area: string;
  teams: string[];
  sprint: string;
}

/** A branch linked to a work item (API-DEV-1). */
export interface BranchRef {
  repoId: string;
  branch: string;
}

/** A pull request linked to a work item (API-DEV-1). */
export interface PullRequestRef {
  repoId: string;
  id: number;
}

/** A linked item of the hover chain: only `id` when the read does not hold it. */
export interface DepItem {
  id: number;
  title?: string;
  type?: string;
  state?: string;
  category?: Classified;
  /** The item's `System.IterationPath` when the list holds the item (025: duplicates are compared by path). */
  iterationPath?: string;
  /** Absent for a held item: no sprint (or one this list does not know by path). */
  sprint?: { name: string; start?: string; finish?: string };
  /** The followed team that selected its sprint, by name (the team badge of the chain line). */
  team?: string;
}

export interface CardDeps {
  /** The item's own sprint. */
  sprint?: { name: string; start?: string; finish?: string };
  predecessors: DepItem[];
  successors: DepItem[];
}

export interface WorkItemCard {
  id: number;
  title: string;
  type: string;
  state: string;
  category: Classified;
  level: LevelKind | "other";
  assignee?: Person;
  /** `System.Rev` and who made the last change (`System.ChangedBy`): the "changed" dot (FR-017). */
  rev?: number;
  changedById?: string;
  /** Shown for context: one of my tasks is inside, the item is not mine (004/FR-004). */
  notAssignedToMe: boolean;
  order?: number;
  areaPath: string;
  iterationPath: string;
  breadcrumb: Crumb[];
  rows: TaskRow[];
  /** Children in the relations that could not be read (004/FR-005). */
  unreadableChildren: number;
  waitingFor: number[];
  /** The open predecessors with the title and state for the hover (FR-019): read at no request. */
  waitingOn: {
    id: number;
    title: string;
    state: string;
    category: Classified;
    assignee?: string;
  }[];
  /** Predecessors and successors as the batch read holds them, for the hover chain (018 FR-010): no request. */
  deps?: CardDeps;
  /** `System.Tags`, in the order the item has them (FR-018). */
  tags: string[];
  /** The value of the Effort role's field (002/FR-007), when the process has one and the item a value. */
  effort?: number;
  waitingUnknown: number;
  duplicateOf?: number;
  duplicates: number[];
  /** The duplicate links as the batch read holds the other items (021 FR-016): no request. */
  duplicateItems?: { of?: DepItem; by: DepItem[] };
  related: number[];
  devLinkCount: number;
  /** Branches linked to the item and to its task-level rows (010, FR-019), by repository and name. */
  branchRefs: BranchRef[];
  /** Pull requests linked to the item and to its task-level rows (010, FR-019), by repository and id. */
  pullRequestRefs: PullRequestRef[];
  /** Those linked to the item itself, not to its task rows (025: "linked to the item" rules). */
  ownBranchRefs?: BranchRef[];
  ownPullRequestRefs?: PullRequestRef[];
  /** The fields of the batch read, for the card's setting-named fields (018 FR-012); never named in code. */
  fields?: Readonly<Record<string, unknown>>;
}

export interface CardList {
  open: WorkItemCard[];
  /** Completed and Removed, folded at the end (004/FR-007). */
  closed: WorkItemCard[];
}

export interface MyWorkGroup {
  sprint: Sprint;
  teams: { id: string; name: string }[];
  cards: CardList;
  /** On no backlog level of the item's team: other types, bugs of an `off` team, portfolio items. */
  other: CardList;
}

export interface MyWorkList {
  groups: MyWorkGroup[];
}
