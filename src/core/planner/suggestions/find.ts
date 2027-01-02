// The finder of the Suggestions (043): indexes the model once, asks each kind for its cards, and gives them their
// order, numbers, signatures and impact lines (FR-001, FR-015). Pure: it runs on the host after every model change,
// asks nothing and never builds the model again. No process, type, state or field name (I).
import type { CapacityData } from "../../../webview/plannerProtocol";
import type { Day } from "../dates";
import type { DerivedContext } from "../derivedDates";
import type { PlannerItem } from "../items";
import type { TeamSprint } from "../release";
import { capacitySuggestions } from "./capacity";
import { dependencySuggestions } from "./dependency";
import { fitSuggestions } from "./fit";
import type { LoadBook } from "./loadBook";
import { parentSuggestions, type ParentInput } from "./parent";
import { isLatePair, linkPairs, type Pair, type PlacesContext } from "./places";
import { KIND_ORDER, type Suggestion, type SuggestionOption } from "./types";

export interface FindInput {
  /** The model's items (`PlannerModel.items`). */
  items: readonly PlannerItem[];
  /** The planner teams' sprints in the release, as the model places them (overlaps trimmed, `teamSprintsInOrder`). */
  sprints: readonly TeamSprint[];
  today: Day;
  /** Only when capacity is counted in estimates and was read (`LoadBook.of`). */
  load?: LoadBook;
  /** `CapacityData.itemActivities`: the pool of an unassigned item. */
  itemActivities?: CapacityData["itemActivities"];
  /** The people of the capacity reads, for the names of those with no item in the plan. */
  people?: CapacityData["people"];
  /** The day work must end by (FR-010), for Release fit (FR-009). */
  workEndsBy?: Day;
  /** The estimate unit's short name. */
  unit?: string;
  /** What the derived dates are worked out with (033/FR-001); with no field named, cards say no dates. */
  dates?: Pick<DerivedContext, "setting" | "typeFields" | "range">;
  /** What the Parent kind reads (FR-006 to FR-008); without it there is no Parent card. */
  family?: ParentInput;
  /** A dismissed suggestion (FR-016): it leaves before the numbering. */
  hidden?: (suggestion: Pick<Suggestion, "key" | "signature">) => boolean;
}

/** The input and its lookups, built once for all the kinds. */
export interface FinderContext extends FindInput, PlacesContext {
  /** The `late` pairs of 032/FR-009 whose two items are open. */
  latePairs: readonly Pair[];
  /** The requirements and bugs of each parent. */
  children: ReadonlyMap<number, readonly PlannerItem[]>;
  /** Person key to display name. */
  names: ReadonlyMap<string, string>;
}

/** The counts of FR-015, before and after an option. */
export interface Impact {
  late?: readonly [before: number, after: number];
  over?: readonly [before: number, after: number];
  mismatched?: readonly [before: number, after: number];
}

/** A card as a kind gives it. */
export interface Found extends Omit<Suggestion, "n" | "signature" | "options"> {
  /** What a dismissal depends on, titles left out. */
  facts: unknown;
  options: (Omit<SuggestionOption, "impact"> & { impact: Impact })[];
}

export type Finder = (context: FinderContext) => Found[];

const FINDERS: readonly Finder[] = [
  dependencySuggestions,
  capacitySuggestions,
  parentSuggestions,
  fitSuggestions,
];

const IMPACT_LABEL: readonly (readonly [keyof Impact, string])[] = [
  ["late", "Late pairs"],
  ["over", "Over capacity"],
  ["mismatched", "Parent mismatches"],
];

/** The counts that change, as the card says them. */
export const impactLines = (impact: Impact): string[] =>
  IMPACT_LABEL.flatMap(([key, label]) => {
    const counts = impact[key];
    return counts && counts[0] !== counts[1]
      ? [`${label} ${String(counts[0])} → ${String(counts[1])}`]
      : [];
  });

/** FNV-1a of the facts: short and the same between two sessions. */
export function signatureOf(facts: unknown): string {
  const text = JSON.stringify(facts);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

function contextOf(input: FindInput): FinderContext {
  const byId = new Map<number, PlannerItem>();
  const children = new Map<number, PlannerItem[]>();
  const names = new Map((input.people ?? []).map((p) => [p.key, p.name]));
  for (const item of input.items) {
    byId.set(item.id, item);
    if (item.assignee) names.set(item.assignee.key, item.assignee.name);
    if (item.parentId === undefined || (item.level !== "requirement" && item.level !== "bug"))
      continue;
    const list = children.get(item.parentId);
    if (list) list.push(item);
    else children.set(item.parentId, [item]);
  }
  const pairs = linkPairs(input.items);
  const late = new Map<string, Pair>();
  for (const list of pairs.values()) {
    for (const pair of list) {
      if (isLatePair(byId.get(pair[0]), byId.get(pair[1]))) late.set(pair.join(">"), pair);
    }
  }
  return { ...input, byId, pairs, latePairs: [...late.values()], children, names };
}

/** The suggestions of the plan, in list order and numbered: kind, then the earliest sprint, then the id. */
export function findSuggestions(input: FindInput): Suggestion[] {
  const context = contextOf(input);
  const found = FINDERS.flatMap((find) => find(context)).sort(
    (a, b) =>
      KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
      (a.from ?? Infinity) - (b.from ?? Infinity) ||
      (a.targetIds[0] ?? 0) - (b.targetIds[0] ?? 0) ||
      (a.targetIds[1] ?? 0) - (b.targetIds[1] ?? 0),
  );
  return found
    .map(({ facts, options, ...card }) => ({
      ...card,
      signature: signatureOf(facts),
      options: options.map(({ impact, ...option }) => ({
        ...option,
        impact: impactLines(impact),
      })),
    }))
    .filter((card) => !input.hidden?.(card))
    .map((card, index) => ({ ...card, n: index + 1 }));
}
