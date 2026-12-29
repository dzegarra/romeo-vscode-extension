// The links between the cards the planner draws: the dependency arrows with their kind by the days of the
// sprints (032 FR-009, across cadences), the roll-up per pair of Features, and the Related lines (034 FR-001).
// Duplicate links are never drawn. No type, state or field name of a process (constitution I). Pure.
import type { PlannerItem } from "./items";

/** A Related link between two drawn cards, `a < b`. */
export interface RelatedLink {
  a: number;
  b: number;
}

type Linked = Pick<
  PlannerItem,
  "id" | "level" | "outside" | "predecessorIds" | "successorIds" | "relatedIds"
>;

const isCard = (item: Linked): boolean => item.level === "requirement" || item.level === "bug";

/**
 * The Related links between two drawn cards (requirements or bugs of the plan, not outside items), each pair once,
 * whichever end holds it, sorted. A pair that is a dependency already is not drawn twice (the arrow wins), and a
 * duplicate link is not a Related link, so it never appears here.
 */
export function relatedLinks(items: readonly Linked[]): RelatedLink[] {
  const drawn = new Map(items.filter((i) => isCard(i) && !i.outside).map((i) => [i.id, i]));
  const dependency = new Set<string>();
  for (const item of drawn.values()) {
    for (const id of item.predecessorIds) dependency.add(pairKey(id, item.id));
    for (const id of item.successorIds) dependency.add(pairKey(item.id, id));
  }
  const found = new Map<string, RelatedLink>();
  for (const item of drawn.values()) {
    for (const id of item.relatedIds ?? []) {
      if (id === item.id || !drawn.has(id)) continue;
      const [a, b] = id < item.id ? [id, item.id] : [item.id, id];
      const key = `${String(a)}-${String(b)}`;
      if (!dependency.has(key)) found.set(key, { a, b });
    }
  }
  return [...found.values()].sort((x, y) => x.a - y.a || x.b - y.b);
}

/** The same key for a pair whichever way it is written. */
export function pairKey(x: number, y: number): string {
  return `${String(Math.min(x, y))}-${String(Math.max(x, y))}`;
}

/** Worst first, to pick the roll-up of a pair of Features. */
const WORST_FIRST: readonly ArrowKind[] = ["late", "same", "unplanned", "toUnplanned", "earlier"];

/**
 * What an arrow says (PLANNER-25 by dates): `earlier` when the predecessor is done, or its sprint ends on or before
 * the successor's start; `same` when the two sprints share a day; `late` when the predecessor's sprint ends after
 * the successor's starts (an error); `unplanned` when the predecessor has no days (what waits for it cannot be sure
 * of it); `toUnplanned` when only the successor has none (nothing to fix).
 */
export type ArrowKind = "earlier" | "same" | "late" | "unplanned" | "toUnplanned";

type Placed = Pick<PlannerItem, "open" | "from" | "to" | "wholeRelease">;

export function arrowKind(predecessor: Placed, successor: Placed): ArrowKind {
  if (!predecessor.open) return "earlier";
  // The release iteration says nothing about when (060/FR-013): as with no sprint.
  if (predecessor.wholeRelease || predecessor.from === undefined || predecessor.to === undefined)
    return "unplanned";
  if (successor.wholeRelease || successor.from === undefined || successor.to === undefined)
    return "toUnplanned";
  if (predecessor.to <= successor.from) return "earlier";
  return predecessor.from < successor.to ? "same" : "late";
}

/** A dependency between two cards: `from` is the predecessor. */
export interface PlannerArrow {
  from: number;
  to: number;
  kind: ArrowKind;
}

/** The dependencies between the requirements of two Features, rolled up. */
export interface FeatureArrow {
  from: number;
  to: number;
  count: number;
  worst: ArrowKind;
}

export interface LinkResult {
  arrows: PlannerArrow[];
  featureArrows: FeatureArrow[];
  related: RelatedLink[];
}

type Dependent = Linked & Placed & Pick<PlannerItem, "parentId">;

/**
 * Every predecessor link between two drawn cards (requirements and bugs, outside ones as link ends too), each pair
 * once whichever of the two holds the link; a done bug as successor draws a quiet `earlier` arrow. The roll-up per
 * pair of Features counts requirement links only (bugs are never rolled up, and links inside one Feature are not);
 * the Related links are those that are not a dependency already.
 */
export function buildLinks(items: readonly Dependent[]): LinkResult {
  const cards = new Map(items.filter(isCard).map((i) => [i.id, i]));
  const pairs = new Map<string, [number, number]>();
  for (const item of cards.values()) {
    for (const id of item.predecessorIds)
      pairs.set(`${String(id)}>${String(item.id)}`, [id, item.id]);
    for (const id of item.successorIds)
      pairs.set(`${String(item.id)}>${String(id)}`, [item.id, id]);
  }
  const arrows: PlannerArrow[] = [];
  for (const [from, to] of pairs.values()) {
    const predecessor = cards.get(from);
    const successor = cards.get(to);
    if (!predecessor || !successor || from === to) continue;
    const quiet = successor.level === "bug" && !successor.open;
    arrows.push({ from, to, kind: quiet ? "earlier" : arrowKind(predecessor, successor) });
  }
  arrows.sort((a, b) => a.from - b.from || a.to - b.to);

  const rolled = new Map<string, FeatureArrow>();
  for (const arrow of arrows) {
    const from = cards.get(arrow.from);
    const to = cards.get(arrow.to);
    if (from?.level !== "requirement" || to?.level !== "requirement") continue;
    if (from.parentId === undefined || to.parentId === undefined || from.parentId === to.parentId)
      continue;
    const key = `${String(from.parentId)}>${String(to.parentId)}`;
    const known = rolled.get(key);
    if (known) {
      known.count += 1;
      if (WORST_FIRST.indexOf(arrow.kind) < WORST_FIRST.indexOf(known.worst))
        known.worst = arrow.kind;
    } else {
      rolled.set(key, { from: from.parentId, to: to.parentId, count: 1, worst: arrow.kind });
    }
  }
  return { arrows, featureArrows: [...rolled.values()], related: relatedLinks(items) };
}
