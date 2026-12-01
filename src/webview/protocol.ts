// The contract between the extension host and the sidebar page (004/FR-013, T014): the view
// model the host posts, and the messages the page posts back. Plain data only.

import {
  parseAvatarsWanted,
  type AvatarsHostMessage,
  type AvatarsWantedMessage,
} from "./avatarMessages.ts";
import type { MenuFlagsHostMessage } from "./menuFlagsMessage.ts";
import type { BannerProps } from "./components/Banner/Banner.tsx";
import type { SprintGroupHeaderProps } from "./components/SprintGroupHeader/SprintGroupHeader.tsx";
import type { SprintStripProps } from "./components/SprintStrip/SprintStrip.tsx";
import type { MarkerProps } from "./components/Marker/Marker.tsx";
import type { Category, CrumbItem, Predecessor, StateInfo, TypeInfo } from "./components/types.ts";
import type { MenuLevel } from "../core/menu/target.ts";
import type { ViewStateProps } from "./components/ViewState/ViewState.tsx";
import type { PersonKey } from "../core/avatars/descriptor.ts";
import type { TaskRowProps } from "./components/TaskRow/TaskRow.tsx";
import type { WorkItemCardModel } from "../core/cards/models.ts";

/**
 * A work item card as data: what the host knows of one item. `card` is the model every view draws
 * (018 FR-002); the other fields are the parts of 004 that the Details panel and the canvas data
 * still read (breadcrumb, tasks, markers, predecessors, effort, tags): the card does not draw them.
 */
export interface CardModel {
  id: number;
  title: string;
  type: TypeInfo;
  /** The level the right-click menu keys on (017), from the team's backlog on the host. */
  menuLevel?: MenuLevel;
  state: StateInfo;
  assignee?: string;
  /** The assignee's photo key (016): absent when the identity has none. */
  personKey?: PersonKey;
  breadcrumb?: CrumbItem[];
  tasks?: (Omit<TaskRowProps, "level"> & { personKey?: PersonKey })[];
  markers?: MarkerProps[];
  predecessors?: Predecessor[];
  effort?: number;
  tags?: string[];
  devLinkCount?: number;
  /** Being worked on: its branch is checked out in this window (`here`) or in another worktree. */
  workingOn?: "here" | "worktree";
  /** Changed since you last looked (004/FR-017). */
  changed?: boolean;
  /** `System.Rev`: the page animates a card whose revision went up on a refresh (004/FR-021). */
  rev?: number;
  /** The card of 018 as the shared models tell it: the card draws from it. */
  card?: WorkItemCardModel;
}

export interface GroupModel {
  /** Stable across refreshes: the key of the group's fold state. */
  key: string;
  header: Omit<SprintGroupHeaderProps, "collapsed" | "onToggle">;
  /** The open cards, no state sections: in progress first, then proposed, then the rest (018 FR-001). */
  cards: CardModel[];
  /** Completed and Removed, folded at the end. */
  closed: CardModel[];
}

export type ViewStateModel = Omit<ViewStateProps, "onAction" | "focusFirst">;

export interface MyWorkViewModel {
  /** Set when there is nothing to list: the whole view is this state. */
  viewState?: ViewStateModel;
  banner?: Omit<BannerProps, "onAction"> & { command?: string };
  groups: GroupModel[];
  /** Base URL of the work item pages: `<base><id>` (FR-012). */
  itemUrl?: string;
}

// ---- The sidebar of 010 (contracts/view-model.md) ----------------------------------------------

/** A tab's count; no number means no count (FR-003). */
export interface TabCount {
  count?: number;
  highlight: boolean;
  /** Accessible name in words ("Now, 3 need you"), FR-014. */
  label: string;
}

/** The sprint strip as data (story 1); the component's props without the skeleton variant. */
export type SprintStripModel = Omit<SprintStripProps, "skeleton">;

/** The filter choices of a project (data-model.md FilterSet), kept by the host (research R7). */
export interface FilterSet {
  hiddenTypes: string[];
  /** The five state categories plus `Unknown`, never state names (FR-020). */
  hiddenCategories: Category[];
  /** 008's status ids, plus `none` for "No PR". */
  hiddenPrStatuses: string[];
}

export const NO_FILTERS: FilterSet = {
  hiddenTypes: [],
  hiddenCategories: [],
  hiddenPrStatuses: [],
};

export const FILTER_CATEGORIES: readonly Category[] = [
  "Proposed",
  "InProgress",
  "Resolved",
  "Completed",
  "Removed",
  "Unknown",
];

/** One value of a filter group, as a chip. */
export interface FilterValueModel {
  value: string;
  label: string;
  hidden: boolean;
  color?: string;
}

export interface FilterPanelModel {
  filters: FilterSet;
  /** Only the values some card has, in process order (FR-020). No `prStatus` until 008. */
  groups: {
    type: FilterValueModel[];
    category: FilterValueModel[];
    prStatus?: FilterValueModel[];
  };
  /** Hidden values that are present: the funnel's badge. */
  hiddenInUse: number;
}

export type StationId = "branch" | "pullRequest" | "ci" | "review" | "readyToMerge" | "finished";
export type StationState = "passed" | "inFlight" | "yourMove" | "notReached";

/** The six-station track of a card (data-model.md Track), with its texts. */
export interface TrackModel {
  stations: {
    id: StationId;
    state: StationState;
    label?: string;
    text: string;
  }[];
  followed?: string;
  lookAt: StationId;
  caption: string;
  morePrs?: number;
}

export interface PullRequestCardModel {
  key: string;
  id: number;
  repoName: string;
  title: string;
  statusId: string;
  statusLabel: string;
  mine: boolean;
  author?: string;
  /** The author's photo key (016): absent when the answer has none. */
  personKey?: PersonKey;
  isDraft: boolean;
  completed: boolean;
  /** Auto-complete is set (008 FR-004). Absent: not set. */
  autoComplete?: boolean;
  /** CI failed (008 FR-005). Absent: not. */
  ciFailed?: boolean;
  /**
   * How the status reads (008 FR-006): `yourMove` (changes requested, conflicts, CI failed),
   * `inFlight` (draft, CI running, waiting for approval or a policy), `ready`, `auto` (will
   * complete automatically), `done` (completed or abandoned).
   */
  tone: PullRequestTone;
  /** Review cards: required or optional reviewer. */
  required?: boolean;
  /** Review cards: working days since publication (009 FR-003). */
  waitedDays?: number;
  /** Review cards: waiting longer than the team's review time. */
  overdue?: boolean;
  /** Review cards: my vote is -5 and the author pushed since (009 scenario 4). */
  updatedSinceVote?: boolean;
  /** The "Reviewed recently" cards: my vote, said after the fact (009 story 3). */
  vote?: { label: string; kind: "approve" | "wait" | "reject" };
  track?: TrackModel;
  workItemIds: number[];
}

export type PullRequestTone = "yourMove" | "inFlight" | "ready" | "auto" | "done";

export interface PullRequestSectionModel {
  title: string;
  cards: PullRequestCardModel[];
}

export type NeedsYouVerb = "review" | "unblock" | "finish" | "ship" | "clean";

export interface NeedsYouEntryModel {
  verb: NeedsYouVerb;
  key: string;
  reason: string;
  subject:
    | { kind: "pr"; card: PullRequestCardModel }
    | { kind: "workItem"; card: CardModel }
    | { kind: "branches"; count: number };
}

export type MissingSource = "reviews" | "pullRequests" | "branches";

export interface SidebarViewModel {
  /** 004: connection and empty states, the whole view. */
  viewState?: ViewStateModel;
  banner?: MyWorkViewModel["banner"];
  /** Absent: no strip (story 1.5). */
  strip?: SprintStripModel | { skeleton: true };
  tabs: {
    /** Undefined until slice B: the tab is not drawn. */
    now?: TabCount;
    work: TabCount;
    prs?: TabCount & { reviews?: number; mine?: number };
  };
  /** Undefined until slice B. */
  now?: {
    queue: NeedsYouEntryModel[];
    /** Sources that failed: a line each (constitution II). */
    missing: MissingSource[];
    /** Reviews or pull requests not read yet: no empty state until they are. */
    loading?: boolean;
    workingOn: CardModel[];
  };
  work: {
    groups: GroupModel[];
    filters?: FilterPanelModel;
    hiddenByFilters: number;
    /** The search's rotating placeholders, from the user's list (an id, a branch). */
    searchHints?: string[];
  };
  /** Undefined until slice B. */
  prs?: {
    /** `unknown`: not read yet (never drawn as "nothing", constitution II). */
    reviews: PullRequestSectionModel | { failed: string } | { unknown: true };
    mine: PullRequestSectionModel | { failed: string } | { unknown: true };
    /** The PRs I voted on in the last 14 days, folded at the end. Absent: nothing to show. */
    reviewed?: PullRequestSectionModel;
  };
  itemUrl?: string;
}

/** Host → page. */
export type HostMessage =
  | { type: "state"; model: SidebarViewModel }
  | { type: "reveal"; id: number } // research R8
  | MenuFlagsHostMessage
  | AvatarsHostMessage;

/** Page → host. The host validates every message before acting on it. */
export type PageMessage =
  | { type: "ready" }
  | { type: "open"; id: number } // the browser (See in Azure DevOps)
  | { type: "openDetails"; id: number } // the details panel (012 FR-001)
  | { type: "copyLink"; id: number }
  | { type: "changeState"; id: number } // the state pill: runs 017's Change state… on the item
  | { type: "seen"; id: number } // a card was selected or opened (004/FR-017)
  | { type: "refresh" }
  | { type: "command"; command: string }
  | { type: "setSearch"; text: string } // debounced 150 ms by the page
  | { type: "setFilters"; filters: FilterSet } // the host keeps them (research R7)
  | { type: "resetFilters"; clearSearch: boolean } // Reset to default / Show all
  | { type: "openPullRequest"; key: string } // the browser, until 008's details exist
  | { type: "copyPullRequestLink"; key: string }
  | { type: "openCleanup" } // 007 story 4's command
  | AvatarsWantedMessage;

/** The commands a page may ask for (anything else is ignored). */
export const PAGE_COMMANDS = [
  "romeo-azdo.signIn",
  "romeo-azdo.usePat",
  "romeo-azdo.removePat",
  "romeo-azdo.chooseProject",
  "romeo-azdo.chooseTeams",
  "romeo-azdo.openSettings",
  "romeo-azdo.openOrganization",
  "romeo-azdo.refresh",
  "romeo-azdo.myWork.markAllSeen",
  "romeo-azdo.sidebar.revealWorkItem",
] as const;

const MAX_SEARCH = 200;
const MAX_FILTER_VALUES = 100;

const isStringList = (v: unknown, ok: (s: string) => boolean = () => true): v is string[] =>
  Array.isArray(v) &&
  v.length <= MAX_FILTER_VALUES &&
  v.every((x) => typeof x === "string" && x.length > 0 && x.length <= 200 && ok(x));

export function isFilterSet(f: unknown): f is FilterSet {
  if (typeof f !== "object" || f === null) return false;
  const o = f as Record<string, unknown>;
  return (
    isStringList(o["hiddenTypes"]) &&
    isStringList(o["hiddenCategories"], (c) =>
      (FILTER_CATEGORIES as readonly string[]).includes(c),
    ) &&
    isStringList(o["hiddenPrStatuses"])
  );
}

export function isPageMessage(m: unknown): m is PageMessage {
  if (typeof m !== "object" || m === null) return false;
  const o = m as Record<string, unknown>;
  switch (o["type"]) {
    case "ready":
    case "refresh":
    case "openCleanup":
      return true;
    case "avatarsWanted":
      return parseAvatarsWanted(o) !== undefined;
    case "setSearch":
      return typeof o["text"] === "string" && o["text"].length <= MAX_SEARCH;
    case "setFilters":
      return isFilterSet(o["filters"]);
    case "resetFilters":
      return typeof o["clearSearch"] === "boolean";
    case "openPullRequest":
    case "copyPullRequestLink":
      return typeof o["key"] === "string" && /^[^/\s]{1,100}\/[1-9][0-9]{0,9}$/.test(o["key"]);
    case "open":
    case "openDetails":
    case "changeState":
    case "copyLink":
    case "seen":
      return typeof o["id"] === "number" && Number.isInteger(o["id"]) && o["id"] > 0;
    case "command":
      return (
        typeof o["command"] === "string" &&
        (PAGE_COMMANDS as readonly string[]).includes(o["command"])
      );
    default:
      return false;
  }
}
