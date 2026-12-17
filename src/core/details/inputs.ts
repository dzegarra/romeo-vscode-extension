import type { PersonKey } from "../avatars/descriptor";
import type { Known } from "../sidebar/inputs";
import type { BranchFacts, PullRequestFacts, ReviewFacts } from "../sidebar/inputs";
import type { Relation } from "../links/model";
import type { WorkItem, WorkItemCard } from "../myWork/model";
import type { ProcessModel, TeamBacklogModel } from "../process/model";
import type { Sprint } from "../sprints/model";
import type { TypeForm } from "./form";

// Plain data the details panel's store gathers (012, data-model.md, DetailsInputs). No `vscode`,
// no `src/azdo` (docs/architecture.md).

export type ConfirmStateMove = "never" | "completedOrRemoved" | "always";

/** The `romeo-azdo.details.*` settings after checking (contracts/settings.md). */
export interface DetailsSettings {
  /** Lower case, no leading `www.`; a host matches itself and its subdomains (FR-003). */
  designLinkHosts: string[];
  /** Field reference names the user lists as "in the way" (FR-012 b). */
  beforeCompletionFields: string[];
  beforeCompletionTags: string[];
  confirmStateMove: ConfirmStateMove;
}

export const DEFAULT_DETAILS_SETTINGS: DetailsSettings = {
  designLinkHosts: ["figma.com"],
  beforeCompletionFields: [],
  beforeCompletionTags: [],
  confirmStateMove: "completedOrRemoved",
};

/** A linked item as read in one batch (parent, children, 005 links). Unreadable ids are omitted. */
export interface LinkedItem {
  id: number;
  rev?: number;
  type: string;
  state: string;
  title: string;
  assignee?: { id?: string; displayName: string; personKey?: PersonKey };
  iterationPath?: string;
  parent?: number;
  /** Read with relations (013, R6); absent: not loaded. */
  relations?: Relation[];
}

/** A field of the item's type: name, kind (`html`…), required per state where readable (R3). */
export interface FieldMeta {
  referenceName: string;
  name: string;
  type: string;
  /** States in which the field is required; absent: not known. */
  requiredInStates?: string[];
}

/** A process rule of the item's type (API-PROCX-20), as read; only what research R3 needs. */
export interface TypeRule {
  conditions: {
    conditionType: string;
    field?: string;
    value?: string | null;
  }[];
  actions: {
    actionType: string;
    targetField?: string;
    value?: string | null;
  }[];
  isDisabled?: boolean;
}

/** What makes a field required to complete the item (FR-012 a, research R3). */
export interface TypeRequirements {
  /** Reference names of the type's fields with `alwaysRequired` (`$expand=all`). */
  alwaysRequired: string[];
  /** Every field reference name the type has: a listed field it lacks is ignored (FR-012 b). */
  typeFields: string[];
  /** The type's process rules; absent: they could not be read (only `alwaysRequired` counts). */
  rules?: TypeRule[];
}

/** A PR linked to the item, with what the activity reads of it (research R10); a part that could not be read is absent. */
export interface ActivityPullRequest {
  /** The PR answer (API-PR-1 shape: pullRequestId, status, createdBy, creationDate, closedDate, targetRefName, sourceRefName…). */
  pr: Record<string, unknown>;
  /** API-PR-5: `value` of the iterations answer. */
  iterations?: Record<string, unknown>[];
  /** API-PR-4: `value` of the threads answer. */
  threads?: Record<string, unknown>[];
  /** API-BLD-2: `value` of the PR builds answer. */
  builds?: Record<string, unknown>[];
}

/** What the activity section reads once scrolled into view (research R4, R10). */
export interface ActivityInputs {
  /** `loading`: the reads are in flight. */
  state: "loading" | "ready";
  /** API-WI-6 `value`, every page. */
  updates: Record<string, unknown>[];
  /** Unreadable PRs are left out (scenario 5). */
  pullRequests: ActivityPullRequest[];
}

export type PendingWrite = { kind: "state"; to: string } | { kind: "addTask"; title: string };

export type DetailsError = { kind: "conflict" } | { kind: "refused"; message: string; to?: string };

export interface DetailsInputs {
  /** Absent: the item could not be read (or the connection is signed out). */
  item?: WorkItem & { project: string; type: string; state: string };
  /** The connection is signed out: the panel says so. */
  signedOut?: boolean;
  linked: LinkedItem[];
  /** The parents above the item's own parent, as far as they could be read (FR-002); `linked` has the parent. */
  ancestors?: LinkedItem[];
  /** The Details tab of the item's type form (FR-006); absent: it could not be read (plain list). */
  form?: TypeForm;
  /** The moment the page is built for (epoch ms): dates are relative to it (FR-021). */
  now: number;
  process?: ProcessModel;
  /** `romeo-azdo.resolvedCountsAsDone`: a Resolved item counts as Completed. Off when absent. */
  resolvedCountsAsDone?: boolean;
  team?: TeamBacklogModel;
  sprints: Sprint[];
  /** The listed card (004), when the item is listed. */
  card?: WorkItemCard;
  /** 025: the team rule alerts of the item, from the sidebar's list; absent: none or the rules are off. */
  alerts?: readonly { message: string }[];
  /** 054: the snoozed team rule alerts of the item, soonest end first, with "until 15:30"; absent: none. */
  snoozed?: readonly { message: string; until: string }[];
  branchFacts?: BranchFacts;
  prFacts?: PullRequestFacts;
  reviewFacts?: ReviewFacts;
  /** Field reference names shown on cards for the item's type (API-BOARD-9); unknown: none. */
  cardSettings?: Known<string[]>;
  fieldMeta: FieldMeta[];
  /** The type's required fields and rules (R3); absent: not read yet or refused. */
  requirements?: TypeRequirements;
  settings: DetailsSettings;
  /** Only once the activity section scrolled into view. */
  activity?: ActivityInputs;
  pending?: PendingWrite;
  error?: DetailsError;
  /** Tasks mode: a task's state move in flight (task id → state) and its last refusal (task id → message). */
  taskPending?: Record<number, string>;
  taskRefused?: Record<number, string>;
  /** The last Add task refusal (FR-014). */
  addRefused?: { title: string; message: string };
  /** The signed-in user: "You" in the activity (001). */
  me?: { id?: string; uniqueName?: string; displayName?: string };
  /** Organization images downloaded so far: source URL (as in the html) to `data:` URI (R6). */
  images?: Record<string, string>;
  /** The host's navigation flags. */
  nav?: { canGoBack: boolean; pinned: boolean };
}
