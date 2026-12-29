/**
 * Folding the Release planner one level per press, from what is open: the cards, then the groups, then the lanes;
 * unfolding goes the other way. Only what the layout draws counts. Pure.
 */

/** What the board draws; `TeamsLayout` gives all three lists. */
export interface FoldBoard {
  lanes: readonly { name: string; folded: boolean }[];
  /** The group boxes drawn: those of the unfolded lanes. */
  groups: readonly { group: { id: number }; open: boolean }[];
  /** The cards drawn: not those in a folded lane or group. */
  cards: readonly { card: { id: number }; open: boolean }[];
}

/** The next press: the level it works on and what it changes (lane names, or group or card ids). */
export type FoldStep =
  | { level: "lanes"; ids: string[] }
  | { level: "groups" | "cards"; ids: number[] };

const step = (level: "groups" | "cards", ids: number[]): FoldStep | undefined =>
  ids.length > 0 ? { level, ids: [...new Set(ids)] } : undefined;

const lanes = (ids: string[]): FoldStep | undefined =>
  ids.length > 0 ? { level: "lanes", ids } : undefined;

/** What "Fold one level" closes; none when all is closed. `canFold` says which lanes have a fold. */
export function levelToFold(
  board: FoldBoard,
  canFold: (lane: string) => boolean = () => true,
): FoldStep | undefined {
  return (
    step(
      "cards",
      board.cards.filter((c) => c.open).map((c) => c.card.id),
    ) ??
    step(
      "groups",
      board.groups.filter((g) => g.open).map((g) => g.group.id),
    ) ??
    lanes(board.lanes.filter((l) => !l.folded && canFold(l.name)).map((l) => l.name))
  );
}

/** What "Unfold one level" opens; none when all is open. */
export function levelToUnfold(board: FoldBoard): FoldStep | undefined {
  return (
    lanes(board.lanes.filter((l) => l.folded).map((l) => l.name)) ??
    step(
      "groups",
      board.groups.filter((g) => !g.open).map((g) => g.group.id),
    ) ??
    step(
      "cards",
      board.cards.filter((c) => !c.open).map((c) => c.card.id),
    )
  );
}
