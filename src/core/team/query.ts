import { stateOf, typeOf } from "../myWork/fields";
import type { WorkItem } from "../myWork/model";
import type { ProcessModel, TeamBacklogModel } from "../process/model";
import { classify } from "../process/stateCategory";
import type { Person } from "./people";

// The query of the others' work (015 FR-004), in the manner of 004's builder: one WIQL, always
// limited to the project (API-WIQL-1), paths and people in one IN each with quotes doubled
// (API-WIQL-10). The people come from the user's settings and the paths from the sprints, so
// every value is untrusted. `IN GROUP` is never used: it misses hand-picked people (API-WIQL-12).
// No type or state name is written here (constitution I).

/** Work items per batch read (constitution IV). */
export const BATCH = 200;

const quote = (s: string): string => `'${s.replace(/'/g, "''")}'`;

function once(list: readonly string[], fold: (s: string) => string): string[] {
  const seen = new Set<string>();
  return list.filter((s) => {
    const k = fold(s);
    if (!s || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export interface TeamQueryInput {
  people: readonly Person[];
  iterationPaths: readonly string[];
  /** The requirement-level types (`requirementTypes`); none known: no query (unknown gives less). */
  types?: readonly string[];
}

/** The sign-in name when known, else the display name (the id matches nothing in WIQL). */
export const queryIdentity = (p: Person): string => p.uniqueName ?? p.name;

/** Nobody chosen, no iteration or no known type: no query, and so no request (FR-004). */
export function teamQuery(input: TeamQueryInput): string | undefined {
  const people = once(input.people.map(queryIdentity), (s) => s.toLowerCase());
  const paths = once(input.iterationPaths, (s) => s.toLowerCase());
  const types = once(input.types ?? [], (s) => s.toLowerCase());
  if (people.length === 0 || paths.length === 0 || types.length === 0) return undefined;
  const conditions = [
    "[System.TeamProject] = @project",
    `[System.AssignedTo] IN (${people.map(quote).join(", ")})`,
    `[System.IterationPath] IN (${paths.map(quote).join(", ")})`,
    `[System.WorkItemType] IN (${types.map(quote).join(", ")})`,
  ];
  return `SELECT [System.Id] FROM WorkItems WHERE ${conditions.join(" AND ")} ORDER BY [System.Id]`;
}

/**
 * The types of the requirement level of these teams' backlogs, bugs included where a team shows
 * them with its requirements (API-TEAM-5): that is how its level lists them. Sorted, once each.
 */
export function requirementTypes(backlogs: Iterable<TeamBacklogModel | undefined>): string[] {
  const types = new Map<string, string>();
  for (const b of backlogs)
    for (const level of b?.levels ?? [])
      if (level.kind === "requirement")
        for (const t of level.types) types.set(t.toLowerCase(), types.get(t.toLowerCase()) ?? t);
  return [...types.values()].sort();
}

export function chunk<T>(list: readonly T[], size = BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Who the item is assigned to among these people: by identity id, else by sign-in name. */
export function assigneeOf(item: WorkItem, people: readonly Person[]): Person | undefined {
  const v = item.fields["System.AssignedTo"];
  if (typeof v !== "object" || v === null) return undefined;
  const o = v as Record<string, unknown>;
  const id = typeof o["id"] === "string" ? o["id"].toLowerCase() : "";
  const sign = typeof o["uniqueName"] === "string" ? o["uniqueName"].toLowerCase() : "";
  return (
    (id ? people.find((p) => p.id.toLowerCase() === id) : undefined) ??
    (sign ? people.find((p) => p.uniqueName?.toLowerCase() === sign) : undefined)
  );
}

/** The state "Removed" is a category (never a name): those items are not shown (FR-004). */
export function withoutRemoved<T extends WorkItem>(
  items: readonly T[],
  process: ProcessModel,
): T[] {
  return items.filter((w) => classify(process, typeOf(w), stateOf(w)) !== "Removed");
}

/**
 * The ids of the user's own items among the cards of their list. A card shown only for context
 * (one of their tasks is inside, the item is a colleague's) is not theirs: it stays in the
 * colleague's section, read through the user's store when that holds it (SC-001, FR-005).
 */
export function ownItemIds(
  cards: readonly { id: number; notAssignedToMe: boolean }[],
): Set<number> {
  return new Set(cards.filter((c) => !c.notAssignedToMe).map((c) => c.id));
}
