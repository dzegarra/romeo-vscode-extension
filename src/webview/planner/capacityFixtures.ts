// Plans and capacity reads of the Capacity planner's stories and tests (035): two teams with different cadences,
// a few people, Task hours and estimates. Placeholder data; "today" is the day of `fixtures.ts`.
import { T } from "../../../design/data.ts";
import { parseDay, type Day } from "../../core/planner/dates.ts";
import type { Availability } from "../../core/planner/people/availability.ts";
import type {
  Cadence,
  CapacityData,
  CapacityLoad,
  PlanItem,
  PlanOptionValues,
  PlannerHostMessage,
  PlanSnapshot,
  PlannerModel,
} from "../plannerProtocol.ts";

const d = (iso: string): Day => parseDay(iso) as Day;

const sprints = (name: string, first: string, days: number, count: number) =>
  Array.from({ length: count }, (_, i) => {
    const start = d(first) + i * days;
    return {
      name: `${name} ${String(i + 42 - (name === "Iteration" ? 29 : 0))}`,
      start,
      end: start + days - 3,
    };
  });

/** Team A: two-week sprints; Team B: three-week iterations. */
export const CAPACITY_CADENCES: Cadence[] = [
  { key: "a", teams: ["Team A"], sprints: sprints("Sprint", "2026-12-07", 14, 3) },
  { key: "b", teams: ["Team B"], sprints: sprints("Iteration", "2026-11-30", 21, 3) },
].map((c) => ({
  ...c,
  // The team's own sprint paths, which capacity is matched by.
  sprints: c.sprints.map((s) => ({
    ...s,
    teamPaths: Object.fromEntries(c.teams.map((t) => [t, `Project\\${s.name}`])),
  })),
}));

const level = (id: string, name: string, rank: number, types: string[]) => ({
  id,
  name,
  rank,
  types,
});
const requirement = level("lvl.req", `${T.Pbi.name}s`, 2, [T.Pbi.name]);

const TYPES = [
  { name: T.Pbi.name, color: T.Pbi.color, icon: T.Pbi.icon },
  { name: T.Bug.name, color: T.Bug.color, icon: T.Bug.icon },
];

const story = (
  id: number,
  title: string,
  lane: string,
  sprint: string,
  extra: Partial<PlanItem> = {},
): PlanItem => ({
  id,
  rev: id,
  title,
  type: T.Pbi.name,
  category: "InProgress",
  level: "requirement",
  lane,
  iterationPath: `Project\\${sprint}`,
  tone: "committed",
  badges: [],
  effort: 3,
  ...extra,
});

const RAW_ITEMS: PlanItem[] = [
  story(1204, "Search filters", "Team A", "Sprint 42"),
  story(1207, "Offline mode", "Team A", "Sprint 43", {
    category: "Proposed",
    tone: "new",
    effort: 5,
  }),
  story(1211, "Export orders as CSV", "Team A", "Sprint 42", {
    category: "Completed",
    tone: "done",
  }),
  story(1215, "Usage charts", "Team A", "Sprint 44", { category: "Proposed", tone: "new" }),
  story(1219, "Report builder", "Team A", "Sprint 43", { category: "Proposed", tone: "new" }),
  story(1301, "Audit log export", "Team B", "Iteration 13", { effort: 2 }),
  story(1305, "Crash on save", "Team B", "Iteration 14", {
    level: "bug",
    type: T.Bug.name,
    effort: 3,
  }),
  story(1310, "Role editor", "Team B", "Iteration 14", { category: "Proposed", tone: "new" }),
];

const PEOPLE = [
  { key: "you", name: "You" },
  { key: "u2", name: "User 2" },
  { key: "u3", name: "User 3" },
  { key: "u4", name: "User 4" },
];

const ASSIGNED: Record<number, string | undefined> = {
  1204: "you",
  1207: "you",
  1211: "u2",
  1215: "u2",
  1219: undefined,
  1301: "u2",
  1305: "u4",
  1310: undefined,
};

const ITEMS: PlanItem[] = RAW_ITEMS.map((i) => {
  const key = ASSIGNED[i.id];
  const name = PEOPLE.find((p) => p.key === key)?.name;
  return key && name ? { ...i, assignee: { key, name } } : i;
});

export const CAPACITY_OPTIONS: PlanOptionValues = {
  colourByEpic: true,
  hideTitlePrefixes: false,
  refreshOnReturn: true,
  genericLinks: false,
  filterArrows: "resting",
};

const snapshot: PlanSnapshot = {
  release: { kind: "node", path: "Project\\Release 3" },
  levels: { requirement, portfolio: [] },
  cadences: CAPACITY_CADENCES,
  items: ITEMS,
  types: TYPES,
};

const planMessage = (options: Partial<PlanOptionValues> = {}): PlannerHostMessage => ({
  type: "model",
  seq: 0,
  model: {
    plan: snapshot,
    footer: "Release 3 · 8 items · Team A, Team B",
    releaseLabel: "Release 3",
    options: { ...CAPACITY_OPTIONS, ...options },
  } satisfies PlannerModel,
});

const avail = (
  person: string,
  team: string,
  sprint: string,
  hours: Record<string, number>,
): Availability => ({ person, team, sprint: `Project\\${sprint}`, hours, daysOff: [] });

const AVAILABILITY: Availability[] = [
  ...["Sprint 42", "Sprint 43", "Sprint 44"].flatMap((s) => [
    avail("you", "Team A", s, { Development: 40 }),
    avail("u2", "Team A", s, { Development: 60 }),
    avail("u3", "Team A", s, { Development: 30, Testing: 30 }),
  ]),
  ...["Iteration 13", "Iteration 14", "Iteration 15"].flatMap((s) => [
    avail("u2", "Team B", s, { Development: 30 }),
    avail("u4", "Team B", s, { Testing: 60 }),
  ]),
];

const estimateLoads = (): CapacityLoad[] =>
  ITEMS.map((i) => {
    return {
      team: i.lane ?? "",
      sprint: i.iterationPath,
      item: {
        id: i.id,
        category: i.category === "Unknown" ? "Proposed" : i.category,
        amount: i.effort ?? 0,
      },
    };
  });

const base: Pick<CapacityData, "people" | "activities" | "requirementType" | "taskHoursAvailable"> =
  {
    people: PEOPLE,
    activities: ["Development", "Testing"],
    requirementType: T.Pbi.name,
    taskHoursAvailable: true,
  };

const settings = {
  conversion: { kind: "ratio", unitsPerDay: 1, focus: 1, hoursPerDay: 8 },
  activityRules: [],
} as const;

const estimates: CapacityData = {
  ...base,
  mode: "pbiEstimates",
  conversion: settings.conversion,
  availability: AVAILABILITY,
  loads: estimateLoads(),
  velocity: [],
  settings: { ...settings, mode: "pbiEstimates", activityRules: [] },
  projectKey: "example-org/Project",
};

const taskHours: CapacityData = {
  ...base,
  mode: "taskHours",
  conversion: settings.conversion,
  availability: AVAILABILITY,
  loads: [
    ["Team A", "Sprint 42", "you", 12, "InProgress"],
    ["Team A", "Sprint 42", "you", 6, "Completed"],
    ["Team A", "Sprint 43", "you", 36, "Proposed"],
    ["Team A", "Sprint 42", "u2", 30, "InProgress"],
    ["Team A", "Sprint 44", "u2", 52, "Proposed"],
    ["Team B", "Iteration 13", "u4", 14, "InProgress"],
  ].map(([team, sprint, assignee, amount, category], i) => ({
    team: team as string,
    sprint: `Project\\${sprint as string}`,
    item: {
      id: 9000 + i,
      assignee: assignee as string,
      activity: "Development",
      amount: amount as number,
      category: category as "InProgress",
    },
  })),
  velocity: [],
  settings: { ...settings, mode: "taskHours", activityRules: [] },
  projectKey: "example-org/Project",
};

const off: CapacityData = {
  ...base,
  availability: [],
  loads: [],
  velocity: [],
  settings: { ...settings, activityRules: [] },
  projectKey: "example-org/Project",
};

const capacityMessage = (data: CapacityData): PlannerHostMessage => ({ type: "capacity", ...data });

const screen = (
  data: CapacityData,
  options: Partial<PlanOptionValues> = {},
): PlannerHostMessage[] => [
  { type: "loading", loading: false },
  planMessage(options),
  capacityMessage(data),
];

export const CAPACITY_BY_TEAM_ESTIMATES = screen(estimates);
export const CAPACITY_BY_TEAM_TASK_HOURS = screen(taskHours);
export const CAPACITY_BY_PERSON = screen(estimates, { grouping: "person" });
export const CAPACITY_OFF = screen(off);

// A team without sprints (060): the release iteration is its one sprint, beside the teams above.
const RELEASE_PATH = "Project\\Release 3";
const releaseLong: Cadence = {
  key: "release",
  teams: ["Team K"],
  sprints: [
    {
      name: "Release 3",
      start: d("2026-11-30"),
      end: d("2027-01-29"),
      teamPaths: { "Team K": RELEASE_PATH },
    },
  ],
};
const onRelease = (id: number, title: string, extra: Partial<PlanItem> = {}): PlanItem =>
  story(id, title, "Team K", "Release 3", {
    span: [d("2026-11-30"), d("2027-01-29")],
    wholeRelease: true,
    assignee: { key: "u6", name: "User 6" },
    ...extra,
  });

const releaseLongItems: PlanItem[] = [
  onRelease(1802, "Reply templates", { effort: 5 }),
  onRelease(1803, "Tag incoming requests", { category: "Proposed", tone: "new" }),
  onRelease(1804, "Attachments are lost on forward", { level: "bug", type: T.Bug.name }),
];

const releaseLongData: CapacityData = {
  ...taskHours,
  people: [...PEOPLE, { key: "u6", name: "User 6" }],
  availability: [...AVAILABILITY, avail("u6", "Team K", "Release 3", { Development: 270 })],
  loads: [
    ...taskHours.loads,
    ...releaseLongItems.map((i, n): CapacityLoad => ({
      team: "Team K",
      sprint: RELEASE_PATH,
      item: {
        id: 9100 + n,
        assignee: "u6",
        activity: "Development",
        amount: [60, 40, 16][n] ?? 0,
        category: n === 1 ? "Proposed" : "InProgress",
      },
    })),
  ],
};

/** By team, Task hours: Team K works without sprints; User 6 has a meter over the release iteration. */
export const CAPACITY_BY_TEAM_RELEASE_LONG: PlannerHostMessage[] = [
  { type: "loading", loading: false },
  {
    type: "model",
    seq: 0,
    model: {
      plan: {
        ...snapshot,
        cadences: [...CAPACITY_CADENCES, releaseLong],
        items: [...ITEMS, ...releaseLongItems],
      },
      footer: "Release 3 · 11 items · Team A, Team B, Team K",
      releaseLabel: "Release 3",
      options: CAPACITY_OPTIONS,
    } satisfies PlannerModel,
  },
  capacityMessage(releaseLongData),
];
