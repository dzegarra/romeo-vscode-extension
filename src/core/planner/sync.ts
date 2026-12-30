// "Sync dates": the Features and Epics of the release whose Start/Target (by day) differ from the dates derived
// from their children, and the writes that fix them. Only complete items get derived dates; an item left alone
// (child not read, outside the release, nothing planned, no field) has nothing to sync. Pure. FR-004
import { dayStamp, nearestDay } from "./dates";
import type { Derived } from "./derivedDates";
import {
  restoreField,
  setField,
  writeRequest,
  type JsonPatchOp,
  type StepLine,
  type WritePlan,
  type WriteStep,
} from "./writes";

/** The reference names of the date fields (the setting); a name left out is never written. */
export type SyncFields = { start?: string; target?: string };

/** What the sync needs of a Feature or Epic: its revision and the date values as stored. */
export interface SyncSource {
  id: number;
  rev: number;
  title: string;
  /** Its type name, shown in the list. */
  type: string;
  /** The stored values of the start and target fields. */
  start?: unknown;
  target?: unknown;
}

export interface SyncItem {
  id: number;
  type: string;
  title: string;
  /** "Start date – → Nov 11 · Target date – → Dec 8" */
  text: string;
  step: WriteStep;
  /** One line per changed field (the step carries the first). */
  lines: StepLine[];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function shortDay(day: number | undefined): string {
  if (day === undefined) return "–";
  const date = new Date(day * 86_400_000);
  return `${MONTHS[date.getUTCMonth()]} ${String(date.getUTCDate())}`;
}

const asText = (value: unknown): string => (typeof value === "string" ? value : "");

/**
 * The items whose dates differ by day from the derived ones, in the order of `sources` (backlog order, Features
 * before Epics when the caller orders them so). No field named: nothing to sync.
 */
export function syncItems(
  sources: readonly SyncSource[],
  derived: readonly Derived[],
  fields: SyncFields,
): SyncItem[] {
  if (!fields.start && !fields.target) return [];
  const byId = new Map(derived.map((d) => [d.id, d]));
  const items: SyncItem[] = [];
  for (const source of sources) {
    const d = byId.get(source.id);
    if (!d || "leftAlone" in d) continue;
    const ops: JsonPatchOp[] = [];
    const revert: JsonPatchOp[] = [];
    const lines: StepLine[] = [];
    const parts: string[] = [];
    const one = (field: string | undefined, label: string, stored: unknown, day: number) => {
      if (!field || nearestDay(stored) === day) return;
      const stamp = dayStamp(day);
      ops.push(setField(field, stamp));
      revert.push(restoreField(field, stored));
      lines.push({ id: source.id, field, old: asText(stored), new: stamp });
      parts.push(`${label} ${shortDay(nearestDay(stored))} → ${shortDay(day)}`);
    };
    one(fields.start, "Start date", source.start, d.start);
    one(fields.target, "Target date", source.target, d.target);
    if (lines.length === 0) continue;
    items.push({
      id: source.id,
      type: source.type,
      title: source.title,
      text: parts.join(" · "),
      step: {
        request: writeRequest(source.id, source.rev, ops, "Sync dates"),
        revert,
        line: lines[0]!,
      },
      lines,
    });
  }
  return items;
}

/** One group for all of them, one PATCH each, in order. */
export function planSync(items: readonly SyncItem[]): WritePlan {
  return {
    title: `Synced the dates of ${String(items.length)} ${items.length === 1 ? "item" : "items"}`,
    steps: items.map((item) => item.step),
  };
}

/** Whether a fresh plan is the list the person confirmed: same items, same values to write. */
export function sameList(a: readonly SyncItem[], b: readonly SyncItem[]): boolean {
  const key = (item: SyncItem): string =>
    `${String(item.id)}|${item.lines.map((l) => `${l.field}=${l.new}`).join(",")}`;
  return a.length === b.length && a.every((item, i) => key(item) === key(b[i]!));
}
