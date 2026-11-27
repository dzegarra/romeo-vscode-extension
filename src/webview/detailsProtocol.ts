// The contract between the extension host and the details panel's page (012, contracts/messages.md
// and data-model.md, DetailsViewModel). Plain data only; the host validates every page message.

import type { TrackModel } from "./protocol.ts";

export type DetailsStatus = "loading" | "ready" | "unreadable" | "signedOut";

export interface TypeMarker {
  name: string;
  /** `#rrggbb`; absent: the theme's colour. */
  color?: string;
  icon?: string;
}

export interface HeaderModel {
  breadcrumb?: { id: number; type: TypeMarker; title: string };
  type: TypeMarker;
  id: number;
  title: string;
  badges: { label: string; value: string }[];
  tags: string[];
  sprint?: { name: string; current: boolean };
  assignee?: { name: string; avatar?: string };
  webUrl?: string;
  designLinks: { label: string; url: string }[];
}

export interface StateOption {
  name: string;
  category: string;
  color?: string;
  current: boolean;
  /** FR-019: the move asks for a confirmation. */
  confirm: boolean;
  tooltip: string;
}

export interface StateBarModel {
  states: StateOption[];
  /** The state being written. */
  writing?: string;
  /** Azure DevOps' message of the last refusal, or `conflict`'s own text. */
  refused?: string;
}

export interface RichTextModel {
  label: string;
  /** Sanitized (research R6); organization images are `data:` URIs once downloaded. */
  html: string;
}

export type DetailsActionName =
  | "createBranch"
  | "createPullRequest"
  | "publish"
  | "openPullRequest"
  | "checkout"
  | "deleteBranch";

export const DETAILS_ACTIONS: readonly DetailsActionName[] = [
  "createBranch",
  "createPullRequest",
  "publish",
  "openPullRequest",
  "checkout",
  "deleteBranch",
];

export interface ActionsModel {
  primary?: {
    action: Exclude<DetailsActionName, "checkout" | "deleteBranch">;
    prId?: number;
  };
  checkout?: { branch: string; menu: "deleteBranch"[] };
  more: ("reload" | "openWeb" | DetailsActionName)[];
}

export interface BranchRowModel {
  name: string;
  repository?: string;
  checkedOut?: boolean;
  ahead?: number;
  behind?: number;
}

export interface ChildRowModel {
  id: number;
  type: string;
  title: string;
  state: string;
  stateColor?: string;
  /** The state's category (`Proposed`…`Removed`) from the process: draws the ring. */
  category?: string;
  /** The type's colour (`#rrggbb`) and icon id from the process: draws the type tile. */
  typeColor?: string;
  typeIcon?: string;
  assignee?: string;
}

export interface ChildrenModel {
  mode: "tasks" | "children";
  rows: ChildRowModel[];
  canAddTask: boolean;
  /** When several task types can be created. */
  taskTypes: string[];
}

export type BeforeCompletionItem =
  | { kind: "predecessor"; id: number; title: string; assignee?: string }
  | { kind: "requiredField"; name: string }
  | { kind: "listedField"; name: string }
  | { kind: "listedTag"; name: string };

export interface DependencyRow {
  id: number;
  title: string;
  state: string;
  sprint?: string;
  /** FR-013. */
  risk: boolean;
}

export interface ActivityEvent {
  date: string;
  kind: string;
  text: string;
  who?: string;
  link?: string;
}

export interface ActivityModel {
  state: "notLoaded" | "loading" | "ready";
  events: ActivityEvent[];
  kinds: { kind: string; count: number }[];
  selectedKind?: string;
  showAll: boolean;
}

export interface DetailsViewModel {
  status: DetailsStatus;
  header?: HeaderModel;
  stateBar?: StateBarModel;
  richText: RichTextModel[];
  /** Listed items only. */
  track?: TrackModel;
  actions: ActionsModel;
  branches: BranchRowModel[];
  children: ChildrenModel;
  beforeCompletion: { items: BeforeCompletionItem[] };
  dependencies: { predecessors: DependencyRow[]; successors: DependencyRow[] };
  fields: { label: string; value: string }[];
  activity: ActivityModel;
  nav: {
    canGoBack: boolean;
    pinned: boolean;
    /** The id Back returns to. */ backTo?: number;
  };
  /** The id the panel shows, set by the panel set (known even when the item can't be read). */
  id?: number;
  /** The revision the page shows; `moveState` carries it back. */
  rev?: number;
}

/** Host → page. */
export type DetailsHostMessage = { type: "state"; model: DetailsViewModel };

/** Page → host. */
export type DetailsMessage =
  | { type: "ready" }
  | { type: "open"; id: number }
  | { type: "back" }
  | { type: "pin" }
  | { type: "unpin" }
  | { type: "moveState"; to: string; rev: number }
  | { type: "addTask"; title: string; taskType?: string }
  | { type: "action"; action: DetailsActionName }
  | { type: "openWeb"; id?: number }
  | { type: "openLink"; url: string }
  | { type: "reload" }
  | { type: "signIn" }
  | { type: "activityVisible" };

const MAX_TEXT = 1000;
const MAX_URL = 4000;

const isId = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0;
const isRev = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
const isText = (v: unknown, max = MAX_TEXT): v is string =>
  typeof v === "string" && v.trim() !== "" && v.length <= max;

/** The message as the contract defines it, or `undefined` for anything else. */
export function parseDetailsMessage(raw: unknown): DetailsMessage | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const o = raw as Record<string, unknown>;
  switch (o["type"]) {
    case "ready":
    case "back":
    case "pin":
    case "unpin":
    case "reload":
    case "signIn":
    case "activityVisible":
      return { type: o["type"] };
    case "open":
      return isId(o["id"]) ? { type: "open", id: o["id"] } : undefined;
    case "moveState":
      return isText(o["to"]) && isRev(o["rev"])
        ? { type: "moveState", to: o["to"], rev: o["rev"] }
        : undefined;
    case "addTask": {
      if (!isText(o["title"])) return undefined;
      if (o["taskType"] === undefined) return { type: "addTask", title: o["title"] };
      return isText(o["taskType"], 200)
        ? { type: "addTask", title: o["title"], taskType: o["taskType"] }
        : undefined;
    }
    case "action": {
      const a = DETAILS_ACTIONS.find((x) => x === o["action"]);
      return a ? { type: "action", action: a } : undefined;
    }
    case "openWeb":
      if (o["id"] === undefined) return { type: "openWeb" };
      return isId(o["id"]) ? { type: "openWeb", id: o["id"] } : undefined;
    case "openLink":
      return isText(o["url"], MAX_URL) ? { type: "openLink", url: o["url"] } : undefined;
    default:
      return undefined;
  }
}
