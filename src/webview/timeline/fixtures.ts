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
  PersonSection,
  DayOffSpan,
  OffPerson,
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

// Fixture positions are written as days from the first sprint's start (Mo 16); the axis begins earlier.
const FIRST_DAY = AXIS!.days.findIndex((d) => d.date === "2026-11-16");
const at = (n: number): number => FIRST_DAY + n;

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
      from: at(0),
      to: at(2),
      kind: "state",
      label: "Planned",
      notStarted: "light",
      colour: "#b2b2b2",
    },
    { from: at(2), to: at(7.4), kind: "state", label: "Underway", colour: "#007acc" },
  ],
  marks: [],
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
      from: at(3),
      to: at(5),
      kind: "phase",
      phase: "draft",
      label: "Draft",
      colour: "#007acc",
    },
    {
      from: at(5),
      to: at(7.4),
      kind: "phase",
      phase: "review",
      label: "Review",
      colour: "#007acc",
      dashed: true,
    },
  ],
  marks: [{ at: at(6.5), kind: "ci", tone: "bad", count: 1, tooltip: ["CI failed"] }],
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
      to: at(7.4),
      kind: "phase",
      waiting: true,
      label: "Waiting for your vote",
    },
  ],
  marks: [],
  action: { kind: "checkout", label: "Checkout", key: `repo/${String(id)}` },
  expandable: false,
});

export const REVIEWS: TimelineRow[] = [
  review(52, "Retry webhooks that time out", "User 2", at(3.2), "Th 19"),
  review(55, "Cache the iteration lookups", "User 3", at(4.1), "Fr 20"),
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

const YOU_SECTION: PersonSection = {
  id: "me",
  name: "You",
  you: true,
  folded: false,
  summary: "2 need you · 1 asleep",
  sections: SECTIONS,
};

/** Whole team, nobody chosen: only the user's section, the picker lists the teams' members. */
export const WHOLE_TEAM_NOBODY: TimelineModel = {
  ...READY,
  scope: "team",
  personSections: [{ ...YOU_SECTION, summary: "" }],
  footer: { loading: "", asleep: [], team: { state: "idle", nobody: true } },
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

// Other people's sections (015 US2): read-only rows, ids prefixed by the person's.
const IRIS = { id: "iris", name: "Iris Mendel" };
const theirs = (pid: string, row: TimelineRow, extra: Partial<TimelineRow> = {}): TimelineRow => ({
  ...row,
  id: `${pid}/${row.id.replace(/^i/, "")}`,
  readOnly: true,
  label: { ...row.label, next: undefined, here: undefined },
  ...extra,
});

/** A PR of another person: CI failed without details, an approximate start, what links it to you. */
const theirPr: TimelineRow = {
  id: `${IRIS.id}/p145`,
  kind: "pr",
  readOnly: true,
  label: {
    ref: { kind: "pr", id: 145, prState: "active" },
    linkedRef: { kind: "item", id: 147, type: T.Task, state: active },
    title: "Throttle requests by token bucket",
    subtitle: "Add the token bucket",
  },
  spans: [
    {
      from: at(1.5),
      to: at(3.5),
      kind: "phase",
      phase: "implementation",
      label: "Implementing",
      approximate: true,
      colour: "#007acc",
    },
    {
      from: at(3.5),
      to: at(7.4),
      kind: "phase",
      phase: "review",
      label: "Waiting on reviewers · 0 of 2 approvals",
      colour: "#007acc",
      dashed: true,
    },
  ],
  marks: [{ at: 4, kind: "ci", tone: "bad", count: 1, tooltip: ["CI failed"] }],
  side: { text: "CI failed", tone: "bad" },
  linkText: "Iris waits",
  linkTone: "need",
  expandable: false,
};
const theirTask: TimelineRow = {
  id: `${IRIS.id}/t148`,
  kind: "task",
  readOnly: true,
  label: {
    ref: { kind: "item", id: 148, type: T.Task, state: active },
    title: "Document the request limits",
  },
  spans: [
    {
      from: at(3),
      to: at(7.4),
      kind: "state",
      label: "Underway",
      colour: "#007acc",
      approximate: true,
    },
  ],
  marks: [],
  expandable: false,
};

/** A row of WAITING FOR REVIEW of another person (015 US3): read-only, from publication to now. */
const waitsFor = (
  pid: string,
  id: number,
  title: string,
  meta: string,
  from: number,
  extra: { you?: boolean; loading?: boolean; days?: number } = {},
): TimelineRow => ({
  id: `${pid}/r${String(id)}`,
  kind: "review",
  readOnly: true,
  label: {
    ref: { kind: "pr", id, prState: "active" },
    title,
    meta,
    ...(extra.you ? { metaTone: "you" as const } : {}),
  },
  spans: [
    {
      from,
      to: at(7.4),
      kind: "phase",
      waiting: true,
      label: extra.loading ? "waiting" : `waiting ${String(extra.days ?? 2)} d`,
      ...(extra.loading ? { approximate: true } : {}),
    },
  ],
  marks: [],
  expandable: false,
  ...(extra.loading ? { busy: true } : {}),
});

export const IRIS_WAITING: TimelineRow[] = [
  waitsFor(IRIS.id, 45, "Let people pick the report columns", "your PR", at(3.2), {
    you: true,
  }),
  waitsFor(IRIS.id, 160, "Cache the team list", "Tom Reyes · required", at(4.1)),
  waitsFor(IRIS.id, 162, "Show the API limits in the docs", "Maya Okafor · required", at(3.6), {
    loading: true,
  }),
];

export const IRIS_SECTIONS: Section[] = [
  {
    id: "inProgress",
    title: "PLANNED",
    folded: false,
    summary: "3 items",
    rows: [
      theirs(IRIS.id, item(141, "Throttle requests"), {
        expandable: true,
        expanded: true,
        children: [theirPr, theirTask],
        linkText: "your review 5 h",
        linkTone: "need",
      }),
      theirs(IRIS.id, item(143, "Export the audit log"), {
        linkText: "Iris waits",
        linkTone: "need",
      }),
      theirs(IRIS.id, item(146, "Export times out for large teams"), {
        linkText: "your #124 waits on it",
        linkTone: "link",
      }),
    ],
  },
  {
    id: "waiting",
    title: "WAITING FOR REVIEW",
    folded: false,
    summary: "3 waiting",
    rows: IRIS_WAITING,
  },
  {
    id: "done",
    title: "DONE",
    folded: true,
    summary: "1 Finished",
    rows: [theirs(IRIS.id, finished)],
  },
];

const person = (id: string, name: string, over: Partial<PersonSection> = {}): PersonSection => ({
  id,
  name,
  you: false,
  folded: false,
  summary: "",
  sections: [],
  ...over,
});

export const IRIS_PERSON = person(IRIS.id, IRIS.name, {
  summary: "your #124 waits on Iris · 1 review for you · 3 PRs wait for Iris's review",
  sections: IRIS_SECTIONS,
});
export const TOM_FOLDED = person("tom", "Tom Reyes", {
  folded: true,
  summary: "2 PRs wait for Tom's review · 1 asleep",
  sections: [
    {
      ...IRIS_SECTIONS[0]!,
      rows: [theirs("tom", item(171, "Import the holiday calendar"))],
    },
  ],
});
export const MAYA_EMPTY = person("maya", "Maya Okafor", { summary: "" });
/** No work item, and one PR waits for their review: the section folded (015 US3). */
export const MAYA_WAITING = person("maya", "Maya Okafor", {
  summary: "1 PR waits for Maya Okafor's review",
  sections: [
    {
      id: "waiting",
      title: "WAITING FOR REVIEW",
      folded: true,
      summary: "1 waiting",
      rows: [waitsFor("maya", 170, "Rename the export columns", "Iris Mendel", at(5.2))],
    },
  ],
});
export const SAM_LOADING = person("sam", "Sam Ortega", { loading: true });

const teamModel = (
  people: PersonSection[],
  team: NonNullable<TimelineModel["footer"]["team"]>,
  footer: Partial<TimelineModel["footer"]> = {},
): TimelineModel => ({
  ...WHOLE_TEAM_CHOSEN,
  // The asleep check is on, so the footer names the owners of what sleeps.
  view: { ...WHOLE_TEAM_CHOSEN.view, asleepAfterDays: 5 },
  personSections: people,
  footer: { loading: "", asleep: [], ...footer, team },
});

const ASLEEP_OWNERS: TimelineModel["footer"]["asleep"] = [
  {
    id: "i125",
    title: "Show the NOW line",
    days: 4,
    ref: { kind: "item", id: 125, type: T.UserStory, state: active },
    owner: "You",
  },
  {
    id: "iris/171",
    title: "Import the holiday calendar",
    days: 4,
    ref: { kind: "item", id: 171, type: T.UserStory, state: active },
    owner: "Iris Mendel",
  },
];

/** Whole team, ready: You open, Iris open (one row expanded), Tom folded, Maya without work. */
export const WHOLE_TEAM_READY: TimelineModel = teamModel(
  [YOU_SECTION, IRIS_PERSON, TOM_FOLDED, MAYA_WAITING],
  { state: "ready", nobody: false },
  { asleep: ASLEEP_OWNERS },
);

/** Whole team, ready, while the publication dates of waiting PRs are read (the footer says so). */
export const WHOLE_TEAM_PUBLICATION_LOADING: TimelineModel = teamModel(
  [YOU_SECTION, IRIS_PERSON, TOM_FOLDED, MAYA_WAITING],
  {
    state: "ready",
    loading: "Reading when 1 pull request was published",
    nobody: false,
  },
);

/** Whole team, the people's work being read: their headers and skeleton rows; the text is in the footer. */
export const WHOLE_TEAM_WORK_LOADING: TimelineModel = teamModel(
  [YOU_SECTION, { ...IRIS_PERSON, loading: true, sections: [], summary: "" }, SAM_LOADING],
  {
    state: "loading",
    loading: "Loading the team's work: the work items of 2 people",
    nobody: false,
  },
);

/** Whole team, the people's work could not be read: only You, the error and Retry in the footer. */
export const WHOLE_TEAM_WORK_FAILED: TimelineModel = teamModel([YOU_SECTION], {
  state: "failed",
  error: "Azure DevOps did not answer.",
  nobody: false,
});

/** Whole team, ready, asleep owners named in the footer. */
export const WHOLE_TEAM_ASLEEP: TimelineModel = teamModel(
  [YOU_SECTION, IRIS_PERSON],
  { state: "ready", nobody: false },
  { asleep: ASLEEP_OWNERS },
);

// Days off (015 US4): the axis days marked with who is off, and the spans of each person.
const daySpanOf = (name: string, from: string, to = from): DayOffSpan => {
  const days = AXIS!.days;
  const a = days.findIndex((d) => d.date === from);
  const b = days.findIndex((d) => d.date === to);
  const label = (i: number): string => days[i]!.label;
  return {
    from: a,
    to: b + 1,
    days: b - a + 1,
    title: `${name} · off ${a === b ? label(a) : `${label(a)} – ${label(b)}`}`,
  };
};

/** The axis with the people off on each date (the user first, as the model gives it). */
export const axisWithOff = (off: Record<string, OffPerson[]>) => ({
  ...AXIS!,
  days: AXIS!.days.map((d) => (off[d.date] ? { ...d, off: off[d.date]! } : d)),
});

const YOU_OFF: OffPerson = { name: "You", you: true };
const offBy = (name: string): OffPerson => ({ name, you: false });

/** Mine with the user's own day off on Fr 27: striped over every row, a dashed tick at the day ("OFF" in its tooltip). */
export const MINE_DAYS_OFF: TimelineModel = {
  ...READY,
  axis: axisWithOff({ "2026-11-27": [YOU_OFF] }),
  daysOff: { byPerson: { me: [daySpanOf("You", "2026-11-27")] }, axisDaysOff: [] },
};

const IRIS_OFF = [
  daySpanOf(IRIS.name, "2026-11-18", "2026-11-19"),
  daySpanOf(IRIS.name, "2026-11-27"),
];

/** Whole team with days off: Iris We 18 – Th 19 and Fr 27; Fr 27 also You, Tom and Maya ("+1"). */
export const WHOLE_TEAM_DAYS_OFF: TimelineModel = {
  ...WHOLE_TEAM_READY,
  axis: axisWithOff({
    "2026-11-18": [offBy(IRIS.name)],
    "2026-11-19": [offBy(IRIS.name)],
    "2026-11-27": [YOU_OFF, offBy(IRIS.name), offBy("Maya Okafor"), offBy("Tom Reyes")],
  }),
  daysOff: {
    byPerson: {
      me: [daySpanOf("You", "2026-11-27")],
      [IRIS.id]: IRIS_OFF,
      tom: [daySpanOf("Tom Reyes", "2026-11-27")],
      maya: [daySpanOf("Maya Okafor", "2026-11-27")],
    },
    axisDaysOff: [],
  },
  personSections: WHOLE_TEAM_READY.personSections.map((p) => ({
    ...p,
    summary: [p.summary, p.id === IRIS.id ? "3 days off" : "1 day off"].filter(Boolean).join(" · "),
  })),
};

/** The same with Th 19 a day off of the whole team: its band crosses the headers, under Iris' stripes. */
export const WHOLE_TEAM_DAY_BAND: TimelineModel = {
  ...WHOLE_TEAM_DAYS_OFF,
  axis: {
    ...WHOLE_TEAM_DAYS_OFF.axis!,
    weekends: true,
    days: WHOLE_TEAM_DAYS_OFF.axis!.days.map((d) =>
      d.date === "2026-11-19" ? { ...d, dayOff: true } : d,
    ),
  },
};

/** Mine, today (We 25) is the user's day off: OFF must not meet the NOW label. */
export const MINE_TODAY_OFF: TimelineModel = {
  ...READY,
  axis: axisWithOff({ "2026-11-25": [YOU_OFF] }),
  daysOff: { byPerson: { me: [daySpanOf("You", "2026-11-25")] }, axisDaysOff: [] },
};

/** Whole team, today is the day off of You and Iris. */
export const WHOLE_TEAM_TODAY_OFF: TimelineModel = {
  ...WHOLE_TEAM_READY,
  axis: axisWithOff({ "2026-11-25": [YOU_OFF, offBy(IRIS.name)] }),
  daysOff: {
    byPerson: {
      me: [daySpanOf("You", "2026-11-25")],
      [IRIS.id]: [daySpanOf(IRIS.name, "2026-11-25")],
    },
    axisDaysOff: [],
  },
};

// Find (042): a closed item carries what it holds (`inside`), as the host sends it.
const hidden = (row: TimelineRow) => ({ id: row.id, label: row.label });
const closedItem = (row: TimelineRow, children: TimelineRow[]): TimelineRow => ({
  ...row,
  expandable: true,
  expanded: false,
  inside: children.map(hidden),
});

/** The closed item of a folded person, with a Task the search finds under it. */
export const TOM_TASK: TimelineRow = {
  ...theirTask,
  id: "tom/t172",
  label: {
    ref: { kind: "item", id: 172, type: T.Task, state: active },
    title: "Export the holiday calendar",
  },
};
export const TOM_CLOSED: TimelineRow = closedItem(
  theirs("tom", item(171, "Import the holiday calendar")),
  [TOM_TASK],
);
export const FIND_TEAM: TimelineModel = teamModel(
  [
    YOU_SECTION,
    IRIS_PERSON,
    { ...TOM_FOLDED, sections: [{ ...IRIS_SECTIONS[0]!, rows: [TOM_CLOSED] }] },
  ],
  { state: "ready", nobody: false },
);

// Filters (062): tags on item and Task rows, and on a pull request row that names a Task the Task's.
const tagged = (row: TimelineRow, ...tags: string[]): TimelineRow => ({
  ...row,
  values: { tags },
});

const FILTER_SECTIONS: Section[] = SECTIONS.map((s) => ({
  ...s,
  rows:
    s.id === "inProgress"
      ? [
          tagged(
            item(124, "Export the sprint report as CSV", {
              expandable: true,
              expanded: true,
              children: [childPr],
            }),
            "api",
          ),
          tagged(item(125, "Show the NOW line"), "web"),
          item(126, "Warn about missing dates"),
        ]
      : s.id === "done"
        ? [tagged(finished, "api")]
        : s.rows,
}));

/** Mine with a pull request row under a tagged item, and two reviews, which fade while filtered. */
export const FILTER_MINE: TimelineModel = { ...READY, sections: FILTER_SECTIONS };

const TAGGED_TASK = tagged(TOM_TASK, "urgent");

/** Whole team: only a Task under a folded person has the tag "urgent". */
export const FILTER_TEAM: TimelineModel = teamModel(
  [
    { ...YOU_SECTION, sections: FILTER_SECTIONS },
    IRIS_PERSON,
    {
      ...TOM_FOLDED,
      sections: [
        {
          ...IRIS_SECTIONS[0]!,
          rows: [
            tagged(
              {
                ...TOM_CLOSED,
                inside: [
                  { id: TAGGED_TASK.id, label: TAGGED_TASK.label, values: TAGGED_TASK.values! },
                ],
              },
              "api",
            ),
          ],
        },
      ],
    },
  ],
  { state: "ready", nobody: false },
);
