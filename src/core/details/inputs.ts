import type { Known } from "../sidebar/inputs";
import type { BranchFacts, PullRequestFacts, ReviewFacts } from "../sidebar/inputs";
import type { WorkItem, WorkItemCard } from "../myWork/model";
import type { ProcessModel, TeamBacklogModel } from "../process/model";
import type { Sprint } from "../sprints/model";
import type { TypeForm } from "./form";

// Plain data the details panel's store gathers (012, data-model.md, DetailsInputs). No `vscode`,
// no `src/azdo` (docs/architecture.md).

export type ConfirmStateMove = "never" | "completedOrRemoved" | "always";

/** The `ado.details.*` settings after checking (contracts/settings.md). */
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
  assignee?: { id?: string; displayName: string };
  iterationPath?: string;
  parent?: number;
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

/** The update events of the activity section, as the store found them (API-WI-6 and others). */
export interface ActivityInputs {
  events: {
    date: string;
    kind: string;
    text: string;
    who?: string;
    link?: string;
  }[];
}

export type PendingWrite = { kind: "state"; to: string } | { kind: "addTask" };

export type DetailsError = { kind: "conflict" } | { kind: "refused"; message: string };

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
  team?: TeamBacklogModel;
  sprints: Sprint[];
  /** The listed card (004), when the item is listed. */
  card?: WorkItemCard;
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
  /** Organization images downloaded so far: source URL (as in the html) to `data:` URI (R6). */
  images?: Record<string, string>;
  /** The host's navigation flags. */
  nav?: { canGoBack: boolean; pinned: boolean };
}
