// The model of the release planner: `buildPlannerModel` turns what Azure DevOps answered (work items, the
// teams' settings and sprints, the iteration tree, the process) into lanes, groups, cards and placed items;
// `toLayoutLanes` maps it onto the layout's input (layout.ts). Pure; no process, type or state name (I).
import type { WorkItem } from "../myWork/model";
import type { ProcessModel } from "../process/model";
import type { Overrides } from "./colours";
import type { Day } from "./dates";
import { toPlannerItem, type BadgeKind, type OwnerTeam, type PlannerItem } from "./items";
import { levelNames, type PlannerLevels } from "./levels";
import { buildLane, ancestorsOf, laneRunning, type Lane } from "./lanes";
import type { LayoutLane } from "./layout";
import { itemBadges } from "./risks";
import { teamSprintsInOrder } from "./cadences";
import {
  releaseRange,
  sprintsInRelease,
  withSprintLabels,
  type IterationNode,
  type Release,
  type TeamSprint,
} from "./release";

export interface PlannerTeam extends OwnerTeam {
  /** The team field value a dropped item gets when it owns none (API-TEAM-6). */
  defaultValue?: string | null;
  /** The team's dated sprints (any release): `toTeamSprints`. */
  sprints: readonly TeamSprint[];
}

export interface PlannerInput {
  process: ProcessModel;
  levels: PlannerLevels;
  /** The planner teams, in order. */
  teams: readonly PlannerTeam[];
  /** The field of the Effort role (API-PROC-3). */
  effortField?: string;
  tree: readonly IterationNode[];
  release: Release;
  /** Every work item read: the query result, their parents and the link ends. */
  items: readonly WorkItem[];
  /** The ids the query found, in backlog order. */
  scopeIds: readonly number[];
  /** Teams with nested selected iterations: their items get no span (050/FR-006). */
  nestedTeams?: ReadonlySet<string>;
  epicColours?: Overrides;
}

export interface PlannerModelItem extends PlannerItem {
  badges: BadgeKind[];
}

export interface PlannerStats {
  groups: number;
  cards: number;
  requirements: number;
  bugs: number;
  /** Loaded only for a parent or a link end. */
  outside: number;
  /** Requirements and bugs of the scope with no sprint. */
  noSprint: number;
  /** Open requirements with no estimate. */
  unestimated: number;
}

export interface PlannerModel {
  /** The days of the release `[start, end]`; undefined for a node with no sprints and no dates. */
  range?: { start: Day; end: Day };
  levelNames: { requirement?: string; card?: string; group?: string };
  lanes: Lane[];
  items: PlannerModelItem[];
  /** Ids of the scope that no planner team owns: no lane (PLANNER-20; PLANNER-157 says why). */
  unowned: number[];
  stats: PlannerStats;
}

export function buildPlannerModel(input: PlannerInput): PlannerModel {
  const allSprints = input.teams.flatMap((t) => [...t.sprints]);
  const scope = new Set(input.scopeIds);
  const ctx = {
    process: input.process,
    levels: input.levels,
    teams: input.teams,
    ...(input.effortField ? { effortField: input.effortField } : {}),
    scope,
    release: input.release,
    tree: input.tree,
    sprints: allSprints,
    ...(input.nestedTeams ? { nestedTeams: input.nestedTeams } : {}),
  };
  const plain = input.items.flatMap((w) => toPlannerItem(w, ctx) ?? []);
  const byId = new Map(plain.map((i) => [i.id, i]));
  const badges = new Map(plain.map((i) => [i.id, itemBadges(i, byId)]));
  const inScope = plain.filter((i) => !i.outside);
  const work = inScope.filter((i) => i.level === "requirement" || i.level === "bug");
  const cardsWithItems = new Set(
    work.flatMap((i) => {
      const card = ancestorsOf(i, input.levels, byId).card;
      return card ? [card.id] : [];
    }),
  );

  const labelled = withSprintLabels(
    input.teams.flatMap((t) => sprintsInRelease(input.release, t.sprints)),
  );
  const lanes = input.teams.map((team) =>
    buildLane({
      team: team.name,
      byId,
      order: input.scopeIds,
      levels: input.levels,
      sprints: teamSprintsInOrder(labelled.filter((s) => s.team === team.name)),
      cardsWithItems,
      badges,
      ...(input.epicColours ? { epicColours: input.epicColours } : {}),
    }),
  );
  const range = releaseRange(input.release, allSprints, input.tree);
  const requirements = work.filter((i) => i.level === "requirement");
  return {
    ...(range ? { range } : {}),
    levelNames: levelNames(input.levels),
    lanes,
    items: plain.map((i) => ({ ...i, badges: badges.get(i.id) ?? [] })),
    unowned: input.scopeIds.filter((id) => {
      const item = byId.get(id);
      return item !== undefined && item.team === undefined;
    }),
    stats: {
      groups: inScope.filter((i) => i.level === "group").length,
      cards: inScope.filter((i) => i.level === "card").length,
      requirements: requirements.length,
      bugs: work.length - requirements.length,
      outside: plain.length - inScope.length,
      noSprint: work.filter((i) => i.from === undefined).length,
      unestimated: requirements.filter((i) => i.open && i.effort === undefined).length,
    },
  };
}

/** The lanes as the layout takes them (days `[from, to)`): placeholders keep their ids (0 and negative). */
export function toLayoutLanes(model: Pick<PlannerModel, "lanes">): LayoutLane[] {
  return model.lanes.map((lane) => ({
    team: lane.team,
    running: laneRunning(lane),
    groups: lane.groups.map((g) => ({
      id: g.id,
      ...(g.from === undefined || g.to === undefined ? {} : { from: g.from, to: g.to }),
      cards: g.cards.map((c) => ({
        id: c.id,
        ...(c.from === undefined || c.to === undefined ? {} : { from: c.from, to: c.to }),
        done: c.done,
        items: c.items.map((i) => ({
          id: i.id,
          ...(i.from === undefined || i.to === undefined ? {} : { from: i.from, to: i.to }),
          open: i.open,
          ...(i.level === "bug" ? { bug: true } : {}),
        })),
      })),
    })),
  }));
}
