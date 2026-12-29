// Data for the stories of the planner board: three teams with sprints, one with none, one not read (stories only).
import { T } from "../../../../design/data.ts";
import type { Cadence, CadenceSprint } from "../../../core/planner/cadences.ts";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import { renderWindow } from "../../../core/planner/geometry.ts";
import {
  layoutTeams,
  type LayoutCard,
  type LayoutGroup,
  type LayoutItem,
  type LayoutLane,
} from "../../../core/planner/layout.ts";
import type { PlanItemModel, PlanParentModel } from "../PlanCard/planCardTypes.ts";
import {
  laneLabelHeight,
  type TeamLaneModel,
  type TeamsBoardLabels,
  type TeamsBoardProps,
} from "./TeamsBoard.tsx";

const d = (iso: string): Day => parseDay(iso) as Day;
export const START = d("2026-11-16");
export const END = d("2027-02-07");
export const TODAY = d("2026-12-10");

const sprint = (label: string, from: string, last: string, projected?: true): CadenceSprint => ({
  label,
  start: d(from),
  end: d(last),
  members: [],
  ...(projected ? { projected } : {}),
});
const twoWeeks = [
  sprint("Sprint 41", "2026-11-16", "2026-11-27"),
  sprint("Sprint 42", "2026-11-30", "2026-12-11"),
  sprint("Sprint 43", "2026-12-14", "2026-12-25"),
  sprint("Sprint 44", "2026-12-28", "2027-01-08"),
  sprint("Sprint 45", "2027-01-11", "2027-01-22", true),
  sprint("Sprint 46", "2027-01-25", "2027-02-05", true),
];
const threeWeeks = [
  sprint("Iteration 12", "2026-11-09", "2026-11-27"),
  sprint("Iteration 13", "2026-11-30", "2026-12-18"),
  sprint("Iteration 14", "2026-12-21", "2027-01-08"),
  sprint("Iteration 15", "2027-01-11", "2027-01-29", true),
];
const cadences: Cadence[] = [
  { key: "A,B", teams: ["Team A", "Team B"], sprints: twoWeeks },
  { key: "C", teams: ["Team C"], sprints: threeWeeks },
];
const SPRINTS: Record<string, CadenceSprint[]> = {
  "Team A": twoWeeks,
  "Team B": twoWeeks,
  "Team C": threeWeeks,
};

/** The days of the n-th sprint of the two-week cadence: `[from, to)`. */
const span = (n: number): { from: Day; to: Day } => {
  const s = twoWeeks[n] as CadenceSprint;
  return { from: s.start, to: s.end + 1 };
};

const item = (id: number, n: number | undefined, extra: Partial<LayoutItem> = {}): LayoutItem => ({
  id,
  open: true,
  ...(n === undefined ? {} : span(n)),
  ...extra,
});
const card = (id: number, items: LayoutItem[]): LayoutCard => {
  const dated = items.filter((i) => i.from !== undefined && i.to !== undefined);
  return {
    id,
    done: false,
    items,
    ...(dated.length
      ? {
          from: Math.min(...dated.map((i) => i.from as Day)),
          to: Math.max(...dated.map((i) => i.to as Day)),
        }
      : {}),
  };
};
const group = (id: number, cards: LayoutCard[]): LayoutGroup => {
  const dated = cards.filter((c) => c.from !== undefined);
  return {
    id,
    cards,
    ...(dated.length
      ? {
          from: Math.min(...dated.map((c) => c.from as Day)),
          to: Math.max(...dated.map((c) => c.to as Day)),
        }
      : {}),
  };
};

const teamA: LayoutLane = {
  team: "Team A",
  running: [
    { from: span(0).from, to: span(1).to, count: 3 },
    { from: span(2).from, to: span(3).to, count: 2 },
  ],
  groups: [
    group(10, [
      card(11, [item(101, 0), item(102, 1), item(103, 1), item(104, undefined), item(105, 2)]),
      card(12, [item(106, 2), item(107, 3)]),
      card(13, [item(108, undefined)]),
    ]),
    group(20, [card(21, [item(109, 1), item(110, 2, { bug: true })])]),
  ],
};
const teamB: LayoutLane = {
  team: "Team B",
  running: [{ from: span(1).from, to: span(3).to, count: 2 }],
  groups: [group(30, [card(31, [item(111, 1), item(112, 3)]), card(32, [item(113, 0)])])],
};
const teamC: LayoutLane = {
  team: "Team C",
  running: [],
  groups: [group(40, [card(41, [item(114, 1)])])],
};
const empty = (team: string): LayoutLane => ({ team, groups: [], running: [] });

/** The names of the levels come from `T` (never literals: the code names no process type). */
const GROUP = T.Epic.name;
const CARD = T.Feature.name;
const plural = (name: string, count: number): string => (count === 1 ? name : `${name}s`);
const hues = ["var(--team-0)", "var(--team-1)", "var(--team-2)"];
const titles: Record<number, string> = {
  10: "Checkout revamp",
  20: "Search relevance",
  30: "Notifications",
  40: "Reports export",
  11: "One-page checkout",
  12: "Saved payment methods",
  13: "Guest checkout",
  21: "Typo tolerance",
  31: "Digest email",
  32: "Quiet hours",
  41: "CSV export",
  101: "Pay with a saved card",
  102: "Validate the address",
  103: "Show the order total",
  104: "Remember the last card",
  105: "Apple Pay button",
  106: "Tokenise the card",
  107: "Delete a saved card",
  108: "Ask for an email at the end",
  109: "Fuzzy match on titles",
  110: "Total drops the cents on a refund",
  111: "Daily digest at 8:00",
  112: "Unsubscribe link",
  113: "Mute from 22:00",
  114: "Export with filters",
};

const parent = (id: number, level: "group" | "card", team: number): PlanParentModel => ({
  level,
  id,
  title: titles[id] ?? `Item ${String(id)}`,
  type: level === "group" ? T.Epic : T.Feature,
  category: "InProgress",
  hue: hues[team % hues.length] as string,
  tone: "committed",
  badges: [],
  open: false,
  days: level === "group" ? "70% · 7d / 22d" : "40% · 4d",
});
const requirement = (id: number, team: number, bug = false): PlanItemModel => ({
  level: bug ? "bug" : "requirement",
  id,
  title: titles[id] ?? `Item ${String(id)}`,
  type: bug ? T.Bug : T.Pbi,
  category: "InProgress",
  hue: hues[team % hues.length] as string,
  tone: id % 3 === 0 ? "new" : "committed",
  badges: [],
  effort: id % 4 === 0 ? "–" : `${String((id % 5) + 1)}d`,
  ...(bug ? {} : { activity: id % 2 ? "FE" : "BE" }),
  ...(id % 2 ? { who: "User 2" } : {}),
});

const teamOf = (id: number): number => (id >= 40 ? 2 : id >= 30 || (id >= 111 && id < 114) ? 1 : 0);

export const labels: TeamsBoardLabels = {
  noSprint: "No sprint",
  noItems: (hidden) => (hidden ? `No PBIs to show · ${String(hidden)} hidden` : "No PBIs to show"),
  running: (count) => `${String(count)} ${plural(CARD, count)} running`,
  done: (count, unfolded) =>
    `${unfolded ? "Hide" : "Show"} ${String(count)} done ${plural(CARD, count)}`,
};

export interface FixtureOptions {
  groupsOpen?: number[];
  open?: number[];
  foldedLanes?: string[];
  /** A lane for a team with no sprints, and one that was not read. */
  extraLanes?: boolean;
  pxPerWeek?: number;
}

const laneModel = (name: string, sub: string): TeamLaneModel => ({
  label: {
    name,
    sub,
    // The cards of the sub-title, as the page writes it.
    count: sub.split(" · ").at(-1) ?? sub,
    stats: {
      counts: [
        { value: "14", label: "PBIs" },
        { value: "2", label: "Bugs", alert: true },
      ],
      days: "32",
      tip: "Working days of effort left",
    },
    progress: { pct: 53, tip: "53% of the effort is done" },
  },
  sprints: SPRINTS[name] ?? [],
  hue: hues[["Team A", "Team B", "Team C"].indexOf(name)] ?? "var(--team-0)",
});

/** The props of the board for the stories; the page builds the same from the plan. */
export function fixture(options: FixtureOptions) {
  const pxPerWeek = options.pxPerWeek ?? 80;
  const lanes: LayoutLane[] = [teamA, teamB, teamC];
  const models: Record<string, TeamLaneModel> = {
    "Team A": laneModel("Team A", `2 ${plural(GROUP, 2)} with open work · 4 ${plural(CARD, 4)}`),
    "Team B": laneModel("Team B", `1 ${GROUP} with open work · 2 ${plural(CARD, 2)}`),
    "Team C": laneModel("Team C", `1 ${GROUP} with open work · 1 ${CARD}`),
  };
  if (options.extraLanes) {
    lanes.push(empty("Team D"), empty("Team E"));
    models["Team D"] = {
      label: { name: "Team D", sub: "No sprints in this release" },
      sprints: [],
      state: { kind: "noSprints", text: "Team D has no sprints in this release." },
    };
    models["Team E"] = {
      label: { name: "Team E", sub: "Not read" },
      sprints: [],
      state: { kind: "notRead", text: "Team E was not read: its backlog could not be loaded." },
    };
  }
  const layout = layoutTeams({
    lanes: lanes.map((lane) => {
      const model = models[lane.team];
      return model ? { ...lane, minH: laneLabelHeight(model) } : lane;
    }),
    releaseStart: START,
    releaseEnd: END + 1,
    pxPerWeek,
    open: new Set(options.open ?? []),
    unfolded: new Set(),
    groupsOpen: new Set(options.groupsOpen ?? []),
    foldedLanes: new Set(options.foldedLanes ?? []),
    density: "compact",
    show: { done: true, doneFeatures: true, emptyFeatures: true, bugs: true },
  });
  const groups = new Map<number, PlanParentModel>();
  const cards = new Map<number, PlanParentModel>();
  const items = new Map<number, PlanItemModel>();
  for (const lane of lanes) {
    for (const g of lane.groups) {
      const team = teamOf(g.id);
      groups.set(g.id, parent(g.id, "group", team));
      for (const c of g.cards) {
        cards.set(c.id, parent(c.id, "card", team));
        for (const i of c.items) items.set(i.id, requirement(i.id, team, i.bug));
      }
    }
  }
  const sprintsOf = (team: string): CadenceSprint[] => SPRINTS[team] ?? [];
  const props: TeamsBoardProps = {
    cadences,
    releaseStart: START,
    releaseEnd: END,
    pxPerWeek,
    today: TODAY,
    summary: `${String(lanes.length)} teams`,
    layout,
    window: renderWindow({ left: 0, top: 0, width: 1200, height: 900 }, START, pxPerWeek),
    lanes: models,
    groups,
    cards,
    items,
    density: "compact",
    labels,
    onToggleLane: () => undefined,
  };
  return { cadences, layout, sprintsOf, props };
}
