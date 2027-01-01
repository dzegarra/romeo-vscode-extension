// The work items of the release planner: level, team, tone, effort and place in days. No type, state or
// field name of a process is known here: levels, state categories and the Effort role come from the
// process metadata (constitution I). Pure.
import type { PersonValue, PropertyKind } from "../find/filters";
import type { WorkItem } from "../myWork/model";
import { keyOfUnknown } from "../avatars/descriptor";
import { parseRelations } from "../links/parseRelations";
import type { Classified, ProcessModel } from "../process/model";
import { includesName } from "../process/names";
import { classify } from "../process/stateCategory";
import { pathIsUnder, samePath } from "../sprints/paths";
import type { Tone } from "./colours";
import { dayOfDate, parseDay, type Day } from "./dates";
import { plannerLevelOfType, type PlannerLevels } from "./levels";
import { sprintsInRelease, type IterationNode, type Release, type TeamSprint } from "./release";
import { teamSprintsInOrder } from "./cadences";
import { personKey } from "./people/reads";

export type { Tone };
export type ItemLevel = "group" | "card" | "requirement" | "bug";
export type BadgeKind = "late" | "same" | "sprint";

/** A planner team: its name, its team field (API-TEAM-6) and the values it owns. */
export interface OwnerTeam {
  name: string;
  /** The reference name of the team field, usually `System.AreaPath`. */
  field: string;
  areas: readonly { value: string; includeChildren: boolean }[];
}

export interface PlannerItem {
  id: number;
  rev: number;
  type: string;
  title: string;
  state: string;
  level: ItemLevel;
  tone: Tone;
  /** Proposed or InProgress. Resolved and Completed are done; an unknown state is neither. */
  open: boolean;
  /** The Effort role's value; undefined when not estimated. */
  effort?: number;
  /** The planner team whose team field values own it; undefined when none does. */
  team?: string;
  parentId?: number;
  /** `System.AssignedTo`: the identity key (id, else sign-in name, lower case) and the display name. */
  /** `signIn`: the sign-in name, the value a write of the assignee takes (the key is the identity id). */
  assignee?: { key: string; name: string; signIn?: string; photo?: string };
  iterationPath: string;
  areaPath?: string;
  /** `System.Tags` split on `;` (035/FR-011, 062/FR-026). */
  tags?: string[];
  /** Its iteration's days `[from, to)`; none in the release node itself, an undated or an unknown iteration ("No sprint"). */
  from?: Day;
  to?: Day;
  /** In the release iteration of a release-long team: its days say nothing about when it is done (060/FR-013). */
  wholeRelease?: true;
  /** Dated iteration that is a sprint of no planner team: the `sprint` badge. */
  foreignSprint?: true;
  /** Loaded only as a parent or a link end: not part of the planned scope. */
  outside: boolean;
  predecessorIds: number[];
  successorIds: number[];
  /** Related links (either end), for the dotted lines and the link card. */
  relatedIds?: number[];
  /** Duplicate links in either direction (this item's duplicates and the one it duplicates). */
  duplicateIds?: number[];
}

/** What reading an item needs: the process, the levels, the planner teams and the iterations. */
export interface ItemContext {
  process: ProcessModel;
  levels: PlannerLevels;
  teams: readonly OwnerTeam[];
  /** The field of the Effort role (API-PROC-3). */
  effortField?: string;
  /** The ids the query found; the others were loaded for a parent or a link. */
  scope: ReadonlySet<number>;
  release: Release;
  tree: readonly IterationNode[];
  /** Every planner team's dated sprints (any release). */
  sprints: readonly TeamSprint[];
}

const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** Proposed → new, InProgress → committed, Resolved and Completed → done (FR-008); unknown is new. */
export function toneOfCategory(category: Classified): Tone {
  if (category === "InProgress") return "committed";
  return category === "Resolved" || category === "Completed" ? "done" : "new";
}

export const isOpenCategory = (category: Classified): boolean =>
  category === "Proposed" || category === "InProgress";

/** The Effort role's value: a number, never negative; undefined when missing (FR-007). */
export function effortOf(
  fields: Readonly<Record<string, unknown>>,
  effortField: string | undefined,
): number | undefined {
  const value = effortField ? fields[effortField] : undefined;
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

/**
 * The team of an item (PLANNER-20 by API-TEAM-6): among the teams that own the item's value of their team field
 * (equal, or under it with `includeChildren`), the one whose value is the longest; the first on a tie.
 */
export function teamOfItem(
  teams: readonly OwnerTeam[],
  fields: Readonly<Record<string, unknown>>,
): OwnerTeam | undefined {
  let best: { team: OwnerTeam; length: number } | undefined;
  for (const team of teams) {
    const value = fields[team.field];
    if (typeof value !== "string") continue;
    for (const area of team.areas) {
      if (!pathIsUnder(value, area.value, area.includeChildren)) continue;
      if (!best || area.value.length > best.length) best = { team, length: area.value.length };
    }
  }
  return best?.team;
}

function findNode(nodes: readonly IterationNode[], path: string): IterationNode | undefined {
  for (const n of nodes) {
    if (samePath(n.path, path)) return n;
    const inner = findNode(n.children, path);
    if (inner) return inner;
  }
  return undefined;
}

/**
 * The days of an iteration: the owner team's own sprint when it has it (its start moved off an earlier overlapping
 * sprint, API-TEAM-12), else the dates of the node in the iteration tree (another team's sprint places it too).
 * None for an undated or an unknown iteration, and none for the release node itself unless the owner is a
 * release-long team: then the sprint's own days, untrimmed, marked (060/FR-002).
 */
export function placementOf(
  iterationPath: string,
  owner: string | undefined,
  ctx: Pick<ItemContext, "release" | "tree" | "sprints">,
): { from: Day; to: Day; own: boolean; wholeRelease?: true } | undefined {
  if (ctx.release.kind === "node" && samePath(ctx.release.path, iterationPath)) {
    const whole = sprintsInRelease(
      ctx.release,
      ctx.sprints.filter((s) => s.team === owner),
    ).find((s) => s.wholeRelease);
    return whole
      ? { from: whole.start, to: whole.end + 1, own: true, wholeRelease: true }
      : undefined;
  }
  const mine = owner
    ? teamSprintsInOrder(ctx.sprints.filter((s) => s.team === owner)).find((s) =>
        samePath(s.path, iterationPath),
      )
    : undefined;
  if (mine) return { from: mine.start, to: mine.end + 1, own: true };
  const node = findNode(ctx.tree, iterationPath);
  if (node?.start === undefined || node.end === undefined || node.end < node.start)
    return undefined;
  return { from: node.start, to: node.end + 1, own: false };
}

/** Whether some planner team has the iteration as one of its sprints. */
function isTeamSprint(iterationPath: string, ctx: Pick<ItemContext, "sprints">): boolean {
  return ctx.sprints.some((s) => samePath(s.path, iterationPath));
}

/** The person of an identity field: the key the capacity reads use, the name to show and the key of their photo. */
export function assigneeOf(
  raw: unknown,
): { key: string; name: string; signIn?: string; photo?: string } | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const v = raw as { id?: unknown; uniqueName?: unknown; displayName?: unknown };
  const id = typeof v.id === "string" ? v.id : undefined;
  const uniqueName = typeof v.uniqueName === "string" ? v.uniqueName : undefined;
  const key = personKey({
    ...(id ? { id } : {}),
    ...(uniqueName ? { uniqueName } : {}),
  });
  if (!key) return undefined;
  const name = typeof v.displayName === "string" && v.displayName ? v.displayName : key;
  const photo = keyOfUnknown(raw);
  return {
    key,
    name,
    ...(uniqueName ? { signIn: uniqueName } : {}),
    ...(photo ? { photo } : {}),
  };
}

/**
 * The user's local day of a date value (062/FR-008). Exactly midnight UTC is a date with no time: that day.
 */
function localDayOf(raw: unknown): Day | undefined {
  if (typeof raw !== "string") return undefined;
  const time = Date.parse(raw);
  if (Number.isNaN(time)) return undefined;
  return time % 86_400_000 === 0
    ? parseDay(new Date(time).toISOString())
    : dayOfDate(new Date(time));
}

/**
 * The value of an added filter field (062 plan "Data"): a person by the value's shape, with the assignee's identity
 * key; a date as its local day; yes/no as text. Undefined: no value.
 */
export function filterValueOf(
  raw: unknown,
  kind: PropertyKind,
): string | number | PersonValue | undefined {
  if (kind === "date") return localDayOf(raw);
  if (typeof raw === "boolean") return raw ? "Yes" : "No";
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : undefined;
  if (typeof raw === "string") return raw === "" ? undefined : raw;
  const who = assigneeOf(raw);
  if (!who) return undefined;
  const { photo: _photo, ...person } = who;
  return person;
}

/**
 * A work item of a planner level (group, card, requirement or bug) as a planner item. Undefined for another type
 * (a task, a type on no planner level) and for a Removed item (excluded, as in the old planner).
 */
export function toPlannerItem(w: WorkItem, ctx: ItemContext): PlannerItem | undefined {
  const type = text(w.fields["System.WorkItemType"]);
  const kind = plannerLevelOfType(ctx.levels, type);
  if (!kind) return undefined;
  const state = text(w.fields["System.State"]);
  const category = classify(ctx.process, type, state);
  if (category === "Removed") return undefined;
  const tone = toneOfCategory(category);
  const iterationPath = text(w.fields["System.IterationPath"]);
  const owner = teamOfItem(ctx.teams, w.fields)?.name;
  const place = placementOf(iterationPath, owner, ctx);
  const links = parseRelations(w.relations);
  const rawParent = w.fields["System.Parent"];
  const parentId = typeof rawParent === "number" ? rawParent : links.parent;
  const open = isOpenCategory(category);
  const areaPath = text(w.fields["System.AreaPath"]);
  const tags = text(w.fields["System.Tags"])
    .split(";")
    .map((t) => t.trim())
    .filter(Boolean);
  // A bug is a card of its own only where the requirement level also holds other types (Scrum); where every type of
  // the level is a bug type (Basic: the Issue), it is the requirement itself.
  const bugLevel =
    kind === "requirement" &&
    includesName(ctx.process.bugTypes, type) &&
    (ctx.levels.requirement?.types ?? []).some((t) => !includesName(ctx.process.bugTypes, t));
  const level: ItemLevel = bugLevel ? "bug" : kind;
  // Effort is the requirement level's (FR-007); a card's is the sum of its items'.
  const effort =
    level === "requirement" || level === "bug" ? effortOf(w.fields, ctx.effortField) : undefined;
  const who = assigneeOf(w.fields["System.AssignedTo"]);
  return {
    id: w.id,
    rev: w.rev ?? 0,
    type,
    title: text(w.fields["System.Title"]),
    state,
    level,
    tone,
    open,
    ...(effort === undefined ? {} : { effort }),
    ...(owner === undefined ? {} : { team: owner }),
    ...(parentId === undefined ? {} : { parentId }),
    ...(who ? { assignee: who } : {}),
    iterationPath,
    ...(areaPath ? { areaPath } : {}),
    ...(tags.length > 0 ? { tags } : {}),
    ...(place ? { from: place.from, to: place.to } : {}),
    ...(place?.wholeRelease ? { wholeRelease: true as const } : {}),
    ...(place && !place.own && owner !== undefined && open && !isTeamSprint(iterationPath, ctx)
      ? { foreignSprint: true as const }
      : {}),
    outside: !ctx.scope.has(w.id),
    predecessorIds: links.predecessors,
    successorIds: links.successors,
    relatedIds: links.related,
    duplicateIds: [
      ...links.duplicates,
      ...(links.duplicateOf === undefined ? [] : [links.duplicateOf]),
    ].sort((a, b) => a - b),
  };
}
