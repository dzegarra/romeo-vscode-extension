// The page's model of the board: the plan the host posts (flat items, days) turned into the lanes, the layout and
// the card models the components take. Pure: no React, no `vscode`. The names of the levels come from the plan
// (the process's own); nothing here names a type or a state.
import type { CadenceSprint } from "../../core/planner/cadences.ts";
import { NEUTRAL_HUE, themedHue } from "../../core/planner/colours.ts";
import type { Day } from "../../core/planner/dates.ts";
import type { BadgeKind, PlannerItem } from "../../core/planner/items.ts";
import { buildLane, ancestorsOf, type Lane } from "../../core/planner/lanes.ts";
import { toLayoutLanes } from "../../core/planner/model.ts";
import { holdPlaces, layoutTeams, type TeamsLayout } from "../../core/planner/layout.ts";
import type { PlannerLevel, PlannerLevels } from "../../core/planner/levels.ts";
import { percentDone } from "../../core/planner/progress.ts";
import type { TeamSprint } from "../../core/planner/release.ts";
import type {
  PlanCategory,
  PlanItem,
  PlanOptionValues,
  PlanSnapshot,
  PlanType,
} from "../plannerProtocol.ts";
import type { LegendHue } from "../components/PlannerLegend/PlannerLegend.tsx";
import type { PlanItemModel, PlanParentModel } from "../components/PlanCard/planCardTypes.ts";
import { laneLabelHeight } from "../components/TeamsBoard/TeamsBoard.tsx";
import type { TeamLaneModel, TeamsBoardLabels } from "../components/TeamsBoard/TeamsBoard.tsx";
import type { TypeInfo } from "../components/types.ts";

/** What the reader has folded, unfolded or chosen: the page's own state. */
export interface BoardView {
  /** Ids of the cards that are open. */
  open: ReadonlySet<number>;
  /** `done|<team>` of the lanes that show their done cards. */
  unfolded: ReadonlySet<string>;
  /** Ids of the groups that are unfolded. */
  groupsOpen: ReadonlySet<number>;
  foldedLanes: ReadonlySet<string>;
  density: "compact" | "comfortable";
  pxPerWeek: number;
}

export interface BoardInput {
  plan: PlanSnapshot;
  options: PlanOptionValues;
  /** Epic id (text) to the colour the user chose. */
  epicColours: Readonly<Record<string, string>>;
  /** Teams left out of the plan (PLANNER-191): a lane each, saying why. */
  unread?: readonly { team: string; reason: string }[];
  view: BoardView;
  light: boolean;
}

/** What the plan alone gives: folding, unfolding and zooming keep these objects, so no card is drawn again for them. */
export type BoardModelInput = Omit<BoardInput, "view">;

/** The singular of a level name: the process names its levels in the plural. */
export const singular = (plural: string): string =>
  /ies$/i.test(plural) ? plural.replace(/ies$/i, "y") : plural.replace(/s$/i, "");

const lower = (text: string): string => text.toLowerCase();
/** A level's name (plural, as the process writes it) in lower case: its singular for a count of one. */
const many = (plural: string, count: number): string =>
  lower(count === 1 ? singular(plural) : plural);

const asLevel = (l: { id: string; name: string; types: string[] } | undefined) =>
  l && l.id !== "" ? { id: l.id, name: l.name, types: [...l.types] } : undefined;

/** The levels of the plan as the core takes them (the choices of Options are already in the plan). */
export function plannerLevelsOf(plan: PlanSnapshot): PlannerLevels {
  const portfolio: PlannerLevel[] = plan.levels.portfolio.map((l) => asLevel(l) as PlannerLevel);
  return {
    requirement: asLevel(plan.levels.requirement),
    portfolio,
    card: asLevel(plan.levels.card),
    group: asLevel(plan.levels.group),
    cardChoices: portfolio.map((l) => l.id),
    groupChoices: () => [],
  };
}

const isOpen = (category: PlanCategory): boolean =>
  category === "Proposed" || category === "InProgress";

export const plannerItem = (i: PlanItem): PlannerItem => ({
  id: i.id,
  rev: i.rev,
  type: i.type,
  title: i.title,
  state: i.category,
  level: i.level,
  tone: i.tone,
  open: isOpen(i.category),
  ...(i.effort === undefined ? {} : { effort: i.effort }),
  ...(i.lane === undefined ? {} : { team: i.lane }),
  ...(i.parentId === undefined ? {} : { parentId: i.parentId }),
  iterationPath: i.iterationPath,
  ...(i.span ? { from: i.span[0], to: i.span[1] + 1 } : {}),
  ...(i.wholeRelease ? { wholeRelease: true as const } : {}),
  outside: false,
  predecessorIds: i.predecessorIds ?? [],
  successorIds: i.successorIds ?? [],
  ...(i.relatedIds ? { relatedIds: i.relatedIds } : {}),
});

/** The days of the release `[start, end]`: the range chosen, or the first to the last day of the sprints. */
export function releaseDays(plan: PlanSnapshot): { start: Day; end: Day } | undefined {
  if (plan.release?.kind === "range") return { start: plan.release.start, end: plan.release.end };
  const sprints = plan.cadences.flatMap((c) => c.sprints);
  if (sprints.length === 0) return undefined;
  return {
    start: Math.min(...sprints.map((s) => s.start)),
    end: Math.max(...sprints.map((s) => s.end)),
  };
}

/** The teams of the plan, in the order of the cadences, then those that only have items. */
export function teamsOf(plan: PlanSnapshot): string[] {
  const names = plan.cadences.flatMap((c) => c.teams);
  for (const i of plan.items)
    if (i.lane !== undefined && !names.includes(i.lane)) names.push(i.lane);
  return [...new Set(names)];
}

const cadenceSprints = (plan: PlanSnapshot, team: string): CadenceSprint[] =>
  plan.cadences
    .filter((c) => c.teams.includes(team))
    .flatMap((c) =>
      c.sprints.map((s) => ({
        start: s.start,
        end: s.end,
        label: s.name,
        members: [],
        ...(s.projected ? { projected: true as const } : {}),
      })),
    );

const unknownType = (name: string): TypeInfo => ({ name, color: "var(--fg-muted)", icon: "" });

const STRIP_PREFIX = /^\s*(\[[^\]]*\]\s*)+/;

export interface Board {
  start: Day;
  end: Day;
  teams: string[];
  lanes: Lane[];
  layout: TeamsLayout;
  laneModels: Record<string, TeamLaneModel>;
  groups: Map<number, PlanParentModel>;
  cards: Map<number, PlanParentModel>;
  items: Map<number, PlanItemModel>;
  labels: TeamsBoardLabels;
  /** The hue of each group drawn, for the legend. */
  hues: LegendHue[];
  /** The groups drawn with their colour and whether the user chose it, for the colour squares. */
  groupColours: { id: number; name: string; hue: string; custom: boolean }[];
  /** Ids of the real groups, for "Unfold all". */
  groupIds: number[];
  /** Names of the levels (plural, as the process writes them) and the singular of the group level. */
  names: { group: string; groupSingular: string; card: string; requirement: string };
  /** The types by name, for the hover cards. */
  types: Map<string, TypeInfo>;
  byId: Map<number, PlanItem>;
}

export type BoardModel = Omit<Board, "layout">;

/** Builds everything the board draws from the plan and what the reader chose. */
export function buildBoard(input: BoardInput): Board | undefined {
  const model = buildBoardModel(input);
  return model && layoutBoard(model, input.view);
}

/** The lanes and the card models: all but the places. */
export function buildBoardModel(input: BoardModelInput): BoardModel | undefined {
  const { plan, options, light } = input;
  const days = releaseDays(plan);
  if (!days) return undefined;
  const levels = plannerLevelsOf(plan);
  const unread = input.unread ?? [];
  const teams = [
    ...teamsOf(plan),
    ...unread.map((u) => u.team).filter((t) => !teamsOf(plan).includes(t)),
  ];
  const planItems = plan.items;
  const byId = new Map(planItems.map(plannerItem).map((i) => [i.id, i]));
  const badges = new Map<number, readonly BadgeKind[]>(planItems.map((i) => [i.id, i.badges]));
  const cardsWithItems = new Set<number>();
  for (const i of byId.values()) {
    if (i.level !== "requirement" && i.level !== "bug") continue;
    const card = ancestorsOf(i, levels, byId).card;
    if (card) cardsWithItems.add(card.id);
  }
  const lanes = teams.map((team) => {
    const sprints: TeamSprint[] = cadenceSprints(plan, team).map((s) => ({
      team,
      path: "",
      name: s.label,
      start: s.start,
      end: s.end,
      ...(s.projected ? { projected: true as const } : {}),
    }));
    return buildLane({
      team,
      byId,
      order: planItems.map((i) => i.id),
      levels,
      sprints,
      cardsWithItems,
      badges,
      epicColours: input.epicColours,
    });
  });

  const typeInfos = new Map<string, TypeInfo>(
    (plan.types ?? []).map((t: PlanType) => [
      t.name,
      { name: t.name, color: t.color, icon: t.icon },
    ]),
  );
  const typeOf = (name: string | undefined): TypeInfo =>
    name === undefined ? unknownType("") : (typeInfos.get(name) ?? unknownType(name));

  const groupName = levels.group?.name ?? "";
  const cardName = levels.card?.name ?? "";
  const requirementName = levels.requirement?.name ?? "";
  const bugType = planItems.find((i) => i.level === "bug")?.type;
  const title = (text: string): string =>
    options.hideTitlePrefixes ? text.replace(STRIP_PREFIX, "") : text;

  const hueOf = (hue: string): string => themedHue(options.colourByEpic ? hue : NEUTRAL_HUE, light);
  const groups = new Map<number, PlanParentModel>();
  const cards = new Map<number, PlanParentModel>();
  const items = new Map<number, PlanItemModel>();
  const hues = new Map<string, LegendHue>();
  const groupColours = new Map<number, Board["groupColours"][number]>();
  const laneModels: Record<string, TeamLaneModel> = {};

  lanes.forEach((lane, index) => {
    const laneHue = teamLaneHue(index);
    const s = lane.summary;
    const notRead = unread.find((u) => u.team === lane.team);
    const noSprints = lane.sprints.length === 0;
    laneModels[lane.team] = {
      label: {
        name: lane.team,
        sub:
          notRead || noSprints
            ? ""
            : `${String(s.groupsOpen)} ${many(groupName, s.groupsOpen)} with open work · ${String(s.cardsOpen)} ${many(cardName, s.cardsOpen)}`,
        ...(notRead || noSprints
          ? {}
          : {
              count: `${String(s.cardsOpen)} ${many(cardName, s.cardsOpen)}`,
              stats: {
                counts: [
                  {
                    value: String(s.openRequirements),
                    label: many(requirementName, s.openRequirements),
                  },
                  ...(bugType && s.openBugs > 0
                    ? [
                        {
                          value: String(s.openBugs),
                          label: lower(s.openBugs === 1 ? bugType : `${bugType}s`),
                          alert: true,
                        },
                      ]
                    : []),
                ],
                days: String(s.effortLeft),
                tip: "Working days of effort left",
              },
              progress: {
                pct: percentDone({ done: s.doneEffort, total: s.totalEffort, unestimated: 0 }),
                tip: `${String(percentDone({ done: s.doneEffort, total: s.totalEffort, unestimated: 0 }))}% of the effort is done`,
              },
            }),
      },
      sprints: cadenceSprints(plan, lane.team),
      hue: laneHue,
      ...(notRead
        ? {
            state: {
              kind: "notRead" as const,
              text: `${lane.team} was not read: ${notRead.reason}`,
            },
          }
        : noSprints
          ? {
              state: {
                kind: "noSprints" as const,
                text: `${lane.team} has no sprints in this release.`,
              },
            }
          : {}),
    };
    for (const g of lane.groups) {
      const hue = g.placeholder ? NEUTRAL_HUE : g.colour;
      if (!g.placeholder && !hues.has(String(g.id)))
        hues.set(String(g.id), { hue: g.colour, name: title(g.title) });
      if (!g.placeholder && !groupColours.has(g.id))
        groupColours.set(g.id, {
          id: g.id,
          name: title(g.title),
          hue: g.colour,
          custom: input.epicColours[String(g.id)] !== undefined,
        });
      const source = g.id === 0 ? undefined : byId.get(g.id);
      groups.set(g.id, {
        level: "group",
        ...(g.id === 0 ? {} : { id: g.id }),
        title: title(g.title),
        type: typeOf(source?.type),
        ...(source ? { category: source.state as PlanCategory } : {}),
        hue: hueOf(hue),
        tone: g.tone,
        badges: g.badges,
        open: false,
        days: daysText(g.progress, g.effortLeft, true),
        count: g.cards.length > 1 ? `${String(g.cards.length)} ${lower(cardName)}` : "",
      });
      for (const c of g.cards) {
        const cardSource = c.id > 0 ? byId.get(c.id) : undefined;
        cards.set(c.id, {
          level: "card",
          ...(c.id > 0 ? { id: c.id } : {}),
          title: title(c.title),
          type: typeOf(cardSource?.type),
          ...(cardSource ? { category: cardSource.state as PlanCategory } : {}),
          hue: hueOf(hue),
          tone: c.tone,
          badges: c.badges,
          error: c.error,
          open: false,
          days: daysText(c.progress, c.effortLeft, false),
        });
        for (const i of c.items) {
          items.set(i.id, {
            level: i.level === "bug" ? "bug" : "requirement",
            id: i.id,
            title: title(i.title),
            type: typeOf(i.type),
            category: i.state as PlanCategory,
            hue: hueOf(hue),
            tone: i.tone,
            badges: badges.get(i.id) ?? [],
            effort: i.effort === undefined ? "–" : `${String(i.effort)}d`,
          });
        }
      }
    }
  });

  return {
    start: days.start,
    end: days.end,
    teams,
    lanes,
    laneModels,
    groups,
    cards,
    items,
    labels: {
      noSprint: "No sprint",
      noItems: (hidden) =>
        hidden
          ? `No ${lower(requirementName)} to show · ${String(hidden)} hidden`
          : `No ${lower(requirementName)} to show`,
      running: (count) => `${String(count)} ${many(cardName, count)} running`,
      done: (count, unfolded) =>
        `${unfolded ? "Hide" : "Show"} ${String(count)} done ${many(cardName, count)}`,
    },
    hues: [...hues.values()],
    groupColours: [...groupColours.values()],
    groupIds: lanes.flatMap((l) => l.groups.filter((g) => !g.placeholder).map((g) => g.id)),
    names: {
      group: groupName,
      groupSingular: singular(groupName),
      card: cardName,
      requirement: requirementName,
    },
    types: typeInfos,
    byId: new Map(planItems.map((i) => [i.id, i])),
  };
}

/**
 * Places the model's boxes, with what the reader folded and the zoom. `held`: the model is of the plan as it would be,
 * and these items keep the places they have in `held.model`, the plan as it is (043/FR-013).
 */
export function layoutBoard(
  model: BoardModel,
  view: BoardView,
  held?: { model: BoardModel; ids: readonly number[] },
): Board {
  const own = toLayoutLanes({ lanes: model.lanes });
  const lanes = held ? holdPlaces(own, toLayoutLanes({ lanes: held.model.lanes }), held.ids) : own;
  const layout = layoutTeams({
    lanes: lanes.map((lane) => {
      const label = model.laneModels[lane.team];
      return label ? { ...lane, minH: laneLabelHeight(label) } : lane;
    }),
    releaseStart: model.start,
    releaseEnd: model.end + 1,
    pxPerWeek: view.pxPerWeek,
    open: view.open,
    unfolded: view.unfolded,
    groupsOpen: view.groupsOpen,
    foldedLanes: view.foldedLanes,
    density: view.density,
    show: { done: true, doneFeatures: false, emptyFeatures: false, bugs: true },
  });
  if (!held) return { ...model, layout };
  // A card or group brought back to hold a place is drawn as the plan as it is has it.
  return {
    ...model,
    groups: new Map([...held.model.groups, ...model.groups]),
    cards: new Map([...held.model.cards, ...model.cards]),
    layout,
  };
}

/** The palette index of a team by its place in the plan: the lane's own hue (its folded pills). */
function teamLaneHue(index: number): string {
  return `var(--team-${String(index % 8)})`;
}

/** "70% · 7d / 22d" for a group, "40% · 4d" for a card; empty when nothing is estimated. */
function daysText(progress: { done: number; total: number }, left: number, group: boolean): string {
  if (progress.total === 0) return "";
  const pct = percentDone({ ...progress, unestimated: 0 });
  return group
    ? `${String(pct)}% · ${String(left)}d / ${String(progress.total)}d`
    : `${String(pct)}% · ${String(left)}d`;
}
