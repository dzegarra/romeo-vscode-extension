// Plans of the planner page for its stories and tests: placeholder data and a fixed "today".
import { ACTIVE, T } from "../../../design/data.ts";
import { parseDay, type Day } from "../../core/planner/dates.ts";
import type { Suggestion } from "../../core/planner/suggestions/types.ts";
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

/** Two Capacity cards of `LINKED`: a person who can be relieved, and one whose work cannot move. */
export const CAPACITY_SUGGESTIONS: Extract<PlannerHostMessage, { type: "suggestions" }> = {
  type: "suggestions",
  items: [
    {
      key: "capacity:person:ann",
      signature: "c",
      kind: "capacity",
      n: 1,
      targetIds: [303],
      title: `Ann Lee is 2d over in ${threeWeeks.sprints[0]?.name ?? ""} (12d of 10d)`,
      why: "#303 (estimate 3d) is the unstarted item that fixes the most with the least work.",
      options: [
        { ...move(303, threeWeeks, 2), impact: ["Over capacity 2 → 1"] },
        {
          text: `Give #303 to Bo Chen: 6d free in ${threeWeeks.sprints[0]?.name ?? ""}. The items under it keep their assignee`,
          edit: { type: "assign", id: 303, person: "bo" },
          impact: ["Over capacity 2 → 1"],
        },
      ],
    },
    {
      key: "capacity:person:cy",
      signature: "d",
      kind: "capacity",
      n: 2,
      targetIds: [306],
      title: `Cy Diaz is 4d over in ${threeWeeks.sprints[0]?.name ?? ""} (14d of 10d)`,
      why: "Nothing here can move: started or finished work stays where it is, and an item with no estimate relieves nothing.",
      options: [],
    },
  ],
  stats: { applied: 0, notNow: 0, wrong: 0 },
  reading: false,
  unread: [],
};

/** The host's answer for "Give to" on the first Capacity card, to the pick `seq`. */
export const assignAnswer = (
  seq: number,
): Extract<PlannerHostMessage, { type: "suggestionPlan" }> => {
  const { plan: linked } = planModelOf(LINKED);
  const meter = (planned: number) => ({
    planned,
    done: 0,
    inProgress: 0,
    capacity: 10,
    unit: "d",
  });
  return {
    type: "suggestionPlan",
    key: "capacity:person:ann",
    option: 1,
    seq,
    lines: [{ label: "#303", text: "Ann Lee → Bo Chen", tone: "plain" }],
    loads: [
      { name: "Ann Lee", before: meter(12), after: meter(9) },
      { name: "Bo Chen", before: meter(4), after: meter(7) },
    ],
    signature: "writes-assign-303",
    preview: {
      ...linked,
      items: linked.items.map((i) =>
        i.id === 303 ? { ...i, assignee: { key: "bo", name: "Bo Chen" } } : i,
      ),
    },
  };
};

const parentCard = (
  n: number,
  key: string,
  targetIds: number[],
  title: string,
  why: string,
  more: Pick<Suggestion, "options" | "secondary">,
): Suggestion => ({ key, signature: key, kind: "parent", n, targetIds, title, why, ...more });

const FEATURE = T.Feature.name;
const EPIC = T.Epic.name;

/** The three Parent cards of `LINKED`: an unowned area, a Feature of another release, an Epic of another release. */
export const PARENT_SUGGESTIONS: Extract<PlannerHostMessage, { type: "suggestions" }> = {
  type: "suggestions",
  items: [
    parentCard(
      1,
      "parent:area:101",
      [303, 101],
      `1 item is in another area than ${FEATURE} #101 Checkout revamp`,
      `#303: Project\\Platform, which no planner team owns. The area of ${FEATURE} #101 is Project\\Team A.`,
      {
        options: [
          {
            text: "Set the area of #303 to Project\\Team A. Their open child items with the same area follow",
            edit: { type: "teamValue", parentId: 101, ids: [303] },
            impact: ["Parent mismatches 3 → 2"],
          },
        ],
      },
    ),
    parentCard(
      2,
      "parent:release:101",
      [104, 106, 101],
      `2 items are in this release, ${FEATURE} #101 Checkout revamp in Release 4`,
      `#104, #106: planned in this release. ${FEATURE} #101 is in Project\\Release 4. Started, so they stay: #106 (${ACTIVE.name}).`,
      {
        options: [
          {
            text: `Move #104 to Release 4, where ${FEATURE} #101 is: their unstarted child items follow`,
            edit: { type: "toParentIteration", parentId: 101, ids: [104], staying: [106] },
            impact: ["Parent mismatches 3 → 2"],
          },
          {
            text: "Put #104, #106 under #201 Checkout revamp, the part of #101 in this release",
            edit: { type: "reparent", partId: 201, ids: [104, 106] },
            impact: ["Parent mismatches 3 → 1"],
          },
        ],
      },
    ),
    parentCard(
      3,
      "parent:feature:201",
      [201],
      `#201 Payment methods is in this release, ${EPIC} #1 in Release 4`,
      `#201 is in Project\\Release 3. ${EPIC} #1 is in Project\\Release 4. A ${FEATURE} changes release with its own dialog.`,
      {
        options: [],
        secondary: { type: "moveRelease", featureId: 201, target: "Project\\Release 4" },
      },
    ),
  ],
  stats: { applied: 1, notNow: 0, wrong: 0 },
  reading: false,
  unread: [],
};

/** The host's answer for an option of a Parent card, to the pick `seq`. */
export const parentAnswer = (
  card: 0 | 1,
  seq: number,
): Extract<PlannerHostMessage, { type: "suggestionPlan" }> => {
  const { plan: linked } = planModelOf(LINKED);
  return {
    type: "suggestionPlan",
    key: PARENT_SUGGESTIONS.items[card]!.key,
    option: 0,
    seq,
    lines:
      card === 0
        ? [{ label: "#303", text: "Project\\Platform → Project\\Team A", tone: "plain" }]
        : [
            {
              label: "#106",
              text: `It is ${ACTIVE.name}: work may be under way on it, so it stays in Sprint 2.`,
              tone: "warn",
            },
            { label: "#104", text: "Sprint 1 → Release 4", tone: "plain" },
          ],
    signature: `writes-parent-${String(card)}`,
    // #104 leaves the release, so the board no longer draws it.
    preview: card === 0 ? linked : { ...linked, items: linked.items.filter((i) => i.id !== 104) },
  };
};

const fitCard = (
  n: number,
  id: number,
  title: string,
  why: string,
  more: Pick<Suggestion, "secondary"> = {},
): Suggestion => ({
  key: `fit:${String(id)}`,
  signature: `fit:${String(id)}`,
  kind: "fit",
  n,
  targetIds: [id],
  title,
  why,
  options: [],
  ...more,
});

/** Two Release fit cards of `LINKED` (043/FR-009): one with work to split off, one with none. */
export const FIT_SUGGESTIONS: Extract<PlannerHostMessage, { type: "suggestions" }> = {
  type: "suggestions",
  items: [
    fitCard(
      1,
      101,
      "#101 Checkout revamp has work that ends after Jan 9",
      'Finishing after Jan 9, the day work must end by: #104 in Sprint 3. "Open Split…" moves what you pick to another release.',
      { secondary: { type: "split", featureId: 101 } },
    ),
    fitCard(
      2,
      201,
      "#201 Payment methods has work that ends after Jan 9",
      "Finishing after Jan 9, the day work must end by: #303 in Sprint 3. Nothing is left to split off: all of it is started or finished.",
    ),
  ],
  stats: { applied: 2, notNow: 1, wrong: 1 },
  reading: false,
  unread: [],
};

/** `LINKED` with the day of those cards, which the release strip marks (043/FR-010). */
export const FIT_PLAN: PlannerHostMessage[] = [
  { type: "loading", loading: false },
  planModelMessage({ ...planModelOf(LINKED), workEndsBy: d("2027-01-09") }),
];

const SIX_CADENCE: Cadence = { ...twoWeeks, teams: ["Team A"] };
const sixItem = (id: number, title: string, sprint: number): PlanItem =>
  pbi(id, title, 401, "Team A", SIX_CADENCE, sprint, { category: "Proposed", tone: "new" });

/** One Feature with six items in three sprints; 406 (Sprint 3) comes before 404 (Sprint 2): `late`. */
export const SIX_ITEMS: PlannerHostMessage[] = withLinks(
  [
    { type: "loading", loading: false },
    planMessage(
      plan(
        [SIX_CADENCE],
        [
          item(400, "Checkout revamp", T.Epic, "group", { lane: "Team A" }),
          item(401, "One-page checkout", T.Feature, "card", { lane: "Team A", parentId: 400 }),
          sixItem(402, "Pay with a saved card", 0),
          sixItem(403, "Remember the address", 0),
          sixItem(404, "Validate the address", 1),
          sixItem(405, "Show the order total", 1),
          sixItem(406, "Tokenise the card", 2),
          sixItem(407, "Email the receipt", 2),
        ],
      ),
      "Release 3 · 8 items · Team A",
    ),
  ],
  [[406, 404]],
);

export const SIX_SUGGESTIONS: Extract<PlannerHostMessage, { type: "suggestions" }> = {
  type: "suggestions",
  items: [
    {
      key: "dependency:406>404",
      signature: "a",
      kind: "dependency",
      n: 1,
      targetIds: [404, 406],
      title: "#404 waits for #406, planned later",
      why: "#404 is planned before its predecessor #406 ends.",
      options: [move(404, SIX_CADENCE, 3)],
    },
  ],
  stats: { applied: 0, notNow: 0, wrong: 0 },
  reading: false,
  unread: [],
};

/** The host's answer for the option of `SIX_SUGGESTIONS`: 404 goes to Sprint 4. */
export const sixAnswer = (seq: number): Extract<PlannerHostMessage, { type: "suggestionPlan" }> => {
  const { plan: six } = planModelOf(SIX_ITEMS);
  return {
    type: "suggestionPlan",
    key: "dependency:406>404",
    option: 0,
    seq,
    lines: [{ label: "#404", text: "Sprint 2 → Sprint 4", tone: "plain" }],
    signature: "writes-404",
    preview: {
      ...six,
      items: six.items.map((i) =>
        i.id === 404
          ? {
              ...i,
              iterationPath: `Project\\${SIX_CADENCE.sprints[3]?.name ?? ""}`,
              span: at(SIX_CADENCE, 3),
            }
          : i,
      ),
    },
  };
};
