// The contract between the extension host and the sidebar page (004/FR-013, T014): the view
// model the host posts, and the messages the page posts back. Plain data only.

import type { TeamPalette } from "../core/cards/teamColors.ts";
import {
  parseAvatarsWanted,
  type AvatarsHostMessage,
  type AvatarsWantedMessage,
} from "./avatarMessages.ts";
import type { SprintCounts } from "../core/sprints/model.ts";
import type { TaskBranch } from "../core/cards/models.ts";
import type { BranchAreaView } from "../core/branches/branchArea.ts";
import type { MenuFlagsHostMessage } from "./menuFlagsMessage.ts";
import type { BannerProps } from "./components/Banner/Banner.tsx";
import type { SprintGroupHeaderProps } from "./components/SprintGroupHeader/SprintGroupHeader.tsx";
import type { MarkerProps } from "./components/Marker/Marker.tsx";
import type { Category, CrumbItem, Predecessor, StateInfo, TypeInfo } from "./components/types.ts";
import type { RunFoot } from "../core/ci/runFoot.ts";
import type { CardEvent } from "../core/pullRequests/events.ts";
import type { MenuLevel } from "../core/menu/target.ts";
import type { Alert } from "../core/rules/alerts.ts";
import type { ViewStateProps } from "./components/ViewState/ViewState.tsx";
import type { PersonKey } from "../core/avatars/descriptor.ts";
import type { TaskRowProps } from "./components/TaskRow/TaskRow.tsx";
import type {
  CardTeam,
  PullRequestCardModel as CorePullRequestCardModel,
  WorkItemCardModel,
} from "../core/cards/models.ts";
import {
  isPrOptionKey,
  isPrOptionValue,
  type PrOptionKey,
  type PrOptions,
} from "../core/sidebar/prOptions.ts";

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
  tasks?: (Omit<TaskRowProps, "level"> & { personKey?: PersonKey; branch?: TaskBranch })[];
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
  /** The whole sprint's items per state category (019 FR-014); absent: unknown, the user's bar alone. */
  sprintCounts?: SprintCounts;
  /** Cards of this sprint that match the search and that the filters hide (019 FR-010); absent: none. */
  hiddenCount?: number;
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
  /** False while the first check after a load from the saved copy runs (036/FR-016). */
  settled?: false;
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

/** The filter choices of a project (data-model.md FilterSet), kept by the host (research R7). */
export interface FilterSet {
  hiddenTypes: string[];
  /** Process state names, chips coloured by category (019 Q2). */
  hiddenStates: string[];
  /** 008's status ids, plus `none` for "No PR". */
  hiddenPrStatuses: string[];
  /** Priority values, or `none` (019). */
  hiddenPriorities: string[];
  hiddenWaiting: ("open" | "none")[];
  hiddenDuplicates: "duplicates"[];
}

export const NO_FILTERS: FilterSet = {
  hiddenTypes: [],
  hiddenStates: [],
  hiddenPrStatuses: [],
  hiddenPriorities: [],
  hiddenWaiting: [],
  hiddenDuplicates: [],
};

/** The values an old stored `hiddenCategories` could hold (010); the parser checks and drops them. */
const LEGACY_CATEGORIES: readonly Category[] = [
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
  /** A Type value: the process's icon id, as the cards' type marker takes it. Absent: the process gives none. */
  icon?: string;
  /** How many listed cards have this value (019 FR-002). */
  count?: number;
  /** A State value: the category of the state, for the chip's colour (019 Q2). */
  category?: Category;
  /** The marker is an empty outline: "No PR", "No priority", a state the process no longer lists. */
  hollow?: boolean;
  /** A State value the process no longer lists: drawn last under "Not in the process". */
  notInProcess?: boolean;
}

export interface FilterPanelModel {
  filters: FilterSet;
  /** Only the values some card has, in process order (FR-020). No `prStatus` until 008. */
  groups: {
    type: FilterValueModel[];
    /** Process states some card has, in process order, coloured by category (019 Q2). */
    state: FilterValueModel[];
    prStatus?: FilterValueModel[];
    priority: FilterValueModel[];
    waiting: FilterValueModel[];
    duplicates: FilterValueModel[];
  };
  /** Hidden values that are present: the funnel's badge. */
  hiddenInUse: number;
}

/** One note of a PR's events (052 FR-014): the kind and the values its text needs, no wording. */
export type EventNote = CardEvent | { kind: "waitingForFeedback" | "waitingForReviewers" };

export interface PullRequestCardModel {
  /** The card as the shared PullRequestCard draws it (018 FR-005); the fields below are the older reading. */
  card: CorePullRequestCardModel;
  /** 024 PRCARD-8: the CI run going, tests and coverage of the last run; absent: no run known. */
  runFoot?: RunFoot;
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
  workItemIds: number[];
  /** 020: the next step ("Answer User 2's feedback · Fix the build"); absent: none or unknown. */
  next?: string;
  /** 020: commits of the target the branch lacks; absent: none or unknown (constitution II). */
  behind?: { count: number; target: string };
  /** 020: the target is not the base branch; `base` is the repository's default branch. */
  retarget?: { kind: "merged" | "gone"; target: string; byPr?: number; base: string };
  /** 020: the review clock row of a review card. */
  clock?: { pct: number; tone: "fresh" | "soon" | "overdue"; at: string; short?: string };
  /** 020: review notes of a review card; absent: none or unknown (constitution II). */
  reviewNotes?: {
    /** "Your approval completes it". */
    completes?: true;
    /** My comments still open (replies are the `replied` event note, 052). */
    myComments?: { open: number };
    /** Auto-complete is set: my approval may merge it right away. */
    autoComplete?: true;
  };
  /** 052 FR-014: what changed since the card baseline, then the waiting states; `dismissible` false under `nextRead`. Absent: none. */
  events?: { notes: EventNote[]; dismissible: boolean };
  /** 020: ids of the work items whose acceptance criteria to verify (requirements and bugs). */
  verify?: number[];
  /** 020: the phases of a completed card (bands, marks, total working time); absent: threads unknown. */
  phases?: PrPhasesModel;
  /** A completed card whose threads are not read yet: unfolded, it asks for them (`readPrPhases`) and draws a skeleton. */
  phasesPending?: true;
}

export type PrPhaseKind = "draft" | "review" | "author" | "merge";
export type PrPhaseEventKind =
  | "published"
  | "approve"
  | "wait"
  | "reject"
  | "push"
  | "autoComplete";

/** 020: the mini timeline of a completed PR; all times are working time. */
export interface PrPhasesModel {
  /** "1 d 6 h": the working time from creation to completion. */
  total: string;
  /** In order, covering the track: `from` and `width` are fractions (0 to 1) of it. */
  segments: {
    kind: PrPhaseKind;
    label: string;
    /** "3 h" */
    duration: string;
    /** ISO dates. */
    start: string;
    end: string;
    from: number;
    width: number;
  }[];
  /** Votes, pushes, the publication, auto-complete; `at` is the ISO date, `position` a fraction of the track. */
  events: { kind: PrPhaseEventKind; text: string; at: string; position: number }[];
  /** Working time per kind of phase, in order of first appearance. */
  totals: { kind: PrPhaseKind; label: string; duration: string }[];
}

/** 020: the PRs-tab options as the settings hold them (read by the options rows). */
export type PrOptionsModel = PrOptions;

/** 020: one box of the PRs tab (reviews, mine). */
export interface PrBoxModel {
  title: string;
  count: number;
  overdue?: number;
  dueSoon?: number;
  /** What the options hide: the "Show N" links. */
  hidden?: { drafts: number; completed: number; optional: number };
  /** One of: the cards, still reading, or the failed line. */
  cards?: PullRequestCardModel[];
  loading?: boolean;
  failed?: string;
}

/**
 * A work item a pull request links to that no card of the list holds (canvas v208): read up front
 * with the pull requests, or on the hover of its badge. `status`: still being read, the read failed
 * (read again on the next hover), or it is deleted or out of reach.
 */
export type LinkedItemModel =
  | { id: number; title: string; type: TypeInfo; state: StateInfo; team?: CardTeam }
  | { id: number; status: "reading" | "failed" | "unavailable" };

export type PullRequestTone = "yourMove" | "inFlight" | "ready" | "auto" | "done";

export interface PullRequestSectionModel {
  title: string;
  cards: PullRequestCardModel[];
  /** Reviews box: required reviews overdue / due soon; absent when none (020 FR-006). */
  overdue?: number;
  dueSoon?: number;
  /** Reviews box: optional reviews the options hide; absent when none (020 FR-005). */
  hiddenOptional?: number;
  /** Reviews box: the PRs I voted on, under "Reviewed · N" (020 FR-009); absent: none or the period hides them. */
  reviewed?: PullRequestCardModel[];
  /** Mine: drafts the option hides; completed ones the period hides; absent when none (020 FR-015). */
  hiddenDrafts?: number;
  hiddenCompleted?: number;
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

/** The key of a PR on the page: `<repo id>/<id>`. */
const PR_KEY = /^[^/\s]{1,100}\/[1-9][0-9]{0,9}$/;

export type MissingSource = "reviews" | "pullRequests" | "branches";

export interface SidebarViewModel {
  /** The one team palette: lanes and card badges read it. */
  teamPalette?: TeamPalette;
  /** `romeo-azdo.cards.confettiMinutes` (022 FR-017), put in by the host; absent: the default. */
  confettiMinutes?: number;
  /** 004: connection and empty states, the whole view. */
  viewState?: ViewStateModel;
  banner?: MyWorkViewModel["banner"];
  /** False while the first check after a load from the saved copy runs (036/FR-016). */
  settled?: false;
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
    /** The missing sources drawn without Retry: branches, when the PR list is what failed. */
    noRetry?: MissingSource[];
    /** Reviews or pull requests not read yet: no empty state until they are. */
    loading?: boolean;
    workingOn: CardModel[];
  };
  work: {
    groups: GroupModel[];
    /** `romeo-azdo.cards.ungrouped`: one group of every card, drawn with no sprint card. */
    ungrouped?: true;
    filters?: FilterPanelModel;
    hiddenByFilters: number;
    /** The search's rotating placeholders, from the user's list (an id, a branch). */
    searchHints?: string[];
    /**
     * 025: the alerts banner. `shown` is the number of items with team rule alerts, `hidden` those of them the
     * other filters hide (0 while `onlyAlerts`). Absent: no rule is on, or nothing to fix and Show only these off.
     */
    alertsBanner?: {
      shown: number;
      hidden: number;
      /** 054/FR-005: the items with snoozed alerts ("· M snoozed"); absent: none. */
      snoozed?: number;
    };
    /** 025: "Show only these" is on (the host lists only the items with alerts). Absent: off. */
    onlyAlerts?: boolean;
  };
  /**
   * 025: the items to fix, for the host's status bar item and badge. The host strips it before posting; the page
   * never sees it.
   */
  toFix?: { id: number; title: string; alerts: Alert[] }[];
  /**
   * 054: the items with snoozed alerts and those alerts, for the host's status bar tooltip and the snooze
   * commands' labels. The host strips it before posting, like `toFix`.
   */
  snoozedAlerts?: {
    id: number;
    title: string;
    alerts: Alert[];
    /** The alerts as the details panel lists them: soonest end first, with "until 15:30". */
    until: { message: string; until: string }[];
  }[];
  /** Undefined until slice B. */
  prs?: {
    /** `unknown`: not read yet (never drawn as "nothing", constitution II). */
    reviews: PullRequestSectionModel | { failed: string } | { unknown: true };
    mine: PullRequestSectionModel | { failed: string } | { unknown: true };
    /** The options the boxes' rows show (020 FR-009); absent: the defaults. */
    options?: PrOptionsModel;
    /** 052 FR-010, FR-014: the PRs with at least one note, each once; absent: the events are not on. */
    eventCount?: number;
  };
  itemUrl?: string;
  /** Linked work items outside the list, by id (absent: none read). */
  linked?: Record<number, LinkedItemModel>;
}

/** Host → page. */
export type HostMessage =
  | PageModelMessage // the view model (037: the page channel)
  | PageMeasureMessage
  | { type: "reveal"; id: number } // research R8
  | { type: "showTab"; tab: "now" | "work" | "prs" } // 025: the status bar item opens the Work tab
  | { type: "retryEnded"; source: MissingSource } // the read of a Retry ended, whatever came of it (019 FR-009)
  | {
      // 020 US2: where Restart merge or Retarget of a PR (`key`) is: busy from the confirmation, then done, refused or failed (`message` says why).
      type: "prWrite";
      key: string;
      action: "restartMerge" | "retarget";
      state: "busy" | "done" | "refused" | "failed";
      message?: string;
    }
  | {
      // 024 T009: the areas of the watched branches, above the tabs. `siren`: a shown branch is
      // broken and `ci.baseBranchAlarmSound` is on.
      type: "branchAreas";
      areas: BranchAreaView[];
      showRepositoryNames: boolean;
      siren: boolean;
    }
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
  | { type: "retry"; source: MissingSource } // read that source again (019 FR-009, FR-011)
  | { type: "tab"; tab: "now" | "work" | "prs" } // the drawn tab; the host re-reads PR threads while "prs" (018 FR-009)
  | { type: "command"; command: string }
  | { type: "setSearch"; text: string } // debounced 150 ms by the page
  | { type: "setFilters"; filters: FilterSet } // the host keeps them (research R7)
  | { type: "resetFilters"; clearSearch: boolean } // Reset to default / Show all
  | { type: "showOnlyAlerts"; on: boolean } // 025: the banner's Show only these / Show all
  | { type: "openPullRequest"; key: string } // the browser, until 008's details exist
  | { type: "dismissPrEvents"; key: string } // 052 FR-002: the card's dismiss (or its menu)
  | { type: "copyPullRequestLink"; key: string }
  | { type: "readLinked"; id: number } // the hover card of a linked item the page lacks opened (canvas v208)
  | { type: "readPrPhases"; key: string } // a merged PR card was unfolded: the threads of its timeline
  | { type: "openCleanup" } // 007 story 4's command
  | { type: "setPrOption"; key: PrOptionKey; value: boolean | string } // writes one of the four PRs-tab settings (020)
  | { type: "restartMerge"; key: string } // 020 US2: the card's Restart merge
  | { type: "retarget"; key: string } // 020 US2: the card's Retarget
  | { type: "addSkipLabel"; prKey: string; label: string } // 025 US4: the card's Add label
  | { type: "openRun"; url: string } // 024: a run (or the runs) of an area, in the browser
  | { type: "showWhatBroke"; repositoryId: string; branch: string } // 024: Show What Broke
  | { type: "hideBranchStatus" } // 024 FR-016
  | AvatarsWantedMessage;

/** Host → page, every view (037 plan "Data"): the whole model, or a delta against `base`. `seq`
 * counts the posts of one page; a patch applies only on top of `base`. */
export type PageModelMessage =
  | { type: "model"; seq: number; model: unknown }
  | { type: "patch"; seq: number; base: number; delta: unknown };

/** Page → host: it cannot apply what it got (a gap, a garbled message); `have` is its last `seq`. */
export interface PageResyncMessage {
  type: "resync";
  have?: number;
}

/** Host → page: count renders and report them every 10 s (on), or stop. */
export interface PageMeasureMessage {
  type: "measure";
  on: boolean;
}

/** Page → host: renders per component name since the last report (only while measuring). */
export interface PageRendersMessage {
  type: "renders";
  counts: Record<string, number>;
}

export function isPageMeasureMessage(m: unknown): m is PageMeasureMessage {
  if (typeof m !== "object" || m === null) return false;
  const o = m as Record<string, unknown>;
  return o["type"] === "measure" && typeof o["on"] === "boolean";
}

export function isPageRendersMessage(m: unknown): m is PageRendersMessage {
  if (typeof m !== "object" || m === null) return false;
  const o = m as Record<string, unknown>;
  if (o["type"] !== "renders" || typeof o["counts"] !== "object" || o["counts"] === null)
    return false;
  return Object.values(o["counts"]).every((n) => typeof n === "number" && Number.isFinite(n));
}

const isSeq = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

/** A host → page `model` or `patch` with the right shape, or false for anything else. */
export function isPageModelMessage(m: unknown): m is PageModelMessage {
  if (typeof m !== "object" || m === null) return false;
  const o = m as Record<string, unknown>;
  if (o["type"] === "model") return isSeq(o["seq"]) && "model" in o;
  if (o["type"] === "patch") return isSeq(o["seq"]) && isSeq(o["base"]) && "delta" in o;
  return false;
}

/** A page → host `resync` with the right shape, or false for anything else. */
export function isPageResyncMessage(m: unknown): m is PageResyncMessage {
  if (typeof m !== "object" || m === null) return false;
  const o = m as Record<string, unknown>;
  return o["type"] === "resync" && (o["have"] === undefined || isSeq(o["have"]));
}

/** The source of a `retryEnded` host message; undefined for anything else (the page checks what it receives). */
export function parseRetryEnded(data: unknown): MissingSource | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const o = data as Record<string, unknown>;
  if (o["type"] !== "retryEnded") return undefined;
  const source = o["source"];
  return source === "reviews" || source === "pullRequests" || source === "branches"
    ? source
    : undefined;
}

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

/**
 * A filter set from a stored value or a message: a key that is missing reads as empty (019 FR-003),
 * an old `hiddenCategories` still loads and is dropped. Undefined when a key that
 * is present is not a valid list.
 */
export function parseFilterSet(f: unknown): FilterSet | undefined {
  if (typeof f !== "object" || f === null) return undefined;
  const o = f as Record<string, unknown>;
  const list = <T extends string>(key: string, ok: (x: string) => boolean = () => true) => {
    const v = o[key];
    return v === undefined ? ([] as T[]) : isStringList(v, ok) ? (v as T[]) : undefined;
  };
  const hiddenTypes = list("hiddenTypes");
  const hiddenStates = list("hiddenStates");
  const hiddenCategories = list<Category>("hiddenCategories", (c) =>
    (LEGACY_CATEGORIES as readonly string[]).includes(c),
  );
  const hiddenPrStatuses = list("hiddenPrStatuses");
  const hiddenPriorities = list("hiddenPriorities");
  const hiddenWaiting = list<"open" | "none">("hiddenWaiting", (x) => x === "open" || x === "none");
  const hiddenDuplicates = list<"duplicates">("hiddenDuplicates", (x) => x === "duplicates");
  if (
    !hiddenTypes ||
    !hiddenStates ||
    !hiddenCategories ||
    !hiddenPrStatuses ||
    !hiddenPriorities ||
    !hiddenWaiting ||
    !hiddenDuplicates
  )
    return undefined;
  return {
    hiddenTypes,
    hiddenStates,
    hiddenPrStatuses,
    hiddenPriorities,
    hiddenWaiting,
    hiddenDuplicates,
  };
}

export const isFilterSet = (f: unknown): f is FilterSet => parseFilterSet(f) !== undefined;

/** A run's address: https, at most 2000 characters (the host opens it). */
export function isRunUrl(v: unknown): v is string {
  if (typeof v !== "string" || v.length > 2000) return false;
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
}

export function isPageMessage(m: unknown): m is PageMessage {
  if (typeof m !== "object" || m === null) return false;
  const o = m as Record<string, unknown>;
  switch (o["type"]) {
    case "ready":
    case "refresh":
    case "openCleanup":
      return true;
    case "tab":
      return o["tab"] === "now" || o["tab"] === "work" || o["tab"] === "prs";
    case "hideBranchStatus":
      return true;
    case "openRun":
      return isRunUrl(o["url"]);
    case "showWhatBroke":
      return (
        typeof o["repositoryId"] === "string" &&
        o["repositoryId"].length > 0 &&
        o["repositoryId"].length <= 100 &&
        typeof o["branch"] === "string" &&
        o["branch"].length > 0 &&
        o["branch"].length <= 250
      );
    case "avatarsWanted":
      return parseAvatarsWanted(o) !== undefined;
    case "setSearch":
      return typeof o["text"] === "string" && o["text"].length <= MAX_SEARCH;
    case "setFilters":
      return isFilterSet(o["filters"]);
    case "retry":
      return (
        o["source"] === "reviews" || o["source"] === "pullRequests" || o["source"] === "branches"
      );
    case "resetFilters":
      return typeof o["clearSearch"] === "boolean";
    case "showOnlyAlerts":
      return typeof o["on"] === "boolean";
    case "openPullRequest":
    case "copyPullRequestLink":
    case "dismissPrEvents":
    case "restartMerge":
    case "retarget":
    case "readPrPhases":
      return typeof o["key"] === "string" && PR_KEY.test(o["key"]);
    case "addSkipLabel":
      return (
        typeof o["prKey"] === "string" &&
        PR_KEY.test(o["prKey"]) &&
        typeof o["label"] === "string" &&
        o["label"].trim() !== "" &&
        o["label"].length <= 400
      );
    case "setPrOption":
      return isPrOptionKey(o["key"]) && isPrOptionValue(o["key"], o["value"]);
    case "open":
    case "openDetails":
    case "changeState":
    case "copyLink":
    case "seen":
    case "readLinked":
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
