// The Dependency cards (043/FR-004): one per late pair, moving the predecessor as late or the successor as early as
// ends the lateness. By the days of the sprints. Pure; no process, type or state name (I).
import { samePath } from "../../sprints/paths";
import { derivedDates, type DerivedItem } from "../derivedDates";
import type { PlannerItem } from "../items";
import type { TeamSprint } from "../release";
import { shortDay } from "../sync";
import type { Found, FinderContext } from "./find";
import type { LoadCell } from "./loadBook";
import { isLatePair, placesOf, whyNotMovable, type Pair } from "./places";

const round1 = (n: number): number => Math.round(n * 10) / 10;

export const amount = (value: number, context: FinderContext): string =>
  context.unit ? `${String(round1(value))} ${context.unit}` : String(round1(value));

export const named = (item: PlannerItem): string => `#${String(item.id)} ${item.title}`;

export function sprintName(item: PlannerItem, context: FinderContext): string {
  const sprint = context.sprints.find(
    (s) => s.team === item.team && samePath(s.path, item.iterationPath),
  );
  return sprint?.name ?? item.iterationPath.split("\\").at(-1) ?? item.iterationPath;
}

export const whoIs = (cell: LoadCell, context: FinderContext): string =>
  cell.kind === "pool" ? `the ${cell.who} pool` : (context.names.get(cell.who) ?? cell.who);

/** The free room, in the sprint, of who the item counts against; empty when capacity is not known. */
export function freeText(item: PlannerItem, sprint: TeamSprint, context: FinderContext): string {
  const { load, itemActivities } = context;
  if (!load) return "";
  const activity = itemActivities?.[String(item.id)];
  const cell = item.assignee
    ? load.cell("person", item.assignee.key, sprint.team, sprint.path)
    : activity === undefined
      ? undefined
      : load.cell("pool", activity, sprint.team, sprint.path);
  return cell
    ? `, ${whoIs(cell, context)} has ${amount(cell.capacity - cell.load, context)} free there`
    : "";
}

/** The new dates of the item's card-level parent, when the planner writes them (033/FR-002). */
export function datesText(item: PlannerItem, sprint: TeamSprint, context: FinderContext): string {
  const parent = item.parentId === undefined ? undefined : context.byId.get(item.parentId);
  if (!context.dates || parent?.level !== "card") return "";
  // The parent and its children only: the derivation looks through every item it is given.
  const items = new Map<number, DerivedItem>(
    [parent, ...(context.children.get(parent.id) ?? [])].map((i) => [i.id, i]),
  );
  const ctx = { ...context.dates, items };
  const before = derivedDates(parent.id, ctx);
  const after = derivedDates(parent.id, {
    ...ctx,
    placed: new Map([[item.id, { from: sprint.start, to: sprint.end + 1 }]]),
  });
  if ("leftAlone" in before || "leftAlone" in after) return "";
  const parts = (["start", "target"] as const).flatMap((edge) =>
    before[edge] === after[edge]
      ? []
      : [
          `${edge === "start" ? "starts" : "ends"} ${shortDay(after[edge])} instead of ${shortDay(before[edge])}`,
        ],
  );
  return parts.length > 0 ? `; #${String(parent.id)} ${parts.join(" and ")}` : "";
}

type Attempt = Found["options"][number] | { reason: string };

/** The late pairs of the plan before and after the item goes to the sprint. */
export function lateCounts(
  item: PlannerItem,
  sprint: TeamSprint,
  context: FinderContext,
): [before: number, after: number] {
  const lateOf = (moved?: PlannerItem): number =>
    (context.pairs.get(item.id) ?? []).filter(([p, s]) => {
      const at = (n: number): PlannerItem | undefined =>
        moved && n === item.id ? moved : context.byId.get(n);
      return isLatePair(at(p), at(s));
    }).length;
  const total = context.latePairs.length;
  return [total, total - lateOf() + lateOf({ ...item, from: sprint.start, to: sprint.end + 1 })];
}

/** The move of one end of the pair: the predecessor to its latest sprint, the successor to its earliest. */
function tryEnd(pair: Pair, end: 0 | 1, context: FinderContext): Attempt {
  const id = pair[end];
  const item = context.byId.get(id);
  if (!item) return { reason: `#${String(id)} was not read` };
  const blocked = whyNotMovable(item);
  if (blocked) return { reason: blocked };
  const other = context.byId.get(pair[end === 0 ? 1 : 0]);
  const places = placesOf(item, context).filter(({ sprint }) => {
    const moved: PlannerItem = { ...item, from: sprint.start, to: sprint.end + 1 };
    return !isLatePair(end === 0 ? moved : other, end === 0 ? other : moved);
  });
  if (end === 0) places.reverse();
  let reason: string | undefined;
  for (const { sprint, refused } of places) {
    if (refused) {
      reason ??= refused;
      continue;
    }
    const load = context.load?.evaluate([{ id, sprint: sprint.path }]);
    if (load?.worse) {
      const at = context.sprints.find((s) => samePath(s.path, load.worse?.sprint ?? ""));
      reason ??= `${whoIs(load.worse, context)} would be over capacity in ${at?.name ?? load.worse.sprint}`;
      continue;
    }
    const estimate =
      item.effort === undefined ? "not estimated" : `estimate ${amount(item.effort, context)}`;
    return {
      text: `Move #${String(id)} to ${sprint.name}: ${estimate}${freeText(item, sprint, context)}${datesText(item, sprint, context)}`,
      edit: { type: "move", id, sprint: sprint.path },
      impact: {
        late: lateCounts(item, sprint, context),
        ...(load ? { over: [load.overBefore, load.overAfter] as const } : {}),
      },
    };
  }
  return { reason: reason ?? `no sprint of ${item.team ?? "its team"} ends the lateness` };
}

/** What of an item a dismissal depends on. */
export const factsOf = (item: PlannerItem): unknown[] => [
  item.id,
  item.iterationPath.toLowerCase(),
  item.assignee?.key ?? null,
  item.effort ?? null,
];

export function dependencySuggestions(context: FinderContext): Found[] {
  return context.latePairs.flatMap((pair): Found[] => {
    const [p, s] = pair;
    const predecessor = context.byId.get(p);
    const successor = context.byId.get(s);
    if (!predecessor || !successor) return [];
    const attempts = [tryEnd(pair, 0, context), tryEnd(pair, 1, context)];
    const options = attempts.flatMap((a) => ("reason" in a ? [] : [a]));
    const reasons = attempts.flatMap((a, end) =>
      "reason" in a ? [`#${String(pair[end])} cannot move: ${a.reason}`] : [],
    );
    const why = `#${String(s)} is in ${sprintName(successor, context)}; its predecessor ${named(predecessor)} is in ${sprintName(predecessor, context)}.`;
    return [
      {
        key: `dependency:${String(p)}>${String(s)}`,
        kind: "dependency",
        targetIds: [s, p],
        title: `${named(successor)} waits for #${String(p)}, planned later`,
        why: options.length > 0 ? why : `${why} No safe change: ${reasons.join("; ")}.`,
        options,
        facts: ["dependency", factsOf(predecessor), factsOf(successor)],
        ...(successor.from === undefined ? {} : { from: successor.from }),
      },
    ];
  });
}
