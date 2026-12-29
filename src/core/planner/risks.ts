// The badges of the release planner (FR-009): `late` and `same` by the dates of the sprints of the
// predecessors, `sprint` for a sprint that is not the team's. Every other old badge is left out. Pure.
import type { BadgeKind, PlannerItem } from "./items";

export type { BadgeKind };
export type BadgeLevel = "error" | "warn" | "soft";

/** Worst first: the order badges are shown in. */
export const BADGE_ORDER: readonly BadgeKind[] = ["late", "sprint", "same"];

export function badgeLevel(kind: BadgeKind): BadgeLevel {
  if (kind === "late") return "error";
  return kind === "sprint" ? "warn" : "soft";
}

export const hasError = (badges: readonly BadgeKind[]): boolean =>
  badges.some((badge) => badgeLevel(badge) === "error");

export const sortBadges = (badges: Iterable<BadgeKind>): BadgeKind[] =>
  [...new Set(badges)].sort((a, b) => BADGE_ORDER.indexOf(a) - BADGE_ORDER.indexOf(b));

type Dated = Pick<PlannerItem, "from" | "to" | "wholeRelease">;

/**
 * PLANNER-14 by dates: `late` when the predecessor's sprint ends after the item's sprint starts and they do not
 * overlap (it comes after); `same` when the two sprints share a day. An item on the release iteration counts
 * as one with no days (060/FR-013).
 */
export function dependencyBadge(predecessor: Dated, item: Dated): BadgeKind | undefined {
  if (
    predecessor.wholeRelease ||
    item.wholeRelease ||
    predecessor.from === undefined ||
    predecessor.to === undefined ||
    item.from === undefined ||
    item.to === undefined
  ) {
    return undefined;
  }
  if (predecessor.from < item.to && item.from < predecessor.to) return "same";
  return predecessor.to > item.from ? "late" : undefined;
}

/**
 * The badges of an open item of the scope, worst first. Each open requirement predecessor with days gives `late`
 * or `same` (a bug can only be `late`); `sprint` when its iteration is dated and not a sprint of its team
 * (PLANNER-186, generic). Done and outside items have none.
 */
export function itemBadges(
  item: PlannerItem,
  items: ReadonlyMap<number, PlannerItem>,
): BadgeKind[] {
  if (!item.open || item.outside || (item.level !== "requirement" && item.level !== "bug"))
    return [];
  const badges: BadgeKind[] = [];
  for (const id of item.predecessorIds) {
    const predecessor = items.get(id);
    if (predecessor?.level !== "requirement" || !predecessor.open) continue;
    const badge = dependencyBadge(predecessor, item);
    if (badge && (badge === "late" || item.level === "requirement")) badges.push(badge);
  }
  if (item.foreignSprint) badges.push("sprint");
  return sortBadges(badges);
}

/** A card's badges: those of its open items, once each, worst first. */
export const cardBadges = (itemBadgeLists: readonly (readonly BadgeKind[])[]): BadgeKind[] =>
  sortBadges(itemBadgeLists.flat());
