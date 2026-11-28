// Models of the timeline page for its stories and tests: placeholder data, a fixed "now".
import { T } from "../../../design/data.ts";
import { DEFAULT_VIEW, NO_TEAM } from "../../core/timeline/types.ts";
import { buildAxis } from "../../core/timeline/axis.ts";
import type {
  IterationChoice,
  PickerPerson,
  TimelineModel,
  TimelineRow,
  Section,
} from "../../core/timeline/types.ts";

export const NOW = new Date(2026, 10, 25, 11, 0);

export const ITERATIONS: IterationChoice[] = [
  {
    id: "s7",
    name: "Sprint 7",
    team: "Web team",
    start: "2026-11-16",
    finish: "2026-11-27",
    current: true,
    chosen: true,
  },
  {
    id: "s6",
    name: "Sprint 6",
    team: "Web team",
    start: "2026-11-02",
    finish: "2026-11-13",
    current: false,
    chosen: false,
  },
];

export const AXIS = buildAxis({
  iterations: [
    {
      id: "s7",
      name: "Sprint 7 · Web team",
      start: "2026-11-16",
      finish: "2026-11-27",
    },
  ],
  workingDays: [1, 2, 3, 4, 5],
  now: NOW,
});

const active = {
  name: "Underway",
  category: "InProgress",
  color: "#007acc",
} as const;
const done = {
  name: "Finished",
  category: "Completed",
  color: "#339933",
} as const;

const item = (id: number, title: string, extra: Partial<TimelineRow> = {}): TimelineRow => ({
  id: `i${String(id)}`,
  kind: "item",
  label: {
    ref: { kind: "item", id, type: T.UserStory, state: active },
    title,
    state: "Underway",
    next: { text: "Waiting for review", tone: "inFlight" },
  },
  spans: [
    {
      from: 0,
      to: 2,
      kind: "state",
      label: "Planned",
      hatched: true,
      colour: "#b2b2b2",
    },
    { from: 2, to: 7.4, kind: "state", label: "Underway", colour: "#007acc" },
  ],
  marks: [],
  dimmed: false,
  expandable: false,
  ...extra,
});

const pr: TimelineRow = {
  id: "p41",
  kind: "pr",
  label: {
    ref: {
      kind: "pr",
      id: 41,
      prState: "active",
      needsYou: "Waiting for your review",
    },
    title: "Write the CSV rows",
    state: "1 of 2 approvals",
    next: { text: "Waiting for your review", tone: "yourMove" },
  },
  spans: [
    {
      from: 3,
      to: 5,
      kind: "phase",
      phase: "draft",
      label: "Draft",
      colour: "#007acc",
    },
    {
      from: 5,
      to: 7.4,
      kind: "phase",
      phase: "review",
      label: "Review",
      colour: "#007acc",
      dashed: true,
    },
  ],
  marks: [{ at: 6.5, kind: "ci", tone: "bad", count: 1, tooltip: ["CI failed"] }],
  dimmed: false,
  expandable: false,
};

const finished = item(130, "Export the report", {
  label: {
    ref: { kind: "item", id: 130, type: T.UserStory, state: done },
    title: "Export the report",
  },
  marks: [
    {
      at: 8,
      kind: "finish",
      tone: "ok",
      count: 1,
      tooltip: ["Finished Fr 20"],
    },
  ],
});

const childPr: TimelineRow = {
  ...pr,
  id: "p41c",
  label: { ...pr.label, next: undefined },
  dimmed: false,
};
/** An item that can open: `expanded` and `children` as the host sends them. */
const openable = (id: number, title: string, expanded: boolean): TimelineRow =>
  item(id, title, {
    expandable: true,
    expanded,
    children: expanded ? [childPr] : undefined,
  });

const review = (
  id: number,
  title: string,
  author: string,
  from: number,
  published: string,
): TimelineRow => ({
  id: `rrepo/${String(id)}`,
  kind: "review",
  label: {
    ref: {
      kind: "pr",
      id,
      prState: "active",
      needsYou: "Waiting for your review",
    },
    title,
    meta: `${author} · published ${published}`,
  },
  spans: [
    {
      from,
      to: 7.4,
      kind: "phase",
      waiting: true,
      label: "Waiting for your vote",
    },
  ],
  marks: [],
  action: { kind: "checkout", label: "Checkout", key: `repo/${String(id)}` },
  dimmed: false,
  expandable: false,
});

export const REVIEWS: TimelineRow[] = [
  review(52, "Retry webhooks that time out", "User 2", 3.2, "Th 19"),
  review(55, "Cache the iteration lookups", "User 3", 4.1, "Fr 20"),
];

export const SECTIONS: Section[] = [
  {
    id: "inProgress",
    title: "In progress",
    folded: false,
    summary: "3 items · 1 needs you",
    rows: [
      openable(124, "Export the sprint report as CSV", false),
      pr,
      item(125, "Show the NOW line"),
    ],
  },
  {
    id: "waiting",
    title: "Waiting for review",
    folded: false,
    summary: "2 waiting",
    rows: REVIEWS,
  },
  {
    id: "done",
    title: "Finished",
    folded: false,
    summary: "1 Finished",
    rows: [finished],
  },
];

const withFirst = (row: TimelineRow, sections = SECTIONS): Section[] =>
  sections.map((s, i) => (i === 0 ? { ...s, rows: [row, ...s.rows.slice(1)] } : s));

const footer = { loading: "", asleep: [] };

export const READY: TimelineModel = {
  iterations: ITERATIONS,
  axis: AXIS,
  sections: SECTIONS,
  footer,
  state: "ready",
  view: DEFAULT_VIEW,
  ...NO_TEAM,
};
export const LOADING: TimelineModel = {
  iterations: ITERATIONS,
  axis: AXIS,
  sections: [],
  footer: { loading: "Loading work items…", asleep: [] },
  state: "loading",
  view: DEFAULT_VIEW,
  ...NO_TEAM,
};
export const EMPTY: TimelineModel = {
  iterations: ITERATIONS,
  axis: AXIS,
  sections: [],
  footer,
  state: "empty",
  view: DEFAULT_VIEW,
  ...NO_TEAM,
};
export const NO_DATES: TimelineModel = {
  iterations: ITERATIONS.map((i) => ({
    ...i,
    start: undefined,
    finish: undefined,
  })),
  sections: [],
  footer,
  state: "noDates",
  view: DEFAULT_VIEW,
  ...NO_TEAM,
};

/** Item 124 is open and shows its pull request. */
export const EXPANDED: TimelineModel = {
  ...READY,
  sections: withFirst(openable(124, "Export the sprint report as CSV", true)),
};
/** Open on its own: the pull request needs the reader (the user has not chosen). */
export const AUTO_EXPANDED: TimelineModel = {
  ...READY,
  sections: withFirst(
    item(124, "Export the sprint report as CSV", {
      expandable: true,
      expanded: true,
      children: [
        {
          ...childPr,
          label: {
            ...childPr.label,
            next: { text: "Waiting for your review", tone: "yourMove" },
          },
        },
      ],
    }),
  ),
};

/** Item 125 has not moved for 4 working days: zZ on its bar and in the footer. */
export const ASLEEP: TimelineModel = {
  ...READY,
  sections: SECTIONS.map((s) =>
    s.id === "inProgress"
      ? {
          ...s,
          rows: s.rows.map((r) =>
            r.id === "i125"
              ? {
                  ...r,
                  spans: r.spans.map((sp) => ({
                    ...sp,
                    asleep: true,
                    asleepDays: 4,
                  })),
                }
              : r,
          ),
        }
      : s,
  ),
  footer: {
    loading: "",
    asleep: [
      {
        id: "i125",
        title: "Show the NOW line",
        days: 4,
        ref: { kind: "item", id: 125, type: T.UserStory, state: active },
      },
    ],
  },
};

const WEB = { id: "t1", name: "Web team", projectId: "p1" };
const API = { id: "t2", name: "API team", projectId: "p1" };
const candidate = (id: string, name: string, over: Partial<PickerPerson> = {}): PickerPerson => ({
  id,
  name,
  uniqueName: `${name.toLowerCase().replace(" ", ".")}@example.org`,
  chosen: false,
  ...over,
});

/** Whole team, nobody chosen: only the user's section, the picker lists the teams' members. */
export const WHOLE_TEAM_NOBODY: TimelineModel = {
  ...READY,
  scope: "team",
  people: {
    count: 0,
    teams: [
      { ...WEB, ticked: false, state: "ready", members: 4 },
      { ...API, ticked: false, state: "ready", members: 3 },
    ],
    people: [
      candidate("a", "Hugo Lambert"),
      candidate("b", "Jonah Price"),
      candidate("c", "Kai Larson"),
    ],
  },
};

/** Whole team, the Web team ticked and Iris picked by hand: four people shown. */
export const WHOLE_TEAM_CHOSEN: TimelineModel = {
  ...WHOLE_TEAM_NOBODY,
  people: {
    count: 4,
    teams: [
      { ...WEB, ticked: true, state: "ready", members: 4 },
      { ...API, ticked: false, state: "ready", members: 3 },
    ],
    people: [
      candidate("i", "Iris Mendel", { chosen: true }),
      candidate("t", "Tom Reyes", { chosen: true, via: "Web team" }),
      candidate("m", "Maya Okafor", { chosen: true, via: "Web team" }),
      candidate("s", "Sam Ortega", { chosen: true, via: "Web team" }),
      candidate("a", "Hugo Lambert"),
      candidate("b", "Jonah Price"),
    ],
  },
};

/** Whole team, the teams' members being read. */
export const WHOLE_TEAM_LOADING: TimelineModel = {
  ...WHOLE_TEAM_NOBODY,
  people: {
    count: 1,
    state: "loading",
    teams: [],
    people: [candidate("i", "Iris Mendel", { chosen: true })],
  },
};

/** Whole team, the teams could not be read: Retry; the chosen people stay. */
export const WHOLE_TEAM_FAILED: TimelineModel = {
  ...WHOLE_TEAM_NOBODY,
  people: {
    count: 1,
    state: "failed",
    teams: [],
    people: [candidate("i", "Iris Mendel", { chosen: true })],
  },
};

/** Not connected: the scope toggle is disabled. */
export const NOT_CONNECTED: TimelineModel = { ...EMPTY, scopeDisabled: true };
