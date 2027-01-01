// Walking the matches of a search (042/FR-002, FR-006), shared by the three boards. Pure.

/** What a search found, in the board's own tokens. */
export interface FindMatches {
  hits: ReadonlySet<string>;
  /** The hits and what contains them: everything else fades. */
  lit: ReadonlySet<string>;
  /** Something matched that this board does not draw. */
  undrawn: boolean;
  /** Nothing has the words typed: these have similar ones. */
  similar: boolean;
}

/** A match drawn on the board: where to scroll to. */
export interface FindTarget {
  token: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Folded away: the box is the nearest drawn one around the match. It is not revealed until drawn. */
  hidden?: true;
}

/**
 * Lanes from the top, then from the left, then down. A token drawn twice (a card with a box in two lanes)
 * is walked once, at its first place.
 */
export function orderTargets<T extends FindTarget>(
  targets: readonly T[],
  lanes: readonly { y: number; h: number }[],
): T[] {
  const laneOf = (y: number): number =>
    lanes.findIndex((lane) => y >= lane.y && y < lane.y + lane.h);
  const seen = new Set<string>();
  return [...targets]
    .sort((a, b) => laneOf(a.y) - laneOf(b.y) || a.x - b.x || a.y - b.y)
    .filter((t) => !seen.has(t.token) && seen.add(t.token));
}

/** The current match after the search or the board changed: kept while it still matches. */
export const keepCurrent = (
  current: string | undefined,
  hits: ReadonlySet<string>,
): string | undefined => (current !== undefined && hits.has(current) ? current : undefined);

/** The next (`1`) or previous (`-1`) match, around the ends; with no current one, the first or the last. */
export function stepMatch(
  tokens: readonly string[],
  current: string | undefined,
  by: 1 | -1,
): string | undefined {
  const index = current === undefined ? -1 : tokens.indexOf(current);
  if (index < 0) return tokens.at(by > 0 ? 0 : -1);
  return tokens[(index + by + tokens.length) % tokens.length];
}

/**
 * What the box writes while searching; `position` counts from 1, 0 while no match is current. `similar`: the
 * matches have similar words, not the ones typed.
 */
export function countText(
  count: number,
  position: number,
  undrawn: boolean,
  similar = false,
): string {
  if (position > 0) return `${String(position)} of ${String(count)}${similar ? " similar" : ""}`;
  if (count > 0 && similar) return `${String(count)} similar`;
  if (count > 0) return `${String(count)} ${count === 1 ? "match" : "matches"}`;
  return undrawn ? "not shown on this board" : "no match";
}
