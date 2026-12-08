// Data of the canvas and the previews, taken from the recorded fixtures of the test organization
// (anonymized: the signed-in user is "You", others are placeholders such as "User 2").
// Effort values and the "changed" flags are illustrative: the fixtures have no effort values.

import { buildChain } from "../src/core/cards/hoverCard.ts";
import type {
  FilterGroup,
  MarkerProps,
  SidebarTab,
  TaskRowProps,
} from "../src/webview/components/index.ts";
import type {
  ActivityEvent,
  ActivityModel,
  ChildrenModel,
  DetailsViewModel,
  StateOption,
} from "../src/webview/detailsProtocol.ts";
import type { CardModel, PullRequestTone } from "../src/webview/protocol.ts";
import type { StationState } from "../src/core/track/stations.ts";
import type { ItemTrack, PrTrack } from "../src/core/track/itemTrack.ts";
import type { CrumbItem, StateInfo, TypeInfo } from "../src/webview/components/types.ts";
import { toneOf, type WorkItemCardModel } from "../src/core/cards/models.ts";
import {
  STATIONS,
  type Station,
  type StationId as RealStationId,
} from "../src/core/track/stations.ts";

// prettier-ignore
export const T = {
  Epic: { name: "Epic", color: "#E06C00", icon: "icon_crown" },
  Feature: { name: "Feature", color: "#773B93", icon: "icon_trophy" },
  UserStory: { name: "User Story", color: "#0098C7", icon: "icon_book" },
  Pbi: { name: "Product Backlog Item", color: "#0098C7", icon: "icon_list" },
  Task: { name: "Task", color: "#A4880A", icon: "icon_clipboard" },
  Bug: { name: "Bug", color: "#CC293D", icon: "icon_insect" },
  Spike: { name: "Spike", color: "#f2cb1d", icon: "icon_test_beaker" },
  Initiative: { name: "Initiative", color: "#5c2d91", icon: "icon_crown" },
  Issue: { name: "Issue", color: "#B4009E", icon: "icon_traffic_cone" },
} satisfies Record<string, TypeInfo>;

export const S = (name: string, category: StateInfo["category"], color?: string): StateInfo =>
  color ? { name, category, color } : { name, category };

export const NEW = S("New", "Proposed", "#b2b2b2");
export const COMMITTED = S("Committed", "InProgress", "#007acc");
export const ACTIVE = S("Active", "InProgress", "#007acc");
export const DONE = S("Done", "Completed", "#339933");
export const CLOSED = S("Closed", "Completed", "#339933");

const TITLES: Record<number, string> = {
  10: "Epic: checkout revamp",
  11: "Feature: one-page checkout",
  22: "Epic: checkout revamp",
  23: "Feature: one-page checkout",
  24: "Pay with a saved card",
  57: "Initiative: retention",
  49: "Epic: loyalty program",
  50: "Feature: points",
};
const crumb = (type: TypeInfo, id: number): CrumbItem => ({
  id,
  type,
  title: TITLES[id] ?? "",
});

const task = (
  id: number,
  title: string,
  state: StateInfo,
  assignee?: string,
): Omit<TaskRowProps, "level"> => ({
  id,
  title,
  type: T.Task,
  state,
  ...(assignee ? { assignee } : {}),
});
const ids = (
  kind: "hasDuplicates" | "duplicateOf" | "waiting",
  ...list: number[]
): MarkerProps => ({ kind, ids: list });

export type Card = CardModel;
export interface Group {
  title: string;
  badge?: string;
  badgeTone?: "accent" | "neutral";
  subtitle?: string;
  done?: number;
  inProgress?: number;
  total?: number;
  variant?: "sprint" | "other";
  cards: Card[];
  closed: Card[];
}
export interface Project {
  title: string;
  groups: Group[];
}

/** Slice A's tab bar: the Work tab alone, counting the cards listed (open and closed). */
export const workTabs = (p: Pick<Project, "groups">): SidebarTab[] => {
  const count = p.groups.reduce((n, g) => n + g.cards.length + g.closed.length, 0);
  return [
    {
      id: "work",
      label: "Work",
      count,
      highlight: false,
      accessibleLabel: `Work, ${count} items`,
    },
  ];
};

// ---- Agile (My Agile Project): Iteration 2, shared by the default team and Team C
export const AGILE: Project = {
  title: "My Agile Project",
  // Saturday 14 Nov: not a working day, so no "today" segment; 16–20 Nov left.
  groups: [
    {
      title: "Iteration 2",
      badge: "5 days left",
      badgeTone: "accent",
      subtitle: "9–20 Nov · My Agile Project Team, Team C",
      done: 2,
      inProgress: 2,
      total: 4,
      cards: [
        {
          id: 16,
          title: "[agile] Store cards securely",
          type: T.UserStory,
          state: S("Resolved", "InProgress", "#007acc"),
          effort: 5,
          changed: true,
          markers: [ids("hasDuplicates", 17)],
        },
        {
          id: 20,
          title: "Card picker crashes on empty list",
          type: T.Bug,
          state: S("Resolved", "Resolved", "#ff9d00"),
        },
      ],
      closed: [
        {
          id: 12,
          title: "[agile] Pay with a saved card",
          type: T.UserStory,
          state: CLOSED,
          breadcrumb: [crumb(T.Epic, 10), crumb(T.Feature, 11)],
          devLinkCount: 3,
          tags: ["payments", "ui"],
          tasks: [
            task(13, "Design the card picker", CLOSED, "You"),
            task(14, "Call the payments API", CLOSED, "You"),
            task(15, "Write the end-to-end test", S("New", "Proposed", "#b2b2b2")),
          ],
        },
        {
          id: 19,
          title: "[agile] Show the card's brand",
          type: T.UserStory,
          state: CLOSED,
        },
      ],
    },
  ],
};

// ---- Scrum (My Scrum project): Sprint 2 (ended yesterday, still current) and Team B's sprint
export const SCRUM_24: Card = {
  id: 24,
  title: "[scrum] Pay with a saved card",
  type: T.Pbi,
  state: COMMITTED,
  effort: 8,
  tags: ["payments", "ui"],
  breadcrumb: [crumb(T.Epic, 22), crumb(T.Feature, 23)],
  markers: [ids("waiting", 28)],
  predecessors: [{ id: 28, title: "[scrum] Store cards securely", state: NEW }],
  tasks: [
    task(25, "Design the card picker", DONE, "You"),
    task(26, "Call the payments API", S("In Progress", "InProgress", "#007acc"), "You"),
    task(27, "Write the end-to-end test", S("To Do", "Proposed", "#b2b2b2")),
  ],
};

export const SCRUM: Project = {
  title: "My Scrum project",
  // Sprint 2 ends first and has ended (API-TEAM-11: still current until 16 Nov); Team B runs
  // B Sprint 1 on other dates.
  groups: [
    {
      title: "Sprint 2",
      badge: "Ended 13 Nov",
      badgeTone: "neutral",
      subtitle: "2–13 Nov · next starts 16 Nov · My Scrum project Team",
      done: 1,
      inProgress: 2,
      total: 6,
      cards: [
        SCRUM_24,
        {
          id: 28,
          title: "[scrum] Store cards securely",
          type: T.Pbi,
          state: NEW,
          effort: 5,
          markers: [ids("hasDuplicates", 29)],
        },
        {
          id: 32,
          title: "Card picker crashes on empty list",
          type: T.Bug,
          state: COMMITTED,
          effort: 3,
          changed: true,
        },
        {
          id: 33,
          title: "Wrong card brand icon",
          type: T.Bug,
          state: NEW,
          breadcrumb: [crumb(T.Feature, 23), crumb(T.Pbi, 24)],
        },
        {
          id: 48,
          title: "Team B: misplaced bug (area B, team A sprint)",
          type: T.Bug,
          state: NEW,
          markers: [
            {
              kind: "notOnBoard",
              text: "On no sprint board: Team B did not select Sprint 2",
            },
          ],
        },
      ],
      closed: [
        {
          id: 31,
          title: "[scrum] Show the card brand",
          type: T.Pbi,
          state: DONE,
        },
      ],
    },
    {
      title: "B Sprint 1",
      badge: "5 days left",
      badgeTone: "accent",
      subtitle: "9–20 Nov · Team B",
      done: 0,
      inProgress: 0,
      total: 2,
      cards: [
        {
          id: 46,
          title: "Team B: export orders",
          type: T.Pbi,
          state: NEW,
          effort: 3,
        },
        { id: 47, title: "Team B: import orders", type: T.Pbi, state: NEW },
      ],
      closed: [],
    },
  ],
};

// ---- Inherited "Agile Custom" (My Custom project): custom state, type and level, hidden state,
// custom Completed state, disabled type.
export const CUSTOM: Project = {
  title: "My Custom project",
  groups: [
    {
      title: "Iteration 1",
      badge: "5 days left",
      badgeTone: "accent",
      subtitle: "9–20 Nov · My Custom project Team",
      done: 1,
      inProgress: 2,
      total: 4,
      cards: [
        {
          id: 51,
          title: "[custom] Earn points on purchase",
          type: T.UserStory,
          state: S("In Review", "InProgress", "#8a2be2"),
          effort: 5,
          breadcrumb: [crumb(T.Initiative, 57), crumb(T.Epic, 49), crumb(T.Feature, 50)],
          tasks: [task(53, "Points table", NEW, "You")],
        },
        {
          id: 56,
          title: "[custom] Spike: points providers",
          type: T.Spike,
          state: NEW,
          effort: 2,
          changed: true,
          breadcrumb: [crumb(T.Epic, 49), crumb(T.Feature, 50)],
        },
        {
          id: 52,
          title: "[custom] Show points balance (will sit in a hidden state)",
          type: T.UserStory,
          state: S("Resolved", "Unknown"),
        },
      ],
      closed: [
        {
          id: 54,
          title: "Points rounding error",
          type: T.Bug,
          state: S("Released", "Completed", "#00aa00"),
        },
      ],
    },
    {
      title: "Other items",
      variant: "other",
      subtitle: "On no backlog of your teams",
      total: 3,
      cards: [
        {
          id: 49,
          title: "[custom] Epic: loyalty program",
          type: T.Epic,
          state: NEW,
          breadcrumb: [crumb(T.Initiative, 57)],
        },
        {
          id: 50,
          title: "[custom] Feature: points",
          type: T.Feature,
          state: NEW,
          breadcrumb: [crumb(T.Initiative, 57), crumb(T.Epic, 49)],
        },
      ],
      closed: [
        {
          id: 55,
          title: "[custom] Legal review pending (type will be disabled)",
          type: T.Issue,
          state: CLOSED,
        },
      ],
    },
  ],
};

// A parent shown only for context: my task under a story assigned to someone else (004/FR-004).
export const CONTEXT_CARD: Card = {
  id: 12,
  title: "[agile] Pay with a saved card",
  type: T.UserStory,
  state: ACTIVE,
  assignee: "User 2",
  tags: ["payments", "ui"],
  breadcrumb: [crumb(T.Epic, 10), crumb(T.Feature, 11)],
  markers: [{ kind: "notAssigned", assignee: "User 2" }, ids("waiting", 16, 17)],
  predecessors: [
    {
      id: 16,
      title: "[agile] Store cards securely",
      state: S("Resolved", "InProgress", "#007acc"),
    },
    { id: 17, title: "[agile] Store cards securely (copy)", state: NEW },
  ],
  tasks: [
    task(13, "Design the card picker", CLOSED, "User 2"),
    task(14, "Call the payments API", ACTIVE, "You"),
    task(15, "Write the end-to-end test", NEW),
  ],
};

export const UNKNOWN_CARD = CUSTOM.groups[0]!.cards[2]!;

// prettier-ignore
export const VIEW_STATES = {
  noProject: { title: "Choose a project", text: "This window has no Azure DevOps project yet. Pick one, or set it in the settings.", actions: [{ label: "Choose project…", variant: "primary" }, { label: "Open settings", variant: "secondary" }] },
  signIn: { title: "Sign in to Azure DevOps", text: "Use your Microsoft account to see your sprint work in example-org.", actions: [{ label: "Sign in", variant: "primary" }, { label: "Use a personal access token", variant: "ghost" }], hint: "Background refreshes never open a sign-in window." },
  patRefused: { title: "Your access token was refused", text: "Azure DevOps refused the personal access token for example-org, or it has expired.", actions: [{ label: "Replace the token…", variant: "primary" }, { label: "Remove the token", variant: "secondary" }] },
  identityNotAccepted: { title: "example-org doesn't know this account yet", text: "Open the organization once in a browser and sign in with the same account, then refresh.", actions: [{ label: "Open example-org", variant: "primary" }, { label: "Refresh", variant: "secondary" }, { label: "Use a personal access token", variant: "ghost" }] },
  projectNotFound: { title: "Project not found", text: "“My Agile Projekt” isn't in example-org, or this account can't read it.", actions: [{ label: "Choose project…", variant: "primary" }] },
  offline: { title: "You're offline", text: "Azure DevOps can't be reached. Trying again every minute.", actions: [{ label: "Retry now", variant: "secondary" }] },
  error: { title: "Something went wrong", text: "TF400733: The request has been canceled. The next refresh tries again.", actions: [{ label: "Retry", variant: "secondary" }] },
  noTeam: { title: "Pick the teams you work with", text: "You aren't a member of any team in My Agile Project. Follow the teams whose sprints you want here.", actions: [{ label: "Choose teams…", variant: "primary" }] },
  noSprint: { title: "No sprint running", text: "None of the teams you follow has a current sprint: My basic project Team, Gap Team.", actions: [{ label: "Choose teams…", variant: "secondary" }], hint: "Sprints are set per team in Azure DevOps." },
} as const;

export const BANNERS = {
  stale: {
    kind: "stale",
    title: "Not up to date",
    text: "Last refreshed 14:20. Trying again.",
    actionLabel: "Retry",
  },
  throttled: {
    kind: "throttled",
    title: "Azure DevOps asked to slow down",
    text: "Refreshing again at 14:32.",
  },
  alerts: {
    kind: "alerts",
    title: "3 work items need attention",
    text: "(2 hidden by filters)",
    actionLabel: "Show only these",
  },
  alertsOne: {
    kind: "alerts",
    title: "1 work item needs attention",
    text: "",
    actionLabel: "Show only these",
  },
  alertsOnly: {
    kind: "alerts",
    title: "3 work items need attention",
    text: "",
    actionLabel: "Show all",
  },
  alertsResolved: {
    kind: "alerts",
    resolved: true,
    title: "No work items need attention",
    text: "",
    actionLabel: "Show all",
  },
} as const;

// ---- The Work tab's filters (010 story 4): the values the cards of a project have.
const CATEGORY_LABELS: Record<string, string> = {
  InProgress: "In progress",
  Proposed: "Not started",
  Resolved: "Resolved",
  Unknown: "State not in the process",
  Completed: "Completed",
  Removed: "Removed",
};
const CATEGORY_ORDER = ["InProgress", "Proposed", "Resolved", "Unknown", "Completed", "Removed"];

/** The filter groups of a project's cards, with `hidden` values (type names or category ids). */
export function filterGroups(p: Pick<Project, "groups">, hidden: string[] = []): FilterGroup[] {
  const cards = p.groups.flatMap((g) => [...g.cards, ...g.closed]);
  const types = new Map(cards.map((c) => [c.type.name, c.type.color]));
  const categories = new Set(cards.map((c) => c.state.category as string));
  return [
    {
      id: "type",
      values: [...types].map(([name, color]) => ({
        value: name,
        label: name,
        hidden: hidden.includes(name),
        color,
      })),
    },
    {
      id: "state",
      values: CATEGORY_ORDER.filter((c) => categories.has(c)).map((c) => ({
        value: c,
        label: CATEGORY_LABELS[c] ?? c,
        hidden: hidden.includes(c),
      })),
    },
  ];
}

/** The search's rotating examples for a project, as the host builds them (core/sidebar/filters.ts). */
export function searchHints(p: Pick<Project, "groups">): string[] {
  const cards = p.groups.flatMap((g) => g.cards);
  const first = cards[0];
  if (!first) return [];
  return [`#${first.id}`, (cards[1] ?? first).title];
}

// ---- Pull requests (008) and reviews (009): the seeded PRs of each project (010 T035), with
// readable titles. Reviews come from User 2; "waited" counts the team's working days.
/** A pull request of the design data: what 008 and 009 say of it (the page's card model adds the rest). */
export interface PrCard {
  key: string;
  id: number;
  repoName: string;
  title: string;
  statusLabel: string;
  /** 008's status id; "ci" while the check runs. */
  statusId?: string;
  tone: PullRequestTone;
  mine: boolean;
  author?: string;
  isDraft: boolean;
  completed: boolean;
  autoComplete?: boolean;
  ciFailed?: boolean;
  required?: boolean;
  waitedDays?: number;
  overdue?: boolean;
  updatedSinceVote?: boolean;
  vote?: { label: string; kind: "approve" | "wait" | "reject" };
  workItemIds?: number[];
  /** 020: what still stops the merge, as the boards show it. */
  next?: string;
  /** The age text of a card whose rule would leave it out (a completed one). */
  age?: string;
  /** The approvers of a card whose rule would list none (a completed one). */
  approvedBy?: string[];
}

const pr = (
  repoName: string,
  id: number,
  title: string,
  statusLabel: string,
  tone: PrCard["tone"],
  more: Partial<PrCard> = {},
): PrCard => ({
  key: `${repoName}/${id}`,
  id,
  repoName,
  title,
  statusLabel,
  tone,
  mine: true,
  isDraft: false,
  completed: false,
  ...more,
});
const reviewOf = (
  repoName: string,
  id: number,
  title: string,
  required: boolean,
  waitedDays: number,
  workItemIds: number[],
): PrCard =>
  pr(repoName, id, title, "Waiting for approval", "inFlight", {
    mine: false,
    author: "User 2",
    required,
    waitedDays,
    overdue: waitedDays >= 2,
    workItemIds,
  });

/** One project's pull requests, in the order of the PRs tab (009's order, then 008's). */
export interface ProjectPrs {
  reviews: PrCard[];
  mine: PrCard[];
  /** Branches that can be deleted (007 story 4). */
  deletable: number;
}

const prsOf = (repo: string, wi: number, ids: number[]): ProjectPrs => {
  const [draft, fail, slow, pass, req, opt, author, ship, auto] = ids as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  return {
    reviews: [
      reviewOf(repo, req, "Tokenize cards before saving them", true, 3, [wi]),
      reviewOf(repo, opt, "Refresh the card brand icons", false, 1, [wi]),
    ],
    mine: [
      pr(repo, author, "Saved cards: checkout step", "Changes requested", "yourMove", {
        next: "Answer User 2's feedback",
        workItemIds: [wi],
      }),
      pr(repo, fail, "Saved card list endpoint", "CI failed", "yourMove", {
        next: "Answer User 2's feedback · Fix the build",
        workItemIds: [wi],
      }),
      pr(repo, slow, "Empty state of the card picker", "CI running", "inFlight", {
        statusId: "ci",
        workItemIds: [wi],
      }),
      pr(repo, pass, "Check the card's expiry date", "Waiting for approval", "inFlight", {
        next: "Get 1 more approval",
        workItemIds: [wi],
      }),
      pr(repo, ship, "Remember the last card used", "Ready to complete", "ready", {
        workItemIds: [wi],
      }),
      pr(repo, auto, "Detect the card brand", "Will complete automatically", "auto", {
        workItemIds: [wi],
      }),
      pr(repo, draft, "Spike: wallet SDK", "Draft", "inFlight", {
        isDraft: true,
        next: "Publish the draft · Resolve the conflicts",
        workItemIds: [wi],
      }),
    ],
    deletable: 2,
  };
};

export const AGILE_PRS = prsOf("playground", 12, [13, 14, 15, 16, 46, 47, 48, 49, 50]);
export const SCRUM_PRS = prsOf("My Scrum project", 24, [21, 22, 23, 24, 51, 52, 53, 54, 55]);
export const CUSTOM_PRS = {
  ...prsOf("My Custom project", 51, [34, 35, 36, 37, 61, 62, 63, 64, 65]),
  deletable: 1,
};

/** A pull request of mine completed this week: green frame, at the end of "My pull requests". */
export const COMPLETED_PR: PrCard = pr(
  "My Scrum project",
  18,
  "Card picker: keyboard support",
  "Completed",
  "done",
  {
    completed: true,
    workItemIds: [24, 31, 33],
    age: "2 d",
    approvedBy: ["User 2", "User 3"],
  },
);

// ---- Tracks and "Working on" (010 story 3)

/** The ids a spec is written with (kept for the stories); the track says `done` for `finished`. */
type StationId = "branch" | "pullRequest" | "ci" | "review" | "readyToMerge" | "finished";
const STATION_NAMES: Record<StationId, string> = {
  branch: "Branch",
  pullRequest: "Pull request",
  ci: "CI",
  review: "Review",
  readyToMerge: "Ready to merge",
  finished: "Finished",
};
const STATION_IDS = Object.keys(STATION_NAMES) as StationId[];

/** The stations of a track: a state, or a state with its label; absent means not reached. */
export type TrackSpec = Partial<Record<StationId, StationState | [StationState, string]>>;

/** The stations of a design card's PR, the station to look at and its caption (the spec told short). */
export interface TrackModel {
  stations: Station[];
  lookAt: RealStationId;
  caption: string;
  morePrs?: number;
}

/** A track, from a short spec. */
export function trackOf(spec: TrackSpec, caption?: string, morePrs?: number): TrackModel {
  const drafts = STATION_IDS.map((id) => {
    const v = spec[id] ?? "notReached";
    const [state, label] = Array.isArray(v) ? v : ([v, undefined] as const);
    return { id, state, label };
  });
  const look =
    drafts.find((st) => st.state === "yourMove") ??
    drafts.find((st) => st.state !== "passed") ??
    drafts[5]!;
  const toId = (id: StationId): TrackModel["lookAt"] => (id === "finished" ? "merged" : id);
  return {
    stations: drafts.map((st) => ({
      id: toId(st.id),
      state: st.state,
      ...(st.label ? { lead: st.label } : {}),
    })),
    lookAt: toId(look.id),
    caption:
      caption ??
      [STATION_NAMES[look.id], look.label ?? (look.state === "yourMove" ? "your move" : undefined)]
        .filter(Boolean)
        .join(" · "),
    ...(morePrs ? { morePrs } : {}),
  };
}

const PUSHED = { branch: "passed", pullRequest: "passed" } as const;
const REVIEWED = { ...PUSHED, ci: "passed", review: "passed" } as const;

/** The track of the design data's cards, by id. */
export const TRACKS: Record<number, TrackModel> = {
  // Agile
  16: trackOf({ ...PUSHED, ci: ["yourMove", "failed"], review: "inFlight" }),
  20: trackOf({ ...REVIEWED, readyToMerge: "passed", finished: "passed" }),
  12: trackOf({ ...REVIEWED, readyToMerge: "passed", finished: "passed" }),
  // Scrum
  24: trackOf({
    ...PUSHED,
    ci: "passed",
    review: ["inFlight", "waiting for votes"],
  }),
  28: trackOf({ ...REVIEWED, readyToMerge: "passed", finished: "yourMove" }),
  32: trackOf({ branch: "passed", pullRequest: ["inFlight", "draft"] }),
  33: trackOf({ branch: ["notReached", "local branch"] }, "Branch · local branch"),
  48: trackOf({}),
  // Custom
  51: trackOf({
    ...REVIEWED,
    readyToMerge: "passed",
    finished: ["inFlight", "In Review"],
  }),
  56: trackOf({ ...PUSHED, ci: ["inFlight", "running"] }),
  54: trackOf({ ...REVIEWED, readyToMerge: "passed", finished: "passed" }),
};

/** The cards being worked on, per project title: this window's branch first. */
export const WORKING_ON: Record<string, { id: number; mark: "here" | "worktree" }[]> = {
  "My Agile Project": [{ id: 16, mark: "here" }],
  "My Scrum project": [
    { id: 24, mark: "here" },
    { id: 33, mark: "worktree" },
  ],
  "My Custom project": [{ id: 56, mark: "here" }],
};

/** A card with its mark, when it is being worked on (its track comes with its `card`). */
export const withTrack = (project: string, card: Card): Card => {
  const mark = WORKING_ON[project]?.find((w) => w.id === card.id)?.mark;
  return { ...card, ...(mark ? { workingOn: mark } : {}) };
};

// ---- The card model of every card (018 FR-002): the legacy fields above, told as the shared model.

/** The stations of a card from its track; none: nothing reached. */
const stationsOf = (track: TrackModel | undefined): Station[] =>
  STATIONS.map((id) => track?.stations.find((st) => st.id === id) ?? { id, state: "notReached" });

/** The item track (038) of a design card: one PR from its stations, or the branch hint, or nothing. */
function itemTrackOf(
  card: Card,
  track: TrackModel | undefined,
  stations: Station[],
): ItemTrack & { more: number } {
  const category = card.state.category;
  const started = category === "InProgress" || category === "Resolved";
  const merged = stations.at(-1)?.state === "passed";
  const branch = stations[0]!;
  if (category === "Removed") return { prs: [], open: 0, merged: 0, removed: true, more: 0 };
  if (!merged && stations[1]!.state === "notReached") {
    const hint = !started
      ? undefined
      : branch.state === "passed"
        ? "Branch pushed"
        : branch.lead
          ? "Local branch"
          : "No branch yet";
    return { prs: [], open: 0, merged: 0, ...(hint ? { hint } : {}), more: 0 };
  }
  if (merged) return { prs: [], open: 0, merged: 1, more: 0 };
  const id = 100 + card.id;
  const pr: PrTrack = {
    key: `repo-1:${id}`,
    id,
    title: card.title,
    status: stations[1]!.lead === "draft" ? "draft" : "active",
    stations,
  };
  const look =
    stations.find((st) => st.state === "yourMove") ?? stations.find((st) => st.state !== "passed");
  const name = look ? STATION_NAMES[look.id === "merged" ? "finished" : look.id] : "";
  const note = look?.lead;
  const next: ItemTrack["next"] =
    look?.state === "yourMove"
      ? {
          kind: look.id === "ci" ? "fixCi" : look.id === "review" ? "answerReview" : "complete",
          pr: id,
          text: `${look.id === "ci" ? "Fix CI" : look.id === "review" ? "Answer review" : "Complete"} · !${id}`,
          yourMove: true,
        }
      : look
        ? {
            kind: "inFlight",
            pr: id,
            text: [name, note, `!${id}`].filter(Boolean).join(" · "),
            yourMove: false,
          }
        : undefined;
  return { prs: [pr], open: 1, merged: 0, ...(next ? { next } : {}), more: 0 };
}

/** A work item card of the design data as the model the cards draw (name and category, tone, parts). */
export function cardModelOf(project: string, card: Card): WorkItemCardModel {
  const track = TRACKS[card.id];
  const stations = stationsOf(track);
  const yourMove = stations.some((st) => st.state === "yourMove");
  const inFlight = stations.some((st) => st.state === "inFlight");
  const mark = WORKING_ON[project]?.find((w) => w.id === card.id)?.mark;
  const parent = card.breadcrumb?.at(-1);
  const rows = card.tasks ?? [];
  const count = (...c: StateInfo["category"][]) =>
    rows.filter((r) => c.includes(r.state.category)).length;
  const category = card.state.category;
  const done = category === "Completed" || category === "Removed";
  const mine = card.assignee === undefined || card.assignee === "You";
  // What it waits for, as the hover card tells it (no sprint dates in the design data).
  const chain = card.predecessors?.length
    ? buildChain({
        self: { id: card.id, title: card.title },
        predecessors: card.predecessors.map((p) => ({
          id: p.id,
          title: p.title,
          type: card.type,
          state: p.state,
        })),
        successors: [],
      })
    : undefined;
  return {
    key: String(card.id),
    workItem: card.id,
    tone: toneOf({ yourMove, category, inFlight }),
    ...(done ? { faded: true } : {}),
    ...(category === "Removed" ? { dashed: true } : {}),
    level: "requirement",
    type: card.type.name,
    id: String(card.id),
    title: card.title,
    state: card.state.name,
    category,
    ...(mine ? {} : { readOnly: true }),
    yourMove,
    assignee: { name: card.assignee ?? "You" },
    here: mark !== undefined,
    ...(mark ? { hereKind: mark === "here" ? ("current" as const) : ("worktree" as const) } : {}),
    ...(parent
      ? { parent: { id: parent.id, title: parent.title ?? "", type: parent.type.name } }
      : {}),
    tags: card.tags ?? [],
    blockers: (card.predecessors ?? []).map((w) => ({
      kind: "waits" as const,
      text: `Waits on #${w.id} · User 2 · ${w.state.name}`,
    })),
    ...(rows.length
      ? {
          tasks: {
            todo: count("Proposed", "Unknown"),
            doing: count("InProgress", "Resolved"),
            done: count("Completed"),
            prs: 0,
          },
        }
      : {}),
    ...(card.effort !== undefined ? { effort: String(card.effort) } : {}),
    fold: rows.map((r) => ({
      kind: "task" as const,
      id: r.id,
      title: r.title,
      category: r.state.category,
      ...(r.assignee ? { person: { name: r.assignee } } : {}),
      prs: [],
    })),
    ...(chain ? { chain } : {}),
    itemTrack: itemTrackOf(card, track, stations),
  };
}

// The cards of the projects carry their model, so a story or a test that takes a card from the data
// draws it as the host would.
for (const project of [AGILE, SCRUM, CUSTOM])
  for (const group of project.groups)
    for (const card of [...group.cards, ...group.closed])
      card.card = cardModelOf(project.title, card);
CONTEXT_CARD.card = cardModelOf("My Agile Project", CONTEXT_CARD);

// ---- The details panel (012): view models of one listed item per process, as the host builds them.

const OPTIONS = (names: [string, string, string][], current: string, from: string): StateOption[] =>
  names.map(([name, category, color]) => ({
    name,
    category,
    color,
    current: name === current,
    confirm: false,
    tooltip: name === current ? "Current state" : `Move #24 from ${from} to ${name}`,
  }));

const DESCRIPTION = {
  label: "Description",
  html: "<p>Returning customers pick one of their saved cards at checkout instead of typing the number again. The card list comes from the payments service; the default card is selected first.</p><ul><li>Show the last four digits, the brand and the expiry date.</li><li>An expired card is listed but cannot be picked.</li><li>“Use another card” opens today’s form.</li></ul>",
};
const CRITERIA = {
  label: "Acceptance Criteria",
  html: "<ol><li>Given a customer with two saved cards, the default one is selected.</li><li>Given an expired card, it is shown greyed with “Expired 08/26”.</li></ol>",
};
const WEB = "https://dev.azure.com/example-org/example/_workitems/edit/24";
const LINKS = [
  { label: "Checkout flow", url: "https://figma.com/file/example-1" },
  {
    label: "Saved cards: empty state",
    url: "https://figma.com/file/example-2",
  },
];
const TYPE_COLOR = T.Task.color;
const TYPE_ICON = T.Task.icon;
const TASK_STATES = (current: string, id: number): StateOption[] =>
  (
    [
      ["To Do", "Proposed", "#b2b2b2"],
      ["In Progress", "InProgress", "#007acc"],
      ["Done", "Completed", "#339933"],
    ] as [string, string, string][]
  ).map(([name, category, color]) => ({
    name,
    category,
    color,
    current: name === current,
    confirm: name === "Done",
    tooltip: name === current ? "Current state" : `Move #${id} from ${current} to ${name}`,
  }));
const withStates = (rows: ChildrenModel["rows"]): ChildrenModel["rows"] =>
  rows.map((r) => ({ ...r, rev: 3, states: TASK_STATES(r.state, r.id) }));
const TASKS = (type: string): ChildrenModel => ({
  mode: "tasks",
  canAddTask: true,
  taskTypes: [],
  taskType: { name: type, color: TYPE_COLOR, icon: TYPE_ICON },
  rows: withStates([
    {
      id: 25,
      type,
      title: "Design the card picker",
      state: "Done",
      stateColor: "#339933",
      category: "Completed",
      typeColor: TYPE_COLOR,
      typeIcon: TYPE_ICON,
      assignee: "You",
      branches: ["payments-web: 25-card-picker"],
    },
    {
      id: 26,
      type,
      title: "Call the payments API",
      state: "In Progress",
      stateColor: "#007acc",
      category: "InProgress",
      typeColor: TYPE_COLOR,
      typeIcon: TYPE_ICON,
      assignee: "You",
      branches: ["payments-web: 26-call-payments-api"],
      pullRequests: [{ id: 59, title: "Call the payments API" }, { id: 62 }],
    },
    {
      id: 27,
      type,
      title: "Write the end-to-end test",
      state: "To Do",
      stateColor: "#b2b2b2",
      category: "Proposed",
      typeColor: TYPE_COLOR,
      typeIcon: TYPE_ICON,
    },
  ]),
});
const ACT = (
  dateText: string,
  day: string,
  kind: ActivityEvent["kind"],
  group: ActivityEvent["group"],
  text: string,
  more: Partial<ActivityEvent> = {},
): ActivityEvent => ({
  date: dateText,
  dateText,
  day,
  year: 2026,
  kind,
  group,
  text,
  ...more,
});
/** A ready activity for the details screens (14 events, newest first). */
const READY_ACTIVITY: ActivityModel = (() => {
  const events: ActivityEvent[] = [
    ACT("Today, 09:02", "Friday", "state", "states", "moved it from Approved to Committed", {
      who: "You",
      state: COMMITTED,
    }),
    ACT("26 Nov, 16:40", "Thursday", "ci", "ci", "failed on PR !57 in 4 min: 2 tests", {
      who: "CI",
      result: "failed",
      link: "https://dev.azure.com/example-org/example/_build/results?buildId=57",
    }),
    ACT(
      "26 Nov, 15:12",
      "Thursday",
      "push",
      "pullRequests",
      "pushed 2 commits to feature/24-saved-cards",
      {
        who: "You",
      },
    ),
    ACT("26 Nov, 14:30", "Thursday", "prCreated", "pullRequests", "created PR !57 into main", {
      who: "You",
      link: "https://dev.azure.com/example-org/example/_git/app/pullrequest/57",
    }),
    ACT("25 Nov, 11:05", "Wednesday", "vote", "reviews", "approved PR !57", {
      who: "User 2",
      vote: 10,
    }),
    ACT(
      "24 Nov, 10:15",
      "Tuesday",
      "push",
      "pullRequests",
      "pushed 3 commits to feature/24-saved-cards",
      {
        who: "You",
      },
    ),
    ACT("23 Nov, 09:48", "Monday", "ci", "ci", "passed on PR !55 in 3 min", {
      who: "CI",
      result: "succeeded",
    }),
    ACT("20 Nov, 17:20", "Friday", "prCompleted", "pullRequests", "completed PR !55", {
      who: "User 2",
    }),
    ACT("20 Nov, 16:02", "Friday", "vote", "reviews", "approved PR !55", {
      who: "User 3",
      vote: 10,
    }),
    ACT("19 Nov, 13:44", "Thursday", "state", "states", "moved it from New to Approved", {
      who: "User 3",
      state: { name: "Approved", category: "Proposed", color: "#b2b2b2" },
    }),
    ACT("18 Nov, 15:30", "Wednesday", "prCreated", "pullRequests", "created PR !55 into main", {
      who: "You",
    }),
    ACT("17 Nov, 10:10", "Tuesday", "ci", "ci", "failed on PR !54 in 2 min", {
      who: "CI",
      result: "failed",
    }),
    ACT("16 Nov, 09:30", "Monday", "push", "pullRequests", "pushed to feature/24-saved-cards", {
      who: "You",
    }),
    ACT("16 Nov, 09:02", "Monday", "state", "states", "created it in New", {
      who: "User 3",
      state: NEW,
    }),
  ];
  const count = (g: ActivityEvent["group"]) => events.filter((e) => e.group === g).length;
  return {
    state: "ready",
    events,
    kinds: [
      { kind: "states", label: "States", count: count("states") },
      {
        kind: "pullRequests",
        label: "Pull requests",
        count: count("pullRequests"),
      },
      { kind: "reviews", label: "Reviews", count: count("reviews") },
      { kind: "ci", label: "CI", count: count("ci") },
    ],
    spansYears: false,
  };
})();
const EMPTY_PARTS = {
  actions: { more: [] },
  branches: { rows: [], canNewBranch: false },
  beforeCompletion: { items: [] },
  dependencies: { predecessors: [], successors: [] },
  activity: { state: "notLoaded", events: [], kinds: [], spansYears: false },
} satisfies Partial<DetailsViewModel>;

const SCRUM_DETAILS: DetailsViewModel = {
  status: "ready",
  header: {
    breadcrumb: [{ id: 23, type: T.Feature, title: "One-page checkout" }],
    type: T.Pbi,
    id: 24,
    title: "Pay with a saved card",
    badges: [
      { label: "Effort", value: "8" },
      { label: "Business Value", value: "200" },
    ],
    tags: ["payments", "ui"],
    area: { name: "Payments", path: "My Scrum project\\Payments" },
    iteration: {
      name: "Sprint 3",
      path: "My Scrum project\\Sprint 3",
      current: true,
    },
    assignee: { name: "You" },
    webUrl: WEB,
    designLinks: LINKS,
  },
  stateBar: {
    states: OPTIONS(
      [
        ["New", "Proposed", "#b2b2b2"],
        ["Approved", "Proposed", "#b2b2b2"],
        ["Committed", "InProgress", "#007acc"],
        ["Done", "Completed", "#339933"],
      ],
      "Committed",
      "Committed",
    ),
  },
  richText: [DESCRIPTION, CRITERIA],
  children: TASKS("Task"),
  fields: {
    groups: [
      {
        label: "Details",
        rows: [
          { label: "Priority", value: { kind: "text", text: "2" } },
          { label: "Effort", value: { kind: "text", text: "8" } },
          { label: "Business Value", value: { kind: "text", text: "200" } },
          { label: "Value Area", value: { kind: "text", text: "Business" } },
        ],
      },
      {
        label: "History",
        rows: [
          {
            label: "Created",
            value: {
              kind: "person",
              name: "User 2",
              dateText: "9 Nov",
              dateFull: "Monday 9 November 2026, 09:12:00",
            },
          },
          {
            label: "Changed",
            value: {
              kind: "person",
              name: "You",
              dateText: "12 min ago",
              dateFull: "Friday 27 November 2026, 10:42:00",
            },
          },
        ],
      },
    ],
    more: [
      { label: "Backlog Priority", value: { kind: "text", text: "1999" } },
      { label: "Board Column", value: { kind: "text", text: "Committed" } },
      { label: "Board Column Done", value: { kind: "text", text: "No" } },
      {
        label: "State Change Date",
        value: {
          kind: "date",
          text: "Mon, 09:02",
          full: "Monday 23 November 2026, 09:02:14",
        },
      },
      { label: "Authorized As", value: { kind: "person", name: "You" } },
      { label: "Comment Count", value: { kind: "text", text: "2" } },
    ],
  },
  nav: { canGoBack: true, pinned: false, backTo: 23 },
  rev: 7,
  ...EMPTY_PARTS,
  // As the board draws a listed item: the action bar, the PR is the next step.
  actions: {
    primary: { action: "createPullRequest" },
    checkout: {
      branch: "feature/24-pay-with-saved-card",
      menu: ["deleteBranch"],
    },
    more: ["reload"],
  },
  activity: READY_ACTIVITY,
  branches: {
    rows: [
      {
        name: "feature/24-pay-with-saved-card",
        repository: "payments-web",
        repoId: "payments-web",
        checkedOut: true,
      },
      { name: "feature/24-card-list-api", repository: "payments-api", repoId: "payments-api" },
    ],
    canNewBranch: false,
  },
  // One open predecessor and a required field in the way; a predecessor that ends after the sprint
  // starts (risk) and a successor that does not.
  beforeCompletion: {
    items: [
      {
        kind: "predecessor",
        id: 28,
        title: "Store cards securely",
        assignee: "User 2",
        state: S("Committed", "InProgress", "#007acc"),
      },
      { kind: "requiredField", name: "Acceptance Criteria" },
    ],
  },
  dependencies: {
    predecessors: [
      {
        id: 28,
        title: "Store cards securely",
        state: "Committed",
        category: "InProgress",
        stateColor: "#007acc",
        sprint: "Sprint 4",
        risk: true,
      },
    ],
    successors: [
      {
        id: 31,
        title: "Show saved cards in the app",
        state: "New",
        category: "Proposed",
        stateColor: "#b2b2b2",
        sprint: "Sprint 5",
        risk: false,
      },
    ],
  },
};

const AGILE_DETAILS: DetailsViewModel = {
  ...SCRUM_DETAILS,
  beforeCompletion: { items: [] },
  dependencies: { predecessors: [], successors: [] },
  header: {
    ...SCRUM_DETAILS.header!,
    type: T.UserStory,
    badges: [
      { label: "Story Points", value: "5" },
      { label: "Priority", value: "2" },
    ],
    area: { name: "Payments", path: "My Agile Project\\Payments" },
    iteration: {
      name: "Iteration 2",
      path: "My Agile Project\\Iteration 2",
      current: true,
    },
  },
  stateBar: {
    states: OPTIONS(
      [
        ["New", "Proposed", "#b2b2b2"],
        ["Active", "InProgress", "#007acc"],
        ["Resolved", "InProgress", "#007acc"],
        ["Closed", "Completed", "#339933"],
      ],
      "Active",
      "Active",
    ),
  },
  richText: [DESCRIPTION, { ...CRITERIA, label: "Acceptance Criteria" }],
  children: TASKS("Task"),
  fields: {
    groups: [
      {
        label: "Planning",
        rows: [
          { label: "Story Points", value: { kind: "text", text: "5" } },
          { label: "Priority", value: { kind: "text", text: "2" } },
        ],
      },
      {
        label: "Classification",
        rows: [{ label: "Value Area", value: { kind: "text", text: "Business" } }],
      },
      {
        label: "History",
        rows: [
          {
            label: "Created",
            value: {
              kind: "person",
              name: "User 2",
              dateText: "9 Nov",
              dateFull: "Monday 9 November 2026, 09:12:00",
            },
          },
          {
            label: "Changed",
            value: {
              kind: "person",
              name: "You",
              dateText: "12 min ago",
              dateFull: "Friday 27 November 2026, 10:42:00",
            },
          },
        ],
      },
    ],
    more: [],
  },
  nav: { canGoBack: false, pinned: false },
};

/** A custom process: its own states, a children list of other items, no parent, a pinned tab. */
const CUSTOM_DETAILS: DetailsViewModel = {
  ...SCRUM_DETAILS,
  beforeCompletion: { items: [] },
  dependencies: { predecessors: [], successors: [] },
  header: {
    ...SCRUM_DETAILS.header!,
    breadcrumb: [],
    type: T.Spike,
    id: 56,
    title: "Spike: points providers",
    badges: [{ label: "Effort", value: "2" }],
    tags: [],
    area: { name: "Loyalty", path: "My Custom project\\Loyalty" },
    iteration: {
      name: "Iteration 1",
      path: "My Custom project\\Iteration 1",
      current: true,
    },
    assignee: undefined,
    designLinks: [],
  },
  stateBar: {
    states: OPTIONS(
      [
        ["New", "Proposed", "#b2b2b2"],
        ["In Review", "InProgress", "#8a2be2"],
        ["Approved", "InProgress", "#007acc"],
        ["Shipped", "Completed", "#339933"],
      ],
      "In Review",
      "In Review",
    ),
  },
  richText: [{ ...DESCRIPTION, html: DESCRIPTION.html.replace(/<ul>.*<\/ul>/, "") }],
  children: {
    mode: "children",
    canAddTask: false,
    taskTypes: [],
    rows: [
      {
        id: 58,
        type: "Issue",
        title: "Compare two providers",
        state: "New",
        stateColor: "#b2b2b2",
        category: "Proposed",
        typeColor: T.Issue.color,
        typeIcon: T.Issue.icon,
        assignee: "User 2",
      },
      {
        id: 59,
        type: "Issue",
        title: "Write the findings",
        state: "New",
        stateColor: "#b2b2b2",
        category: "Proposed",
        typeColor: T.Issue.color,
        typeIcon: T.Issue.icon,
      },
    ],
  },
  fields: {
    groups: [
      {
        label: "",
        rows: [
          { label: "Effort", value: { kind: "text", text: "2" } },
          {
            label: "Created",
            value: {
              kind: "person",
              name: "You",
              dateText: "9 Nov",
              dateFull: "Monday 9 November 2026, 09:12:00",
            },
          },
        ],
      },
    ],
    more: [],
  },
  nav: { canGoBack: true, pinned: true },
};

export const DETAILS = {
  agile: AGILE_DETAILS,
  scrum: SCRUM_DETAILS,
  custom: CUSTOM_DETAILS,
};

/** A page with nothing to read (loading, the item can't be read, signed out). */
export const detailsStatus = (
  status: Exclude<DetailsViewModel["status"], "ready">,
): DetailsViewModel => ({
  ...SCRUM_DETAILS,
  status,
  id: 99,
  header: undefined,
  stateBar: undefined,
  richText: [],
  children: { mode: "children", rows: [], canAddTask: false, taskTypes: [] },
  fields: { groups: [], more: [] },
});

// The next steps of a listed item (012 story 3): the action bar and the branches.
const BRANCH = "feature/24-pay-with-saved-card";
const LINKED = [
  {
    name: BRANCH,
    repository: "payments-web",
    repoId: "payments-web",
    checkedOut: true,
    ahead: 3,
    behind: 0,
  },
  {
    name: "feature/24-card-list-api",
    repository: "payments-api",
    repoId: "payments-api",
    ahead: 1,
    behind: 2,
  },
];
const withNext = (next: Pick<DetailsViewModel, "actions" | "branches">): DetailsViewModel => ({
  ...SCRUM_DETAILS,
  ...next,
});
const MORE = ["reload"] as const;

export const NEXT_STEPS = {
  createBranch: withNext({
    actions: { primary: { action: "createBranch" }, more: [...MORE] },
    branches: { rows: [], canNewBranch: false },
  }),
  checkout: withNext({
    actions: {
      checkout: { branch: BRANCH, menu: ["deleteBranch"], primary: true },
      more: [...MORE],
    },
    branches: {
      rows: [
        { name: BRANCH, repository: "payments-web", repoId: "payments-web", ahead: 3, behind: 0 },
      ],
      canNewBranch: false,
    },
  }),
  createPullRequest: withNext({
    actions: {
      primary: { action: "createPullRequest" },
      checkout: { branch: BRANCH, menu: ["deleteBranch"] },
      more: [...MORE],
    },
    branches: {
      rows: [{ ...LINKED[0]!, canCreatePullRequest: true as const }, LINKED[1]!],
      canNewBranch: false,
    },
  }),
  draftPullRequest: withNext({
    actions: {
      primary: { action: "publish", prId: 57 },
      checkout: { branch: BRANCH, menu: ["deleteBranch"] },
      more: ["openPullRequest", ...MORE],
    },
    branches: {
      rows: [
        { ...LINKED[0]!, pullRequests: [{ id: 57, isDraft: true, status: "Draft" }] },
        LINKED[1]!,
      ],
      canNewBranch: false,
    },
  }),
  publishedPullRequest: withNext({
    actions: {
      primary: { action: "openPullRequest", prId: 57 },
      checkout: { branch: BRANCH, menu: ["deleteBranch"] },
      more: [...MORE],
    },
    branches: {
      rows: [
        {
          ...LINKED[0]!,
          pullRequests: [{ id: 57, isDraft: false, status: "Waiting for 1 approval" }],
        },
        LINKED[1]!,
      ],
      canNewBranch: false,
    },
  }),
  /** Not in the user's list: the branch names only. */
  notListed: withNext({
    actions: { more: ["reload"] },
    branches: {
      rows: [
        { name: BRANCH, repository: "payments-web" },
        { name: "feature/24-card-list-api", repository: "payments-api" },
      ],
      canNewBranch: false,
    },
  }),
};
