import { isAzdoError } from "../errors";
import type { Gateway } from "../gateway";
import type {
  BacklogConfiguration,
  CapacityAnswer,
  ListAnswer,
  TeamFieldValues,
  TeamIteration,
  TeamSettings,
} from "../../core/answers";

// Team-level work endpoints (002, 003). `team` is the team name or id.

const enc = encodeURIComponent;
const teamPath = (project: string, team: string) => `/${enc(project)}/${enc(team)}/_apis/work`;

export function backlogConfiguration(
  gateway: Gateway,
  org: string,
  project: string,
  team: string,
): Promise<BacklogConfiguration> {
  return gateway.json({
    org,
    method: "GET",
    path: `${teamPath(project, team)}/backlogconfiguration`,
    apiVersion: "7.1",
  });
}

export function teamSettings(
  gateway: Gateway,
  org: string,
  project: string,
  team: string,
): Promise<TeamSettings> {
  return gateway.json({
    org,
    method: "GET",
    path: `${teamPath(project, team)}/teamsettings`,
    apiVersion: "7.1",
  });
}

export function teamFieldValues(
  gateway: Gateway,
  org: string,
  project: string,
  team: string,
): Promise<TeamFieldValues> {
  return gateway.json({
    org,
    method: "GET",
    path: `${teamPath(project, team)}/teamsettings/teamfieldvalues`,
    apiVersion: "7.1",
  });
}

/** All sprints the team selected, each with `timeFrame` (API-TEAM-7); no `$timeframe` (API-TEAM-13). */
export async function teamIterations(
  gateway: Gateway,
  org: string,
  project: string,
  team: string,
): Promise<TeamIteration[]> {
  const a = await gateway.json<ListAnswer<TeamIteration>>({
    org,
    method: "GET",
    path: `${teamPath(project, team)}/teamsettings/iterations`,
    apiVersion: "7.1",
  });
  return a.value;
}

export interface TeamDaysOff {
  daysOff: { start: string; end: string }[];
}

export function teamDaysOff(
  gateway: Gateway,
  org: string,
  project: string,
  team: string,
  iterationId: string,
): Promise<TeamDaysOff> {
  return gateway.json({
    org,
    method: "GET",
    path: `${teamPath(project, team)}/teamsettings/iterations/${enc(iterationId)}/teamdaysoff`,
    apiVersion: "7.1",
  });
}

/** The Capacity page of a sprint: per member capacity and days off (API-TEAM-15, API-TEAM-19). */
export function teamCapacity(
  gateway: Gateway,
  org: string,
  project: string,
  team: string,
  iterationId: string,
): Promise<CapacityAnswer> {
  return gateway.json({
    org,
    method: "GET",
    path: `${teamPath(project, team)}/teamsettings/iterations/${enc(iterationId)}/capacities`,
    apiVersion: "7.1",
  });
}

/** One person's entry of the Capacity page (API-TEAM-19 shape). */
export type MemberCapacity = CapacityAnswer["teamMembers"][number];

/**
 * Writes one person's capacity and days off in a sprint (API-TEAM-23). `activities` is the FULL
 * list (it replaces the person's list) and must not be empty: the server answers 400 to `[]`, so
 * it is refused here without a request. `daysOff` replaces the person's days off (`end` inclusive;
 * `[]` clears them). Without team write permission the server answers 500 `TF400491`: see
 * `isNoTeamWritePermission`. Returns the person's entry as saved.
 */
export function updateMemberCapacity(
  gateway: Gateway,
  org: string,
  project: string,
  team: string,
  iterationId: string,
  identityId: string,
  capacity: {
    activities: { name: string; capacityPerDay: number }[];
    daysOff: { start: string; end: string }[];
  },
): Promise<MemberCapacity> {
  if (capacity.activities.length === 0) {
    return Promise.reject(
      new Error("The activities list must not be empty (the server refuses it)."),
    );
  }
  return gateway.json({
    org,
    method: "PATCH",
    path: `${teamPath(project, team)}/teamsettings/iterations/${enc(iterationId)}/capacities/${enc(identityId)}`,
    apiVersion: "7.1",
    body: { activities: capacity.activities, daysOff: capacity.daysOff },
  });
}

/**
 * Replaces the whole Capacity page of a sprint (API-TEAM-23 f, g): the only way to take people off it (`DELETE` is
 * 405, an empty `activities` is 400). People left out of `entries` are removed. Callers send every other entry as
 * read, with their activities and days off.
 */
export function replaceCapacities(
  gateway: Gateway,
  org: string,
  project: string,
  team: string,
  iterationId: string,
  entries: {
    id: string;
    activities: { name: string; capacityPerDay: number }[];
    daysOff: { start: string; end: string }[];
  }[],
): Promise<unknown> {
  return gateway.json({
    org,
    method: "PUT",
    path: `${teamPath(project, team)}/teamsettings/iterations/${enc(iterationId)}/capacities`,
    apiVersion: "7.1",
    body: entries.map((e) => ({
      teamMember: { id: e.id },
      activities: e.activities,
      daysOff: e.daysOff,
    })),
  });
}

/** A write refused for lack of team write permission: a 500 `TeamSecurityException` (TF400491). */
export function isNoTeamWritePermission(e: unknown): boolean {
  return (
    isAzdoError(e, "http") &&
    e.status === 500 &&
    (e.typeKey === "TeamSecurityException" || /TF400491/.test(e.message))
  );
}

/** Card settings of a backlog level's board: field reference names shown on a card, per type name. */
export type CardSettings = Record<string, string[]>;

interface CardSettingsAnswer {
  cards?: Record<string, { fieldIdentifier?: unknown }[]>;
}

/**
 * Fields shown on the cards of a team's board (API-BOARD-9). `boardId` is the id of the backlog
 * level (`Microsoft.RequirementCategory`…) from the backlog configuration, never a level name
 * (constitution I). Returns the field reference names per work item type name, in card order.
 */
export async function cardSettings(
  gateway: Gateway,
  org: string,
  project: string,
  team: string,
  boardId: string,
): Promise<CardSettings> {
  const a = await gateway.json<CardSettingsAnswer>({
    org,
    method: "GET",
    path: `/${enc(project)}/${enc(team)}/_apis/work/boards/${enc(boardId)}/cardsettings`,
    apiVersion: "7.1",
  });
  const out: CardSettings = {};
  for (const [type, fields] of Object.entries(a?.cards ?? {})) {
    out[type] = (Array.isArray(fields) ? fields : [])
      .map((f) => f.fieldIdentifier)
      .filter((n): n is string => typeof n === "string" && n !== "");
  }
  return out;
}

/** One board of a team (API-BOARD-1): a backlog level's board. */
export interface BoardRef {
  id: string;
  name: string;
}

/** One column of a board (API-BOARD-2); `stateMappings` maps a type name to a state. */
export interface BoardColumnInfo {
  name: string;
  columnType: string;
  isSplit: boolean;
  stateMappings: Record<string, string>;
}

/** The team's boards (API-BOARD-1). A non-2xx (400 API-PROCX-15, 500 TF400499) throws. */
export async function boards(
  gateway: Gateway,
  org: string,
  project: string,
  team: string,
): Promise<BoardRef[]> {
  const a = await gateway.json<ListAnswer<{ id?: unknown; name?: unknown }>>({
    org,
    method: "GET",
    path: `${teamPath(project, team)}/boards`,
    apiVersion: "7.1",
  });
  return (a?.value ?? []).flatMap((b) =>
    typeof b.id === "string" && typeof b.name === "string" ? [{ id: b.id, name: b.name }] : [],
  );
}

/** The columns of one board of the team (API-BOARD-2). `id` is a board id from `boards`. */
export async function board(
  gateway: Gateway,
  org: string,
  project: string,
  team: string,
  id: string,
): Promise<BoardColumnInfo[]> {
  const a = await gateway.json<{
    columns?: {
      name?: unknown;
      columnType?: unknown;
      isSplit?: unknown;
      stateMappings?: Record<string, unknown>;
    }[];
  }>({
    org,
    method: "GET",
    path: `${teamPath(project, team)}/boards/${enc(id)}`,
    apiVersion: "7.1",
  });
  return (a?.columns ?? []).map((c) => ({
    name: typeof c.name === "string" ? c.name : "",
    columnType: typeof c.columnType === "string" ? c.columnType : "",
    isSplit: c.isSplit === true,
    stateMappings: Object.fromEntries(
      Object.entries(c.stateMappings ?? {}).filter(
        (e): e is [string, string] => typeof e[1] === "string",
      ),
    ),
  }));
}

/** A node of the area tree (API-TEAM-22); `children` only with `$depth`. */
export interface AreaNode {
  id: number;
  name: string;
  hasChildren: boolean;
  children?: AreaNode[];
}

/** The project's area tree in one request (API-TEAM-22): without `$depth` there are no children. */
export function areaTree(gateway: Gateway, org: string, project: string): Promise<AreaNode> {
  return gateway.json<AreaNode>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/wit/classificationnodes/areas`,
    query: { $depth: "10" },
    apiVersion: "7.1",
  });
}

/**
 * The area paths of the tree as a work item's `System.AreaPath` has them (API-TEAM-22): the project, then the
 * names below it. A node's own `path` has an extra `Area` segment, so the paths are built from the names.
 */
export function areaItemPaths(root: AreaNode): string[] {
  const out: string[] = [];
  const walk = (node: AreaNode, path: string): void => {
    out.push(path);
    for (const child of node.children ?? []) walk(child, `${path}\\${child.name}`);
  };
  walk(root, root.name);
  return out;
}
