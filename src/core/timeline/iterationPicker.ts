import type { IterationChoice } from "./types";

// The Iterations picker's list (spec 022 US3): the filter, the ticked ones first, the button text.

const words = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean);

/** Every typed word must be in the name or the team, any case. */
export function filterIterations<T extends Pick<IterationChoice, "name" | "team">>(
  list: readonly T[],
  query: string,
): T[] {
  const ws = words(query);
  if (ws.length === 0) return [...list];
  return list.filter((i) => {
    const hay = `${i.name} ${i.team}`.toLowerCase();
    return ws.every((w) => hay.includes(w));
  });
}

/** Ticked ones first; the order inside each part is the input's. */
export function tickedFirst<T extends Pick<IterationChoice, "chosen">>(list: readonly T[]): T[] {
  return [...list.filter((i) => i.chosen), ...list.filter((i) => !i.chosen)];
}

/** The button, one line: the name when exactly one is ticked, else "Iterations N" (N ticked, 0 too). */
export function buttonText(list: readonly Pick<IterationChoice, "chosen" | "name">[]): string {
  const ticked = list.filter((i) => i.chosen);
  return ticked.length === 1 && ticked[0] ? ticked[0].name : `Iterations ${ticked.length}`;
}
