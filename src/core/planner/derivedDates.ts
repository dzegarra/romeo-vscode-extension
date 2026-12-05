// The Start and Target dates of a card (Feature) and a group (Epic), derived from the sprints of their requirements
// (033/FR-002, PLANNER-74 by days). Never from a partial picture: a child not read, a requirement in a sprint outside
// the release, nothing planned or a type without the date fields leave the dates alone, with the reason. Pure; the
// field names come from the setting (dateFields.ts), no type name is known here (constitution I).
import { dayStamp, nearestDay, type Day } from "./dates";
import { dateFieldsOf, type DateFields, type TypeFieldTypes } from "./dateFields";
import type { ItemLevel } from "./items";

export type LeftAlone = "childNotRead" | "outsideRelease" | "nothingPlanned" | "noField";

export type Derived =
  | { id: number; start: Day; target: Day; old: { start?: Day; target?: Day } }
  | { id: number; leftAlone: LeftAlone };

/** A work item as the derived dates need it. Read but ignored items (Removed) carry `removed`. */
export interface DerivedItem {
  id: number;
  type: string;
  /** None for an item on no planner level (a Task): read, but it has no part in the dates. */
  level?: ItemLevel;
  removed?: true;
  parentId?: number;
  /** The ids its relations name as children: every one must be in the map for the item to be complete. */
  childIds?: readonly number[];
  /** Its sprint's days `[from, to)`; none = no sprint. */
  from?: Day;
  to?: Day;
  /** The current values of its start and target date fields. */
  start?: unknown;
  target?: unknown;
}

export interface DerivedContext {
  items: ReadonlyMap<number, DerivedItem>;
  /** The days of the release `[start, end]` (the model's range). */
  range: { start: Day; end: Day } | undefined;
  setting: DateFields | undefined;
  typeFields: TypeFieldTypes;
  /** Requirements placed elsewhere for the computation (a move being planned); `null` = no sprint. */
  placed?: ReadonlyMap<number, { from: Day; to: Day } | null>;
}

type Span = { start: Day; target: Day };
type Computed = Span | { leftAlone: Exclude<LeftAlone, "noField"> };

const isWork = (item: DerivedItem): boolean => item.level === "requirement" || item.level === "bug";

/** The children of an item: the ids its relations name and the loaded items that name it as parent. */
function childIdsOf(item: DerivedItem, ctx: DerivedContext): number[] {
  const ids = new Set(item.childIds ?? []);
  for (const other of ctx.items.values()) if (other.parentId === item.id) ids.add(other.id);
  return [...ids];
}

function ofCard(card: DerivedItem, ctx: DerivedContext): Computed {
  const spans: Span[] = [];
  for (const id of childIdsOf(card, ctx)) {
    const child = ctx.items.get(id);
    if (!child) return { leftAlone: "childNotRead" };
    if (child.removed || !isWork(child)) continue;
    const place = ctx.placed?.has(id) ? ctx.placed.get(id) : { from: child.from, to: child.to };
    if (place?.from === undefined || place.to === undefined) continue;
    const start = place.from;
    const target = place.to - 1;
    if (ctx.range && (start < ctx.range.start || target > ctx.range.end)) {
      return { leftAlone: "outsideRelease" };
    }
    spans.push({ start, target });
  }
  return span(spans);
}

function span(spans: readonly Span[]): Computed {
  if (!spans.length) return { leftAlone: "nothingPlanned" };
  return {
    start: Math.min(...spans.map((s) => s.start)),
    target: Math.max(...spans.map((s) => s.target)),
  };
}

function ofGroup(group: DerivedItem, ctx: DerivedContext): Computed {
  const spans: Span[] = [];
  for (const id of childIdsOf(group, ctx)) {
    const child = ctx.items.get(id);
    if (!child) return { leftAlone: "childNotRead" };
    if (child.removed || child.level !== "card") continue;
    const inner = ofCard(child, ctx);
    if ("leftAlone" in inner) {
      if (inner.leftAlone === "nothingPlanned") continue;
      return inner;
    }
    spans.push(inner);
  }
  return span(spans);
}

/**
 * The derived dates of a card or group: its Start is the first day of the earliest sprint and its Target the last
 * day of the latest sprint of all its requirements (a group: of its cards), in every team, Done ones included.
 * `old` holds what the item has now, by UTC day.
 */
export function derivedDates(id: number, ctx: DerivedContext): Derived {
  const item = ctx.items.get(id);
  if (!item) return { id, leftAlone: "childNotRead" };
  const fields = dateFieldsOf(ctx.typeFields, item.type, ctx.setting);
  if (!fields || (item.level !== "card" && item.level !== "group")) {
    return { id, leftAlone: "noField" };
  }
  const result = item.level === "card" ? ofCard(item, ctx) : ofGroup(item, ctx);
  if ("leftAlone" in result) return { id, leftAlone: result.leftAlone };
  const start = nearestDay(item.start);
  const target = nearestDay(item.target);
  return {
    id,
    start: result.start,
    target: result.target,
    old: { ...(start === undefined ? {} : { start }), ...(target === undefined ? {} : { target }) },
  };
}

/** The fields to write, as `YYYY-MM-DDT00:00:00Z`, only where the day differs (compared by UTC day). */
export function dateWrites(
  derived: Derived,
  fields: { start: string; target: string },
): { field: string; value: string }[] {
  if ("leftAlone" in derived) return [];
  return [
    ...(derived.old.start === derived.start
      ? []
      : [{ field: fields.start, value: dayStamp(derived.start) }]),
    ...(derived.old.target === derived.target
      ? []
      : [{ field: fields.target, value: dayStamp(derived.target) }]),
  ];
}

/** The card and group ids whose children are not all in the map: the host reads them before planning. */
export function missingChildren(id: number, ctx: DerivedContext): number[] {
  const item = ctx.items.get(id);
  if (!item) return [id];
  const missing: number[] = [];
  const visit = (node: DerivedItem): void => {
    for (const childId of childIdsOf(node, ctx)) {
      const child = ctx.items.get(childId);
      if (!child) missing.push(childId);
      else if (node.level === "group" && child.level === "card") visit(child);
    }
  };
  visit(item);
  return missing;
}
