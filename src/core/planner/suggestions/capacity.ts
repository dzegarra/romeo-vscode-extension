// The Capacity cards (043/FR-005, PLANNER-119 by estimate): one per person or pool, team and sprint that is over, with
// one item moved later or given to someone with room. Only with a load book, that is in estimate units. Pure; no
// process, type or state name (I).
import type { PlannerItem } from "../items";
import { candidatesFor } from "../people/candidates";
import type { LoadItem } from "../people/load";
import type { TeamSprint } from "../release";
import {
  amount,
  datesText,
  factsOf,
  freeText,
  lateCounts,
  named,
  sprintName,
  whoIs,
} from "./dependency";
import type { Found, FinderContext } from "./find";
import type { LoadBook, LoadCell } from "./loadBook";
import { placesOf, whyNotMovable } from "./places";

const EPS = 1e-9;

interface Candidate {
  item: PlannerItem;
  /** The estimate as capacity counts it: what moving it relieves. */
  size: number;
}

type Option = Found["options"][number];

/**
 * The items of a cell that may move, the best first: those that fix it alone, smallest first; then the others,
 * largest first; ties: the last in the backlog, then the lowest id. One with no estimate relieves nothing.
 */
function ranked(
  items: readonly LoadItem[],
  excess: number,
  position: ReadonlyMap<number, number>,
  context: FinderContext,
): Candidate[] {
  const fixes = (c: Candidate): boolean => c.size >= excess - EPS;
  return items
    .flatMap(({ id, amount: size }): Candidate[] => {
      const item = context.byId.get(id);
      return item && size !== undefined && size > 0 && !whyNotMovable(item) ? [{ item, size }] : [];
    })
    .sort(
      (a, b) =>
        Number(fixes(b)) - Number(fixes(a)) ||
        (fixes(a) ? a.size - b.size : b.size - a.size) ||
        (position.get(b.item.id) ?? 0) - (position.get(a.item.id) ?? 0) ||
        a.item.id - b.item.id,
    );
}

const hasRoom = (cell: LoadCell | undefined, size: number): boolean =>
  !!cell && cell.capacity - cell.load >= size - EPS;

/** Option 1: the nearest later sprint where who is over has room for it. */
function later(
  { item, size }: Candidate,
  cell: LoadCell,
  from: TeamSprint,
  book: LoadBook,
  context: FinderContext,
): Option | { reason: string } {
  let refusal: string | undefined;
  for (const { sprint, refused } of placesOf(item, context)) {
    if (sprint.start <= from.start) continue;
    if (!hasRoom(book.cell(cell.kind, cell.who, cell.team, sprint.path), size)) continue;
    if (refused) {
      refusal ??= refused;
      continue;
    }
    const load = book.evaluate([{ id: item.id, sprint: sprint.path }]);
    if (load.worse) continue;
    return {
      text: `Move #${String(item.id)} to ${sprint.name}: estimate ${amount(size, context)}${freeText(item, sprint, context)}${datesText(item, sprint, context)}`,
      edit: { type: "move", id: item.id, sprint: sprint.path },
      impact: {
        late: lateCounts(item, sprint, context),
        over: [load.overBefore, load.overAfter],
      },
    };
  }
  return { reason: refusal ?? "no later sprint has room for it" };
}

/** Option 2: the first of 035/FR-019's ranking with room and, when the item has an activity, capacity in it. */
function giveAway(
  { item, size }: Candidate,
  cell: LoadCell,
  book: LoadBook,
  context: FinderContext,
): Option | { reason: string } {
  const activity = context.itemActivities?.[String(item.id)];
  const people = new Map(
    book
      .peopleOf(cell.team, cell.sprint)
      .filter((p) => p.person !== cell.who)
      // The ranking's last tie-break is the name.
      .map((p) => {
        const sortable = `${context.names.get(p.person) ?? p.person}\u0000${p.person}`;
        return [sortable, { ...p, person: sortable }] as const;
      }),
  );
  const order = candidatesFor([...people.values()], {
    team: cell.team,
    ...(activity === undefined ? {} : { activity }),
    estimate: size,
  });
  for (const candidate of order) {
    const free = candidate.free ?? 0;
    if (!candidate.activityMatch || free < size - EPS) continue;
    const person = candidate.person.slice(candidate.person.indexOf("\u0000") + 1);
    const load = book.evaluate([{ id: item.id, person }]);
    if (load.worse) continue;
    const name = context.names.get(person) ?? person;
    return {
      text: `Give #${String(item.id)} to ${name}: ${amount(free, context)} free in ${sprintName(item, context)}. The items under it keep their assignee`,
      edit: { type: "assign", id: item.id, person },
      impact: { over: [load.overBefore, load.overAfter] },
    };
  }
  return {
    reason: `nobody else has room for it${activity === undefined ? "" : ` in ${activity}`}`,
  };
}

function cardOf(
  cell: LoadCell,
  sprint: TeamSprint,
  position: ReadonlyMap<number, number>,
  book: LoadBook,
  context: FinderContext,
): Found {
  const items = book.itemsOf(cell);
  const excess = cell.load - cell.capacity;
  const candidates = ranked(items, excess, position, context);
  let chosen = candidates[0];
  let options: Option[] = [];
  let reasons: string[] = [];
  for (const candidate of candidates) {
    const attempts = [
      later(candidate, cell, sprint, book, context),
      ...(cell.kind === "person" ? [giveAway(candidate, cell, book, context)] : []),
    ];
    const found = attempts.flatMap((a) => ("reason" in a ? [] : [a]));
    if (candidate === chosen) reasons = attempts.flatMap((a) => ("reason" in a ? [a.reason] : []));
    if (found.length === 0) continue;
    chosen = candidate;
    options = found;
    break;
  }
  const who = whoIs(cell, context);
  const first = items.find((i) => context.byId.has(i.id))?.id;
  const target = chosen?.item.id ?? first;
  const why = chosen
    ? `${named(chosen.item)} (estimate ${amount(chosen.size, context)}) is the unstarted item that fixes the most with the least work.${options.length > 0 ? "" : ` No safe change: ${reasons.join("; ")}.`}`
    : "Nothing here can move: started or finished work stays where it is, and an item with no estimate relieves nothing.";
  return {
    key: `capacity:${cell.kind}:${cell.who}:${cell.team}:${cell.sprint}`,
    kind: "capacity",
    targetIds: target === undefined ? [] : [target],
    title: `${who.charAt(0).toUpperCase()}${who.slice(1)} is ${amount(excess, context)} over in ${sprint.name} (${amount(cell.load, context)} of ${amount(cell.capacity, context)})`,
    why,
    options,
    from: sprint.start,
    facts: [
      "capacity",
      cell.kind,
      cell.who,
      cell.team,
      cell.sprint.toLowerCase(),
      cell.load,
      cell.capacity,
      chosen ? factsOf(chosen.item) : null,
    ],
  };
}

export function capacitySuggestions(context: FinderContext): Found[] {
  const book = context.load;
  if (!book) return [];
  const position = new Map(context.items.map((item, index) => [item.id, index]));
  return book.overCells().flatMap((cell): Found[] => {
    const sprint = context.sprints.find((s) => s.team === cell.team && s.path === cell.sprint);
    // A release-long team has no sprint to move work from or to.
    if (!sprint || sprint.wholeRelease) return [];
    return [cardOf(cell, sprint, position, book, context)];
  });
}
