// The family of a release move or split (041 FR-003) and the parts it can join (FR-007, FR-008): what the host
// reads, classified by the process metadata (backlog levels and state categories) into plain data the page can
// plan with. No type or state name is written here (constitution I). Pure.
import type { WorkItem } from "../myWork/model";
import { parseRelations } from "../links/parseRelations";
import type { Classified } from "../process/model";
import { includesName, sameName } from "../process/names";
import { classify } from "../process/stateCategory";
import { samePath } from "../sprints/paths";
import type { Day } from "./dates";
import { placementOf, teamOfItem } from "./items";
import { plannerLevelOfType } from "./levels";
import type { PlannerInput } from "./model";

export type Work = "unstarted" | "started" | "finished";

export type FamilyLevel = "group" | "card" | "requirement" | "bug" | "task";

export type FamilyItem = {
  id: number;
  type: string;
  level: FamilyLevel;
  title: string;
  state: string;
  work: Work;
  iteration: string;
  inRelease: boolean;
  teamValue: string;
  parentId?: number;
  /** The ids of its Related links. */
  related: number[];
  /** The days `[from, to)` of its iteration; none when it has no dates. */
  from?: Day;
  to?: Day;
};

export type PartCandidate = {
  id: number;
  type: string;
  title: string;
  teamValue: string;
  finished: boolean;
};

export type FamilyContext = Pick<
  PlannerInput,
  "process" | "levels" | "teams" | "release" | "tree"
> & {
  /** Whether an iteration path is in the release shown (releaseTargets.ts). */
  inRelease: (iterationPath: string) => boolean;
};

const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** The team field is the same for every team of a project (API-TEAM-6). */
const teamValueOf = (w: WorkItem, teams: FamilyContext["teams"]): string =>
  text(w.fields[teams[0]?.field ?? "System.AreaPath"]);

/** A state the metadata does not know counts as started: its item never moves (constitution II). */
const workOf = (category: Classified): Work =>
  category === "Proposed" ? "unstarted" : category === "Completed" ? "finished" : "started";

function levelOf(type: string, ctx: FamilyContext): FamilyLevel | undefined {
  const level = plannerLevelOfType(ctx.levels, type);
  // A bug is its own kind unless its level holds nothing but bugs, where it is the requirement itself.
  if (level === "requirement") {
    const mixed = ctx.levels.requirement?.types.some((t) => !includesName(ctx.process.bugTypes, t));
    return mixed && includesName(ctx.process.bugTypes, type) ? "bug" : level;
  }
  if (level) return level;
  if (ctx.levels.task && includesName(ctx.levels.task.types, type)) return "task";
  return includesName(ctx.process.bugTypes, type) ? "bug" : undefined;
}

/**
 * The items read, as family items in the order given. Removed items and types on no level of the planner are
 * left out. A bug directly under a card is work of that card, also for teams whose bugs behave as tasks.
 */
export function readFamily(items: readonly WorkItem[], ctx: FamilyContext): FamilyItem[] {
  const sprints = ctx.teams.flatMap((t) => [...t.sprints]);
  const family = items.flatMap((w): FamilyItem[] => {
    const type = text(w.fields["System.WorkItemType"]);
    const level = levelOf(type, ctx);
    if (!level) return [];
    const state = text(w.fields["System.State"]);
    const category = classify(ctx.process, type, state);
    if (category === "Removed") return [];
    const iteration = text(w.fields["System.IterationPath"]);
    const place = placementOf(iteration, teamOfItem(ctx.teams, w.fields)?.name, {
      release: ctx.release,
      tree: ctx.tree,
      sprints,
    });
    const links = parseRelations(w.relations);
    const rawParent = w.fields["System.Parent"];
    const parentId = typeof rawParent === "number" ? rawParent : links.parent;
    return [
      {
        id: w.id,
        type,
        level,
        title: text(w.fields["System.Title"]),
        state,
        work: workOf(category),
        iteration,
        inRelease: ctx.inRelease(iteration),
        teamValue: teamValueOf(w, ctx.teams),
        ...(parentId === undefined ? {} : { parentId }),
        related: links.related,
        ...(place ? { from: place.from, to: place.to } : {}),
      },
    ];
  });
  const cards = new Set(family.filter((i) => i.level === "card").map((i) => i.id));
  return family.map((i) =>
    i.level === "task" &&
    includesName(ctx.process.bugTypes, i.type) &&
    i.parentId !== undefined &&
    cards.has(i.parentId)
      ? { ...i, level: "bug" }
      : i,
  );
}

/** The items the candidates query found in the target, Removed left out. */
export function readCandidates(
  items: readonly WorkItem[],
  ctx: Pick<FamilyContext, "process" | "teams">,
): PartCandidate[] {
  return items.flatMap((w) => {
    const type = text(w.fields["System.WorkItemType"]);
    const category = classify(ctx.process, type, text(w.fields["System.State"]));
    if (category === "Removed") return [];
    return [
      {
        id: w.id,
        type,
        title: text(w.fields["System.Title"]),
        teamValue: teamValueOf(w, ctx.teams),
        finished: category === "Completed",
      },
    ];
  });
}

/** What a part of `original` can be picked among (FR-008): the candidates of its type, finished ones too. */
export const partCandidates = (
  original: Pick<FamilyItem, "id" | "type">,
  candidates: readonly PartCandidate[],
): PartCandidate[] =>
  candidates.filter((c) => c.id !== original.id && sameName(c.type, original.type));

/** A title without one `[tag]` at its start or end, lower case, single spaces. */
export function titleStem(title: string): string {
  const full = title.replace(/\s+/g, " ").trim().toLowerCase();
  const start = full.replace(/^\[[^[\]]*\]/, "");
  const stem = (start === full ? full.replace(/\[[^[\]]*\]$/, "") : start).trim();
  return stem || full;
}

export type PartSuggestion =
  | { kind: "one"; id: number }
  /** Equally good: none is suggested and the lead must choose. */
  | { kind: "several"; ids: number[] }
  | { kind: "none" };

/**
 * The suggested part (FR-007): among the candidates of the same type and team field value that are not
 * finished, those with a Related link to the original; if none, those with the same title.
 */
export function suggestPart(
  original: Pick<FamilyItem, "id" | "type" | "title" | "teamValue" | "related">,
  candidates: readonly PartCandidate[],
): PartSuggestion {
  const open = partCandidates(original, candidates).filter(
    (c) => !c.finished && samePath(c.teamValue, original.teamValue),
  );
  const linked = open.filter((c) => original.related.includes(c.id));
  const stem = titleStem(original.title);
  const best = linked.length > 0 ? linked : open.filter((c) => titleStem(c.title) === stem);
  const [first, ...rest] = best;
  if (!first) return { kind: "none" };
  return rest.length > 0
    ? { kind: "several", ids: best.map((c) => c.id) }
    : { kind: "one", id: first.id };
}
