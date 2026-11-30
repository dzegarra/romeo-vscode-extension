import { targetId } from "../links/parseRelations";

// "Add a predecessor by ID… / Add a successor by ID…" (017 FR-010, port of the old project's
// dependencyLink): the checks made on a fresh read of the item's relations before the link is
// written. Pure. `Dependency-Forward` is the successor, `Dependency-Reverse` the predecessor
// (API-WI-22); the server adds the opposite link on the other item.

export type DependencyKind = "predecessor" | "successor";

export const DEPENDENCY_REL: Record<DependencyKind, string> = {
  predecessor: "System.LinkTypes.Dependency-Reverse",
  successor: "System.LinkTypes.Dependency-Forward",
};

const OPPOSITE: Record<DependencyKind, DependencyKind> = {
  predecessor: "successor",
  successor: "predecessor",
};

interface Related {
  id: number;
  relations?: readonly { rel: string; url: string }[] | undefined;
}

const has = (item: Related, kind: DependencyKind, other: number): boolean =>
  (item.relations ?? []).some((r) => r.rel === DEPENDENCY_REL[kind] && targetId(r.url) === other);

/**
 * Why the link cannot be added (undefined: it can). The own id (API-WI-23: 500 TF201033), a link
 * that is already there (200 and nothing changes: refuse before sending) and the link the other
 * way round (500 TF201035, a loop).
 */
export function dependencyCheck(
  item: Related,
  kind: DependencyKind,
  other: number,
): string | undefined {
  const self = String(item.id);
  if (other === item.id) return `A work item cannot be its own ${kind}.`;
  if (has(item, kind, other)) return `#${other} is already a ${kind} of ${self}.`;
  if (has(item, OPPOSITE[kind], other))
    return `#${other} is already a ${OPPOSITE[kind]} of ${self}: it cannot be both.`;
  return undefined;
}

/** The URL of the other item for the relation, built from the item's own URL (same organization). */
export const dependencyTarget = (itemUrl: string, other: number): string =>
  itemUrl.replace(/\d+$/, String(other));
