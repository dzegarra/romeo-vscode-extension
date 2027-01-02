// Plans of the planner page for its stories and tests: placeholder data and a fixed "today".
import { T } from "../../../design/data.ts";
import { parseDay, type Day } from "../../core/planner/dates.ts";
import type {
  Cadence,
  Level,
  Levels,
  PlanItem,
  PlanOptionValues,
  PlanSnapshot,
  PlanTone,
  PlannerHostMessage,
  PlannerModel,
} from "../plannerProtocol.ts";

const d = (iso: string): Day => parseDay(iso) as Day;

/** The fixed local day of the stories and tests. */
export const TODAY = d("2026-12-10");

const sprints = (names: string, from: string, weeks: number, count: number, created: number) => {
  const first = d(from);
  return Array.from({ length: count }, (_, i) => ({
    name: `${names} ${String(i + 1)}`,
    start: first + i * weeks * 7,
    end: first + i * weeks * 7 + weeks * 7 - 3,
    ...(i >= created ? { projected: true as const } : {}),
  }));
};

/** The two-week cadence of the fixtures. */
export const twoWeeks: Cadence = {
  key: "2w",
  teams: ["Team A", "Team B"],
  sprints: sprints("Sprint", "2026-11-16", 2, 6, 4),
};
const threeWeeks: Cadence = {
  key: "3w",
  teams: ["Team C"],
  sprints: sprints("Iteration", "2026-11-09", 3, 4, 3),
};
const fourWeeks: Cadence = {
  key: "4w",
  teams: ["Team D"],
  sprints: sprints("Cycle", "2026-11-16", 4, 3, 2),
};

const level = (id: string, name: string, rank: number, types: string[]): Level => ({
  id,
  name,
  rank,
  types,
});
const plural = (name: string): string => name + "s";
const epics = level("lvl.group", plural(T.Epic.name), 0, [T.Epic.name]);
const features = level("lvl.card", plural(T.Feature.name), 1, [T.Feature.name]);
const requirements = level("lvl.req", plural(T.Pbi.name), 2, [T.Pbi.name]);

const agile: Levels = {
  requirement: requirements,
  card: features,
  group: epics,
  portfolio: [epics, features],
};
/** Basic: one portfolio level and no group level above the cards. */
const basic: Levels = {
  requirement: level("lvl.req", plural(T.Issue.name), 1, [T.Issue.name]),
  card: level("lvl.card", plural(T.Epic.name), 0, [T.Epic.name]),
  portfolio: [level("lvl.card", plural(T.Epic.name), 0, [T.Epic.name])],
};

const TYPES = [T.Epic, T.Feature, T.Pbi, T.Bug, T.Issue].map(({ name, color, icon }) => ({
  name,
  color,
  icon,
}));

let rev = 1;
const item = (
  id: number,
  title: string,
  type: { name: string },
  level: PlanItem["level"],
  extra: Partial<PlanItem> = {},
): PlanItem => ({
  id,
  rev: rev++,
  title,
  type: type.name,
  category: "InProgress",
  level,
  iterationPath: "Project\\Release 3",
  tone: "committed" as PlanTone,
  badges: [],
  ...extra,
});
const at = (cadence: Cadence, n: number): [Day, Day] => {
  const s = cadence.sprints[n] ?? cadence.sprints[0];
  return [s?.start ?? 0, s?.end ?? 0];
};
const pbi = (
  id: number,
  title: string,
  parentId: number,
  lane: string,
  cadence: Cadence,
  n: number,
  extra: Partial<PlanItem> = {},
): PlanItem =>
  item(id, title, T.Pbi, "requirement", {
    parentId,
    lane,
    span: at(cadence, n),
    effort: (id % 4) + 1,
    ...extra,
  });

const laneItems = (lane: string, cadence: Cadence, base: number, group: string): PlanItem[] => [
  item(base, group, T.Epic, "group", { lane }),
  item(base + 1, `One-page ${group.toLowerCase()}`, T.Feature, "card", { lane, parentId: base }),
  item(base + 2, `Saved options of ${group.toLowerCase()}`, T.Feature, "card", {
    lane,
    parentId: base,
    tone: "new",
    category: "Proposed",
  }),
  pbi(base + 3, "Pay with a saved card", base + 1, lane, cadence, 0, {
    tone: "done",
    category: "Completed",
  }),
  pbi(base + 4, "Validate the address", base + 1, lane, cadence, 1),
  pbi(base + 5, "Show the order total", base + 1, lane, cadence, 1, {
    tone: "new",
    category: "Proposed",
  }),
  pbi(base + 6, "Tokenise the card", base + 2, lane, cadence, 2, {
    tone: "new",
    category: "Proposed",
    badges: ["late"],
  }),
  item(base + 7, "Total drops the cents on a refund", T.Bug, "bug", {
    parentId: base + 1,
    lane,
    span: at(cadence, 2),
  }),
];

const plan = (
  cadences: Cadence[],
  items: PlanItem[],
  levels: Levels = agile,
  release: PlanSnapshot["release"] = { kind: "node", path: "Project\\Release 3" },
): PlanSnapshot => ({ release, levels, cadences, items, types: TYPES });

export const OPTIONS: PlanOptionValues = {
  colourByEpic: true,
  hideTitlePrefixes: false,
  refreshOnReturn: true,
  genericLinks: false,
  filterArrows: "resting",
};

/** The plan message of a fixture, whole (037: `model` is a `PlannerModel`). */
export const planModelMessage = (model: PlannerModel): PlannerHostMessage => ({
  type: "model",
  seq: 0,
  model,
});

/** The plan of the first model message of a fixture. */
export const planModelOf = (messages: readonly PlannerHostMessage[]): PlannerModel => {
  const m = messages.find((x) => x.type === "model");
  if (m?.type !== "model") throw new Error("fixture: no plan");
  return m.model as PlannerModel;
};

const planMessage = (snapshot: PlanSnapshot, footer: string): PlannerHostMessage =>
  planModelMessage({ plan: snapshot, footer, releaseLabel: "Release 3", options: OPTIONS });

/** Team A and Team B share one cadence: one header row. */
export const ONE_CADENCE: PlannerHostMessage[] = [
  { type: "loading", loading: false },
  planMessage(
    plan(
      [twoWeeks],
      [
        ...laneItems("Team A", twoWeeks, 100, "Checkout revamp"),
        ...laneItems("Team B", twoWeeks, 200, "Notifications"),
      ],
    ),
    "Release 3 · 12 items · Team A, Team B",
  ),
];

/** Team A and B (two weeks) and Team C (three weeks): two header rows. */
export const TWO_CADENCES: PlannerHostMessage[] = [
  { type: "loading", loading: false },
  planMessage(
    plan(
      [twoWeeks, threeWeeks],
      [
        ...laneItems("Team A", twoWeeks, 100, "Checkout revamp"),
        ...laneItems("Team B", twoWeeks, 200, "Notifications"),
        ...laneItems("Team C", threeWeeks, 300, "Reports export"),
      ],
    ),
    "Release 3 · 18 items · Team A, Team B, Team C",
  ),
];

/** Three cadences (two, three and four weeks): three header rows. */
export const THREE_CADENCES: PlannerHostMessage[] = [
  { type: "loading", loading: false },
  planMessage(
    plan(
      [twoWeeks, threeWeeks, fourWeeks],
      [
        ...laneItems("Team A", twoWeeks, 100, "Checkout revamp"),
        ...laneItems("Team C", threeWeeks, 300, "Reports export"),
        ...laneItems("Team D", fourWeeks, 400, "Search relevance"),
      ],
    ),
    "Release 3 · 18 items · Team A, Team C, Team D",
  ),
];

/** Basic: no group level above the cards, so every card sits in one group with no name. */
export const BASIC: PlannerHostMessage[] = [
  { type: "loading", loading: false },
  planMessage(
    plan(
      [twoWeeks],
      [
        item(10, "Checkout", T.Epic, "card", { lane: "Team A" }),
        item(11, "Search", T.Epic, "card", { lane: "Team A" }),
        item(12, "Pay with a saved card", T.Issue, "requirement", {
          lane: "Team A",
          parentId: 10,
          span: at(twoWeeks, 0),
          effort: 2,
        }),
        item(13, "Validate the address", T.Issue, "requirement", {
          lane: "Team A",
          parentId: 10,
          span: at(twoWeeks, 1),
          effort: 3,
          tone: "new",
          category: "Proposed",
        }),
        item(14, "Fuzzy match on titles", T.Issue, "requirement", {
          lane: "Team A",
          parentId: 11,
          span: at(twoWeeks, 2),
          effort: 1,
        }),
      ],
      basic,
    ),
    "Release 3 · 3 items · Team A",
  ),
];

/** Before the first plan: the page is loading. */
export const FIRST_LOAD: PlannerHostMessage[] = [{ type: "loading", loading: true }];

/** The host could not read the plan, and there is none to keep. */
export const ERROR: PlannerHostMessage[] = [
  { type: "loading", loading: false },
  {
    type: "error",
    message: "The planner teams' sprints could not be read. Check the connection and try again.",
  },
];

/** A team that could not be read stays in the board as a lane that says so (PLANNER-191). */
export const NOT_READ: PlannerHostMessage[] = ONE_CADENCE.map((m) =>
  m.type === "model"
    ? planModelMessage({
        ...(m.model as PlannerModel),
        unread: [{ team: "Team E", reason: "its backlog could not be loaded." }],
      })
    : m,
);

/** `plan` messages with dependency links `[predecessor, successor]` written on both items, as the host sends them. */
export const withLinks = (
  messages: PlannerHostMessage[],
  links: readonly (readonly [number, number])[],
): PlannerHostMessage[] =>
  messages.map((m) => {
    if (m.type !== "model") return m;
    const model = m.model as PlannerModel;
    return planModelMessage({
      ...model,
      plan: {
        ...model.plan,
        items: model.plan.items.map((i) => {
          const before = links.filter(([, to]) => to === i.id).map(([from]) => from);
          const after = links.filter(([from]) => from === i.id).map(([, to]) => to);
          return {
            ...i,
            ...(before.length ? { predecessorIds: before } : {}),
            ...(after.length ? { successorIds: after } : {}),
          };
        }),
      },
    });
  });

/**
 * Team A's 104 (Sprint 2, Nov 30 to Dec 11) comes before Team C's 303 (Iteration 1, Nov 9 to 27): `late`, across two
 * cadences. 103 before 105: earlier, in one Feature. 106 (Team A) before 306 (Team C): between two Features.
 */
export const LINKED: PlannerHostMessage[] = withLinks(TWO_CADENCES, [
  [104, 303],
  [103, 105],
  [106, 306],
]);

/** The release iteration, from the first day of the two-week sprints to the last (060): the one sprint of Team K. */
const wholeRelease: Cadence = {
  key: "release",
  teams: ["Team K"],
  sprints: [
    {
      name: "Release 3",
      start: at(twoWeeks, 0)[0],
      end: at(twoWeeks, 5)[1],
      teamPaths: { "Team K": "Project\\Release 3" },
    },
  ],
};
const onRelease = (
  id: number,
  title: string,
  parentId: number,
  extra: Partial<PlanItem> = {},
): PlanItem =>
  pbi(id, title, parentId, "Team K", wholeRelease, 0, { wholeRelease: true, ...extra });

/**
 * A team without sprints (Team K, 060) beside teams with them: its header row is the release iteration and its cards
 * span it. 802 before 104 and 105 before 803: dependencies with a sprint team, with no `late` or `same` badge. 208 is
 * an item of a sprint team directly in the release iteration: it stays in "No sprint".
 */
export const RELEASE_LONG: PlannerHostMessage[] = withLinks(
  [
    { type: "loading", loading: false },
    planMessage(
      plan(
        [twoWeeks, wholeRelease],
        [
          ...laneItems("Team A", twoWeeks, 100, "Checkout revamp"),
          ...laneItems("Team B", twoWeeks, 200, "Notifications"),
          item(208, "Shorten the message wording", T.Pbi, "requirement", {
            lane: "Team B",
            parentId: 201,
            effort: 2,
          }),
          item(800, "Support requests", T.Epic, "group", { lane: "Team K" }),
          item(801, "Faster replies", T.Feature, "card", { lane: "Team K", parentId: 800 }),
          onRelease(802, "Reply templates", 801),
          onRelease(803, "Tag incoming requests", 801, { tone: "new", category: "Proposed" }),
          onRelease(804, "Close stale requests", 801, { tone: "done", category: "Completed" }),
          item(805, "Attachments are lost on forward", T.Bug, "bug", {
            lane: "Team K",
            parentId: 801,
            span: at(wholeRelease, 0),
            wholeRelease: true,
          }),
        ],
      ),
      "Release 3 · 19 items · Team A, Team B, Team K",
    ),
  ],
  [
    [802, 104],
    [105, 803],
  ],
);

/** `LINKED` with the item 303 in the three-week sprint `sprint` (0 is the first): what moving it would leave. */
const movedSuccessor = (sprint: number): PlanSnapshot => {
  const { plan: linked } = planModelOf(LINKED);
  return {
    ...linked,
    items: linked.items.map((i) =>
      i.id === 303
        ? {
            ...i,
            iterationPath: `Project\\${threeWeeks.sprints[sprint]?.name ?? ""}`,
            span: at(threeWeeks, sprint),
          }
        : i,
    ),
  };
};

const move = (id: number, cadence: Cadence, sprint: number) => ({
  text: `Move #${String(id)} to ${cadence.sprints[sprint]?.name ?? ""}: estimate 3d`,
  edit: { type: "move" as const, id, sprint: `Project\\${cadence.sprints[sprint]?.name ?? ""}` },
  impact: ["Late pairs 2 → 1"],
});

/** The Suggestions of `LINKED`: two late pairs, each with two ways to fix it. */
export const SUGGESTIONS: Extract<PlannerHostMessage, { type: "suggestions" }> = {
  type: "suggestions",
  items: [
    {
      key: "dependency:104>303",
      signature: "a",
      kind: "dependency",
      n: 1,
      targetIds: [303, 104],
      title: "#303 waits for #104, planned later",
      why: "#303 is planned before its predecessor #104 ends.",
      options: [move(303, threeWeeks, 2), move(104, twoWeeks, 0)],
    },
    {
      key: "dependency:106>306",
      signature: "b",
      kind: "dependency",
      n: 2,
      targetIds: [306, 106],
      title: "#306 waits for #106, planned later",
      why: "#306 is planned before its predecessor #106 ends.",
      options: [move(306, threeWeeks, 2)],
    },
  ],
  stats: { applied: 3, notNow: 1, wrong: 0 },
  reading: false,
  unread: [],
};

/** The host's answer for the first option of the first card, to the pick `seq`. */
export const suggestionAnswer = (
  seq: number,
): Extract<PlannerHostMessage, { type: "suggestionPlan" }> => ({
  type: "suggestionPlan",
  key: "dependency:104>303",
  option: 0,
  seq,
  lines: [
    {
      label: "#303",
      text: `Iteration: ${threeWeeks.sprints[0]?.name ?? ""} → ${threeWeeks.sprints[2]?.name ?? ""}`,
      tone: "plain",
    },
  ],
  signature: "writes-303",
  preview: movedSuccessor(2),
});
