// The contract between the extension host and the details panel's page (012, contracts/messages.md
// and data-model.md, DetailsViewModel). Plain data only; the host validates every page message.

import {
  parseAvatarsWanted,
  type AvatarsHostMessage,
  type AvatarsWantedMessage,
} from "./avatarMessages.ts";
import type { PersonKey } from "../core/avatars/descriptor.ts";
import type { MenuLevel } from "../core/menu/target.ts";
import type { MenuFlagsHostMessage } from "./menuFlagsMessage.ts";
import type { PageMeasureMessage, PageModelMessage } from "./protocol.ts";
import type { Category, StateInfo } from "./components/types.ts";

export type DetailsStatus = "loading" | "ready" | "unreadable" | "signedOut";

export interface TypeMarker {
  name: string;
  /** `#rrggbb`; absent: the theme's colour. */
  color?: string;
  icon?: string;
}

/** An area or an iteration: its last path segment, and the full path for a tooltip. */
export interface PlaceModel {
  name: string;
  path: string;
}

export interface HeaderModel {
  /** Every ancestor, the top one first; empty: no parent, or none could be read (FR-002). */
  breadcrumb: { id: number; type: TypeMarker; title: string }[];
  /** The level the right-click menu keys on (017), from the team's backlog. */
  menuLevel?: MenuLevel;
  type: TypeMarker;
  id: number;
  title: string;
  badges: { label: string; value: string }[];
  tags: string[];
  area?: PlaceModel;
  /** `current`: it is 003's current sprint. */
  iteration?: PlaceModel & { current: boolean };
  assignee?: { name: string; personKey?: PersonKey };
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
  /** The state the refused move was heading to, when known. */
  refusedTo?: string;
  /** The write met a newer revision (412); the page offers Reload. */
  conflict?: boolean;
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
  | "deleteBranch"
  | "newBranch";

export const DETAILS_ACTIONS: readonly DetailsActionName[] = [
  "createBranch",
  "createPullRequest",
  "publish",
  "openPullRequest",
  "checkout",
  "deleteBranch",
  "newBranch",
];

export interface ActionsModel {
  primary?: {
    action: Exclude<DetailsActionName, "checkout" | "deleteBranch">;
    prId?: number;
  };
  /** `primary`: Checkout is the highlighted next step (the branch is not checked out here, no PR).
   * `worktree`: another worktree has the branch, so the button reads Open worktree (026). */
  checkout?: { branch: string; menu: "deleteBranch"[]; primary?: true; worktree?: true };
  more: ("reload" | "openWeb" | DetailsActionName)[];
}

export interface BranchRowModel {
  name: string;
  repository?: string;
  checkedOut?: boolean;
  ahead?: number;
  behind?: number;
  repoId?: string;
  deleted?: true;
  pullRequests?: { id: number; isDraft: boolean; status: string }[];
  canCreatePullRequest?: true;
  creating?: true;
}

export interface BranchesModel {
  rows: BranchRowModel[];
  canNewBranch: boolean;
}

export interface ChildRowModel {
  id: number;
  type: string;
  /** The level the right-click menu keys on (017), from the team's backlog. */
  menuLevel?: MenuLevel;
  title: string;
  state: string;
  stateColor?: string;
  /** The state's category (`Proposed`…`Removed`) from the process: draws the ring. */
  category?: string;
  /** The type's colour (`#rrggbb`) and icon id from the process: draws the type tile. */
  typeColor?: string;
  typeIcon?: string;
  assignee?: string;
  /** The assignee's photo key (016). */
  personKey?: PersonKey;
  /** Tasks mode: the revision `moveState` carries back. */
  rev?: number;
  /** Tasks mode: the task type's states in process order, with FR-019's `confirm` (the state badge's menu). */
  states?: StateOption[];
  /** Tasks mode: the state being written. */
  writing?: string;
  /** Tasks mode: Azure DevOps' message of the last refused move. */
  refused?: string;
  /** The branches linked to the task, and its pull requests (013). */
  branches?: string[];
  pullRequests?: { id: number; title?: string }[];
}

export interface ChildrenModel {
  mode: "tasks" | "children";
  rows: ChildRowModel[];
  canAddTask: boolean;
  /** When several task types can be created. */
  taskTypes: string[];
  /** The type marker of the task level's (first) type, for the Add task row. */
  taskType?: TypeMarker;
  /** The title of the task being added. */
  adding?: string;
  /** The last Add task refusal: its title (Try again) and Azure DevOps' message. */
  addRefused?: { title: string; message: string };
}

export type BeforeCompletionItem =
  | {
      kind: "predecessor";
      id: number;
      title: string;
      assignee?: string;
      personKey?: PersonKey;
      /** Draws the ring; absent when the state is not known. */
      state?: StateInfo;
    }
  /** 025: a team rule the item breaks; listed first. */
  | { kind: "alert"; message: string }
  /** 054: a snoozed team rule alert, muted after every other row; `until` reads "until 15:30". */
  | { kind: "snoozedAlert"; message: string; until: string }
  | { kind: "requiredField"; name: string }
  | { kind: "listedField"; name: string }
  | { kind: "listedTag"; name: string };

export interface DependencyRow {
  id: number;
  title: string;
  /** The item's type, for its badge; without it the badge shows a neutral dot. */
  type?: TypeMarker;
  /** The type's name for the right-click menu (017); `type` is only the badge's look. */
  typeName?: string;
  /** The level the right-click menu keys on (017), from the team's backlog. */
  menuLevel?: MenuLevel;
  state: string;
  /** The state's category and colour from the process: draw the ring. */
  category?: Category;
  stateColor?: string;
  /** Who it is assigned to, for the hover card (018 FR-010). */
  assignee?: { name: string; personKey?: PersonKey };
  sprint?: string;
  /** FR-013. */
  risk: boolean;
}

export type ActivityEventKind = "state" | "prCreated" | "prCompleted" | "push" | "vote" | "ci";

/** The chips (research R10): states; PRs with their pushes; reviews (votes); CI runs. */
export type ActivityKind = "states" | "pullRequests" | "reviews" | "ci";

export interface ActivityEvent {
  /** ISO moment: the order and the key. */
  date: string;
  /** FR-021's short text ("16 Nov, 09:02") and the day of the week for its hover ("Monday"). */
  dateText: string;
  day: string;
  /** The local calendar year: the page draws a year mark where it changes. */
  year: number;
  kind: ActivityEventKind;
  group: ActivityKind;
  /** Bold before the text ("You", "User 2", "CI"). */
  who?: string;
  /** After `who`: "moved it from <state> to <state>", "created PR !57 into main"… */
  text: string;
  /** `state`: the new state, for the ring. */
  state?: StateInfo;
  /** `ci`: the run's result; `vote`: Azure DevOps' vote (10, 5, 0, -5, -10). */
  result?: "succeeded" | "failed" | "other";
  vote?: number;
  /** A web link (the PR, the build). */
  link?: string;
}

export interface ActivityModel {
  state: "notLoaded" | "loading" | "ready";
  /** Every event, newest first; the page keeps the chosen chip and Show all (page state). */
  events: ActivityEvent[];
  /** Kinds with at least one event, in the order of `ActivityKind`. */
  kinds: { kind: ActivityKind; label: string; count: number }[];
  /** The events span more than one calendar year: year marks are drawn. */
  spansYears: boolean;
}

/** A value of the Details box (FR-006, FR-021); the host computes every text, the page has no clock. */
export type FieldValueModel =
  | { kind: "text"; text: string }
  | {
      kind: "person";
      name: string;
      /** The person's photo key (016); absent: the identity has none. */
      personKey?: PersonKey;
      /** The short date of "Created" and "Changed" (FR-021) and its full moment for a tooltip. */
      dateText?: string;
      dateFull?: string;
    }
  | { kind: "date"; text: string; full: string };

export interface FieldRowModel {
  label: string;
  value: FieldValueModel;
}

export interface FieldGroupModel {
  /** The form's group heading; empty for the plain list of a form that could not be read. */
  label: string;
  rows: FieldRowModel[];
}

export interface FieldsModel {
  /** The type's form groups in order, then History; only fields with a value. */
  groups: FieldGroupModel[];
  /** Other non-rich-text fields with a value, behind "Show N more fields". */
  more: FieldRowModel[];
}

export interface DetailsViewModel {
  status: DetailsStatus;
  header?: HeaderModel;
  stateBar?: StateBarModel;
  richText: RichTextModel[];
  actions: ActionsModel;
  branches: BranchesModel;
  children: ChildrenModel;
  beforeCompletion: { items: BeforeCompletionItem[] };
  dependencies: { predecessors: DependencyRow[]; successors: DependencyRow[] };
  fields: FieldsModel;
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
export type DetailsHostMessage =
  | PageModelMessage // the panel's model (037: the page channel)
  | PageMeasureMessage
  | MenuFlagsHostMessage
  | AvatarsHostMessage;

/** Page → host. */
export type DetailsMessage =
  | { type: "ready" }
  | { type: "open"; id: number }
  | { type: "back" }
  | { type: "pin" }
  | { type: "unpin" }
  /** Opens the Release planner on the panel's item (042/FR-014). */
  | { type: "showInPlanner" }
  /** `id`: a task of the panel's item (FR-014); absent: the panel's item. */
  | { type: "moveState"; to: string; rev: number; id?: number }
  | { type: "addTask"; title: string; taskType?: string }
  | { type: "action"; action: DetailsActionName }
  | {
      type: "branchAction";
      action: "createPullRequest" | "openPullRequest";
      repoId: string;
      branch: string;
      prId?: number;
    }
  | { type: "openWeb"; id?: number }
  | { type: "openLink"; url: string }
  | { type: "reload" }
  | { type: "signIn" }
  | { type: "activityVisible" }
  /** The ⋯ menu's "All actions…" (017 FR-013): the host shows the item's entries in a QuickPick. */
  | { type: "allActions" }
  | AvatarsWantedMessage;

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
    case "allActions":
    case "showInPlanner":
      return { type: o["type"] };
    case "avatarsWanted":
      return parseAvatarsWanted(o);
    case "open":
      return isId(o["id"]) ? { type: "open", id: o["id"] } : undefined;
    case "moveState":
      if (!isText(o["to"]) || !isRev(o["rev"])) return undefined;
      if (o["id"] === undefined) return { type: "moveState", to: o["to"], rev: o["rev"] };
      return isId(o["id"])
        ? { type: "moveState", to: o["to"], rev: o["rev"], id: o["id"] }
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
    case "branchAction": {
      const action =
        o["action"] === "createPullRequest"
          ? ("createPullRequest" as const)
          : o["action"] === "openPullRequest"
            ? ("openPullRequest" as const)
            : undefined;
      if (!action) return undefined;
      if (!isText(o["repoId"], 64) || !isText(o["branch"], 250)) return undefined;
      const base = {
        type: "branchAction" as const,
        action,
        repoId: o["repoId"],
        branch: o["branch"],
      };
      if (o["prId"] === undefined) return action === "openPullRequest" ? undefined : base;
      return isId(o["prId"]) ? { ...base, prId: o["prId"] } : undefined;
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
