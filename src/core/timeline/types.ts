// Shared types of the Sprint timeline (014 plan "Data"). Pure data: no vscode or react
// imports, so the host, the webview protocol and the page all import them from here.
// Positions (`from`, `to`, `at`) are in days of the axis: 1.5 is the middle of the second day.

import type { WorkingHours } from "../board/timeScale";
import type { AddedField } from "../find/filterFields";
import type { FilterValues } from "../find/filters";
import type { TeamPalette } from "../cards/teamColors";
import type { PersonKey } from "../avatars/descriptor";
import type { HoverChain } from "../cards/hoverCard";
import type { Classified } from "../process/model";
import type { PullRequestFact } from "../sidebar/inputs";
import type { ItemTrack } from "../track/itemTrack";
import type { Scope } from "../team/scope";

export interface AxisDay {
  /** `YYYY-MM-DD` */
  date: string;
  /** "We 14" */
  label: string;
  /** First working day of a week: a separator goes before it. */
  weekStart: boolean;
  /** A day off, drawn only when the weekends are shown. */
  dayOff?: boolean;
  today: boolean;
  /** In the 2-working-day margin before the first chosen iteration, or after the last one. */
  before: boolean;
  after: boolean;
  /** A day outside every chosen iteration but between two of them (drawn like any other day). */
  gap: boolean;
  /** Local start and end of the day (ms). */
  startMs: number;
  endMs: number;
  /** Who is off on this working day (015 US4): the user first, then by name. */
  off?: OffPerson[];
}

/** A person off on an axis day: the avatar above the day. */
export interface OffPerson {
  name: string;
  you: boolean;
  /** The photo key (016): the axis keys its avatars by it, else by name. Never set for the user. */
  personKey?: PersonKey;
}

export interface Axis {
  days: AxisDay[];
  /** Days of margin before and after the iterations. */
  before: number;
  after: number;
  /** The moment now, in days of the axis (the bars' end). */
  now?: number;
  /** The moment the model was built (ms): the page puts the now line from it, with the working hours. */
  nowMs: number;
  weekends: boolean;
}

export interface Span {
  from: number;
  to: number;
  kind: "state" | "phase";
  label: string;
  /** The moments the bar covers (ms), when known: the tooltip shows their days. */
  start?: number;
  end?: number;
  /** Which pull request phase a `phase` span is (picks its colour). */
  phase?: "implementation" | "draft" | "review" | "ready";
  /** A review row's bar: since the PR waits for the user's vote. */
  waiting?: boolean;
  /** 022 FR-021: a waiting bar's colour when late: due soon, or overdue (from the due moment). */
  waitTone?: "dueSoon" | "overdue";
  /** 022: the thin line of a reviewed row, from the user's vote to the close or now. */
  afterVote?: boolean;
  colour?: string;
  /**
   * A Proposed state's bar: "light"; "strong" when an earlier Proposed state of the type has
   * the same color; "custom" when the user overrode its color (`romeo-azdo.states.colors`).
   */
  notStarted?: "light" | "strong" | "custom";
  dashed?: boolean;
  approximate?: boolean;
  asleep?: boolean;
  /** Working days without an update (with `asleep`), for the zZ mark's label. */
  asleepDays?: number;
}

export interface Mark {
  at: number;
  kind: "push" | "ci" | "reviewer" | "vote" | "comment" | "autoComplete" | "conflict" | "finish";
  tone?: "ok" | "warn" | "bad";
  count: number;
  tooltip: string[];
  /** Who a reviewer or vote mark is about (the avatar's name), when known. */
  person?: string;
  /** The photo key of `person`, when the thread named the identity (016): not derived from the name. */
  personKey?: PersonKey;
}

/** What `RefBadge` draws for a work item (an item or a task) or a pull request. */
export type RefInfo =
  | {
      kind: "item";
      id: number;
      /** Type name, process colour `#rrggbb` and process icon id. */
      type: { name: string; color: string; icon: string };
      /** The state, by category, with its process colour (for `StateMarker` and compact rows). */
      state: { name: string; category: Classified; color?: string };
    }
  | {
      kind: "pr";
      id: number;
      prState: "draft" | "active" | "merged" | "abandoned";
      /** Why it needs the user (`NEEDS_YOU_TEXT`), if it does. */
      needsYou?: string;
    };

export interface RowLabel {
  ref: RefInfo;
  /** A task linked to a PR row: its badge sits next to the PR's (US2). */
  linkedRef?: RefInfo;
  title: string;
  /** 022 line 1 parts: the type abbreviation, the PR badge and the sprint name (`state` below is shared). */
  abbrev?: string;
  pr?: { id: number; abbrev: "PR" };
  /** The plain sprint name (the existing `sprint` object below holds the dates for the hover). */
  sprintName?: string;
  /** Muted text beside the badge on line 1 of a review row: "User 2 · published Tu 24". */
  meta?: string;
  /** "you": the meta says "your PR" (015 US3), drawn in the link colour. */
  metaTone?: "you";
  /** Line 2 of a PR row: the title of its linked task. */
  subtitle?: string;
  /** Line 2 of a normal row: the state, the next step, "no linked task"... */
  state?: string;
  next?: { text: string; tone: "yourMove" | "notReached" | "inFlight" };
  /** A linked branch is checked out in this window. */
  here?: boolean;
  /** Team name for the tooltip when two teams are drawn. */
  team?: string;
  /** The `#rrggbb` the user set for that team (`romeo-azdo.teams.colors`). */
  teamOverride?: string;
  /** What the item's hover card says besides the head and title (018 FR-010); item rows only. */
  hover?: {
    assignee?: { name: string; personKey?: PersonKey };
    /** The item track, cut like the card's (038): only for the user's own rows. */
    track?: HoverTrack;
    /** The item's own sprint, for the Sprint row of the card. */
    sprint?: string;
    chain?: HoverChain;
  };
  /** The sprint of an item row, set only when the timeline draws two or more iterations. */
  sprint?: {
    name: string;
    start?: string;
    finish?: string;
    status: "current" | "finished" | "future" | "nodates";
  };
}

/** The item track of a hover: open PRs, 3 at most, and the count left out. */
export type HoverTrack = ItemTrack & { more: number };

export interface SideInfo {
  text: string;
  tone?: "muted" | "warn" | "bad";
  tooltip?: string[];
}

export interface RowAction {
  kind: "createPr" | "checkout" | "open";
  label: string;
  /** Key sent back in the message: task id or pull request key. */
  key: string;
}

export interface TimelineRow {
  id: string;
  kind: "item" | "pr" | "task" | "review";
  label: RowLabel;
  spans: Span[];
  marks: Mark[];
  side?: SideInfo;
  action?: RowAction;
  expandable: boolean;
  children?: TimelineRow[];
  /** A closed row's children, as far as the search reads them (042/FR-018): they are not drawn. */
  inside?: Pick<TimelineRow, "id" | "label" | "values">[];
  /**
   * What the board filters look at besides the type in `label` (062/FR-003): on item and Task rows, and on a pull
   * request row that names a Task, which has the Task's.
   */
  values?: FilterValues;
  /** The children are shown: the user's choice, else open when a child needs the user (FR-012). */
  expanded?: boolean;
  busy?: boolean;
  error?: string;
  /** The row of another person (015 FR-010): no button, no action. */
  readOnly?: boolean;
  /** What links the row to the user, after the bar: "your review 5 h", "Ana waits" (015 US2). */
  linkText?: string;
  /** "need": the user's move (their review, their vote); "link": their work waits on it. */
  linkTone?: "need" | "link";
  /** 022: a reviewed row is drawn faded, like finished work. */
  faded?: boolean;
  /** 022: the note of a review row ("fresh", "due soon", "overdue", "closed"). */
  note?: { text: string; tone: "fresh" | "soon" | "overdue" | "closed" };
}

export interface Section {
  id: "inProgress" | "done" | "waiting" | "reviewed";
  title: string;
  folded: boolean;
  /** Shown when folded: "4 items · 2 need you". */
  summary: string;
  rows: TimelineRow[];
}

export interface Footer {
  /** What loads now ("Loading the state history of 3 work items"), empty when nothing does. */
  loading: string;
  /** Items asleep (US5), each can flash its row. */
  /** `id` is the row id; `days` the working days without an update; `ref` draws the badge. */
  asleep: { id: string; title: string; days: number; ref: RefInfo; owner?: string }[];
  /** Whole team only (015 FR-012): the team data's state, said in the footer and nowhere else. */
  team?: TeamFooter;
}

/** The footer's line about the team data: loading, failed (with Retry) or nobody chosen. */
export interface TeamFooter {
  state: "idle" | "loading" | "failed" | "ready";
  /** The text while loading. */
  loading?: string;
  error?: string;
  /** Nobody is chosen: the hint "Only your work is shown. Choose teammates...". */
  nobody: boolean;
}

export interface IterationChoice {
  id: string;
  name: string;
  path?: string;
  team: string;
  start?: string;
  finish?: string;
  current: boolean;
  chosen: boolean;
}

/** The view options (the `romeo-azdo.timeline.*` settings) the page starts from; it then keeps them itself. */
export interface TimelineView {
  zoom: number;
  density: "normal" | "compact";
  groupCompleted: boolean;
  eventsAlwaysVisible: boolean;
  showWeekends: boolean;
  completionColour: "success" | "process";
  zoomModifier: "ctrl" | "shift";
  /** Working days without an update after which an InProgress item is asleep; 0 is off. */
  asleepAfterDays: number;
  /** `romeo-azdo.timeline.mergeSprints` (022): one merged bracket for the chosen sprints; unset: true. */
  mergeSprints?: boolean;
  /** `romeo-azdo.timeline.showReviews` (022): display the user's PRs to review; unset: true. */
  showReviews?: boolean;
  /** `romeo-azdo.workingHours`, normalized: the day share the Now line moves through. */
  workingHours?: WorkingHours;
}

/** The package.json defaults. */
export const DEFAULT_VIEW: TimelineView = {
  zoom: 100,
  density: "normal",
  groupCompleted: true,
  eventsAlwaysVisible: false,
  showWeekends: false,
  completionColour: "success",
  zoomModifier: "ctrl",
  asleepAfterDays: 0,
};

/** A person of the People picker (015 US1); `via` is the ticked team that locks the row. */
export interface PickerPerson {
  id: string;
  name: string;
  uniqueName?: string;
  /** The photo key of the member the team read gave (016); none for a hand-picked person. */
  personKey?: PersonKey;
  chosen: boolean;
  via?: string;
}

/** A team of the picker's Teams list; `state` is the read of its members. */
export interface PickerTeam {
  id: string;
  name: string;
  projectId: string;
  ticked: boolean;
  state: "ready" | "loading" | "failed";
  /** How many members were read (state "ready"). */
  members?: number;
}

/** The People button and picker (015 US1). `count`: the people shown (hand-picked and by team). */
export interface PeoplePicker {
  count: number;
  teams: PickerTeam[];
  people: PickerPerson[];
  /**
   * The read of the teams' members while the picker is open: "loading" draws skeleton rows,
   * "failed" says the teams could not be read, with Retry. Absent: ready.
   */
  state?: "loading" | "failed";
}

/** One person's section in Whole team (015 US2): "You" first, then by name. */
export interface PersonSection {
  /** The person's id; the folds are kept per person. */
  id: string;
  name: string;
  /** The photo key (016); none for the user (the page knows it) or a person without an identity read. */
  personKey?: PersonKey;
  you: boolean;
  folded: boolean;
  /** "2 need you · 1 asleep" (TIMELINE-25). */
  summary: string;
  sections: Section[];
  /** The team data of this person is loading: skeleton rows. */
  loading?: boolean;
  /** 022: the names of the teams the person belongs to. */
  teams?: string[];
}

/** A run of neighbouring axis days a person is off: the hatch over their rows (015 US4). */
export interface DayOffSpan {
  from: number;
  to: number;
  /** Working days of the span: the "N days off" of the summary. */
  days: number;
  /** "<name> · off We 4 – Th 5". */
  title: string;
}

/**
 * Days off of the current sprint (015 US4): the spans per person (the section's id; the user's
 * own in Mine, drawn over every row), and the days off of the whole team the axis skips.
 */
export interface DaysOffModel {
  byPerson: Record<string, DayOffSpan[]>;
  axisDaysOff: string[];
}

/** What the model holds before the whole-team views fill it: Mine, nobody chosen, no days off. */
export const NO_TEAM: Pick<TimelineModel, "scope" | "people" | "personSections" | "daysOff"> = {
  scope: "mine",
  people: { count: 0, teams: [], people: [] },
  personSections: [],
  daysOff: { byPerson: {}, axisDaysOff: [] },
};

export interface TimelineModel {
  /** The one team palette (followed teams distinct, user colours): every team badge reads it. */
  teamPalette?: TeamPalette;
  iterations: IterationChoice[];
  axis?: Axis;
  sections: Section[];
  footer: Footer;
  state: "loading" | "empty" | "noDates" | "ready";
  view: TimelineView;
  /** Refresh was pressed or the project changed, and the reload has not ended. */
  refreshing?: boolean;
  scope: Scope;
  people: PeoplePicker;
  /** Empty in Mine; in Whole team one per person, "You" first. */
  personSections: PersonSection[];
  daysOff: DaysOffModel;
  /** The types of the team backlogs from the top level down: the order of the Type values (062/FR-005). */
  typeOrder?: string[];
  /** The fields added with More filters… (062/FR-019, FR-021); their values are on the rows. Absent: none. */
  addedFields?: AddedField[];
  /** The scope toggle is disabled: not connected (015 US1). Absent: enabled. */
  scopeDisabled?: boolean;
}

/** 022: a PR the user reviewed (voted on, not theirs) with the moment of their vote. */
export interface ReviewedPr {
  pr: PullRequestFact;
  /** The user's vote (API-PR-2); never 0. */
  vote: number;
  /** `publishedDate` of the user's latest `VoteUpdate` thread (API-PR-12); absent while unknown or failed. */
  votedAt?: string;
}
