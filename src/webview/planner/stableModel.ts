// 056/D5: a model rebuilt from the same data keeps the objects that did not change. `replaceEqualDeep` walks the new
// model against the last one and hands back the old object for every group, lane, cell, card or person whose content
// is equal; the components under it (memo'd) then skip. Pure.
import { replaceEqualDeep } from "@tanstack/query-core";
import type { SharedModel } from "../components/SharedCapacity/model.ts";
import type { CapacityBoardModel } from "./capacityBoard.ts";

/** `next` with every part equal to the same part of `prev` replaced by `prev`'s object. */
export function keepEqual<T>(prev: T | undefined, next: T): T {
  return prev === undefined ? next : replaceEqualDeep(prev, next);
}

/** The board's model: groups, lanes, cells and cards that did not change keep their objects. */
export const keepBoard = (
  prev: CapacityBoardModel | undefined,
  next: CapacityBoardModel,
): CapacityBoardModel => keepEqual(prev, next);

/** The Members capacity model: a person whose row did not change keeps their object. */
export const keepShared = (prev: SharedModel | undefined, next: SharedModel): SharedModel =>
  keepEqual(prev, next);

const fns = new WeakMap<object, Map<string, unknown>>();
/**
 * One function per owner and key: a rebuilt model hands out the same callback for the same target, so an equal
 * group stays equal. `owner` is the stable callback the function calls.
 */
export function stableFn<F>(owner: object, key: string, make: () => F): F {
  let byKey = fns.get(owner);
  if (!byKey) fns.set(owner, (byKey = new Map()));
  if (!byKey.has(key)) byKey.set(key, make());
  return byKey.get(key) as F;
}
