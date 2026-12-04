// Which fill entry applies to a work item (029 FR-001, FR-007, edge cases). Pure.

import type { FillEntry } from "./settings";

export interface FieldInfo {
  name: string;
  referenceName: string;
}

/** The item as far as fill needs it: values by field reference name. */
export interface FillItem {
  type: string;
  state: string;
  values: Record<string, unknown>;
}

export interface AppliedEntry {
  entry: FillEntry;
  /** Reference name of the entry's field in the item's type. */
  referenceName: string;
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

const listed = (names: string[], name: string): boolean =>
  names.length === 0 || names.some((n) => same(n, name));

/** Reference name of a field given its reference name or the name shown in the form. */
export function resolveFieldName(name: string, fields: FieldInfo[]): string | undefined {
  return (fields.find((f) => same(f.referenceName, name)) ?? fields.find((f) => same(f.name, name)))
    ?.referenceName;
}

export function isEmptyValue(value: unknown): boolean {
  return (
    value === undefined || value === null || (typeof value === "string" && value.trim() === "")
  );
}

/** Entry names this item's type, and the type has the field (unread fields: nothing, II). */
function resolved(
  entry: FillEntry,
  item: FillItem,
  typeFields: FieldInfo[] | undefined,
): string | undefined {
  if (!typeFields || !listed(entry.types, item.type)) return undefined;
  return resolveFieldName(entry.field, typeFields);
}

/** Entries to fill for the item: types and states match, the type has the field, the field is empty.
 * One per field: the first in the list wins. */
export function applicableEntries(
  entries: FillEntry[],
  item: FillItem,
  typeFields: FieldInfo[] | undefined,
): AppliedEntry[] {
  const out: AppliedEntry[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const referenceName = resolved(entry, item, typeFields);
    if (!referenceName || !listed(entry.states, item.state)) continue;
    const key = referenceName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (isEmptyValue(item.values[referenceName])) out.push({ entry, referenceName });
  }
  return out;
}

/** The entry that applies (first one). */
export function entryFor(
  entries: FillEntry[],
  item: FillItem,
  typeFields: FieldInfo[] | undefined,
): AppliedEntry | undefined {
  return applicableEntries(entries, item, typeFields)[0];
}

/** Entries of `clearWhenReopened` for the item's type whose field has a value (state is checked by the caller). */
export function clearCandidates(
  entries: FillEntry[],
  item: FillItem,
  typeFields: FieldInfo[] | undefined,
): AppliedEntry[] {
  const out: AppliedEntry[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const referenceName = resolved(entry, item, typeFields);
    if (!referenceName) continue;
    const key = referenceName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (entry.clearWhenReopened && !isEmptyValue(item.values[referenceName])) {
      out.push({ entry, referenceName });
    }
  }
  return out;
}
