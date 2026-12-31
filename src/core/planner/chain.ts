// The chain of a requirement or bug on the Release planner (042/FR-010, FR-012): its direct predecessors and
// successors, finished ones included, and the list of them in its hover card, in date order and marked by
// 032/FR-009's dates. No type, state or field name of a process (constitution I). Pure.
import type { HoverChain, HoverChainLine } from "../cards/hoverCard";
import { sprintShort } from "../timeline/sprintShort.ts";
import type { PlannerItem } from "./items";
import type { Lane } from "./lanes";
import { arrowKind } from "./links";

/** Lines of links shown before "+N more"; the lines in the wrong order are always shown. */
export const CHAIN_MAX_LINKS = 8;

export interface ChainLinks {
  id: number;
  predecessorIds?: readonly number[];
  successorIds?: readonly number[];
}

/** What the hover card's chain reads of an item; a `PlannerItem` is one. */
export type ChainItem = ChainLinks &
  Pick<PlannerItem, "title" | "level" | "open" | "from" | "to" | "wholeRelease" | "iterationPath">;

/** The direct predecessors (`up`) and successors (`down`) of an item, whichever of the two ends holds the link. */
function directLinks(
  items: Iterable<ChainLinks>,
  id: number,
): { up: Set<number>; down: Set<number> } {
  const up = new Set<number>();
  const down = new Set<number>();
  for (const item of items) {
    if (item.id === id) {
      for (const other of item.predecessorIds ?? []) up.add(other);
      for (const other of item.successorIds ?? []) down.add(other);
    } else {
      if (item.successorIds?.includes(id)) up.add(item.id);
      if (item.predecessorIds?.includes(id)) down.add(item.id);
    }
  }
  up.delete(id);
  down.delete(id);
  return { up, down };
}

/**
 * The item and its direct predecessors and successors (PLANNER-155): not their own links further along. It may
 * name items the board does not draw: `findMatches` lights and counts only the drawn ones.
 */
export function chainOf(items: Iterable<ChainLinks>, id: number): Set<number> {
  const { up, down } = directLinks(items, id);
  return new Set([id, ...up, ...down]);
}

/** The ids of a chain's lines that the board does not draw: their lines are plain text. */
export function plainLines(chain: HoverChain, lanes: readonly Lane[]): Set<number> {
  const drawn = new Set(
    lanes.flatMap((lane) =>
      lane.groups.flatMap((g) => g.cards.flatMap((c) => c.items.map((i) => i.id))),
    ),
  );
  return new Set(chain.lines.map((l) => l.id).filter((id) => !drawn.has(id)));
}

export interface HoverChainInput {
  /** Every item of the plan, by id. */
  items: ReadonlyMap<number, ChainItem>;
  id: number;
  /** The sprint's name as the board writes it; by default the last part of the iteration path. */
  sprintName?: (item: ChainItem) => string;
  /** What the page draws on a line: the type, the state, the team, a title with its prefix hidden. */
  look?: (item: ChainItem) => Partial<Pick<HoverChainLine, "title" | "type" | "state" | "team">>;
}

interface Link {
  dir: "up" | "down";
  id: number;
  item?: ChainItem;
  wrong: boolean;
}

const DASH = "–";

/** As the arrows (`buildLinks`): late by the days of the sprints; a finished bug that waits is quiet. */
const isLate = (predecessor: ChainItem, successor: ChainItem): boolean =>
  !(successor.level === "bug" && !successor.open) && arrowKind(predecessor, successor) === "late";

/** Date order: without days first, then by the first and the last day, then by id. */
const byDate = (a: Link, b: Link): number =>
  (a.item?.from ?? -Infinity) - (b.item?.from ?? -Infinity) ||
  (a.item?.to ?? -Infinity) - (b.item?.to ?? -Infinity) ||
  a.id - b.id;

/**
 * The hover card's chain (FR-012): predecessors, the item, successors. Amber: no sprint. Red: in the wrong order,
 * with one note for them. At most `CHAIN_MAX_LINKS` links, the red ones always kept. Undefined without links.
 */
export function hoverChain(input: HoverChainInput): HoverChain | undefined {
  const { items, id } = input;
  const self = items.get(id);
  if (!self) return undefined;
  const { up, down } = directLinks(items.values(), id);
  const linkTo = (dir: "up" | "down", other: number): Link => {
    const item = items.get(other);
    const wrong = !!item && (dir === "up" ? isLate(item, self) : isLate(self, item));
    return { dir, id: other, ...(item ? { item } : {}), wrong };
  };
  const links = [
    ...[...up].map((other) => linkTo("up", other)).sort(byDate),
    ...[...down].map((other) => linkTo("down", other)).sort(byDate),
  ];
  if (!links.length) return undefined;

  const wrong = links.filter((l) => l.wrong);
  let room = CHAIN_MAX_LINKS - wrong.length;
  const shown = links.filter((l) => l.wrong || room-- > 0);

  const nameOf = (item: ChainItem): string | undefined =>
    item.from === undefined
      ? undefined
      : (input.sprintName?.(item) ?? item.iterationPath.split("\\").at(-1)!);

  const lineOf = (
    dir: HoverChainLine["dir"],
    lineId: number,
    item: ChainItem | undefined,
    tone?: "red" | "amber",
  ): HoverChainLine => {
    if (!item) return { dir, id: lineId, held: false, sprint: DASH, sprintName: DASH };
    const name = nameOf(item);
    return {
      dir,
      id: lineId,
      held: true,
      title: item.title,
      ...input.look?.(item),
      sprint: name === undefined ? "none" : sprintShort(name),
      sprintName: name ?? "no sprint",
      ...(tone ? { tone } : {}),
    };
  };
  const linkLine = (l: Link): HoverChainLine =>
    lineOf(
      l.dir,
      l.id,
      l.item,
      l.wrong ? "red" : l.item && l.item.from === undefined ? "amber" : undefined,
    );

  const own = lineOf("self", id, self);
  const lines = [
    ...shown.filter((l) => l.dir === "up").map(linkLine),
    own,
    ...shown.filter((l) => l.dir === "down").map(linkLine),
  ];

  const notes: string[] = [];
  const [first] = wrong;
  if (wrong.length === 1 && first?.item) {
    const [side, relation] =
      first.dir === "up" ? ["after", "which waits for it"] : ["before", "which it waits for"];
    notes.push(
      `#${String(first.id)} is planned in ${linkLine(first).sprint}, ${side} this item (${own.sprint}), ${relation}.`,
    );
  } else if (wrong.length > 1) {
    notes.push(`${String(wrong.length)} links are in the wrong order (the sprints in red).`);
  }

  const hidden = links.length - shown.length;
  return {
    lines,
    notes,
    ...(hidden > 0
      ? { more: `+${String(hidden)} more · click the card to see its whole chain` }
      : {}),
  };
}
